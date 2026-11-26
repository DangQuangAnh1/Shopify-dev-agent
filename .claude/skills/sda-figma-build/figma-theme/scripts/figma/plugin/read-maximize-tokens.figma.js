// Figma Plugin API snippet — NOT a Node script. Paste its whole text as the `code` of ONE
// `use_figma` call (Figma MCP; load the figma-use skill first, as that tool requires), after
// replacing the PAGE_IDS line with the page frames to read. Every id must sit on the SAME Figma
// page (one use_figma call may switch pages only once) — page frames on another Figma page = a
// second call with those ids. Read-only: it never mutates the file.
//
// Why the Plugin API and not the REST nodes API: Maximize's Figma files keep the whole color
// system in VARIABLE COLLECTIONS ("1 · Store colors (preset)", "2 · Appearance", "3 · Color tone").
// Reading a variable's value per mode, or even a mode's NAME, over REST needs the Enterprise-only
// variables endpoint (403 with a normal token). The Plugin API reads both directly, so nothing has
// to be scraped off a swatch board.
//
// Returns one JSON object (save it to a file, then run scripts/figma/resolve-color-tones.js on it):
//   collections   every local collection: name, modes, default mode ("drop - …" = deprecated, skipped)
//   presetModeUsed  the "Store colors (preset)" mode each page frame actually renders with
//   presetValues  { <preset mode name>: { "store/heading/light": "#…", "tone/bold/text/dark": "#…", … } }
//                 every variable of the preset collection, resolved for each mode a page uses
//   boards        top-level frames on this Figma page that look like color boards, with every preset
//                 mode used anywhere inside them (a board showing a different preset than the pages
//                 = the designer is presenting another palette — flag it, never pick it silently)
//   pages[]       per page frame: resolved typography/width/tone modes + font variables, and every
//                 visible top-level section with its effective color tone, section width mode,
//                 typography modes that differ from the page, and nested nodes whose tone differs
//                 from their surroundings (cards/blocks → block-level tone fields)
const PAGE_IDS = ['74606:70281'];

// A child covering >= 90% of the section's HEIGHT and >= 60% of its WIDTH is the section's wrapper
// (width is looser on purpose: a "Page width" section's container is 1400 of a 1920 frame = 73%).
const COVER_H = 0.9;
const COVER_W = 0.6;
const MAX_NESTED = 80;

const hex = (c) => {
  const b = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  const a = c.a == null ? 1 : c.a;
  return `#${b(c.r)}${b(c.g)}${b(c.b)}${a < 1 ? b(a) : ''}`;
};
const fmt = (v) => (v && typeof v === 'object' && 'r' in v ? hex(v) : v);

const all = await figma.variables.getLocalVariableCollectionsAsync();
const live = all.filter((c) => !/^drop\b/i.test(c.name.trim()));
const modeName = {};
const modeCol = {};
for (const c of all) for (const m of c.modes) (modeName[m.modeId] = m.name), (modeCol[m.modeId] = c.id);
const findCol = (re) => live.find((c) => re.test(c.name)) || null;
const COL = {
  preset: findCol(/store colou?rs/i),
  appearance: findCol(/appearance/i),
  tone: findCol(/colou?r tone/i),
  heading: findCol(/^heading level$/i),
  body: findCol(/^body level$/i),
  menu: findCol(/^menu size$/i),
  button: findCol(/^button size$/i),
  width: findCol(/^section width$/i),
  font: findCol(/^font$/i),
};

// Effective mode of a collection on a node. resolvedVariableModes covers inheritance; a node built
// from a LIBRARY component can carry the library's copy of a collection under another id, so fall
// back to matching by mode NAME against the local collection's modes (only for collection ids that
// aren't another LOCAL collection — "drop - Light/Dark Mode" also has a mode called "Light").
// Nothing set anywhere up the tree = the collection's default mode.
const foreignIds = (obj, col) =>
  Object.entries(obj || {}).filter(([cid, id]) => cid !== col.id && (!modeCol[id] || modeCol[id] === col.id)).map(([, id]) => id);
const modeOf = (node, col) => {
  if (!col) return null;
  const r = node.resolvedVariableModes || {};
  if (r[col.id]) return modeName[r[col.id]] || r[col.id];
  const names = new Set(col.modes.map((m) => m.name));
  for (const id of foreignIds(r, col)) if (names.has(modeName[id])) return modeName[id];
  return modeName[col.defaultModeId];
};
const explicitOn = (node, col) => {
  if (!col) return false;
  const e = node.explicitVariableModes || {};
  if (e[col.id]) return true;
  const names = new Set(col.modes.map((m) => m.name));
  return foreignIds(e, col).some((id) => names.has(modeName[id]));
};
const typoModes = (node) => ({
  heading: modeOf(node, COL.heading),
  body: modeOf(node, COL.body),
  menu: modeOf(node, COL.menu),
  button: modeOf(node, COL.button),
});
const resolveCollection = async (col, consumer) => {
  const out = {};
  if (!col) return out;
  for (const vid of col.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(vid);
    try {
      out[v.name] = fmt(v.resolveForConsumer(consumer).value);
    } catch (e) {
      out[v.name] = `ERROR: ${e.message}`;
    }
  }
  return out;
};
const visibleKids = (n) => ('children' in n ? n.children.filter((c) => c.visible) : []);

const first = await figma.getNodeByIdAsync(PAGE_IDS[0]);
if (!first) throw new Error(`Node ${PAGE_IDS[0]} not found`);
let figmaPage = first;
while (figmaPage.type !== 'PAGE') figmaPage = figmaPage.parent;
await figma.setCurrentPageAsync(figmaPage);

const presetValues = {};
const pages = [];
for (const pid of PAGE_IDS) {
  const page = await figma.getNodeByIdAsync(pid);
  if (!page) {
    pages.push({ id: pid, error: 'not found' });
    continue;
  }
  let pagePage = page;
  while (pagePage.type !== 'PAGE') pagePage = pagePage.parent;
  if (pagePage.id !== figmaPage.id) {
    pages.push({ id: pid, name: page.name, error: `on Figma page "${pagePage.name}" — read it in a separate call` });
    continue;
  }
  const preset = modeOf(page, COL.preset);
  if (preset && !presetValues[preset]) presetValues[preset] = await resolveCollection(COL.preset, page);
  const pageTypo = typoModes(page);
  const sections = [];
  for (const s of visibleKids(page)) {
    // Wrapper chain: section -> the child covering it -> ... ; the tone set on the deepest wrapper
    // is the section's own tone (Maximize files set it on the "container" frame, not the section).
    let wrapper = s;
    const chain = [s.id];
    for (let i = 0; i < 4; i++) {
      const cover = visibleKids(wrapper)
        .filter((c) => c.width >= s.width * COVER_W && c.height >= s.height * COVER_H)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!cover) break;
      wrapper = cover;
      chain.push(cover.id);
    }
    const tone = modeOf(wrapper, COL.tone);
    let toneSetOn = null;
    for (const id of [...chain].reverse()) {
      const n = await figma.getNodeByIdAsync(id);
      if (explicitOn(n, COL.tone)) {
        toneSetOn = n.id === s.id ? 'section' : `"${n.name}" (${n.id})`;
        break;
      }
    }
    // Nested nodes whose tone differs from their parent's — grouped by name.
    const groups = new Map();
    const chainSet = new Set(chain);
    const walk = (n, parentTone, path) => {
      for (const c of visibleKids(n)) {
        const t = modeOf(c, COL.tone);
        if (!chainSet.has(c.id) && t && t !== parentTone && explicitOn(c, COL.tone)) {
          const key = `${path}|${c.name}|${t}`;
          const g = groups.get(key) || { path: path ? `${path} / ${c.name}` : c.name, tone: t, count: 0, ids: [], size: `${Math.round(c.width)}x${Math.round(c.height)}` };
          g.count++;
          if (g.ids.length < 3) g.ids.push(c.id);
          groups.set(key, g);
        }
        if (groups.size < MAX_NESTED) walk(c, t || parentTone, chainSet.has(c.id) ? '' : path ? `${path} / ${c.name}` : c.name);
      }
    };
    walk(s, modeOf(s, COL.tone), '');
    const entry = {
      id: s.id,
      name: s.name,
      type: s.type,
      size: `${Math.round(s.width)}x${Math.round(s.height)}`,
      tone,
      toneSetOn: toneSetOn || 'inherited (page/file default)',
      sectionWidth: modeOf(s, COL.width),
    };
    const t = typoModes(s);
    const typoDiff = Object.fromEntries(Object.entries(t).filter(([k, v]) => v && v !== pageTypo[k]));
    if (Object.keys(typoDiff).length) entry.typographyDiffersFromPage = typoDiff;
    if (modeOf(s, COL.preset) !== preset) entry.presetDiffersFromPage = modeOf(s, COL.preset);
    if (groups.size) entry.nested = [...groups.values()];
    sections.push(entry);
  }
  pages.push({
    id: page.id,
    name: page.name,
    size: `${Math.round(page.width)}x${Math.round(page.height)}`,
    presetMode: preset,
    appearance: modeOf(page, COL.appearance),
    typography: pageTypo,
    fonts: await resolveCollection(COL.font, page),
    typeSizes: { ...(await resolveCollection(COL.menu, page)), ...(await resolveCollection(COL.button, page)) },
    sections,
  });
}

// Color boards = top-level frames whose name says so; report every preset mode shown anywhere in
// the board (the board frame itself usually sets nothing — its cards do).
const boards = [];
for (const n of figmaPage.children.filter((x) => /colou?r (tones?|schemes?)|store colou?rs/i.test(x.name))) {
  const modes = new Set([modeOf(n, COL.preset)]);
  if ('findAll' in n) for (const d of n.findAll((x) => explicitOn(x, COL.preset))) modes.add(modeOf(d, COL.preset));
  boards.push({ id: n.id, name: n.name, hidden: !n.visible, presetModes: [...modes].filter(Boolean) });
}

const out = {
  file: figma.root.name,
  figmaPage: figmaPage.name,
  collections: all.map((c) => ({
    name: c.name,
    deprecated: !live.includes(c),
    modes: c.modes.map((m) => m.name),
    defaultMode: modeName[c.defaultModeId],
    vars: c.variableIds.length,
  })),
  roles: Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, c ? c.name : null])),
  presetModeUsed: [...new Set(pages.map((p) => p.presetMode).filter(Boolean))],
  presetValues,
  boards,
  pages,
};
const json = JSON.stringify(out);
if (json.length > 90000) throw new Error(`Output ${json.length} bytes — pass fewer PAGE_IDS per call`);
return out;
