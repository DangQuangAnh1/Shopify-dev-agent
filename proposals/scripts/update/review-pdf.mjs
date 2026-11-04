#!/usr/bin/env node
// Print an update's review page (review.html from review.mjs) to a short PDF the dev can open from Drive — for runs
// without the Artifact tool (watcher / `claude -p`). 0 tokens: headless Chromium (Playwright, like scripts/shot.mjs).
//
// Only what a reviewer has to read:
//   1. "Cần review": the "after" diff (new vendor → update result) of vendor files the store customized (status M/D)
//      and of store-added files that the update changed — note + diff, long lines cut, long files capped.
//   2. "Giữ nguyên": store-added files carried over unchanged (app snippets, AI blocks…) — one table row each, no code.
//   3. "Không còn khác vendor": customizations now native / dropped — table with the reason.
//   4. "Customize cũ": the "before" notes as a table (no code) for context.
// Usage: node scripts/update/review-pdf.mjs <review.html> [out.pdf]     (default out = review.pdf next to it)
// Prints the PDF path on the last line.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [src, outArg] = process.argv.slice(2);
if (!src || !fs.existsSync(src)) { console.error('usage: node scripts/update/review-pdf.mjs <review.html> [out.pdf]'); process.exit(1); }
const out = outArg || path.join(path.dirname(src), 'review.pdf');
const MAX_COLS = 240;  // a longer line is cut (minified app code is one huge line)
const MAX_ROWS = 150;  // rows of diff per file before "… còn N dòng"

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(pathToFileURL(path.resolve(src)).href, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForFunction(() => document.getElementById('h1')?.textContent, null, { timeout: 30_000 });

  const stats = await page.evaluate(({ MAX_COLS, MAX_ROWS }) => {
    /* global R, DATA, esc */
    const BADGE = { M: 'Sửa', A: 'Mới', D: 'Xoá', G: 'Hết khác' };
    const body = (f) => f.hunks.map((h) => h.lines.map((l) => l[0] + l[1]).join('\n')).join('\n@@\n');
    const before = new Map(DATA.before.map((f) => [f.path, f]));
    const note = (tab, p) => R.notes[tab]?.[p] || {};
    const cut = (s) => (s.length > MAX_COLS ? `${esc(s.slice(0, MAX_COLS))}<span class="cut"> … (+${(s.length - MAX_COLS).toLocaleString('vi')} ký tự)</span>` : esc(s));

    const review = [], kept = [], gone = [];
    for (const f of DATA.after) {
      if (f.status === 'G') gone.push(f);
      else if (f.status === 'A' && before.get(f.path)?.status === 'A' && body(before.get(f.path)) === body(f)) kept.push(f);
      else review.push(f);
    }

    const noteHtml = (tab, f) => {
      const n = note(tab, f.path);
      const issues = tab === 'after' ? R.issues[f.path] || [] : [];
      return `<div class="nh"><span class="badge b-${f.status}">${BADGE[f.status]}</span><span class="np">${esc(f.path)}</span>`
        + `${n.cus ? `<span class="cus">${esc(n.cus)}</span>` : ''}<span class="st"><span class="plus">+${f.add}</span> <span class="minus">−${f.del}</span></span></div>`
        + `${n.text ? `<p>${esc(n.text)}</p>` : '<p class="none">Chưa có ghi chú.</p>'}${n.why ? `<p class="why">${esc(n.why)}</p>` : ''}`
        + issues.map((i) => `<div class="issue ${i.level}"><code>${esc(i.code)}</code> ${esc(i.msg)}</div>`).join('');
    };
    const diffHtml = (f) => {
      const rows = [];
      for (const h of f.hunks) {
        rows.push(`<tr class="hunk"><td colspan="3">@@ −${h.o} +${h.n} @@ ${esc(h.ctx)}</td></tr>`);
        let o = h.o, n = h.n;
        for (const [c, t] of h.lines) {
          if (c === ' ') rows.push(`<tr><td class="ln">${o++}</td><td class="ln">${n++}</td><td class="tx"> ${cut(t)}</td></tr>`);
          else if (c === '-') rows.push(`<tr class="del"><td class="ln">${o++}</td><td class="ln"></td><td class="tx">−${cut(t)}</td></tr>`);
          else rows.push(`<tr class="add"><td class="ln"></td><td class="ln">${n++}</td><td class="tx">+${cut(t)}</td></tr>`);
        }
      }
      const more = rows.length - MAX_ROWS;
      return `<table class="d">${rows.slice(0, MAX_ROWS).join('')}</table>`
        + (more > 0 ? `<p class="more">… còn ${more.toLocaleString('vi')} dòng — xem đầy đủ trong output/${esc(R.meta.store)}-${esc(R.meta.to)}/${esc(f.path)}</p>` : '');
    };
    const table = (head, rows) => `<table class="t"><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr>${rows.join('')}</table>`;

    let html = `<h2>1. Cần review <span class="sub">${review.length} file · code customize đã chuyển sang ${esc(R.meta.to)}</span></h2>`;
    html += review.length ? review.map((f) => `<section class="f">${noteHtml('after', f)}${f.hunks.length ? diffHtml(f) : ''}</section>`).join('')
      : '<p class="none">Không có file code nào cần review.</p>';
    html += `<h2>2. Giữ nguyên <span class="sub">${kept.length} file store tự thêm, chép sang không đổi (app, block riêng) — không cần đọc code</span></h2>`;
    html += kept.length ? table(['File', 'CUS', 'Ghi chú', 'Dòng'], kept.map((f) => {
      const n = note('after', f.path);
      return `<tr><td class="mono">${esc(f.path)}</td><td>${esc(n.cus || '')}</td><td>${esc(n.text || 'File store tự thêm, giữ nguyên.')}</td><td class="num">${f.add}</td></tr>`;
    })) : '<p class="none">Không có.</p>';
    html += `<h2>3. Không còn khác vendor <span class="sub">${gone.length} file — bản mới đã có sẵn, hoặc là noise của Shopify</span></h2>`;
    html += gone.length ? table(['File', 'Lý do'], gone.map((f) => `<tr><td class="mono">${esc(f.path)}</td><td>${esc(note('after', f.path).text || f.reason || '')}</td></tr>`)) : '<p class="none">Không có.</p>';
    html += `<h2>4. Customize cũ (trước update) <span class="sub">${DATA.before.length} file · chỉ ghi chú, không in code</span></h2>`;
    html += table(['File', 'CUS', 'Store đã sửa gì'], DATA.before.map((f) => {
      const n = note('before', f.path);
      return `<tr><td class="mono">${esc(f.path)}</td><td>${esc(n.cus || '')}</td><td>${esc(n.text || '')}</td></tr>`;
    }));

    for (const sel of ['.toolbar', '.tabs', 'aside.rail']) document.querySelector(sel)?.remove();
    const lede = document.querySelector('.lede');
    if (lede) lede.textContent = 'Bản PDF rút gọn: chỉ in code customize cần review (diff sau update). File giữ nguyên, file hết khác vendor và customize cũ chỉ liệt kê kèm ghi chú.';
    document.querySelector('.work').style.display = 'block';
    document.getElementById('view').innerHTML = html;
    const st = document.createElement('style');
    st.textContent = `
      #view h2 { font-size: 19px; margin: 26px 0 10px; } #view h2 .sub { font-size: 13px; font-weight: 400; color: var(--muted); }
      section.f { border: 1px solid var(--line); border-radius: 8px; margin-bottom: 14px; overflow: hidden; background: var(--surface); }
      .nh { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding: 10px 12px 0; }
      .np { font-family: var(--font-mono); font-weight: 600; font-size: 13px; word-break: break-all; }
      .st { margin-left: auto; font-family: var(--font-mono); font-size: 12px; }
      section.f > p, section.f > .issue { margin: 6px 12px; } section.f > p.why, p.none { color: var(--muted); font-size: 13px; }
      table.d { width: 100%; border-collapse: collapse; font-family: var(--font-mono); font-size: 11px; line-height: 1.45; margin-top: 8px; }
      table.d td { padding: 0 6px; vertical-align: top; } table.d td.ln { width: 1%; color: var(--muted); text-align: right; white-space: nowrap; }
      table.d td.tx { white-space: pre-wrap; word-break: break-all; }
      table.d tr.add td { background: var(--add-bg); } table.d tr.del td { background: var(--del-bg); }
      table.d tr.hunk td { background: var(--hunk-bg); color: var(--hunk-fg); padding: 3px 6px; }
      table.d tr { break-inside: avoid; } .cut { color: var(--muted); font-style: italic; }
      p.more { color: var(--muted); font-size: 12px; margin: 6px 12px 10px; }
      table.t { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 10px; }
      table.t th, table.t td { border-bottom: 1px solid var(--line); padding: 5px 8px; text-align: left; vertical-align: top; }
      table.t td.mono { font-family: var(--font-mono); word-break: break-all; width: 34%; } table.t td.num { text-align: right; white-space: nowrap; }
      table.t tr { break-inside: avoid; }`;
    document.head.appendChild(st);
    return { review: review.length, kept: kept.length, gone: gone.length, before: DATA.before.length };
  }, { MAX_COLS, MAX_ROWS });

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  await page.pdf({
    path: out, format: 'A4', landscape: true, printBackground: true,
    margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
  const kb = Math.round(fs.statSync(out).size / 1024);
  console.log(`OK: review ${stats.review} file(s) · kept ${stats.kept} · not different ${stats.gone} · before notes ${stats.before} · ${kb} KB`);
  console.log(out);
} finally {
  await browser.close();
}
