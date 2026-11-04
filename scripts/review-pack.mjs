#!/usr/bin/env node
// Prepare a code review of the changes in a work dir (vs the original pull) for a PMS comment.
//   node scripts/review-pack.mjs <work_dir>              → writes <job>/review.html + review.json, prints the review code
//   node scripts/review-pack.mjs <work_dir> --hash-only  → prints only the review code of the current changes
// Per file the comment shows:
//   1. a coloured diff to READ (red background = removed, green = added, grey = unchanged context, line numbers);
//   2. "Code mới để copy": the added lines only, clean (no line numbers, no +/-), with where they go.
// The review code = first 12 hex of sha256(git diff vs the pull). Any later change to the code changes it, so
// deploy-approved.sh can prove that what goes live is exactly what the reviewer approved.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [work, flag] = process.argv.slice(2);
if (!work) { console.error('usage: node scripts/review-pack.mjs <work_dir> [--hash-only]'); process.exit(2); }

const git = (...a) => execFileSync('git', ['-C', work, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const root = git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
// Untracked files are part of the change too: mark them intent-to-add so `git diff` shows them.
const untracked = git('ls-files', '--others', '--exclude-standard').trim().split('\n').filter(Boolean);
if (untracked.length) git('add', '-N', '--', ...untracked);
const diff = git('diff', '--no-color', '-U2', root).replace(/\r/g, '');
const code = createHash('sha256').update(diff).digest('hex').slice(0, 12);

if (flag === '--hash-only') { console.log(code); process.exit(0); }
if (!diff.trim()) { console.error('no changes to review'); process.exit(1); }

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const STYLE = {
  del: 'background-color:#ffebe9;color:#82071e',
  add: 'background-color:#dafbe1;color:#116329',
  ctx: 'color:#6e7781',
  num: 'color:#8c959f',
};

// ---- parse the unified diff ----
const files = [];
let cur = null, oldN = 0, newN = 0;
for (const line of diff.split('\n')) {
  if (line.startsWith('diff --git')) { cur = { path: line.split(' b/').pop(), rows: [], added: 0, removed: 0, isNew: false }; files.push(cur); continue; }
  if (!cur) continue;
  if (line.startsWith('new file')) { cur.isNew = true; continue; }
  if (/^(index |--- |\+\+\+ |deleted file|similarity|rename )/.test(line)) continue;
  const h = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
  if (h) { oldN = +h[1]; newN = +h[2]; if (cur.rows.length) cur.rows.push({ t: 'gap' }); continue; }
  const sign = line[0], body = line.slice(1);
  if (sign === '-') { cur.rows.push({ t: 'del', n: oldN++, body }); cur.removed++; }
  else if (sign === '+') { cur.rows.push({ t: 'add', n: newN++, body }); cur.added++; }
  else if (sign === ' ') { cur.rows.push({ t: 'ctx', n: newN, body }); oldN++; newN++; }
}

// 1. coloured diff
function diffHtml(f) {
  const out = f.rows.map((r) => {
    if (r.t === 'gap') return `<span style="${STYLE.num}">     …</span>`;
    const mark = r.t === 'del' ? '-' : r.t === 'add' ? '+' : ' ';
    return `<span style="${STYLE.num}">${String(r.n).padStart(5)}</span> <span style="${STYLE[r.t]}">${mark} ${esc(r.body)}</span>`;
  });
  return `<pre>${out.join('\n')}</pre>`;
}

// 2. clean added blocks (consecutive "+" lines) with where they go
function copyBlocks(f) {
  const blocks = [];
  let blk = null, prev = null;
  for (const r of f.rows) {
    if (r.t === 'add') {
      if (!blk) blk = { lines: [], after: prev && prev.t !== 'gap' ? prev : null };
      blk.lines.push(r.body);
    } else if (blk) {
      blocks.push(blk); blk = null;
    }
    prev = r; // a "-" line right before the added lines means they replace it
  }
  if (blk) blocks.push(blk);
  return blocks.map((b) => {
    const where = f.isNew ? 'file mới, nội dung' :
      b.after?.t === 'del' ? `thay cho dòng đỏ ${b.after.n}` :
      b.after ? `chèn sau dòng ${b.after.n} <code>${esc(b.after.body.trim().slice(0, 60))}</code>` : 'chèn ở đầu đoạn';
    return `<p>Code mới để copy — ${where}:</p>\n<pre>${esc(b.lines.join('\n'))}</pre>`;
  }).join('\n');
}

const totalAdd = files.reduce((s, f) => s + f.added, 0);
const totalDel = files.reduce((s, f) => s + f.removed, 0);
const html = files.map((f) =>
  `<p><strong>${esc(f.path)}</strong> (<span style="${STYLE.add}">+${f.added}</span> / <span style="${STYLE.del}">-${f.removed}</span>)</p>\n`
  + `${diffHtml(f)}\n${f.added ? copyBlocks(f) : '<p>(chỉ xoá dòng, không có code mới)</p>'}`,
).join('\n')
  + `\n<p>Mã review: <strong>${code}</strong> (${files.length} file, +${totalAdd} / -${totalDel})</p>`;

const jobDir = resolve(work, '..');
writeFileSync(join(jobDir, 'review.html'), html);
writeFileSync(join(jobDir, 'review.json'), JSON.stringify({ code, files: files.map((f) => f.path), added: totalAdd, removed: totalDel, at: new Date().toISOString() }, null, 2));
console.log(`review code ${code}: ${files.length} file(s), +${totalAdd}/-${totalDel} → ${join(jobDir, 'review.html')}`);
