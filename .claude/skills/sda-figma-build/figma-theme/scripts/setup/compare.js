#!/usr/bin/env node
// Side-by-side compare sheets: Figma render (left) | built section (right), one row per section, for the smoke test and
// the reviewer. Run from the project root.
//
//   node .claude/skills/sda-figma-build/figma-theme/scripts/setup/compare.js --list <pairs.json> --out <JOB>/compare-<page> [--width 900]
//     pairs.json = [{ "label": "h03 Scrolling promotion", "figma": "<png>", "live": "<png|jpg>", "note": "optional" }, …]
//     (page order). Missing files are drawn as a red "missing" box, so a section that was never captured shows up.
//     Writes <out>-1.png, <out>-2.png … (a new sheet every ~12000 px) and prints one line per sheet.
const fs = require('fs');
const sharp = require('sharp');

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const listFile = opt('--list');
const out = opt('--out');
const W = Number(opt('--width', 900));
if (!listFile || !out || argv.includes('--help')) {
  console.log('usage: setup/compare --list <pairs.json> --out <path prefix> [--width 900]');
  process.exit(argv.includes('--help') ? 0 : 1);
}

const GAP = 16;
const LABEL_H = 44;
const MAX_SHEET_H = 12000;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const textBar = (w, h, text, bg, fg, size) => Buffer.from(
  `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${bg}"/>`
  + `<text x="12" y="${Math.round(h / 2 + size / 3)}" font-family="Arial, sans-serif" font-size="${size}" fill="${fg}">${esc(text)}</text></svg>`);

async function side(file) {
  if (!file || !fs.existsSync(file)) {
    const h = 160;
    return { buf: await sharp(textBar(W, h, `missing: ${file || '(no file)'}`, '#fde8e8', '#b42318', 18)).png().toBuffer(), h };
  }
  const buf = await sharp(file).resize({ width: W }).png().toBuffer();
  return { buf, h: (await sharp(buf).metadata()).height };
}

(async () => {
  const pairs = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  const total = W * 2 + GAP * 3;
  const head = { buf: await sharp(Buffer.from(
    `<svg width="${total}" height="40" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#111827"/>`
    + `<text x="${GAP + 12}" y="27" font-family="Arial, sans-serif" font-size="20" fill="#fff">Figma</text>`
    + `<text x="${GAP * 2 + W + 12}" y="27" font-family="Arial, sans-serif" font-size="20" fill="#fff">Setup (theme preview)</text></svg>`)).png().toBuffer(), h: 40 };
  const rows = [];
  for (const p of pairs) {
    const [a, b] = await Promise.all([side(p.figma), side(p.live)]);
    const label = p.note ? `${p.label} — ${p.note}` : p.label;
    rows.push({ label, a, b, h: LABEL_H + Math.max(a.h, b.h) + GAP });
  }
  const sheets = [];
  let cur = [];
  let curH = head.h;
  for (const r of rows) {
    if (cur.length && curH + r.h > MAX_SHEET_H) { sheets.push(cur); cur = []; curH = head.h; }
    cur.push(r); curH += r.h;
  }
  if (cur.length) sheets.push(cur);
  for (const [n, sheet] of sheets.entries()) {
    const height = head.h + sheet.reduce((s, r) => s + r.h, 0) + GAP;
    const comp = [{ input: head.buf, top: 0, left: 0 }];
    let y = head.h + GAP;
    for (const r of sheet) {
      comp.push({ input: await sharp(textBar(total - GAP * 2, LABEL_H - 8, r.label, '#eef2ff', '#1e1b4b', 20)).png().toBuffer(), top: y, left: GAP });
      y += LABEL_H;
      comp.push({ input: r.a.buf, top: y, left: GAP });
      comp.push({ input: r.b.buf, top: y, left: GAP * 2 + W });
      y += Math.max(r.a.h, r.b.h) + GAP;
    }
    const file = `${out}-${n + 1}.png`;
    await sharp({ create: { width: total, height, channels: 3, background: '#ffffff' } }).composite(comp).png({ compressionLevel: 9 }).toFile(file);
    console.log(`OK ${file} ${total}x${height} — ${sheet.map((r) => r.label.split(' — ')[0]).join(', ')}`);
  }
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
