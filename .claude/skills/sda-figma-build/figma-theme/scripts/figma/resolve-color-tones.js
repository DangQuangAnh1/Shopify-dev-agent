#!/usr/bin/env node
// Turns the JSON dump of scripts/figma/plugin/read-maximize-tokens.figma.js (run through the
// Figma MCP's use_figma tool) into what SETUP needs for a Maximize theme:
//   - settingsPatch: Store colors (sc_*), the three color tones (tone_*), price/rating/message
//     colors — light AND dark — plus the typography scale selects, ready for
//     scripts/shopify/update-settings.js
//   - pages: every page section's color_tone / section_width value, and the nested cards/blocks
//     whose tone differs (→ a block-level tone field)
//   - warnings: anything a human must decide (two Store-colors presets, a board showing another
//     preset, unknown modes, ids missing from the theme schema, …). Never guessed.
//
// Maximize's Figma files express the whole color system as variable collections — see
// theme-profiles/maximize/notes.md §2a. Labels → ids come from theme-profiles/maximize/figma-color-map.json.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/figma/resolve-color-tones.js <dump.json> [<dump2.json> ...] [--map <mapFile>] [--schema <settings_schema.json>]
//   --map     defaults to theme-profiles/maximize/figma-color-map.json
//   --schema  the pulled theme's config/settings_schema.json — every id in settingsPatch is checked
//             against it (strongly recommended; ids the theme doesn't have are dropped + reported)
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return null;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const mapFile = opt('--map') || path.join(__dirname, '../../theme-profiles/maximize/figma-color-map.json');
const schemaFile = opt('--schema');
const dumpFiles = args;
if (!dumpFiles.length) {
  console.error('Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/figma/resolve-color-tones.js <dump.json> [...] [--map <mapFile>] [--schema <settings_schema.json>]');
  process.exit(1);
}

const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
const dumps = dumpFiles.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));

// "1 · Store colors" -> "store colors"; "M (100%)" -> "m"; "16px (default)" -> "16px"
const normMode = (s) =>
  String(s || '')
    .replace(/^\s*\d+\s*·\s*/, '')
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const warnings = [];
const notes = [];
const unmapped = [];
const noSetting = [];

// ---- 1. Which Store-colors preset is real ---------------------------------------------------
const presetsUsed = [...new Set(dumps.flatMap((d) => d.presetModeUsed || []))];
const presetCollection = dumps[0].collections?.find((c) => c.name === dumps[0].roles?.preset);
if (!presetsUsed.length) throw new Error('No page resolved a Store colors preset mode — is this a Maximize color-tone file?');
if (presetsUsed.length > 1) {
  warnings.push(`Page frames render with DIFFERENT Store colors presets: ${presetsUsed.join(' / ')}. Ask the user which one is the store's palette; settingsPatch uses "${presetsUsed[0]}" until then.`);
}
const preset = presetsUsed[0];
if (presetCollection && presetCollection.modes.length > 1) {
  notes.push(`The file has ${presetCollection.modes.length} Store colors presets (${presetCollection.modes.join(' / ')}); the pages use "${preset}".`);
}
for (const d of dumps) {
  for (const b of d.boards || []) {
    const other = (b.presetModes || []).filter((m) => m !== preset);
    if (other.length && !b.hidden) {
      warnings.push(`Color board "${b.name}" (${b.id}) presents preset ${other.map((m) => `"${m}"`).join(', ')}, but the pages render "${preset}". The values below come from the pages. Tell the user, and ask if the board's palette is the intended one.`);
    }
  }
}
const values = Object.assign({}, ...dumps.map((d) => d.presetValues?.[preset] || {}));

// ---- 2. Variables -> setting ids --------------------------------------------------------------
const settingsPatch = { store_colors: map.defaults?.store_colors || 'maximize_set_1' };
const isGradientField = (id) => /gradient/.test(id);
const put = (id, value, varName) => {
  if (typeof value !== 'string' || value.startsWith('ERROR')) {
    warnings.push(`${varName}: couldn't resolve a color (${value}) — left out.`);
    return;
  }
  // A gradient field takes a CSS background string; a plain color variable there means "no
  // gradient" — an empty value renders the solid background color.
  if (isGradientField(id)) {
    if (/^#[0-9a-f]{6,8}$/i.test(value)) {
      settingsPatch[id] = '';
      return;
    }
    notes.push(`${varName}: non-color value "${value}" on a gradient field — check it in the Theme Editor.`);
  }
  settingsPatch[id] = value;
};
for (const [varName, value] of Object.entries(values)) {
  const parts = varName.split('/');
  const mode = parts[parts.length - 1];
  if (mode !== 'light' && mode !== 'dark') {
    unmapped.push(varName);
    continue;
  }
  if (parts[0] === 'store' && parts.length === 3) {
    const role = parts[1];
    if (role in (map.globals || {})) {
      const g = map.globals[role];
      if (!g) noSetting.push(varName);
      else put(g[mode], value, varName);
      continue;
    }
    const r = map.roles[role];
    if (!r) unmapped.push(varName);
    else put(`${map.storePrefix}${r}_${mode}`, value, varName);
    continue;
  }
  if (parts[0] === 'tone' && parts.length === 4) {
    const tone = map.tones[parts[1]];
    const r = map.roles[parts[2]];
    if (!tone || !r) {
      unmapped.push(varName);
      continue;
    }
    if ((map.toneRolesWithoutSetting?.[tone] || []).includes(r)) {
      noSetting.push(varName);
      continue;
    }
    put(`tone_${tone}_${r}_${mode}`, value, varName);
    continue;
  }
  unmapped.push(varName);
}

// A tone with no gradient variable in Figma has no gradient: blank the field so a gradient left in
// the theme's demo data can't survive.
for (const tone of Object.values(map.tones || {})) {
  if ((map.toneRolesWithoutSetting?.[tone] || []).includes('background_gradient')) continue;
  for (const mode of ['light', 'dark']) {
    const id = `tone_${tone}_background_gradient_${mode}`;
    if (!(id in settingsPatch)) settingsPatch[id] = '';
  }
}

// ---- 3. Typography scale (variable modes on the page frames) -----------------------------------
const typography = {};
for (const d of dumps) {
  for (const p of d.pages || []) {
    for (const [k, mode] of Object.entries(p.typography || {})) {
      if (!mode) continue;
      (typography[k] = typography[k] || new Set()).add(mode);
    }
  }
}
const typoValue = (k, mode) => {
  const spec = map.typography?.[k];
  if (!spec) return undefined;
  const n = normMode(mode);
  if (spec.modes === 'digits') return (n.match(/\d+/) || [])[0];
  return spec.modes[n];
};
for (const [k, modes] of Object.entries(typography)) {
  const spec = map.typography?.[k];
  if (!spec) continue;
  const list = [...modes];
  if (list.length > 1) warnings.push(`Pages disagree on the ${k} type mode (${list.join(' / ')}). Using "${list[0]}" — confirm.`);
  const v = typoValue(k, list[0]);
  if (v == null) warnings.push(`${k} mode "${list[0]}" has no mapping in figma-color-map.json typography.${k}.`);
  else settingsPatch[spec.setting] = v;
}
const fonts = Object.assign({}, ...dumps.flatMap((d) => (d.pages || []).map((p) => p.fonts || {})));

// ---- 4. Per-section tone / width ---------------------------------------------------------------
const toneValue = (mode) => (mode ? map.toneModes[normMode(mode)] : undefined);
const widthValue = (mode) => (mode ? map.sectionWidth[normMode(mode)] : undefined);
const pages = [];
for (const d of dumps) {
  for (const p of d.pages || []) {
    if (p.error) {
      warnings.push(`Page ${p.name || p.id}: ${p.error}`);
      continue;
    }
    if (p.appearance && normMode(p.appearance) !== 'light') {
      warnings.push(`Page "${p.name}" is drawn in the "${p.appearance}" appearance — the light values still come from the preset, but check which mode the design means.`);
    }
    const sections = (p.sections || []).map((s) => {
      const out = { name: s.name, id: s.id, color_tone: toneValue(s.tone), toneSetOn: s.toneSetOn, section_width: widthValue(s.sectionWidth) };
      if (s.tone && !out.color_tone) warnings.push(`"${s.name}": tone mode "${s.tone}" isn't in figma-color-map.json toneModes.`);
      if (s.sectionWidth && !out.section_width) warnings.push(`"${s.name}": Section width mode "${s.sectionWidth}" isn't mapped.`);
      if (s.presetDiffersFromPage) warnings.push(`"${s.name}" switches to Store colors preset "${s.presetDiffersFromPage}" — the theme has ONE store palette; ask.`);
      if (s.typographyDiffersFromPage) out.typographyDiffersFromPage = s.typographyDiffersFromPage;
      if (s.nested) out.nested = s.nested.map((n) => ({ path: n.path, count: n.count, size: n.size, color_tone: toneValue(n.tone), ids: n.ids }));
      return out;
    });
    pages.push({ page: p.name, id: p.id, size: p.size, sections });
  }
}

// ---- 5. Check every id against the theme's schema ---------------------------------------------
let unknownIds = [];
if (schemaFile) {
  const schema = JSON.parse(fs.readFileSync(schemaFile, 'utf8'));
  const known = new Map();
  for (const g of schema) for (const s of g.settings || []) if (s.id) known.set(s.id, s);
  unknownIds = Object.keys(settingsPatch).filter((id) => !known.has(id));
  for (const id of unknownIds) delete settingsPatch[id];
  for (const [id, v] of Object.entries(settingsPatch)) {
    const s = known.get(id);
    if (s?.options && !s.options.some((o) => o.value === v)) warnings.push(`${id}: "${v}" isn't one of its options (${s.options.map((o) => o.value).join(', ')}).`);
  }
  const settingsColorIds = [...known.values()].filter((s) => /^(sc_|tone_)/.test(s.id) && /^color/.test(s.type)).map((s) => s.id);
  const missing = settingsColorIds.filter((id) => !(id in settingsPatch));
  if (missing.length) notes.push(`Theme color settings with no Figma variable (left at the Store colors set's own value): ${missing.join(', ')}`);
} else {
  notes.push('No --schema given: setting ids were NOT checked against the theme. Re-run with --schema <theme>/config/settings_schema.json.');
}

console.log(
  JSON.stringify(
    {
      preset,
      warnings,
      unknownIds,
      unmapped,
      noSetting,
      notes,
      fonts,
      settingsPatch,
      pages,
    },
    null,
    1
  )
);
