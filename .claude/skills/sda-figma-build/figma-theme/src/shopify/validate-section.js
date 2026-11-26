// Sanitizes a section object against its own section file's real {% schema %} — instead of
// rejecting an out-of-range/invalid value and making the caller spend another API turn fixing it,
// this snaps it to the nearest valid value in code (clamp to min/max, round to the nearest valid
// step, fall back an invalid "select" value to the field's own default) and returns the corrected
// section alongside a plain-language note of what changed. An unknown/invented field id is dropped
// (there's no sensible value to snap it to) rather than blocking the write. Shopify enforces these
// same range/step/option rules on push — this just fixes the mismatch immediately instead of
// letting a bad value reach the file at all.
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('./cli');
const { resolveFontHandle } = require('./fonts');

// Setting types whose real Shopify value is an array of GIDs — only "product_list" and
// "collection_list" actually exist in this theme's schemas (verified by scanning every
// sections/*.liquid file's own "type" values); "link_list" LOOKS array-ish by name but is a
// single selected menu's handle (a string), not a list, so it's deliberately excluded here.
const ARRAY_TYPES = new Set(['product_list', 'collection_list']);
const BOOL_TYPES = new Set(['checkbox']);
// Every other value-holding type in this theme's schemas (text/richtext/html/url/color/
// font_picker/image_picker/video/product/collection/blog/page/article/metaobject/link_list/
// select/radio/textarea/inline_richtext/...) stores a plain string (or null when unset) —
// "select"/"radio" get their own option-membership check below, "range"/"number" get their own
// numeric handling (see snapValue), everything else just needs to not be an array/object/boolean
// that slipped in by mistake.

// Per-process cache: nested theme-block validation resolves the same blocks/*.liquid schemas many
// times per write, and schema files never change during a run (only templates/*.json do).
const schemaCache = new Map();

function extractSchema(store, themeId, sectionType, dir = 'sections') {
  const filePath = path.join(getThemeDir(store, themeId), dir, `${sectionType}.liquid`);
  if (!schemaCache.has(filePath)) schemaCache.set(filePath, readSchemaFile(filePath));
  return schemaCache.get(filePath);
}

// Tag spacing/whitespace-control varies by theme — confirmed real: Maximize ships
// `{% schema  %}` (two spaces) in some files, which an exact '{% schema %}' match missed, making
// whole real sections/blocks look nonexistent.
const SCHEMA_TAG = /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/;

// Shopify accepts `//` and `/* */` comments inside {% schema %} JSON (confirmed real: Maximize's
// header.liquid has `// banner` lines), strict JSON.parse doesn't. String-aware, so a value like
// "http://schema.org" survives untouched.
function stripJsonComments(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === '\\') out += text[++i] ?? '';
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2);
      if (i === -1) break;
      i++;
    } else {
      out += ch;
    }
  }
  return out;
}

function readSchemaFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const match = fs.readFileSync(filePath, 'utf8').match(SCHEMA_TAG);
  if (!match) return null;
  const jsonText = match[1];
  try {
    return JSON.parse(jsonText);
  } catch {
    // Some section files ship a trailing comma before a closing "}"/"]" or `//` comments (invalid
    // strict JSON, but Shopify accepts both) — retry once with those stripped rather than
    // silently falling back to "unvalidated write" for the whole file.
    try {
      return JSON.parse(stripJsonComments(jsonText).replace(/,(\s*[}\]])/g, '$1'));
    } catch {
      return null;
    }
  }
}

// A section/block schema's own "blocks" array can declare "@theme" instead of listing real
// types — Shopify's own "theme blocks" feature, meaning "any block file from this theme's
// blocks/ directory is allowed here". The block's real "type" at write time is just that file's
// name (e.g. blocks/item-group.liquid -> type "item-group"), not the literal string "@theme" —
// so a template correctly using one of those real names must have its fields resolved from the
// referenced block file's own {% schema %}, or sanitizeSection would wrongly drop it as unknown.
function collectThemeBlockFields(store, themeId) {
  const blocksDir = path.join(getThemeDir(store, themeId), 'blocks');
  const fields = {};
  if (!fs.existsSync(blocksDir)) return fields;
  for (const file of fs.readdirSync(blocksDir)) {
    if (!file.endsWith('.liquid')) continue;
    const type = file.slice(0, -'.liquid'.length);
    const schema = extractSchema(store, themeId, type, 'blocks');
    if (!schema) continue;
    fields[type] = {};
    for (const s of schema.settings || []) if (s.id) fields[type][s.id] = s;
  }
  return fields;
}

function fieldsOf(schema) {
  const fields = {};
  for (const s of schema?.settings || []) if (s.id) fields[s.id] = s;
  return fields;
}

// The child block types a section (or a theme block) schema allows, as
// { [type]: { fields, schema } } — `schema` is the referenced blocks/<type>.liquid schema when the
// child is a theme block (so ITS own nested `blocks` can be resolved one level further down), or
// null for an old-style inline block definition (which can never have nested blocks of its own).
// A listed type with no inline `name`/`settings` whose blocks/<type>.liquid file exists is a
// reference to that theme block, not an empty inline block — confirmed real case: Maximize's
// section-items-list lists `{ "type": "_items-list" }` this way, and treating it as inline silently
// dropped every one of that block's settings.
function childBlockDefs(parentSchema, store, themeId) {
  const defs = {};
  for (const b of parentSchema?.blocks || []) {
    if (b.type === '@theme') {
      for (const [type, fields] of Object.entries(collectThemeBlockFields(store, themeId))) {
        defs[type] = { fields, schema: extractSchema(store, themeId, type, 'blocks') };
      }
      continue;
    }
    if (b.type === '@app') {
      defs['@app'] = APP_BLOCK; // installed-app blocks have no local schema to resolve
      continue;
    }
    const isReference = !b.name && !b.settings;
    const themeBlock = isReference ? extractSchema(store, themeId, b.type, 'blocks') : null;
    if (themeBlock) defs[b.type] = { fields: fieldsOf(themeBlock), schema: themeBlock };
    else if (isReference && themeBlockFileExists(store, themeId, b.type)) defs[b.type] = UNREADABLE_BLOCK;
    else defs[b.type] = { fields: fieldsOf(b), schema: null };
  }
  return defs;
}

// A theme block whose file exists but whose schema couldn't be parsed: its settings can't be
// checked, but that's no reason to drop them — pass through unvalidated (fields === null).
const UNREADABLE_BLOCK = { fields: null, schema: null };
// An installed app's block ("type": "shopify://apps/<app>/blocks/<block>/<uuid>") in a parent that
// allows "@app" — no local schema exists, so it's kept exactly as-is. It used to be dropped as an
// unknown type, silently deleting e.g. a Judge.me badge from main-product on any merge re-write.
const APP_BLOCK = { fields: null, schema: null, app: true };
function themeBlockFileExists(store, themeId, type) {
  return fs.existsSync(path.join(getThemeDir(store, themeId), 'blocks', `${type}.liquid`));
}

// A `"static": true` block is rendered by the parent's own Liquid (`{% content_for 'block', id:
// '<key>', type: '<type>' %}`) rather than chosen by the merchant, so it never has to appear in the
// parent's `blocks` list — it's valid whenever its blocks/<type>.liquid file exists.
function resolveBlockDef(block, allowedDefs, store, themeId) {
  if (allowedDefs[block.type]) return allowedDefs[block.type];
  if (allowedDefs['@app'] && String(block.type).startsWith('shopify://apps/')) return APP_BLOCK;
  if (block.static) {
    const schema = extractSchema(store, themeId, block.type, 'blocks');
    if (schema) return { fields: fieldsOf(schema), schema };
    if (themeBlockFileExists(store, themeId, block.type)) return UNREADABLE_BLOCK;
  }
  return null;
}

function collectFieldDefs(schema, store, themeId) {
  const sectionFields = fieldsOf(schema);
  const blockFields = {};
  for (const [type, def] of Object.entries(childBlockDefs(schema, store, themeId))) blockFields[type] = def.fields;
  return { sectionFields, blockFields };
}

// Visits every block at every nesting depth (theme blocks can hold their own `blocks`), resolving
// each against whatever its own parent allows. `visit(block, def, where)` gets def === null for a
// block type its parent doesn't allow.
function walkBlocks(blocks, parentSchema, store, themeId, wherePrefix, visit) {
  const allowedDefs = childBlockDefs(parentSchema, store, themeId);
  for (const [blockKey, block] of Object.entries(blocks || {})) {
    const where = `${wherePrefix}.${blockKey}`;
    const def = resolveBlockDef(block, allowedDefs, store, themeId);
    visit(block, def, where);
    if (def && block.blocks) walkBlocks(block.blocks, def.schema, store, themeId, `${where}.blocks`, visit);
  }
}

// Returns { value, note, drop? } — note is null when the value needed no correction; drop: true means
// omit the key entirely instead of writing it.
function snapValue(def, value, where) {
  // Shopify strips a blank `video` picker on push, so the pulled-back file never matches local and
  // push-theme's verify step fails (FC-250). Blank is the same as unset — just don't write the key.
  if (def.type === 'video' && (value === '' || value === null)) return { value, note: null, drop: true };
  // An unknown font handle makes Shopify reject the whole file on push — fix the spelling/weight,
  // or fall back to the schema default rather than write a value Shopify will refuse.
  if (def.type === 'font_picker' && typeof value === 'string' && value) {
    const r = resolveFontHandle(value);
    if (r.status === 'corrected') return { value: r.handle, note: `${where}: font_picker ${r.note}` };
    if (r.status === 'invalid') {
      return { value: def.default || '', note: `${where}: font_picker ${r.note} — reset to schema default ${JSON.stringify(def.default || '')}` };
    }
    if (r.status === 'deprecated') return { value, note: `${where}: font_picker ${r.note}` };
  }
  if (def.type === 'range') {
    const { min, max, step } = def;
    let v = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(v)) {
      const fallback = def.default != null ? def.default : min;
      return { value: fallback, note: `${where}: "${value}" isn't a number — reset to ${fallback}` };
    }
    const original = v;
    v = Math.min(max, Math.max(min, v)); // clamp into [min, max]
    const steps = Math.round((v - min) / step);
    v = min + steps * step;
    // Floating point creep guard (e.g. 0.1 + 0.2 issues) — round to the same precision as step.
    const decimals = (String(step).split('.')[1] || '').length;
    v = Number(v.toFixed(decimals));
    if (v !== original) {
      return { value: v, note: `${where}: ${original} is not a valid step (min=${min}, step=${step}) — snapped to ${v}` };
    }
    return { value: v, note: null };
  }

  // "number" is a real, distinct Shopify schema type (unconstrained numeric input — no
  // min/max/step, unlike "range") — it must be handled separately from "range" and BEFORE the
  // generic string catch-all below, or a genuine number gets wrongly treated as "a number that
  // slipped into a string-only field" and reset to "" (which Shopify's own push then rejects
  // with "must be a valid number").
  if (def.type === 'number') {
    const v = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(v)) {
      const fallback = typeof def.default === 'number' ? def.default : 0;
      return { value: fallback, note: `${where}: "${value}" isn't a number — reset to ${fallback}` };
    }
    if (typeof value !== 'number') {
      return { value: v, note: `${where}: type "number" got a non-number (${JSON.stringify(value)}) — converted to ${v}` };
    }
    return { value: v, note: null };
  }

  if (def.type === 'richtext' && typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return { value, note: null };
    // A bare dynamic source ("{{ closest.product.description }}") is a binding, not text: Shopify
    // resolves it to the real (already block-tagged) richtext. Wrapping it in <p> breaks the binding
    // — the theme's own presets store it unwrapped (sections/product-showcase.liquid).
    if (/^\{\{[^{}]+\}\}$/.test(trimmed)) return { value, note: null };
    // Shopify requires every top-level node in a "richtext" field to be a block tag
    // (<p>, <ul>, <ol>, or <h1>-<h6>) — bare text or inline-only markup (<strong>...</strong>,
    // plain "Some text") is rejected at push time with "All top level nodes must be...".
    // NOTE: this does NOT apply to schema type "html" — that field type is a free-form HTML/SVG
    // sink (e.g. custom icon markup) with no such AST restriction; wrapping an SVG in <p> would
    // itself become the bug. Only "richtext" enforces the paragraph/list/heading-root rule.
    // Auto-wrap instead of rejecting, per the same auto-snap policy as range/select.
    const startsWithBlockTag = /^<(p|ul|ol|h1|h2|h3|h4|h5|h6)[\s>]/i.test(trimmed);
    if (!startsWithBlockTag) {
      const wrapped = `<p>${trimmed}</p>`;
      return { value: wrapped, note: `${where}: richtext content had no top-level <p>/<ul>/<ol>/<h1-6> wrapper — wrapped in <p>...</p>` };
    }
    return { value, note: null };
  }

  if (def.type === 'select' && def.options) {
    const allowed = def.options.map((o) => o.value);
    if (allowed.includes(value)) return { value, note: null };
    const fallback = def.default != null && allowed.includes(def.default) ? def.default : allowed[0];
    return { value: fallback, note: `${where}: "${value}" is not a valid option [${allowed.join(', ')}] — fell back to "${fallback}"` };
  }

  if (ARRAY_TYPES.has(def.type)) {
    if (Array.isArray(value)) return { value, note: null };
    // No real product/collection GIDs can be guessed from a stray string/number here — the only
    // sensible auto-fix is "no references set yet", same as the field's own natural empty state.
    return { value: [], note: `${where}: type "${def.type}" requires an array, got ${JSON.stringify(value)} — reset to []` };
  }

  if (BOOL_TYPES.has(def.type)) {
    if (typeof value === 'boolean') return { value, note: null };
    if (value === 'true' || value === 'false') {
      const fixed = value === 'true';
      return { value: fixed, note: `${where}: type "checkbox" got the string "${value}" — converted to ${fixed}` };
    }
    const fallback = typeof def.default === 'boolean' ? def.default : false;
    return { value: fallback, note: `${where}: type "checkbox" requires a boolean, got ${JSON.stringify(value)} — reset to ${fallback}` };
  }

  // Every remaining value-holding type (text/richtext already handled above/html/url/color/
  // font_picker/image_picker/video/product/collection/blog/page/link_list/textarea/...) stores a
  // plain string or null — catch an array/object/boolean/number that slipped in by mistake instead
  // of letting it reach Shopify's own push-time validation as the first place it gets caught.
  if (value !== null && typeof value !== 'string' && typeof value !== 'undefined') {
    return { value: '', note: `${where}: type "${def.type}" requires a string (or null), got ${JSON.stringify(value)} — reset to ""` };
  }

  return { value, note: null };
}

// Returns { section: <corrected section object>, notes: [<what was auto-corrected or dropped>] }
function sanitizeSection(store, themeId, sectionObject) {
  const schema = extractSchema(store, themeId, sectionObject.type);
  const notes = [];

  if (!schema) {
    notes.push(`No sections/${sectionObject.type}.liquid schema found — wrote as-is, unvalidated.`);
    return { section: sectionObject, notes };
  }

  const sectionFields = fieldsOf(schema);
  const section = { ...sectionObject, settings: {} };

  for (const [id, value] of Object.entries(sectionObject.settings || {})) {
    const def = sectionFields[id];
    if (!def) {
      notes.push(`settings.${id}: no matching field in this section's schema — dropped (typo, or invented)`);
      continue;
    }
    const { value: fixed, note, drop } = snapValue(def, value, `settings.${id}`);
    if (!drop) section.settings[id] = fixed;
    if (note) notes.push(note);
  }

  // Recursive: a theme block (blocks/<type>.liquid) can carry its own nested `blocks`/`block_order`,
  // validated against THAT block file's schema — Maximize's builder sections nest 3-4 levels deep.
  // A dropped block's key is also removed from its parent's block_order, so the template never
  // references a block that isn't there.
  const sanitizeBlocks = (blocks, blockOrder, parentSchema, wherePrefix) => {
    const allowedDefs = childBlockDefs(parentSchema, store, themeId);
    const out = {};
    for (const [blockKey, block] of Object.entries(blocks || {})) {
      const where = `${wherePrefix}.${blockKey}`;
      const def = resolveBlockDef(block, allowedDefs, store, themeId);
      if (!def) {
        notes.push(`${where}: "${block.type}" is not a block type its parent's schema allows — dropped`);
        continue;
      }
      if (!def.fields) {
        if (!def.app) notes.push(`${where}: blocks/${block.type}.liquid schema couldn't be parsed — settings written unvalidated`);
        out[blockKey] = block;
        continue;
      }
      const fixedBlock = { ...block, settings: {} };
      for (const [id, value] of Object.entries(block.settings || {})) {
        const fieldDef = def.fields[id];
        if (!fieldDef) {
          notes.push(`${where}.settings.${id}: no matching field in block type "${block.type}"'s schema — dropped`);
          continue;
        }
        const { value: fixed, note, drop } = snapValue(fieldDef, value, `${where}.settings.${id}`);
        if (!drop) fixedBlock.settings[id] = fixed;
        if (note) notes.push(note);
      }
      if (block.blocks) {
        const nested = sanitizeBlocks(block.blocks, block.block_order, def.schema, `${where}.blocks`);
        fixedBlock.blocks = nested.blocks;
        if (block.block_order) fixedBlock.block_order = nested.block_order;
      }
      out[blockKey] = fixedBlock;
    }
    return { blocks: out, block_order: blockOrder ? blockOrder.filter((k) => k in out) : blockOrder };
  };

  const { blocks, block_order: blockOrder } = sanitizeBlocks(sectionObject.blocks, sectionObject.block_order, schema, 'blocks');
  if (Object.keys(blocks).length) section.blocks = blocks;
  else delete section.blocks;
  if (blockOrder) section.block_order = blockOrder;

  return { section, notes };
}

module.exports = { sanitizeSection, extractSchema, collectFieldDefs, walkBlocks, snapValue };
