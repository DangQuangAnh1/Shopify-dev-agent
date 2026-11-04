// Shopify JSON files (settings_data, templates, section groups) may start with an
// auto-generated /* ... */ header comment. Parse leniently and keep that header.

export function stripComments(text) {
  let out = '';
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inStr) {
      out += c;
      if (c === '\\') out += text[++i] ?? '';
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === '/' && n === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 1;
    } else if (c === '/' && n === '/') {
      const end = text.indexOf('\n', i);
      i = end === -1 ? text.length : end - 1;
    } else out += c;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

export function parseJsonc(text) {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const m = t.match(/^\s*\/\*[\s\S]*?\*\/\s*/);
  const header = m ? m[0].trimEnd() : '';
  return { data: JSON.parse(stripComments(t)), header };
}

/** escapeSlashes: Shopify-written JSON escapes "/" as "\/"; keep that style to avoid noisy diffs. */
export function stringifyJsonc(data, header = '', indent = 2, escapeSlashes = false) {
  let body = JSON.stringify(data, null, indent);
  if (escapeSlashes) body = body.replace(/\//g, '\\/');
  return (header ? header + '\n' : '') + body + '\n';
}

export const usesEscapedSlashes = (text) => text.includes('\\/');

export function detectIndent(text) {
  // Skip Shopify's leading /* ... */ header: its " * " lines would read as a 1-space indent.
  const m = text.replace(/^\s*\/\*[\s\S]*?\*\//, '').match(/^([ \t]+)\S/m);
  if (!m) return 2;
  return m[1].includes('\t') ? '\t' : m[1].length;
}

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}
