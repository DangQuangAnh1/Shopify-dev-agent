import fs from 'node:fs';
import path from 'node:path';

// Matcher for .shopifyignore / pushExclude patterns.
// Supports globs (*, **, ?), "dir/" prefixes, and /regex/ lines like the Shopify CLI.
export function compilePatterns(lines) {
  const tests = [];
  for (let raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.length > 2 && line.startsWith('/') && line.endsWith('/')) {
      const re = new RegExp(line.slice(1, -1));
      tests.push((p) => re.test(p));
      continue;
    }
    let pat = line.replace(/^\.?\//, '');
    const dirOnly = pat.endsWith('/');
    if (dirOnly) pat = pat.slice(0, -1);
    const re = new RegExp('^' + globToRe(pat) + (dirOnly ? '/' : '(/|$)'));
    const hasSlash = pat.includes('/');
    tests.push((p) => re.test(p) || (!hasSlash && re.test(p.split('/').pop())));
  }
  return (p) => tests.some((t) => t(p));
}

function globToRe(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        re += '.*';
        i++;
        if (glob[i + 1] === '/') i++;
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return re;
}

/** Load .shopifyignore from any of the given directories (first wins, all merged). */
export function loadShopifyIgnore(dirs) {
  const lines = [];
  for (const d of dirs) {
    const f = path.join(d, '.shopifyignore');
    if (fs.existsSync(f)) lines.push(...fs.readFileSync(f, 'utf8').split(/\r?\n/));
  }
  return compilePatterns(lines);
}
