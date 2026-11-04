import fs from 'node:fs';
import path from 'node:path';
import { parseJsonc } from './jsonc.mjs';

export const THEME_DIRS = ['assets', 'blocks', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];

/** Relative posix paths of all files inside the standard Shopify theme folders. */
export function listThemeFiles(root) {
  const out = [];
  const walk = (abs, relDir) => {
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const r = relDir ? `${relDir}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(abs, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  };
  for (const d of THEME_DIRS) {
    const abs = path.join(root, d);
    if (fs.existsSync(abs)) walk(abs, d);
  }
  return out.sort();
}

/**
 * Files that hold merchant data written by the theme editor (not code).
 * On update these keep the store's version.
 */
export function isDataFile(rel) {
  return (
    rel === 'config/settings_data.json' ||
    (rel.startsWith('templates/') && rel.endsWith('.json')) ||
    /^sections\/[^/]+\.json$/.test(rel)
  );
}

export function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

export function readThemeInfo(themeRoot) {
  const f = path.join(themeRoot, 'config', 'settings_schema.json');
  if (!fs.existsSync(f)) return null;
  try {
    // Lenient: Shopify accepts trailing commas / comments in settings_schema.json.
    const arr = parseJsonc(fs.readFileSync(f, 'utf8')).data;
    const info = Array.isArray(arr) ? arr.find((x) => x && x.name === 'theme_info') : null;
    if (!info) return null;
    return { name: info.theme_name, version: info.theme_version, author: info.theme_author };
  } catch {
    return null;
  }
}

export const stripBom = (s) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

/** Line-ending / trailing-whitespace insensitive form for comparisons. */
export const normText = (s) =>
  stripBom(s).replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
