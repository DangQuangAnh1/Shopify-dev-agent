import fs from 'node:fs';
import path from 'node:path';
import { listThemeFiles, isDataFile, isBinary, normText, stripBom } from './theme-files.mjs';
import { parseJsonc, stringifyJsonc, detectIndent, deepEqual, usesEscapedSlashes } from './jsonc.mjs';

/**
 * Mirror a pulled live theme (pulledDir) into the repo's src folder (srcAbs).
 *
 * Noise control so `git diff` only shows real customizations:
 *  - content equal modulo line endings / trailing whitespace -> keep repo file untouched
 *  - JSON equal after parsing -> keep repo file untouched
 *  - JSON that differs is re-serialized in the repo file's style when the repo file is canonical JSON
 *  - written text keeps the repo file's line-ending style
 * Files missing on live are deleted, EXCEPT code files matched by .shopifyignore (dev-only files
 * that were never pushed). Merchant data files always mirror live exactly.
 */
export function syncLiveInto({ pulledDir, srcAbs, isIgnored = () => false, dataOnly = false }) {
  const pulled = listThemeFiles(pulledDir);
  const current = new Set(listThemeFiles(srcAbs));
  const res = { written: [], added: [], unchanged: 0, deleted: [], keptIgnored: [] };
  const inScope = (rel) => !dataOnly || isDataFile(rel);

  for (const rel of pulled) {
    if (!inScope(rel)) continue;
    const pbuf = fs.readFileSync(path.join(pulledDir, rel));
    const dest = path.join(srcAbs, rel);
    const exists = current.has(rel);
    current.delete(rel);

    if (isBinary(pbuf)) {
      if (exists && fs.readFileSync(dest).equals(pbuf)) res.unchanged++;
      else {
        write(dest, pbuf);
        (exists ? res.written : res.added).push(rel);
      }
      continue;
    }

    const ptext = stripBom(pbuf.toString('utf8'));
    if (!exists) {
      write(dest, ptext.replace(/\r\n?/g, '\n'));
      res.added.push(rel);
      continue;
    }
    const ctext = fs.readFileSync(dest, 'utf8');
    if (sameContent(rel, ctext, ptext)) {
      res.unchanged++;
      continue;
    }
    write(dest, styleLike(rel, ctext, ptext));
    res.written.push(rel);
  }

  for (const rel of current) {
    if (!inScope(rel)) continue;
    if (isIgnored(rel) && !isDataFile(rel)) {
      res.keptIgnored.push(rel);
      continue;
    }
    fs.rmSync(path.join(srcAbs, rel));
    res.deleted.push(rel);
  }
  return res;
}

function write(dest, content) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}

function sameContent(rel, a, b) {
  if (normText(a) === normText(b)) return true;
  if (rel.endsWith('.json')) {
    try {
      return deepEqual(parseJsonc(a).data, parseJsonc(b).data);
    } catch {
      return false;
    }
  }
  return false;
}

function styleLike(rel, cur, pulled) {
  let out = pulled.replace(/\r\n?/g, '\n');
  if (rel.endsWith('.json')) {
    try {
      const c = parseJsonc(cur);
      const indent = detectIndent(cur);
      const esc = usesEscapedSlashes(cur);
      const canonical = normText(stringifyJsonc(c.data, c.header, indent, esc)) === normText(cur);
      if (canonical) {
        const p = parseJsonc(pulled);
        out = stringifyJsonc(p.data, p.header || c.header, indent, esc);
      }
    } catch {
      /* keep pulled text */
    }
  }
  const curEndsNl = /\n$/.test(cur);
  out = out.replace(/\n+$/, '') + (curEndsNl ? '\n' : '');
  return cur.includes('\r\n') ? out.replace(/\n/g, '\r\n') : out;
}
