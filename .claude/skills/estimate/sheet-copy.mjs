// Read a client / BA / dev .xlsx and write a COPY with AI columns — the original file is never touched.
// Node stdlib only (zlib). Headless runs allow `node -e`:
//   dump : node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.dump('jobs/<JOB>/input/<file>.xlsx'))"
//          → every sheet: "<row>: A=… | B=…" (merged / empty cells skipped); tabs named like access / login /
//          password / credential are listed but NOT printed.
//   fill : node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.fill(['in.xlsx','out.xlsx','fill.json']))"
//          fill.json = { "sheet": "<tab name>", "headerRow": 5, "after": "auto" | "<column letter>",
//                        "columns": ["AI Solution", "AI ET (h)", "AI Note"],
//                        "rows": { "6": ["…", 2, "…"], "7": [...] },          // row number → values per column
//                        "notes": [ ["<row>", "<text>"] ] }                       // optional extra lines under the table
//          New columns go right of the last used column of that tab (or after the given letter, which must be the
//          last used one). Numbers stay numbers so the client can sum them. Prints {ok, out, sheet, columns, rows}.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { zip } from './proposal-xlsx.mjs';

const SECRET_TAB = /access|login|password|passwd|credential|account info|tài khoản|mật khẩu/i;

function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip / xlsx file');
  const n = buf.readUInt16LE(e + 10), cdOff = buf.readUInt32LE(e + 16);
  const files = [];
  for (let i = 0, p = cdOff; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const dataStart = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    files.push([name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw)]);
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colNum = (c) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const colName = (n) => { let s = ''; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

function book(path) {
  const files = unzip(readFileSync(path));
  const get = (n) => files.find(([f]) => f === n)?.[1]?.toString('utf8');
  const ss = [];
  const sst = get('xl/sharedStrings.xml');
  if (sst) for (const si of sst.match(/<si>[\s\S]*?<\/si>/g) || []) ss.push(unesc((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('')));
  const rels = get('xl/_rels/workbook.xml.rels') || '';
  const target = {};
  for (const r of rels.match(/<Relationship\b[^>]*>/g) || []) {
    const id = (r.match(/Id="([^"]+)"/) || [])[1], t = (r.match(/Target="([^"]+)"/) || [])[1];
    if (id && t) target[id] = t.replace(/^\/?(xl\/)?/, 'xl/');
  }
  const sheets = [...(get('xl/workbook.xml') || '').matchAll(/<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)]
    .map((m) => ({ name: unesc(m[1]), path: target[m[2]] }));
  return { files, get, ss, sheets };
}

function cellText(c, ss) {
  const t = (c.match(/\bt="([^"]+)"/) || [])[1];
  if (t === 's') { const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; return v == null ? '' : ss[+v] ?? ''; }
  if (t === 'inlineStr') return unesc((c.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join(''));
  const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
  return v == null ? '' : unesc(v);
}

export function dump(path, { maxCell = 400 } = {}) {
  const { get, ss, sheets } = book(path);
  for (const s of sheets) {
    if (SECRET_TAB.test(s.name)) { console.log(`=== TAB ${s.name} — skipped (may hold credentials)`); continue; }
    console.log(`=== TAB ${s.name}`);
    const x = get(s.path) || '';
    for (const row of x.match(/<row\b[\s\S]*?<\/row>/g) || []) {
      const r = (row.match(/<row\b[^>]*\br="(\d+)"/) || [])[1];
      const cells = [];
      for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
        const ref = (c.match(/\br="([A-Z]+)\d+"/) || [])[1];
        const v = cellText(c, ss).replace(/\s+/g, ' ').trim();
        if (v) cells.push(`${ref}=${v.length > maxCell ? v.slice(0, maxCell) + '…' : v}`);
      }
      if (cells.length) console.log(`${r}: ${cells.join(' | ')}`);
    }
  }
}

function newCell(ref, v) {
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
  if (v == null || v === '') return '';
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

export function fill([inPath, outPath, specPath]) {
  if (!inPath || !outPath || !specPath) { console.error('usage: fill([in.xlsx, out.xlsx, fill.json])'); process.exitCode = 2; return; }
  if (inPath === outPath) throw new Error('out must be a new file — never overwrite the original');
  const spec = JSON.parse(readFileSync(specPath, 'utf8'));
  const { files, ss, sheets } = book(inPath);
  const sh = sheets.find((s) => s.name === spec.sheet) || (spec.sheet == null ? sheets[0] : null);
  if (!sh) throw new Error(`sheet "${spec.sheet}" not found; tabs: ${sheets.map((s) => s.name).join(', ')}`);
  const idx = files.findIndex(([f]) => f === sh.path);
  let x = files[idx][1].toString('utf8');
  // last used column of the tab
  let maxCol = 0;
  for (const m of x.matchAll(/<c\b[^>]*\br="([A-Z]+)\d+"/g)) maxCol = Math.max(maxCol, colNum(m[1]));
  const start = spec.after && spec.after !== 'auto' ? colNum(spec.after) + 1 : maxCol + 1;
  if (start <= maxCol) throw new Error(`column after ${spec.after} is used; last used column is ${colName(maxCol)}`);
  const cols = spec.columns || ['AI Solution', 'AI ET (h)', 'AI Note'];
  const values = { [spec.headerRow]: cols, ...(spec.rows || {}) };
  for (const [r, text] of spec.notes || []) values[r] = [text];
  const done = new Set();
  // append to existing rows
  x = x.replace(/<row\b([^>]*)\br="(\d+)"([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g, (m, a, r, b, tail, inner) => {
    const vals = values[r];
    if (!vals) return m;
    done.add(r);
    const add = vals.map((v, i) => newCell(`${colName(start + i)}${r}`, v)).join('');
    const attrs = `${a}r="${r}"${b}`.replace(/\s+spans="[^"]*"/, '');
    return `<row${attrs}>${inner || ''}${add}</row>`;
  });
  // rows that do not exist yet (in order)
  const missing = Object.keys(values).filter((r) => !done.has(r)).map(Number).sort((p, q) => p - q);
  for (const r of missing) {
    const add = values[r].map((v, i) => newCell(`${colName(start + i)}${r}`, v)).join('');
    const rowXml = `<row r="${r}">${add}</row>`;
    const next = [...x.matchAll(/<row\b[^>]*\br="(\d+)"/g)].find((m) => +m[1] > r);
    if (next) x = x.slice(0, next.index) + rowXml + x.slice(next.index);
    else x = x.includes('<sheetData/>') ? x.replace('<sheetData/>', `<sheetData>${rowXml}</sheetData>`) : x.replace('</sheetData>', `${rowXml}</sheetData>`);
  }
  // widen the new columns, drop a stale dimension
  const width = `<col min="${start}" max="${start + cols.length - 1}" width="40" customWidth="1"/>`;
  if (/<cols>/.test(x)) x = x.replace('</cols>', `${width}</cols>`);
  else x = x.replace('<sheetData', `<cols>${width}</cols><sheetData`);
  x = x.replace(/<dimension\b[^>]*\/>/, '');
  files[idx] = [sh.path, Buffer.from(x, 'utf8')];
  // force a recalculation so totals over the new columns show on open
  const wbI = files.findIndex(([f]) => f === 'xl/workbook.xml');
  let wb = files[wbI][1].toString('utf8');
  if (/<calcPr\b/.test(wb)) wb = wb.replace(/<calcPr\b([^>]*?)\/>/, (m, a) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"/>`);
  else wb = wb.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  files[wbI] = ['xl/workbook.xml', Buffer.from(wb, 'utf8')];
  // drop the cached calc chain (it may list cells that moved)
  const out = files.filter(([f]) => f !== 'xl/calcChain.xml').map(([f, d]) => [f, d]);
  const ct = out.findIndex(([f]) => f === '[Content_Types].xml');
  if (ct >= 0) out[ct] = [out[ct][0], Buffer.from(out[ct][1].toString('utf8').replace(/<Override[^>]*calcChain[^>]*\/>/, ''), 'utf8')];
  const rels = out.findIndex(([f]) => f === 'xl/_rels/workbook.xml.rels');
  if (rels >= 0) out[rels] = [out[rels][0], Buffer.from(out[rels][1].toString('utf8').replace(/<Relationship[^>]*calcChain[^>]*\/>/, ''), 'utf8')];
  writeFileSync(outPath, zip(out));
  console.log(JSON.stringify({ ok: true, out: outPath, sheet: sh.name, columns: `${colName(start)}–${colName(start + cols.length - 1)}`, rows: Object.keys(values).length }));
}
