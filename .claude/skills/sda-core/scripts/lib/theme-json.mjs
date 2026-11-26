// Content JSON of a theme (templates, section groups, settings_data) and whether it can be used with another theme's code.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const parseJson = (t) => JSON.parse(t.replace(/^\uFEFF/, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));

// Content JSON files of a theme folder (relative paths, forward slashes).
export function contentFiles(dir) {
  const out = [];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.json')) out.push(relative(dir, p).split('\\').join('/'));
    }
  };
  if (existsSync(join(dir, 'config/settings_data.json'))) out.push('config/settings_data.json');
  walk(join(dir, 'templates'));
  for (const f of existsSync(join(dir, 'sections')) ? readdirSync(join(dir, 'sections')) : []) {
    if (f.endsWith('.json')) out.push(`sections/${f}`);
  }
  return out;
}

function collect(node, sections, blocks) {
  if (Array.isArray(node)) { node.forEach((n) => collect(n, sections, blocks)); return; }
  if (!node || typeof node !== 'object') return;
  if (node.sections && typeof node.sections === 'object') {
    for (const s of Object.values(node.sections)) {
      if (s?.type && !String(s.type).startsWith('shopify://')) sections.add(s.type);
      for (const b of Object.values(s?.blocks || {})) blockTypes(b, blocks);
    }
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v, sections, blocks);
}
function blockTypes(b, blocks) {
  if (!b?.type) return;
  if (!String(b.type).startsWith('shopify://') && !b.type.startsWith('@')) blocks.add(b.type);
  for (const c of Object.values(b.blocks || {})) blockTypes(c, blocks);
}

// Can content JSON `text` (taken from theme `srcDir`) be used with the code in `codeDir`?
// → { ok: true } or { ok: false, why }. settings_data is always usable (unknown keys are ignored by Shopify).
export function usableWith(file, text, codeDir, srcDir) {
  if (file === 'config/settings_data.json') return { ok: true };
  let j; try { j = parseJson(text); } catch (e) { return { ok: false, why: `invalid JSON: ${e.message}` }; }
  const sections = new Set(); const blocks = new Set();
  collect(j, sections, blocks);
  const missS = [...sections].filter((t) => !existsSync(join(codeDir, 'sections', `${t}.liquid`)));
  // Theme blocks live in blocks/<type>.liquid; section-local block types are defined in the section schema.
  const missB = [...blocks].filter((t) => existsSync(join(srcDir, 'blocks', `${t}.liquid`)) && !existsSync(join(codeDir, 'blocks', `${t}.liquid`)));
  if (missS.length || missB.length) {
    return { ok: false, why: `code lacks ${[...missS.map((t) => 'sections/' + t), ...missB.map((t) => 'blocks/' + t)].join(', ')}` };
  }
  return { ok: true };
}
