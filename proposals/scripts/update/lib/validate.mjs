import fs from 'node:fs';
import path from 'node:path';
import { listThemeFiles, isBinary } from './theme-files.mjs';
import { parseJsonc } from './jsonc.mjs';
import {
  extractSchema, stripNonCode, findRenders, findSectionTags, findSectionGroups,
  findAssetRefs, findSettingsRefs, findTranslationKeys,
} from './liquid.mjs';

/**
 * Static checks for a theme directory. Returns [{level, code, file, msg, key}].
 * error   = Shopify will reject the theme / a render will fail
 * warning = merchant config silently lost or a reference that probably broke
 */
export function validateTheme(dir) {
  const issues = [];
  const add = (level, code, file, msg) => issues.push({ level, code, file, msg, key: `${code}|${file}|${msg}` });
  const files = listThemeFiles(dir);
  const has = new Set(files);
  const read = (r) => fs.readFileSync(path.join(dir, r), 'utf8');

  const json = new Map();
  const texts = new Map();
  for (const r of files) {
    const buf = fs.readFileSync(path.join(dir, r));
    if (isBinary(buf)) continue;
    const t = buf.toString('utf8');
    texts.set(r, t);
    if (/^<{7}( |$)|^>{7}( |$)/m.test(t)) add('error', 'CONFLICT_MARKER', r, 'unresolved git conflict markers');
    if (r.endsWith('.json')) {
      try {
        json.set(r, parseJsonc(t).data);
      } catch (e) {
        add('error', 'JSON_PARSE', r, e.message);
      }
    }
  }

  const sectionSchemas = new Map();
  const blockSchemas = new Map();
  for (const r of files) {
    const m = r.match(/^(sections|blocks)\/([^/]+)\.liquid$/);
    if (!m) continue;
    const s = extractSchema(texts.get(r) || '');
    if (s.error) add('error', 'SCHEMA_PARSE', r, s.error);
    (m[1] === 'sections' ? sectionSchemas : blockSchemas).set(m[2], s.schema || null);
  }

  // Global settings
  const globalIds = new Set();
  const schemaArr = json.get('config/settings_schema.json');
  if (Array.isArray(schemaArr)) for (const g of schemaArr) for (const s of g.settings || []) if (s.id) globalIds.add(s.id);

  const defaultLocale = files.find((r) => /^locales\/[^/]+\.default\.json$/.test(r));
  const localeData = defaultLocale ? json.get(defaultLocale) : null;
  const hasKey = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj) !== undefined;

  // Liquid references
  for (const r of files) {
    if (!r.endsWith('.liquid')) continue;
    const code = stripNonCode(texts.get(r) || '');
    for (const n of new Set(findRenders(code))) if (!has.has(`snippets/${n}.liquid`)) add('error', 'MISSING_SNIPPET', r, `render '${n}' but snippets/${n}.liquid not found`);
    for (const n of new Set(findSectionTags(code))) if (!has.has(`sections/${n}.liquid`)) add('error', 'MISSING_SECTION', r, `section '${n}' not found`);
    for (const n of new Set(findSectionGroups(code))) if (!has.has(`sections/${n}.json`)) add('error', 'MISSING_SECTION_GROUP', r, `sections '${n}' group not found`);
    for (const n of new Set(findAssetRefs(code))) if (!has.has(`assets/${n}`) && !has.has(`assets/${n}.liquid`)) add('warning', 'MISSING_ASSET', r, `asset '${n}' not found`);
    if (globalIds.size) for (const n of new Set(findSettingsRefs(code))) if (!globalIds.has(n)) add('warning', 'UNKNOWN_GLOBAL_SETTING', r, `settings.${n} not in settings_schema.json`);
    if (localeData) for (const k of new Set(findTranslationKeys(code))) if (!hasKey(localeData, k)) add('warning', 'MISSING_TRANSLATION', r, `'${k}' missing in ${defaultLocale}`);
  }

  // JSON templates and section groups
  const settingIds = (schema) => new Set((schema?.settings || []).map((s) => s.id).filter(Boolean));
  // Values Shopify rejects on push for the setting's type (e.g. a text setting the vendor turned into richtext).
  const checkValues = (file, ctx, values, defs) => {
    const byId = new Map((defs || []).filter((d) => d?.id).map((d) => [d.id, d]));
    for (const [k, v] of Object.entries(values || {})) {
      const d = byId.get(k);
      const problem = d && settingValueProblem(d, v);
      if (problem) add('error', 'INVALID_SETTING_VALUE', file, `${ctx}: setting "${k}" (${d.type}) ${problem}`);
    }
  };
  const checkBlocks = (file, owner, blocks, allowed, ctx) => {
    for (const [bid, blk] of Object.entries(blocks || {})) {
      const t = blk?.type;
      if (!t || t.startsWith('shopify://') || t === '@app') continue;
      // A section-local block (has its own name/settings) wins over a theme block with the same type.
      const local = (allowed || []).find((b) => b.type === t);
      if (local && (local.name || local.settings || !blockSchemas.has(t))) {
        const ids = settingIds(local);
        for (const k of Object.keys(blk.settings || {})) if (!ids.has(k)) add('warning', 'ORPHAN_BLOCK_SETTING', file, `${ctx}.blocks.${bid} (${t}): setting "${k}" no longer in schema`);
        checkValues(file, `${ctx}.blocks.${bid} (${t})`, blk.settings, local.settings);
        continue;
      }
      if (blockSchemas.has(t)) {
        const bs = blockSchemas.get(t);
        const ids = settingIds(bs);
        for (const k of Object.keys(blk.settings || {})) if (!ids.has(k)) add('warning', 'ORPHAN_BLOCK_SETTING', file, `${ctx}.blocks.${bid} (${t}): setting "${k}" no longer in blocks/${t}.liquid`);
        checkValues(file, `${ctx}.blocks.${bid} (${t})`, blk.settings, bs?.settings);
        checkBlocks(file, t, blk.blocks, bs?.blocks, `${ctx}.blocks.${bid}`);
        continue;
      }
      add('error', 'UNKNOWN_BLOCK_TYPE', file, `${ctx}.blocks.${bid}: type "${t}" not defined in ${owner}`);
    }
  };
  for (const [r, data] of json) {
    const isTemplate = r.startsWith('templates/');
    const isGroup = /^sections\/[^/]+\.json$/.test(r);
    if (!isTemplate && !isGroup) continue;
    if (!data || typeof data.sections !== 'object') continue;
    for (const [sid, sec] of Object.entries(data.sections)) {
      const t = sec?.type;
      if (!t || t.startsWith('shopify://')) continue;
      if (!sectionSchemas.has(t)) {
        add('error', 'MISSING_SECTION_TYPE', r, `sections.${sid}: type "${t}" (sections/${t}.liquid) not found`);
        continue;
      }
      const schema = sectionSchemas.get(t);
      const ids = settingIds(schema);
      for (const k of Object.keys(sec.settings || {})) if (!ids.has(k)) add('warning', 'ORPHAN_SECTION_SETTING', r, `sections.${sid} (${t}): setting "${k}" no longer in schema`);
      checkValues(r, `sections.${sid} (${t})`, sec.settings, schema?.settings);
      checkBlocks(r, `sections/${t}.liquid`, sec.blocks, schema?.blocks, `sections.${sid}`);
      for (const b of sec.block_order || []) if (!sec.blocks?.[b]) add('error', 'BAD_BLOCK_ORDER', r, `sections.${sid}.block_order references missing block "${b}"`);
    }
    for (const s of data.order || []) if (!data.sections[s]) add('error', 'BAD_ORDER', r, `order references missing section "${s}"`);
  }

  // settings_data
  const sd = json.get('config/settings_data.json');
  if (sd && typeof sd.current === 'object' && globalIds.size) {
    for (const k of Object.keys(sd.current)) {
      if (['sections', 'blocks', 'content_for_index'].includes(k)) continue;
      if (!globalIds.has(k)) add('warning', 'ORPHAN_GLOBAL_SETTING', 'config/settings_data.json', `current.${k} not in settings_schema.json`);
    }
    checkValues('config/settings_data.json', 'current', sd.current, schemaArr.flatMap((g) => g.settings || []));
  }

  return issues;
}

const RICHTEXT_TOP = /^(p|ul|ol|h[1-6])$/i;
const VOID_TAGS = /^(br|hr|img|wbr|input|meta|link)$/i;

/** Why Shopify would reject value `v` for setting definition `d`, or null. Dynamic sources ({{ ... }}) are skipped. */
export function settingValueProblem(d, v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && v.trim().startsWith('{{')) return null;
  if (d.type === 'richtext') {
    if (typeof v !== 'string') return 'must be an HTML string';
    const bad = richtextTopLevelProblem(v);
    return bad && `top-level ${bad}; must be <p>, <ul>, <ol> or <h1>-<h6>`;
  }
  if ((d.type === 'select' || d.type === 'radio') && Array.isArray(d.options) && d.options.length) {
    const ok = d.options.some((o) => String(o.value) === String(v));
    return ok ? null : `value ${JSON.stringify(v)} is not one of ${d.options.map((o) => JSON.stringify(o.value)).join(', ')}`;
  }
  if (d.type === 'range' && typeof v === 'number') {
    if ((typeof d.min === 'number' && v < d.min) || (typeof d.max === 'number' && v > d.max)) return `value ${v} outside ${d.min}..${d.max}`;
  }
  return null;
}

/** First top-level node of a richtext value that is not p/ul/ol/h1-h6 (e.g. 'text "Add 3…"', '<div>'), or null. */
export function richtextTopLevelProblem(html) {
  let depth = 0;
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*?(\/?)>|<!--[\s\S]*?-->|[^<]+/g)) {
    if (m[0].startsWith('<!--')) continue;
    if (!m[2]) {
      // Dynamic sources ({{ product.description }}) may sit at the top level.
      const text = m[0].replace(/\{\{[\s\S]*?\}\}/g, '').trim();
      if (depth === 0 && text) return `text ${JSON.stringify(text.slice(0, 40))}`;
      continue;
    }
    if (VOID_TAGS.test(m[2]) && m[1]) continue; // stray </br>: browsers and Shopify accept it
    if (m[1]) { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0 && !RICHTEXT_TOP.test(m[2])) return `<${m[2]}>`;
    if (!m[3] && !VOID_TAGS.test(m[2])) depth++;
  }
  return null;
}

/** All class selectors defined in asset stylesheets (Tailwind escapes like md\:flex unescaped). */
export function cssClasses(dir) {
  const set = new Set();
  for (const r of listThemeFiles(dir)) {
    if (!/^assets\/.+\.css(\.liquid)?$/.test(r)) continue;
    const t = fs.readFileSync(path.join(dir, r), 'utf8');
    for (const m of t.matchAll(/\.((?:\\.|[\w-])+)/g)) set.add(m[1].replace(/\\(.)/g, '$1'));
  }
  return set;
}

/** Static class names used in Liquid markup: Map<class, firstFile>. */
export function liquidClassUses(dir) {
  const map = new Map();
  for (const r of listThemeFiles(dir)) {
    if (!r.endsWith('.liquid') || r.startsWith('assets/')) continue;
    const t = stripNonCode(fs.readFileSync(path.join(dir, r), 'utf8'));
    for (const m of t.matchAll(/(?<![:\w-])class\s*=\s*(["'])([\s\S]*?)\1/g)) {
      const v = m[2].replace(/{{[\s\S]*?}}|{%[\s\S]*?%}/g, ' ');
      for (const tok of v.split(/\s+/)) if (tok && /^[\w:/[\].%#-]+$/.test(tok) && !map.has(tok)) map.set(tok, r);
    }
  }
  return map;
}

/**
 * Utility-CSS purge check (Tailwind themes such as Eurus): classes used by the store's markup that
 * existed in the old compiled CSS but are gone from the new build, and that the vendor's own new
 * markup does not use (so they come from a customization).
 */
export function purgedClasses({ dir, oldDir, vendorNewDir }) {
  const used = liquidClassUses(dir);
  const oldCss = cssClasses(oldDir);
  const newCss = cssClasses(dir);
  const vendorUses = vendorNewDir ? liquidClassUses(vendorNewDir) : new Map();
  const issues = [];
  for (const [cls, file] of used) {
    if (oldCss.has(cls) && !newCss.has(cls) && !vendorUses.has(cls)) {
      const msg = `class "${cls}" was styled by the old CSS build but not the new one (purged?); add it to bss-custom.css`;
      issues.push({ level: 'warning', code: 'CSS_CLASS_PURGED', file, msg, key: `CSS_CLASS_PURGED|${file}|${msg}` });
    }
  }
  return issues;
}

/** Issues present in `issues` but not in `baseline` (by key). */
export function newIssues(issues, baseline) {
  const keys = new Set(baseline.map((i) => i.key));
  return issues.filter((i) => !keys.has(i.key));
}
