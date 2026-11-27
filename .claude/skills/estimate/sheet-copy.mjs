// Read a client / BA / dev .xlsx and write a COPY with AI columns — the original is never touched unless the operator
// asked for it ("inPlace", with an automatic backup). Node stdlib only (zlib). Headless runs allow `node -e`:
//   dump  : node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.dump('jobs/<JOB>/input/<file>.xlsx'))"
//           → every sheet: "<row>: A=… | B=…" (merged / empty cells skipped); tabs named like access / login /
//           password / credential are listed but NOT printed.
//   check : node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.check(['<file>.xlsx','<tab>']))"
//           → warnings: textNumber (number stored as text, e.g. "0,5" — SUM skips it), mergedRows (one value merged
//           over several rows), sumMismatch (SUM total ≠ the numbers in its range, or text numbers skipped). Run it
//           before comparing totals; `fill` runs it on its output too.
//   fill  : node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.fill(['in.xlsx','out.xlsx','fill.json']))"
//           fill.json = { "sheet": "<tab name>", "headerRow": 5, "after": "auto" | "<column letter>",
//                         "columns": ["AI Solution", "AI ET (h)", "AI Note"],
//                         "rows": { "6": ["…", 2, "…"], "7": [...] },     // row → values; a value may be {"f":"SUM(I6:I40)"}
//                         "notes": [ ["<row>", "<text>"] ],               // optional extra lines under the table
//                         "styleFrom": ["H", "F", "H"],                   // optional: copy each new cell's style from this
//                                                                         //   column of the same row (borders, number format)
//                         "totals": { "devCol": "F", "pmPct": 20,         // optional: total rows under the table — AI dev
//                                     "expectedColumn": "AI Expected (h)" },//   SUM, +PM %, total, Open expected, rows without
//                                                                         //   an AI ET, dev total (text numbers counted),
//                                                                         //   AI/dev ratio + 0.7–1.3 flag (see addTotals)
//                         "tabsRead": ["WBS", "Old WBS", …],              // every tab you read; any other tab → warning
//                                                                         //   tabsNotRead (secret tabs are skipped)
//                         "overwrite": false,                             // true = allow target cells that already hold values
//                         "inPlace": false }                              // true + out = in: write into the original after
//                                                                         //   copying it to <name>.bak-<time>.xlsx
//           "auto" = right of the last column holding a VALUE (empty cells that only carry formatting don't count);
//           a letter = right after that column (target cells that are empty but formatted are reused).
//           Numbers stay numbers so the client can sum them. Prints {ok, out, backup, sheet, columns, rows, warnings}.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

const hasValue = (c) => /<v>|<is>|<f[\s>]/.test(c);
const NUM_TEXT = /^\s*-?\d+(?:[.,]\d+)?\s*$/;

function newCell(ref, v, style) {
  const st = style ? ` s="${style}"` : '';
  if (v && typeof v === 'object' && v.f) return `<c r="${ref}"${st}><f>${esc(v.f)}</f>${typeof v.v === 'number' ? `<v>${v.v}</v>` : ''}</c>`;
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
  if (v == null || v === '') return style ? `<c r="${ref}"${st}/>` : '';
  return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

const CELL_RE = /<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;
const refOf = (c) => (c.match(/\br="([A-Z]+)(\d+)"/) || []).slice(1);
const styleOf = (c) => (c.match(/\bs="(\d+)"/) || [])[1];

// Put cells into one row's inner XML: replace a cell with the same ref, else insert in column order.
function putCells(inner, cells) {
  let list = inner.match(CELL_RE) || [];
  for (const [col, xml] of cells) {
    if (!xml) continue; // empty value without a style → no cell
    const i = list.findIndex((c) => refOf(c)[0] === col);
    if (i >= 0) { list[i] = xml; continue; }
    const j = list.findIndex((c) => colNum(refOf(c)[0]) > colNum(col));
    if (j >= 0) list.splice(j, 0, xml); else list.push(xml);
  }
  return list.filter(Boolean).join('');
}

function stamp() {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function fill([inPath, outPath, specPath]) {
  if (!inPath || !outPath || !specPath) { console.error('usage: fill([in.xlsx, out.xlsx, fill.json])'); process.exitCode = 2; return; }
  const spec = JSON.parse(readFileSync(specPath, 'utf8'));
  let backup = null;
  if (resolve(inPath) === resolve(outPath)) {
    if (spec.inPlace !== true) throw new Error('out must be a new file — never overwrite the original (set "inPlace": true only when the operator asked to write into the original)');
    backup = inPath.replace(/(\.xlsx)?$/i, `.bak-${stamp()}.xlsx`);
    copyFileSync(inPath, backup);
  }
  const { files, ss, sheets } = book(inPath);
  const sh = sheets.find((s) => s.name === spec.sheet) || (spec.sheet == null ? sheets[0] : null);
  if (!sh) throw new Error(`sheet "${spec.sheet}" not found; tabs: ${sheets.map((s) => s.name).join(', ')}`);
  const idx = files.findIndex(([f]) => f === sh.path);
  let x = files[idx][1].toString('utf8');
  // last column holding a VALUE (empty cells that only carry a style don't count)
  let maxCol = 0;
  const used = new Map(); // col -> [refs with a value]
  for (const c of x.match(CELL_RE) || []) {
    if (!hasValue(c)) continue;
    const [col, r] = refOf(c); if (!col) continue;
    maxCol = Math.max(maxCol, colNum(col));
    if (!used.has(col)) used.set(col, []);
    used.get(col).push(`${col}${r}`);
  }
  const start = spec.after && spec.after !== 'auto' ? colNum(spec.after) + 1 : maxCol + 1;
  const cols = spec.columns || ['AI Solution', 'AI ET (h)', 'AI Note'];
  const targets = cols.map((_, i) => colName(start + i));
  if (!spec.overwrite) {
    const busy = targets.flatMap((c) => used.get(c) || []);
    if (busy.length) throw new Error(`target columns ${targets.join(',')} already hold values (${busy.slice(0, 5).join(', ')}${busy.length > 5 ? ', …' : ''}); last used column is ${colName(maxCol)} — pick another "after" or set "overwrite": true`);
  }
  const values = { [spec.headerRow]: cols, ...(spec.rows || {}) };
  for (const [r, text] of spec.notes || []) values[r] = [text];
  const extra = {}; // row -> [[col, value]] cells outside the new columns (totals labels)
  const totals = spec.totals ? addTotals(spec, cols, targets, values, extra, x, ss) : null;
  const styleFrom = spec.styleFrom || []; // per new column: copy the style of this column in the same row
  const done = new Set();
  const build = (r, inner) => {
    const old = inner.match(CELL_RE) || [];
    const styleAt = (col) => styleOf(old.find((c) => refOf(c)[0] === col) || '');
    const cells = (values[r] || []).map((v, i) => {
      const col = targets[i]; if (!col) return null;
      const st = (styleFrom[i] && styleAt(styleFrom[i])) || styleAt(col);
      return [col, newCell(`${col}${r}`, v, st)];
    }).filter(Boolean);
    for (const [col, v] of extra[r] || []) cells.push([col, newCell(`${col}${r}`, v, styleAt(col))]);
    return cells;
  };
  x = x.replace(/<row\b([^>]*)\br="(\d+)"([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g, (m, a, r, b, tail, inner) => {
    if (!values[r] && !extra[r]) return m;
    done.add(r);
    const attrs = `${a}r="${r}"${b}`.replace(/\s+spans="[^"]*"/, '');
    return `<row${attrs}>${putCells(inner || '', build(r, inner || ''))}</row>`;
  });
  const missing = [...new Set([...Object.keys(values), ...Object.keys(extra)])].filter((r) => !done.has(r)).map(Number).sort((p, q) => p - q);
  for (const r of missing) {
    const rowXml = `<row r="${r}">${putCells('', build(String(r), ''))}</row>`;
    const next = [...x.matchAll(/<row\b[^>]*\br="(\d+)"/g)].find((m) => +m[1] > r);
    if (next) x = x.slice(0, next.index) + rowXml + x.slice(next.index);
    else x = x.includes('<sheetData/>') ? x.replace('<sheetData/>', `<sheetData>${rowXml}</sheetData>`) : x.replace('</sheetData>', `${rowXml}</sheetData>`);
  }
  // widen the new columns when they have no width yet, drop a stale dimension
  const s0 = start, s1 = start + cols.length - 1;
  const hasWidth = [...x.matchAll(/<col\b[^>]*\bmin="(\d+)"[^>]*\bmax="(\d+)"/g)].some((m) => +m[1] <= s1 && +m[2] >= s0)
    || [...x.matchAll(/<col\b[^>]*\bmax="(\d+)"[^>]*\bmin="(\d+)"/g)].some((m) => +m[2] <= s1 && +m[1] >= s0);
  if (!hasWidth) {
    const width = `<col min="${s0}" max="${s1}" width="40" customWidth="1"/>`;
    if (/<cols>/.test(x)) x = x.replace('</cols>', `${width}</cols>`);
    else x = x.replace('<sheetData', `<cols>${width}</cols><sheetData`);
  }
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
  const warnings = checkBook(outPath, { sheet: sh.name }).warnings;
  // every tab must be read before the ET (presale-flow.md): list the ones not declared in spec.tabsRead
  const tabs = sheets.map((t) => t.name).filter((n) => !SECRET_TAB.test(n));
  const notRead = tabs.filter((n) => !(spec.tabsRead || []).includes(n));
  if (notRead.length) warnings.push({ type: 'tabsNotRead', tabs: notRead, fix: 'read each tab (dump), then list it in "tabsRead" with what it changed' });
  if (totals?.verdictMismatch?.length) warnings.push({ type: 'verdictMismatch', rows: totals.verdictMismatch });
  // AI notes: short and plain (SKILL.md section 0 "Note style"): ≤ 4 sentences / ~400 chars, no long dashes or arrows
  const nIdx = cols.findIndex((c) => /note/i.test(c));
  if (nIdx >= 0) {
    const badNotes = [];
    for (const [row, v] of Object.entries(spec.rows || {})) {
      const t = String(v[nIdx] ?? '');
      const sentences = t.split(/[.!?](?:\s|$)/).filter((x) => x.trim()).length;
      const why = [t.length > 400 && `${t.length} chars`, sentences > 4 && `${sentences} sentences`, /[—–→]/.test(t) && 'long dash / arrow'].filter(Boolean);
      if (why.length) badNotes.push({ row: +row, why: why.join(', ') });
    }
    if (badNotes.length) warnings.push({ type: 'noteStyle', rows: badNotes, fix: 'rewrite: 1–4 short plain sentences (humanizer), no — – →' });
  }
  const res = { ok: true, out: outPath, backup, sheet: sh.name, columns: `${targets[0]}–${targets[targets.length - 1]}`, rows: Object.keys(values).length, totals, warnings };
  console.log(JSON.stringify(res));
  return res;
}

// ---------- totals (presale.md section 1 item 6 + 1b "Check both directions") ----------
// spec.totals = { "row": <first total row, default last row + 2>, "labelCol": "B", "devCol": "F" (optional),
//                 "pmPct": 20, "aiColumn": "AI ET (h)" (default: first column named like "ET" and not "expected"),
//                 "expectedColumn": "AI Expected (h)" (optional: hours an Open row gets if the client confirms the default),
//                 "devRows": "30:158" (optional: rows of the dev column to add up; default header row + 1 → last AI row),
//                 "labels": { "total", "noEt", "dev", "ratio" } (optional: row labels, e.g. when the copy is written as the dev's re-ET) }
// Writes, from that row down: AI dev total (SUM) · PM / QA / QC / BA · AI total incl. PM · Open rows expected (+h) ·
// rows without an AI ET (integration / chưa ET — never counted as 0h) · dev total (text numbers like "0,5" counted)
// and AI / dev ratio with the 0.7–1.3 flag. Returns the same numbers for the reply.
const toNum = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' && typeof v.v === 'number' ? v.v
  : typeof v === 'string' && NUM_TEXT.test(v) ? Number(v.replace(',', '.')) : null);

function addTotals(spec, cols, targets, values, extra, x, ss) {
  const t = spec.totals;
  const pm = t.pmPct ?? 20;
  const aiIdx = t.aiColumn ? cols.indexOf(t.aiColumn) : cols.findIndex((c) => /\bET\b/i.test(c) && !/expect|dự kiến/i.test(c));
  if (aiIdx < 0) throw new Error(`totals: AI ET column not found in columns ${JSON.stringify(cols)} (set totals.aiColumn)`);
  const exIdx = t.expectedColumn ? cols.indexOf(t.expectedColumn) : -1;
  if (t.expectedColumn && exIdx < 0) throw new Error(`totals: expectedColumn "${t.expectedColumn}" is not in columns`);
  const dataRows = Object.keys(spec.rows || {}).map(Number).sort((a, b) => a - b);
  if (!dataRows.length) throw new Error('totals: no rows to add up');
  const first = dataRows[0], last = dataRows[dataRows.length - 1];
  let lastRow = 0; // last row holding a value (formatted empty rows below the table don't count)
  for (const c of x.match(CELL_RE) || []) if (hasValue(c)) lastRow = Math.max(lastRow, +refOf(c)[1] || 0);
  let r = t.row || Math.max(lastRow, last) + 2;
  if (r <= Math.max(lastRow, last)) throw new Error(`totals.row ${r} is inside the table (last row ${Math.max(lastRow, last)})`);
  const label = t.labelCol || 'B';
  const ai = targets[aiIdx];
  const round = (n) => Math.round(n * 100) / 100;
  let aiSum = 0, exSum = 0; const noEt = [];
  for (const row of dataRows) {
    const v = spec.rows[row];
    const n = toNum(v[aiIdx]);
    if (n == null) noEt.push(row); else aiSum += n;
    if (typeof v[aiIdx] === 'string' && n != null) v[aiIdx] = n; // "0,5" → 0.5 so the client's SUM counts it
    if (exIdx >= 0) { const e = toNum(v[exIdx]); exSum += e || 0; if (typeof v[exIdx] === 'string' && e != null) v[exIdx] = e; }
  }
  aiSum = round(aiSum); exSum = round(exSum);
  const pmH = round(aiSum * pm / 100), total = round(aiSum + pmH);
  const put = (lab, col, v) => { extra[r] = [[label, lab], [col, v]]; return r++; };
  const L = t.labels || {};
  const sumRow = put(L.total || 'AI dev total (h)', ai, { f: `SUM(${ai}${first}:${ai}${last})`, v: aiSum });
  if (pm) { // pmPct 0 = dev hours only (operator asked): no PM row, no "incl. PM" total
    const pmRow = put(`PM / QA / QC / BA (${pm}% of dev)`, ai, { f: `ROUND(${ai}${sumRow}*${pm}/100,2)`, v: pmH });
    put('AI TOTAL incl. PM (h)', ai, { f: `${ai}${sumRow}+${ai}${pmRow}`, v: total });
  }
  const out = { aiDev: aiSum, pmPct: pm, pm: pmH, aiTotal: total, rowsWithoutEt: noEt };
  if (exIdx >= 0) {
    const ex = targets[exIdx];
    put('If Open rows are confirmed as expected (+h dev, excl. PM)', ex, { f: `SUM(${ex}${first}:${ex}${last})`, v: exSum });
    out.openExpected = exSum;
  }
  if (noEt.length) put(`${L.noEt || 'Not estimated (integration / chưa ET)'}: ${noEt.length} rows`, ai, `rows ${noEt.join(', ')}`);
  if (t.devCol) {
    // the dev's column: numbers + text numbers ("0,5"), skipping total / formula cells
    // rows: totals.devRows "30:158", default = the row under the header → the last AI row
    const [d0, d1] = t.devRows ? String(t.devRows).split(':').map(Number) : [Number(spec.headerRow) + 1, last];
    const dev = colNum(t.devCol); let devSum = 0; const texts = [];
    out.devByRow = {};
    for (const c of x.match(CELL_RE) || []) {
      const [col, rr] = refOf(c);
      if (!col || colNum(col) !== dev || +rr < d0 || +rr > d1 || /<f[\s>]/.test(c)) continue;
      const tt = (c.match(/\bt="([^"]+)"/) || [])[1];
      const txt = cellText(c, ss).trim();
      if (!NUM_TEXT.test(txt)) continue;
      if (tt === 's' || tt === 'inlineStr' || tt === 'str') texts.push(`${col}${rr}`);
      devSum += Number(txt.replace(',', '.'));
      out.devByRow[+rr] = Number(txt.replace(',', '.'));
    }
    devSum = round(devSum);
    put(`${L.dev || 'Dev total'} (h, rows ${d0}–${d1}${texts.length ? `, incl. text numbers ${texts.join(' ')}` : ''})`, ai, devSum);
    const ratio = devSum ? round(aiSum / devSum) : null;
    const flag = ratio == null ? '' : ratio > 1.3 || ratio < 0.7 ? ' — outside 0.7–1.3: re-walk every row (presale.md 1b)' : ' — within 0.7–1.3';
    put(`${L.ratio || 'AI dev / dev ratio'}${flag}`, ai, ratio ?? '-');
    Object.assign(out, { dev: devSum, devTextNumbers: texts, ratio, ratioOk: ratio != null && ratio >= 0.7 && ratio <= 1.3 });
  }
  out.verdictMismatch = verdictCheck(spec, cols, aiIdx, out.devByRow || null);
  delete out.devByRow;
  return out;
}

// Verdict column vs the numbers (SKILL.md section 0 "Verdict words"). A verdict that says one thing while the hours say
// another is a defect the reviewer can't see by reading. Merged dev cells: the dev value sits on the first row only.
//   Khớp → AI = dev · "↓" → AI < dev · "↑" → AI > dev · "Dev chưa tính" → dev cell empty / 0 ·
//   "Open" (verdict starting with Open) → AI ET 0 · "Gộp <ID>" → AI ET 0 · "Chưa ET" / "Khách làm" → no hours
function verdictCheck(spec, cols, aiIdx, devByRow) {
  const t = spec.totals || {};
  const vIdx = t.verdictColumn ? cols.indexOf(t.verdictColumn) : cols.findIndex((c) => /verdict/i.test(c));
  if (vIdx < 0) return [];
  const bad = [];
  for (const [row, vals] of Object.entries(spec.rows || {})) {
    const v = String(vals[vIdx] ?? '').trim(); if (!v) { bad.push({ row: +row, why: 'no verdict' }); continue; }
    const ai = toNum(vals[aiIdx]);
    const dev = devByRow ? devByRow[+row] ?? null : undefined;
    const say = (why) => bad.push({ row: +row, verdict: v, ai, dev, why });
    if (/^khớp/i.test(v) && dev != null && ai != null && ai !== dev) say('"Khớp" but AI ≠ dev');
    if (/↓/.test(v) && dev != null && ai != null && ai >= dev) say('"↓" but AI ≥ dev');
    if (/↑/.test(v) && dev != null && ai != null && ai <= dev) say('"↑" but AI ≤ dev');
    if (/dev chưa tính/i.test(v) && dev) say('"Dev chưa tính" but the dev cell has hours');
    if (/^open/i.test(v) && ai) say('"Open" row must have ET 0 (hours go to the expected column)');
    if (/^gộp/i.test(v) && ai) say('"Gộp" row must have ET 0');
    if (/^(chưa et|khách làm)/i.test(v) && ai) say(`"${v}" row must have no hours`);
  }
  return bad;
}

// ---------- check ----------
// Warnings a reviewer must handle before trusting a sheet's numbers:
//   textNumber  — a number stored as text ("0,5", "1.5" typed as text): SUM() skips it.
//   mergedRows  — a merged range covering several rows (one value printed for several work items).
//   sumMismatch — a SUM total whose cached value ≠ the numbers in its range, or whose range holds text numbers.
function checkBook(path, { sheet } = {}) {
  const { get, ss, sheets } = book(path);
  const warnings = [];
  for (const s of sheets) {
    if (sheet && s.name !== sheet) continue;
    if (SECRET_TAB.test(s.name)) continue;
    const x = get(s.path) || '';
    const cells = new Map();
    for (const c of x.match(CELL_RE) || []) {
      const [col, r] = refOf(c); if (!col) continue;
      const t = (c.match(/\bt="([^"]+)"/) || [])[1];
      const f = (c.match(/<f[^>]*>([\s\S]*?)<\/f>/) || [])[1];
      const text = cellText(c, ss);
      cells.set(`${col}${r}`, { col, r: +r, t, f: f && unesc(f), text, num: !t || t === 'n' ? (text === '' ? null : Number(text)) : null });
    }
    // a text number counts only in a column that otherwise holds numbers (ET / hours / cost columns)
    const numCount = new Map();
    for (const c of cells.values()) if (Number.isFinite(c.num) && !c.f) numCount.set(c.col, (numCount.get(c.col) || 0) + 1);
    for (const [ref, c] of cells) {
      if ((c.t === 's' || c.t === 'inlineStr' || c.t === 'str') && !c.f && NUM_TEXT.test(c.text) && (numCount.get(c.col) || 0) >= 3) {
        warnings.push({ tab: s.name, type: 'textNumber', ref, value: c.text });
      }
    }
    for (const m of x.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g)) {
      if (+m[4] > +m[2]) warnings.push({ tab: s.name, type: 'mergedRows', ref: `${m[1]}${m[2]}:${m[3]}${m[4]}` });
    }
    for (const [ref, c] of cells) {
      if (!c.f || !/^\s*SUM\(/i.test(c.f)) continue;
      const parts = c.f.split('+').map((p) => p.trim());
      if (!parts.every((p) => /^SUM\(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+\)$/i.test(p))) continue;
      let total = 0; const texts = [];
      for (const p of parts) {
        const [, c1, r1, c2, r2] = p.replace(/\$/g, '').match(/SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)/i);
        for (let ci = colNum(c1); ci <= colNum(c2); ci++) for (let ri = +r1; ri <= +r2; ri++) {
          const v = cells.get(`${colName(ci)}${ri}`);
          if (!v) continue;
          if (Number.isFinite(v.num)) total += v.num;
          else if (NUM_TEXT.test(v.text)) texts.push(`${colName(ci)}${ri}="${v.text}"`);
        }
      }
      total = Math.round(total * 100) / 100;
      const cached = Number.isFinite(c.num) ? c.num : null;
      if ((cached != null && Math.abs(cached - total) > 0.001) || texts.length) {
        warnings.push({ tab: s.name, type: 'sumMismatch', ref, formula: c.f, cached, numbers: total, skippedText: texts });
      }
    }
  }
  return { warnings };
}

export function check([path, sheet]) {
  if (!path) { console.error('usage: check([file.xlsx, "<tab>"?])'); process.exitCode = 2; return; }
  const r = checkBook(path, { sheet });
  console.log(JSON.stringify({ ok: r.warnings.length === 0, file: path, warnings: r.warnings }, null, 1));
  return r;
}
