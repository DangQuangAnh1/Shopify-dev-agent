#!/usr/bin/env node
// Apply rename/remap rules to merchant data (JSON templates, section groups, settings_data)
// in the store worktree. Idempotent: safe to re-run after refreshing data from live.
//
// Rule files (all applied, in this order):
//   themes/<theme>/migrations/<a>_to_<b>.json   with from <= a < b <= to   (shared by every store)
//   stores/<handle>/updates/<to>/data-migrations.json                       (store specific)
//   --map <file>[,<file>...]
//
// Rule file format (every list optional):
// {
//   "sectionTypes":   [{ "from": "old-section", "to": "new-section" }],
//   "blockTypes":     [{ "sectionType": "main-product" | "*", "from": "old", "to": "new" }],
//   "sectionSettings":[{ "sectionType": "main-product" | "*", "from": "show_vendor", "to": "show_brand", "values": { "true": "show" } }],
//   "blockSettings":  [{ "blockType": "text" | "*", "from": "a", "to": "b" }],
//   "globalSettings": [{ "from": "color_primary", "to": "color_accent" }]
// }
// "to": null removes the setting; "to": ["a", "b"] copies it to several settings. "values" maps String(oldValue) -> newValue.
// "transform": "richtext" (setting type text -> richtext; "to" may equal "from") wraps a plain value in <p>…</p>;
// values that are already valid richtext are left alone.
//
// Usage: node scripts/update/migrate-data.mjs --store acme [--map file] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, need, die } from './lib/args.mjs';
import { storeContext, updateDir, readJson, ROOT, rel } from './lib/config.mjs';
import { currentBranch, compareVersions } from './lib/git.mjs';
import { listThemeFiles, isDataFile } from './lib/theme-files.mjs';
import { parseJsonc, stringifyJsonc, detectIndent, usesEscapedSlashes } from './lib/jsonc.mjs';
import { richtextTopLevelProblem } from './lib/validate.mjs';

const args = parseArgs();
need(args, 'store');
const { store, tc, wt, src } = storeContext(args.store);
const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
if (!m && !args.map) die('worktree is not on an update branch; pass --map explicitly to run anyway');
const to = m?.[1];
const from = store.version;

const files = [];
const shared = path.join(ROOT, 'themes', tc.name, 'migrations');
if (to && fs.existsSync(shared)) {
  for (const f of fs.readdirSync(shared).sort()) {
    const mm = f.match(/^(\d+\.\d+\.\d+)_to_(\d+\.\d+\.\d+)\.json$/);
    if (mm && compareVersions(mm[1], from) >= 0 && compareVersions(mm[2], to) <= 0) files.push(path.join(shared, f));
  }
}
if (to) {
  const local = path.join(updateDir(store.handle, to), 'data-migrations.json');
  if (fs.existsSync(local)) files.push(local);
}
if (args.map) files.push(...String(args.map).split(',').map((f) => path.resolve(f)));
if (!files.length) {
  console.log('No migration rule files found. Nothing to do.');
  process.exit(0);
}

const R = { sectionTypes: [], blockTypes: [], sectionSettings: [], blockSettings: [], globalSettings: [] };
for (const f of files) {
  const r = readJson(f);
  for (const k of Object.keys(R)) R[k].push(...(r[k] || []));
}
console.log(`Rules from: ${files.map(rel).join(', ')}`);

const log = [];
const match = (rule, key, v) => rule[key] === undefined || rule[key] === '*' || rule[key] === v;

function remapSettings(settings, rules, where) {
  if (!settings || typeof settings !== 'object') return false;
  let changed = false;
  for (const r of rules) {
    if (!(r.from in settings)) continue;
    const old = settings[r.from];
    if (r.transform === 'richtext' && (typeof old !== 'string' || old === '' || !richtextTopLevelProblem(old))) {
      if (r.to === r.from) continue; // already valid: idempotent no-op
    }
    delete settings[r.from];
    changed = true;
    if (r.to === null) {
      log.push(`${where}: removed "${r.from}"`);
      continue;
    }
    let val = r.values && String(old) in r.values ? r.values[String(old)] : old;
    if (r.transform === 'richtext' && typeof val === 'string' && val !== '' && richtextTopLevelProblem(val)) val = `<p>${val}</p>`;
    for (const t of [].concat(r.to)) {
      if (t in settings) {
        log.push(`${where}: "${t}" already set; dropped old "${r.from}"=${JSON.stringify(old)}`);
        continue;
      }
      settings[t] = val;
      log.push(`${where}: "${r.from}" → "${t}"${val !== old ? ` (${JSON.stringify(old)} → ${JSON.stringify(val)})` : ''}`);
    }
  }
  return changed;
}

function migrateBlocks(blocks, sectionType, where) {
  let changed = false;
  for (const [id, b] of Object.entries(blocks || {})) {
    if (!b || typeof b !== 'object') continue;
    for (const r of R.blockTypes) {
      if (b.type === r.from && match(r, 'sectionType', sectionType)) {
        b.type = r.to;
        changed = true;
        log.push(`${where}.blocks.${id}: type "${r.from}" → "${r.to}"`);
      }
    }
    const rules = R.blockSettings.filter((r) => match(r, 'blockType', b.type) && match(r, 'sectionType', sectionType));
    changed = remapSettings(b.settings, rules, `${where}.blocks.${id}`) || changed;
    changed = migrateBlocks(b.blocks, sectionType, `${where}.blocks.${id}`) || changed;
  }
  return changed;
}

let written = 0;
for (const r of listThemeFiles(src).filter(isDataFile)) {
  const abs = path.join(src, r);
  const text = fs.readFileSync(abs, 'utf8');
  let parsed;
  try {
    parsed = parseJsonc(text);
  } catch (e) {
    console.warn(`skip ${r}: ${e.message}`);
    continue;
  }
  const { data, header } = parsed;
  let changed = false;

  if (r === 'config/settings_data.json') {
    const targets = [];
    if (data.current && typeof data.current === 'object') targets.push(['current', data.current]);
    for (const [name, p] of Object.entries(data.presets || {})) if (p && typeof p === 'object') targets.push([`presets.${name}`, p]);
    for (const [where, obj] of targets) changed = remapSettings(obj, R.globalSettings, `${r} ${where}`) || changed;
  } else if (data.sections && typeof data.sections === 'object') {
    for (const [sid, sec] of Object.entries(data.sections)) {
      if (!sec || typeof sec !== 'object') continue;
      const where = `${r} sections.${sid}`;
      for (const rule of R.sectionTypes) {
        if (sec.type === rule.from) {
          sec.type = rule.to;
          changed = true;
          log.push(`${where}: type "${rule.from}" → "${rule.to}"`);
        }
      }
      changed = remapSettings(sec.settings, R.sectionSettings.filter((x) => match(x, 'sectionType', sec.type)), where) || changed;
      changed = migrateBlocks(sec.blocks, sec.type, where) || changed;
    }
  }

  if (changed) {
    written++;
    const out = stringifyJsonc(data, header, detectIndent(text), usesEscapedSlashes(text));
    if (!args['dry-run']) fs.writeFileSync(abs, out.replace(/\n/g, text.includes('\r\n') ? '\r\n' : '\n'));
  }
}
log.forEach((l) => console.log(`  ${l}`));
console.log(`${args['dry-run'] ? '[dry-run] ' : ''}${log.length} change(s) in ${written} file(s).`);
