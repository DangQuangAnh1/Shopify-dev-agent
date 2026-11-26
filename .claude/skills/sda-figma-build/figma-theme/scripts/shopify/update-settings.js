#!/usr/bin/env node
// Patches specific keys onto the theme's "current" (light-mode) settings in
// config/settings_data.json — reads/writes the file on disk as normal (has to, to preserve every
// preset and every other untouched key), but only ever prints a compact old->new diff to stdout,
// never the whole file — the caller should never need to hold the full presets blob in context
// just to change a handful of color/font values.
//
// Handles Shopify's "current is just a preset-name string" case automatically: if "current" hasn't
// been promoted to a real object yet (untouched-since-install theme), this clones the referenced
// preset's own settings into a real object first — same promotion Shopify itself does the first
// time a merchant changes anything in the theme editor — then applies the patch on top of that.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/update-settings.js <store> <themeId> <patchJsonFile>
//   patchJsonFile: a JSON object of { "setting_id": newValue, ... } — ONLY the keys you want
//   changed, never the full settings object. Never touch "_dark"-suffixed keys unless the task
//   explicitly asks for a dark-mode change, or the dark values come from real Figma data (Maximize:
//   the Store colors / tone variables always carry a dark half — see its notes §2a).
//   A plain-object value is deep-merged, never swapped in whole — e.g.
//   { "color_schemes": { "scheme-3": { "settings": { "button": "#0c5fcc" } } } } changes exactly
//   that one color and leaves every other scheme/color untouched. A scheme id that doesn't exist
//   yet is created from whatever the patch gives it, so a NEW scheme must carry its full settings.
require('../../lib/env');
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('../../src/shopify/cli');

const [, , store, themeId, patchFile] = process.argv;

if (!store || !themeId || !patchFile) {
  console.error('Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/update-settings.js <store> <themeId> <patchJsonFile>');
  process.exit(1);
}

const filePath = path.join(getThemeDir(store, themeId), 'config/settings_data.json');
const raw = fs.readFileSync(filePath, 'utf8');
const commentMatch = raw.match(/^\/\*[\s\S]*?\*\//);
const header = commentMatch ? commentMatch[0] + '\n' : '';
const jsonText = commentMatch ? raw.slice(commentMatch[0].length) : raw;
const data = JSON.parse(jsonText);

// Promote a bare preset-name string to a real object first, same as Shopify's own theme editor
// does the first time anything is customized — never patch keys onto the string itself.
if (typeof data.current === 'string') {
  const presetName = data.current;
  // Deep clone: a shallow copy would share nested objects (color_schemes) with the preset, so a
  // nested patch below would silently rewrite the preset too.
  data.current = structuredClone(data.presets?.[presetName] || {});
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const patch = JSON.parse(fs.readFileSync(patchFile, 'utf8'));
const diffs = [];
function applyPatch(target, patchObj, prefix) {
  for (const [key, newValue] of Object.entries(patchObj)) {
    const where = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(newValue)) {
      if (!isPlainObject(target[key])) target[key] = {};
      applyPatch(target[key], newValue, where);
      continue;
    }
    const oldValue = target[key];
    if (oldValue === newValue) continue;
    target[key] = newValue;
    diffs.push(`${where}: ${JSON.stringify(oldValue)} -> ${JSON.stringify(newValue)}`);
  }
}
applyPatch(data.current, patch, '');

// Every font_picker value in the final settings must be a real Shopify handle: ONE unknown handle
// makes Shopify reject the whole settings_data.json on push, silently dropping every other change.
// Fixable values (spelling, unavailable weight) are corrected in place; anything else aborts the
// write so the file on disk never holds a value Shopify will refuse.
const { resolveFontHandle } = require('../../src/shopify/fonts');
const schemaPath = path.join(getThemeDir(store, themeId), 'config/settings_schema.json');
const fontIds = JSON.parse(fs.readFileSync(schemaPath, 'utf8'))
  .flatMap((group) => group.settings || [])
  .filter((s) => s.type === 'font_picker')
  .map((s) => s.id);
const fontNotes = [];
const fontErrors = [];
for (const id of fontIds) {
  if (!(id in data.current)) continue;
  const r = resolveFontHandle(data.current[id]);
  if (r.status === 'corrected') {
    data.current[id] = r.handle;
    fontNotes.push(`AUTO-CORRECTED ${id}: ${r.note}`);
    const d = diffs.findIndex((x) => x.startsWith(`${id}:`));
    if (d !== -1) {
      diffs[d] = diffs[d].replace(/-> .*$/, `-> ${JSON.stringify(r.handle)}`);
      const [, before, after] = diffs[d].match(/^[^:]+: (.*) -> (.*)$/);
      if (before === after) diffs.splice(d, 1);
    }
    else diffs.push(`${id}: (fixed existing value) -> ${JSON.stringify(r.handle)}`);
  } else if (r.status === 'deprecated') fontNotes.push(`WARNING ${id}: ${r.note}`);
  else if (r.status === 'invalid') fontErrors.push(`${id}: ${r.note}`);
}
if (fontErrors.length) {
  console.error('NOT WRITTEN — font_picker value(s) Shopify would reject (it would drop the whole file on push):');
  fontErrors.forEach((e) => console.error(' - ' + e));
  process.exit(1);
}

fs.writeFileSync(filePath, header + JSON.stringify(data, null, 2) + '\n', 'utf8');
fontNotes.forEach((n) => console.log(n));

if (diffs.length === 0) {
  console.log('No changes — every requested key already matched its current value.');
} else {
  console.log(`Updated ${diffs.length} key(s):`);
  diffs.forEach((d) => console.log(' - ' + d));
}
