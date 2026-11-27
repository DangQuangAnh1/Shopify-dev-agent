#!/usr/bin/env node
// PDF of the code changes in a work dir (vs the original pull), linked on PMS as "Commit: <Drive link>" — on every
// hand-back that changed theme code (no diff is pasted into PMS). Two kinds:
//   default            → code review waiting for approval (live code: Review code → Deploy)
//   --pushed draft|live → the code is already on that theme
//   node scripts/review-pack.mjs <work_dir> [--title "<what changes for the user>"] [--task <TASK>#<CMT>] [--no-pdf]
//        → writes <job>/review.html + review.pdf + review.json; prints the review code, the PDF path on the last line
//   node scripts/review-pack.mjs <work_dir> --hash-only  → prints only the review code of the current changes
// The PDF: a review box (task, store, theme, review code, files, what changes, reviewer checklist), the file list,
// then per file ONE framed diff (old │ new line numbers, red bar = removed, green bar = added). Line numbers and
// removed lines are images, there is no page footer: selecting part of a diff and copying gives exactly the new code.
// The review code = first 12 hex of sha256(git diff vs the pull). Any later change to the code changes it, so
// deploy-approved.sh can prove that what goes live is exactly what the reviewer approved.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const work = args[0];
const opt = (name) => { const i = args.indexOf(name); return i > 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : ''; };
const has = (name) => args.includes(name);
if (!work || work.startsWith('--')) {
  console.error('usage: node scripts/review-pack.mjs <work_dir> [--title "<text>"] [--task <TASK>#<CMT>] [--pushed draft|live] [--no-pdf] | --hash-only');
  process.exit(2);
}

const git = (...a) => execFileSync('git', ['-C', work, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const root = git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
// Untracked files are part of the change too: mark them intent-to-add so `git diff` shows them.
const untracked = git('ls-files', '--others', '--exclude-standard').trim().split('\n').filter(Boolean);
if (untracked.length) git('add', '-N', '--', ...untracked);
const diff = git('diff', '--no-color', '-U2', root).replace(/\r/g, '');
const code = createHash('sha256').update(diff).digest('hex').slice(0, 12);

if (has('--hash-only')) { console.log(code); process.exit(0); }
if (!diff.trim()) { console.error('no changes to review'); process.exit(1); }

const jobDir = resolve(work, '..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let meta = {};
try { meta = JSON.parse(readFileSync(join(jobDir, 'theme.json'), 'utf8')); } catch { /* no theme.json: fields stay empty */ }
const jobName = basename(jobDir.replace(/[\\/]r\d+$/, ''));
const task = opt('--task') || jobName.replace(/-(\d+)$/, '#$1');
const title = opt('--title');
// --pushed draft|live: the code is already on that theme (every code change gets a "Commit:" PDF on PMS);
// without it the PDF is a code review waiting for approval (Review code → Deploy).
const pushed = opt('--pushed');
const DOC = pushed ? 'Commit' : 'Code review';
const CODE = pushed ? 'Mã commit' : 'Mã review';
const themeId = meta.target_theme_id || meta.source_theme_id || '';
const role = opt('--pushed') || meta.source_role || ''; // a draft copied from live keeps source_role "live" in theme.json
const now = new Date();
const p2 = (n) => String(n).padStart(2, '0');
const date = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`;

// ---- parse the unified diff ----
const files = [];
let cur = null, oldN = 0, newN = 0;
for (const line of diff.split('\n')) {
  if (line.startsWith('diff --git')) { cur = { path: line.split(' b/').pop(), rows: [], added: 0, removed: 0, kind: 'M' }; files.push(cur); continue; }
  if (!cur) continue;
  if (line.startsWith('new file')) { cur.kind = 'A'; continue; }
  if (line.startsWith('deleted file')) { cur.kind = 'D'; continue; }
  if (/^(index |--- |\+\+\+ |similarity|rename |old mode|new mode|Binary )/.test(line)) continue;
  const h = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
  if (h) { oldN = +h[1]; newN = +h[2]; cur.rows.push({ t: 'gap' }); continue; }
  const sign = line[0], body = line.slice(1);
  if (sign === '-') { cur.rows.push({ t: 'del', o: oldN++, body }); cur.removed++; }
  else if (sign === '+') { cur.rows.push({ t: 'add', n: newN++, body }); cur.added++; }
  else if (sign === ' ') { cur.rows.push({ t: 'ctx', o: oldN++, n: newN++, body }); }
}
const totalAdd = files.reduce((s, f) => s + f.added, 0);
const totalDel = files.reduce((s, f) => s + f.removed, 0);
const KIND = { A: 'Mới', M: 'Sửa', D: 'Xoá' };
const MAX_COLS = 300; // minified code is one huge line

// Removed lines are only shown (as images in the PDF), so cutting a very long one is fine. Added / context lines stay
// whole: they are the code a dev copies.
const cut = (s) => (s.length > MAX_COLS ? `${s.slice(0, MAX_COLS)} … (+${s.length - MAX_COLS} ký tự)` : s);

// One diff, readable AND copyable: in the PDF only the NEW code is text. Line numbers ("gutter") and removed lines are
// turned into images before printing (rasterize() below), +/- are a coloured bar, not characters, and there is no
// page footer — so selecting a part of the diff and copying gives exactly the new code, nothing else.
// A long line must wrap where a copied line break is harmless: never inside a hyphenated name (PDF copy drops a
// line-end "-": swiper-pagination-bullet → swiper-paginationbullet) and never inside {{ {% }} %}. Break chances:
// spaces, and after ; , and a } that is not part of }}.
function codeHtml(raw) {
  let out = '';
  const re = /([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)+)|([;,])|(\}(?!\}))/g;
  let last = 0, m;
  while ((m = re.exec(raw))) {
    out += esc(raw.slice(last, m.index));
    out += m[1] ? `<span class="nw">${esc(m[1])}</span>` : `${esc(m[0])}<wbr>`;
    last = re.lastIndex;
  }
  return out + esc(raw.slice(last));
}

function diffHtml(f) {
  const rows = f.rows.map((r, i) => {
    if (r.t === 'gap') return i === 0 ? '' : '<tr class="gap"><td class="gut"></td><td class="tx"></td></tr>';
    const gut = `<td class="gut" data-o="${r.o ?? ''}" data-n="${r.n ?? ''}"></td>`;
    const body = r.t === 'del' ? esc(cut(r.body)) : codeHtml(r.body);
    return `<tr class="${r.t}">${gut}<td class="tx">${body}</td></tr>`;
  });
  return `<table class="diff"><colgroup><col class="c-gut"><col></colgroup>${rows.join('')}</table>`;
}

const fileList = files.map((f, i) =>
  `<tr><td class="num">${i + 1}</td><td class="mono">${esc(f.path)}</td><td><span class="badge k-${f.kind}">${KIND[f.kind]}</span></td>`
  + `<td class="num"><span class="plus">+${f.added}</span> <span class="minus">−${f.removed}</span></td></tr>`).join('');

const fileCards = files.map((f, i) =>
  `<section class="file${f.rows.length <= 40 ? ' small' : ''}"><div class="file-h"><span class="idx">${i + 1}</span><span class="badge k-${f.kind}">${KIND[f.kind]}</span>`
  + `<span class="path">${esc(f.path)}</span><span class="stat"><span class="plus">+${f.added}</span> <span class="minus">−${f.removed}</span></span></div>`
  + diffHtml(f)
  + (f.added ? '' : '<p class="none">Chỉ xoá dòng, không có code mới.</p>')
  + '</section>').join('');

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>${DOC} ${esc(task)} — ${code}</title>
<style>
  :root { --fg:#18202b; --muted:#5a6677; --line:#d5dce6; --soft:#f3f5f9; --accent:#2f5bd3; --accent-soft:#e8eefc;
    --add-bg:#e6f6ec; --add-fg:#17803a; --del-bg:#fdecee; --del-fg:#c0283b;
    --mono: Consolas, "Cascadia Mono", "Courier New", monospace; --sans: "Segoe UI", Arial, sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; color: var(--fg); background: #fff; font: 13px/1.5 var(--sans); }
  h1 { font-size: 20px; margin: 0 0 2px; } h2 { font-size: 15px; margin: 22px 0 8px; }
  .box { border: 2px solid var(--accent); border-radius: 10px; padding: 14px 16px; background: var(--accent-soft); }
  .box .sub { color: var(--muted); margin-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
  .cell { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; }
  .cell .k { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
  .cell .v { font-weight: 600; word-break: break-all; }
  .code { font: 700 18px var(--mono); color: var(--accent); letter-spacing: .05em; }
  .what { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; }
  .check { background: #fff; border: 1px dashed var(--accent); border-radius: 8px; padding: 8px 12px; }
  .check ul { list-style: none; margin: 4px 0 6px; padding: 0; } .check li::before { content: "☐  "; font-size: 15px; }
  .check .how { color: var(--muted); }
  table.t { width: 100%; border-collapse: collapse; } table.t th, table.t td { border-bottom: 1px solid var(--line); padding: 5px 8px; text-align: left; }
  table.t th { background: var(--soft); font-size: 12px; } .num { text-align: right; white-space: nowrap; width: 1%; }
  .mono { font-family: var(--mono); word-break: break-all; }
  .badge { display: inline-block; font-size: 11px; font-weight: 600; border-radius: 10px; padding: 0 8px; }
  .k-A { background: var(--add-bg); color: var(--add-fg); } .k-M { background: var(--accent-soft); color: var(--accent); }
  .k-D { background: var(--del-bg); color: var(--del-fg); }
  .plus { color: var(--add-fg); font-weight: 600; } .minus { color: var(--del-fg); font-weight: 600; }
  section.file { border: 1px solid var(--line); border-radius: 10px; margin: 14px 0; overflow: hidden; break-inside: auto; }
  section.file.small { break-inside: avoid; }
  .file-h { display: flex; gap: 10px; align-items: center; background: var(--soft); border-bottom: 1px solid var(--line); padding: 7px 12px; }
  .file-h .idx { font-weight: 700; color: var(--muted); } .file-h .path { font: 600 13px var(--mono); word-break: break-all; }
  .file-h .stat { margin-left: auto; font-family: var(--mono); }
  table.diff { width: 100%; border-collapse: collapse; table-layout: fixed; font: 11.5px/1.5 var(--mono); }
  col.c-gut { width: 84px; }
  table.diff td { padding: 0 8px; vertical-align: top; }
  table.diff td.gut { padding: 0 6px; color: #8c959f; border-right: 1px solid var(--line); white-space: pre; }
  table.diff td.gut img { display: block; }
  /* browser view of review.html only; the PDF replaces the gutter with an image */
  td.gut:not(.img)::before { content: attr(data-o) "\\2003" attr(data-n); font-size: 10.5px; }
  /* wrap long lines at spaces first: a copied line break then stands where a space was (still valid CSS / Liquid) */
  table.diff td.tx { white-space: pre-wrap; word-break: normal; overflow-wrap: anywhere; border-left: 4px solid transparent; }
  .nw { white-space: nowrap; }
  table.diff td.tx img { display: block; }
  tr.add td { background: var(--add-bg); } tr.add td.tx { border-left-color: var(--add-fg); }
  tr.del td { background: var(--del-bg); } tr.del td.tx { border-left-color: var(--del-fg); color: #82071e; }
  tr.ctx td.tx { color: #57606a; }
  tr.gap td { background: var(--soft); height: 8px; padding: 0; }
  tr { break-inside: avoid; }
  p.none { color: var(--muted); margin: 8px 12px; }
  .legend { display: inline-block; width: 14px; height: 10px; border-left: 4px solid; vertical-align: middle; margin: 0 3px 0 8px; }
</style></head><body>
<div class="box">
  <h1>${DOC} — ${esc(task)}</h1>
  <div class="sub">Agent Shopify · ${date} · ${pushed
    ? `đã push lên theme ${esc(themeId || '—')} (${esc(pushed)})`
    : 'code chưa push, chỉ deploy lên theme sau khi được duyệt'}</div>
  <div class="grid">
    <div class="cell"><div class="k">${CODE}</div><div class="v code">${code}</div></div>
    <div class="cell"><div class="k">Store</div><div class="v">${esc(meta.store || '—')}</div></div>
    <div class="cell"><div class="k">Theme</div><div class="v">${esc(themeId || '—')}${role ? ` (${esc(role)})` : ''}</div></div>
    <div class="cell"><div class="k">Thay đổi</div><div class="v">${files.length} file · <span class="plus">+${totalAdd}</span> <span class="minus">−${totalDel}</span></div></div>
  </div>
  ${title ? `<div class="what"><strong>Thay đổi gì:</strong> ${esc(title)}</div>` : ''}
  <div class="check"><strong>Reviewer kiểm tra</strong>
    <ul><li>Đúng yêu cầu của task</li><li>Chỉ sửa đúng chỗ, không ảnh hưởng trang / section khác</li>
    <li>Không còn code thừa, code debug, text cứng chưa dịch</li><li>Chạy được trên cả desktop và mobile</li></ul>
    <div class="how">${pushed
    ? 'Cần sửa: reply ghi chú trên PMS, agent sửa và push lại.'
    : 'Duyệt: reply trên PMS + đổi status <strong>Deploy</strong>. Cần sửa: reply ghi chú + đổi status <strong>Reopen</strong>.'}</div>
  </div>
</div>
<h2>Danh sách file</h2>
<table class="t"><tr><th class="num">#</th><th>File</th><th>Loại</th><th class="num">Dòng</th></tr>${fileList}</table>
<h2>Chi tiết từng file <span style="font-weight:400;color:var(--muted);font-size:12px">— số dòng cũ │ mới
  <span class="legend" style="background:var(--del-bg);border-color:var(--del-fg)"></span>xoá
  <span class="legend" style="background:var(--add-bg);border-color:var(--add-fg)"></span>thêm ·
  bôi đen một đoạn rồi copy = đúng code mới (không dính số dòng, dòng xoá)</span></h2>
${fileCards}
<p style="color:var(--muted)">${CODE}: <strong>${code}</strong> (${files.length} file, +${totalAdd} / −${totalDel})</p>
</body></html>`;

const htmlPath = join(jobDir, 'review.html');
const pdfPath = join(jobDir, 'review.pdf');
writeFileSync(htmlPath, html);
writeFileSync(join(jobDir, 'review.json'), JSON.stringify({ code, files: files.map((f) => f.path), added: totalAdd, removed: totalDel, at: now.toISOString() }, null, 2));
console.log(`review code ${code}: ${files.length} file(s), +${totalAdd}/-${totalDel} → ${htmlPath}`);
if (has('--no-pdf')) process.exit(0);

const { chromium } = await import('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1046, height: 800 }); // A4 landscape − 2×10 mm margins, so wrapping matches the PDF
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print', colorScheme: 'light' });
  // Line numbers and removed lines → images, so copying from the PDF gives only the new code.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const SCALE = 2;
    const draw = (td, lines, { color, align = 'left', font, lh, width, padL = 0 }) => {
      const h = Math.max(1, lines.length) * lh;
      const c = document.createElement('canvas');
      c.width = Math.ceil(width * SCALE); c.height = Math.ceil(h * SCALE);
      const ctx = c.getContext('2d');
      ctx.scale(SCALE, SCALE); ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle';
      lines.forEach((t, i) => {
        if (align === 'gut') { // "old │ new": two right-aligned columns
          const [o, n] = t; const half = width / 2;
          ctx.textAlign = 'right'; ctx.fillText(o, half - 6, lh * (i + 0.5)); ctx.fillText(n, width - 2, lh * (i + 0.5));
        } else { ctx.textAlign = 'left'; ctx.fillText(t, padL, lh * (i + 0.5)); }
      });
      const img = new Image(); img.src = c.toDataURL('image/png');
      img.style.width = `${width}px`; img.style.height = `${h}px`;
      td.textContent = ''; td.appendChild(img);
    };
    for (const tr of document.querySelectorAll('table.diff tr:not(.gap)')) {
      const gut = tr.querySelector('td.gut'), tx = tr.querySelector('td.tx');
      const cs = getComputedStyle(tx);
      const lh = parseFloat(cs.lineHeight);
      const font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if (tr.classList.contains('del')) { // wrap like pre-wrap / break-all, by character width (monospace)
        const width = tx.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const ctx = document.createElement('canvas').getContext('2d'); ctx.font = font;
        const cols = Math.max(1, Math.floor(width / ctx.measureText('M').width));
        const text = tx.textContent.replace(/\t/g, '    ');
        const lines = []; for (let i = 0; i < text.length || i === 0; i += cols) lines.push(text.slice(i, i + cols));
        draw(tx, lines, { color: '#82071e', font, lh, width });
      }
      const rowH = tr.getBoundingClientRect().height;
      const gcs = getComputedStyle(gut);
      gut.classList.add('img');
      draw(gut, [[gut.dataset.o, gut.dataset.n]], {
        color: '#8c959f', align: 'gut', lh: Math.min(lh, rowH), font: `10.5px ${gcs.fontFamily}`,
        width: gut.clientWidth - parseFloat(gcs.paddingLeft) - parseFloat(gcs.paddingRight),
      });
    }
  });
  // No header / footer: page text there would be copied along with the code when a selection crosses a page.
  await page.pdf({
    path: pdfPath, format: 'A4', landscape: true, printBackground: true,
    margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' },
  });
} finally {
  await browser.close();
}
if (!existsSync(pdfPath)) { console.error('PDF not written'); process.exit(1); }
console.log(`PDF ${Math.round(statSync(pdfPath).size / 1024)} KB`);
console.log(pdfPath);
