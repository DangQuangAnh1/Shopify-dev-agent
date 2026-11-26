// Minimal YAML frontmatter reader for knowledge/ lessons (no dependencies).
// Supports: `key: value`, `key: "quoted"`, `key: [a, b]`, block lists (`key:` then `  - item`),
// trailing `# comments` on unquoted values. Nested maps are not needed by the lesson format.
export function splitFrontmatter(text) {
  const t = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const m = t.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  return m ? { raw: m[1], body: m[2] } : null;
}

const unquote = (s) => {
  const v = s.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  return v;
};
const stripComment = (s) => {
  const v = s.trim();
  if (v.startsWith('"') || v.startsWith("'") || v.startsWith('[')) {
    // keep quoted / flow values whole; drop a comment after the closing char
    const close = v.startsWith('[') ? v.lastIndexOf(']') : v.indexOf(v[0], 1);
    return close > 0 ? v.slice(0, close + 1) : v;
  }
  return v.replace(/\s+#.*$/, '');
};
const flowList = (s) => s.slice(1, -1).split(',').map((x) => unquote(x)).filter((x) => x !== '');

export function parseFrontmatter(text) {
  const fm = splitFrontmatter(text);
  if (!fm) return null;
  const data = {};
  let listKey = null;
  let blockKey = null; // `key: |` / `key: >` multi-line text
  for (const line of fm.raw.split('\n')) {
    if (blockKey) {
      if (/^\s+\S/.test(line) || !line.trim()) { data[blockKey] += (data[blockKey] ? '\n' : '') + line.trim(); continue; }
      data[blockKey] = data[blockKey].trim(); blockKey = null;
    }
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && listKey) { data[listKey].push(unquote(stripComment(item[1]))); continue; }
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) { listKey = null; continue; }
    const [, key, rest] = kv;
    const v = stripComment(rest);
    if (/^[|>][-+]?$/.test(v)) { data[key] = ''; blockKey = key; listKey = null; continue; }
    if (v === '') { data[key] = []; listKey = key; continue; }
    listKey = null;
    data[key] = v.startsWith('[') && v.endsWith(']') ? flowList(v) : unquote(v);
  }
  if (blockKey) data[blockKey] = data[blockKey].trim();
  // an empty block list that never got items means "no value"
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v) && v.length === 0 && !fm.raw.match(new RegExp(`^${k}:\\s*\\[\\s*\\]`, 'm'))) data[k] = '';
  return { data, body: fm.body };
}

// Lowercase + strip Vietnamese diacritics so "đơn hàng" matches "don hang".
export const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
