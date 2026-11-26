#!/usr/bin/env node
// Build / diff the tester Excel file of a dev task (skill sda-testcase). No dependencies (zip + XML by hand),
// same sheets and columns as the team's testcase_xlsx.py so testers see the format they know.
//   node .claude/skills/sda-core/scripts/testcase-xlsx.mjs build <cases.json> <out.xlsx> --ticket <TASK-CMT>
//   node .claude/skills/sda-core/scripts/testcase-xlsx.mjs diff  <tester.xlsx> [--ai <cases.json>]     → JSON delta on stdout
// cases.json = [{ id, area, preconditions, steps, expected, repeat, status, evidence, noise, notes }, …]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const FIELDS = [
  ['id', 'ID', 'tester'],
  ['area', 'Khu vuc / Tinh nang', 'tester'],
  ['preconditions', 'Dieu kien thuc hien', 'tester'],
  ['steps', 'Cac buoc thuc hien', 'tester'],
  ['expected', 'Ket qua mong doi', 'tester'],
  ['repeat', 'So lan lap lai', 'tester'],
  ['status', 'Trang thai (Pass/Fail/Skip/Review/Pending)', 'tester'],
  ['evidence', 'Bang chung ky thuat (dev)', 'dev'],
  ['noise', 'Nhieu nen da biet (dev)', 'dev'],
  ['notes', 'Ghi chu / lien ket (dev)', 'dev'],
];
const KEYS = FIELDS.map((f) => f[0]);
const EXTRA = ['Nguon (AI/Tester)', 'Ghi chu tester (ly do sua/them)'];
const STATUSES = ['Pass', 'Fail', 'Skip', 'Review', 'Pending'];
const die = (m) => { console.error(m); process.exit(2); };
const norm = (v) => (v == null ? '' : String(v)).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
const originHash = (rows) => createHash('sha256')
  .update(JSON.stringify(rows.map((r) => KEYS.map((k) => norm(r[k]))))).digest('hex');

// ---------- zip ----------
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const parts = []; const central = []; let off = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text, 'utf8'); const comp = deflateRawSync(data); const nm = Buffer.from(name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6);
    h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(comp.length, 18);
    h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(comp.length, 20);
    c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, nm, comp); central.push(c, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central); const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) die('not an xlsx (zip) file');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10); const size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28); const xl = buf.readUInt16LE(p + 30); const cl = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42); const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out[name] = (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
    p += 46 + nl + xl + cl;
  }
  return out;
}

// ---------- write ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
const STYLE = { tester: 1, dev: 2, extra: 3, body: 4 };
function sheetXml(rows, { widths = [], header = true, protect = false } = {}) {
  const r = rows.map((cells, ri) => `<row r="${ri + 1}">${cells.map(([v, s], ci) =>
    `<c r="${col(ci)}${ri + 1}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(norm(v))}</t></is></c>`).join('')}</row>`).join('');
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const pane = header ? '<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${r}</sheetData>${protect ? '<sheetProtection sheet="1"/>' : ''}</worksheet>`;
}
function casesSheet(rows, extra) {
  const groups = FIELDS.map((f) => f[2]).concat(extra ? EXTRA.map(() => 'extra') : []);
  const head = FIELDS.map((f) => f[1]).concat(extra ? EXTRA : []).map((h, i) => [h, STYLE[groups[i]]]);
  const body = rows.map((r) => KEYS.map((k) => [r[k], STYLE.body]).concat(extra ? [['AI', STYLE.body], ['', STYLE.body]] : []));
  const widths = groups.map((_, i) => ([0, 5, 6].includes(i) ? 14 : 38));
  return sheetXml([head, ...body], { widths, protect: !extra });
}
function build(casesPath, out, ticket) {
  const rows = JSON.parse(readFileSync(casesPath, 'utf8'));
  if (!Array.isArray(rows) || !rows.length) die('cases.json must be a list of >= 1 test case');
  const ids = rows.map((r) => norm(r.id).toLowerCase());
  if (ids.includes('') || new Set(ids).size !== ids.length) die('every test case needs a unique, non-empty id');
  const bad = rows.find((r) => r.status && !STATUSES.includes(norm(r.status)));
  if (bad) die(`status of ${bad.id} must be one of ${STATUSES.join('/')}`);
  const hash = originHash(rows);
  const meta = [
    ['ticket', ticket], ['generated_by', 'ai'], ['generated_at', new Date().toISOString().slice(0, 10)],
    ['skill', 'sda-testcase'], ['origin_hash', hash], ['', ''],
    ['Huong dan tester', 'Sua/them truc tiep o sheet TestCases (them dong moi neu thieu). KHONG sua sheet AI_Original.'],
    ['', "Neu sua hoac them test case, ghi ngan ly do o cot 'Ghi chu tester' - AI doc cot nay de rut kinh nghiem."],
  ].map((l) => l.map((v) => [v, STYLE.body]));
  const sheets = ['TestCases', 'AI_Original', 'Meta'];
  const fill = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/></patternFill></fill>`;
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${s}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('DDEBF7')}${fill('E2EFDA')}${fill('FFF2CC')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/>${[2, 3, 4].map((f) => `<xf fontId="1" fillId="${f}" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>`).join('')}<xf applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', casesSheet(rows, true)],
    ['xl/worksheets/sheet2.xml', casesSheet(rows, false)],
    ['xl/worksheets/sheet3.xml', sheetXml(meta, { widths: [22, 100], header: false })],
  ];
  writeFileSync(out, zip(files));
  console.log(`OK ${out} (${rows.length} test case, origin_hash=${hash.slice(0, 12)})`);
}

// ---------- read ----------
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const texts = (x) => [...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unesc(m[1])).join('');
function readBook(path) {
  const z = unzip(readFileSync(path));
  const shared = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rels = Object.fromEntries([...z['xl/_rels/workbook.xml.rels'].matchAll(/<Relationship\b[^>]*>/g)].map((m) =>
    [m[0].match(/Id="([^"]+)"/)[1], m[0].match(/Target="([^"]+)"/)[1].replace(/^\/?xl\//, '')]));
  const book = {};
  for (const m of z['xl/workbook.xml'].matchAll(/<sheet\b[^>]*>/g)) {
    const name = unesc(m[0].match(/name="([^"]+)"/)[1]); const rid = m[0].match(/r:id="([^"]+)"/)[1];
    const xml = z[`xl/${rels[rid]}`] || '';
    book[name] = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
      const cells = [];
      for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (c[1].match(/r="([A-Z]+)\d+"/) || [])[1]; const t = (c[1].match(/t="([^"]+)"/) || [])[1];
        const idx = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length;
        const body = c[2] || ''; const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        cells[idx] = t === 's' ? shared[+v] : t === 'inlineStr' ? texts(body) : unesc(v || '');
      }
      return cells;
    });
  }
  return book;
}
const toRows = (sheet, extra) => (sheet || []).slice(1).filter((l) => l.some((v) => norm(v))).map((l) => {
  const r = Object.fromEntries(KEYS.map((k, i) => [k, norm(l[i])]));
  if (extra) { r.source = norm(l[KEYS.length]); r.tester_note = norm(l[KEYS.length + 1]); }
  return r;
});
function diff(path, aiPath) {
  const book = readBook(path);
  if (!book.TestCases) die("no 'TestCases' sheet — not a file generated by sda-testcase?");
  const final = toRows(book.TestCases, true);
  const meta = Object.fromEntries((book.Meta || []).filter((l) => norm(l[0])).map((l) => [norm(l[0]), norm(l[1])]));
  let ai; let origin;
  if (aiPath) { ai = JSON.parse(readFileSync(aiPath, 'utf8')); origin = 'ai.json'; }
  else if (book.AI_Original) { ai = toRows(book.AI_Original, false); origin = 'sheet AI_Original'; }
  else die('no AI original: missing AI_Original sheet and no --ai');
  const integrity = meta.origin_hash && originHash(ai) !== meta.origin_hash ? 'AI_Original differs from Meta origin_hash — prefer --ai' : 'ok';
  const byId = new Map(ai.map((r) => [norm(r.id).toLowerCase(), r])); const seen = new Set(); const entries = [];
  for (const r of final) {
    const key = r.id.toLowerCase(); seen.add(key); const a = byId.get(key);
    if (!a) { entries.push({ id: r.id, change: 'added', final: r, tester_note: r.tester_note }); continue; }
    const fields = Object.fromEntries(KEYS.filter((k) => k !== 'id' && norm(a[k]) !== r[k]).map((k) => [k, { ai: norm(a[k]), final: r[k] }]));
    entries.push({ id: r.id, change: Object.keys(fields).length ? 'modified' : 'unchanged', fields, tester_note: r.tester_note });
  }
  for (const [k, a] of byId) if (!seen.has(k)) entries.push({ id: norm(a.id), change: 'removed', ai: Object.fromEntries(KEYS.map((x) => [x, norm(a[x])])) });
  const touched = entries.filter((e) => e.change === 'modified' || e.change === 'removed').length;
  console.log(JSON.stringify({
    ticket: meta.ticket || '', origin, integrity, ai_count: ai.length, final_count: final.length,
    delta_rate_percent: Math.round((1000 * touched) / Math.max(ai.length, 1)) / 10,
    added_by_tester: entries.filter((e) => e.change === 'added').length, entries,
  }, null, 2));
}

const [cmd, ...rest] = process.argv.slice(2);
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest.splice(i, 2)[1] : undefined; };
if (cmd === 'build') {
  const ticket = opt('--ticket'); const [cases, out] = rest;
  if (!cases || !out || !ticket) die('usage: testcase-xlsx.mjs build <cases.json> <out.xlsx> --ticket <TASK-CMT>');
  build(cases, out, ticket);
} else if (cmd === 'diff') {
  const ai = opt('--ai'); const [file] = rest;
  if (!file) die('usage: testcase-xlsx.mjs diff <tester.xlsx> [--ai <cases.json>]');
  diff(file, ai);
} else die('usage: testcase-xlsx.mjs build|diff … (see header)');
