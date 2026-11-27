#!/usr/bin/env node
// Build the handoff pack of a dev task for the reviewer (Ánh) from the job files.
//   node .claude/skills/sda-core/scripts/handoff.mjs <job_dir>     → writes <job_dir>/handoff.md, prints missing parts
// Exit 0 = complete · 1 = something required is missing (listed; finish it before handing back) · 2 usage.
// Required for code tasks (nho/vua/lon): classify.json, fix.diff (or work/), checks.json, verify.md, review.md,
// at least one after-*.png, tester-notes.md, pms-reply.md. Plan tasks (chua-ro / can-ba / lon before approval):
// classify.json + questions.md | app-plan.md | plan.md, and pms-reply.md.
// Every task: learn.json (learnings-commit.mjs — task row + lessons committed in the experience store).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { changes } from './lib/baseline.mjs';
import { join, resolve, basename } from 'node:path';

const job = resolve(process.argv[2] || '');
if (!process.argv[2] || !existsSync(job)) { console.error('usage: node .claude/skills/sda-core/scripts/handoff.mjs <job_dir>'); process.exit(2); }
const p = (f) => join(job, f);
const has = (f) => existsSync(p(f));
const read = (f) => (has(f) ? readFileSync(p(f), 'utf8') : '');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };

const LEVEL_NAME = { nho: 'Nhỏ', vua: 'Vừa', lon: 'Lớn', 'can-ba': 'Cần BA', 'chua-ro': 'Chưa rõ' };
const c = json('classify.json');
const missing = [];
if (!c) missing.push('classify.json');
const level = c?.level;
const project = json('project.json');
const codeTask = ['nho', 'vua'].includes(level) || (level === 'lon' && (has('work') || !!project));

let diff = read('fix.diff');
if (!diff) {
  try {
    if (project) diff = changes({ job }).diff();
    else if (has('work/.git')) diff = changes({ work: p('work') }).diff();
  } catch { /* no diff */ }
}
const images = readdirSync(job).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
const checks = json('checks.json');

if (codeTask) {
  if (!diff.trim()) missing.push('fix.diff (no change found)');
  if (!checks) missing.push('checks.json');
  if (!has('verify.md')) missing.push('verify.md (sda-verifier)');
  if (!has('review.md')) missing.push('review.md (sda-review)');
  if (!images.some((f) => /after/i.test(f))) missing.push('after-*.png');
  if (!has('tester-notes.md')) missing.push('tester-notes.md (sda-testcase)');
  if (project) for (const x of ['dev', 'live']) if (!has(`preview-${x}.json`)) missing.push(`preview-${x}.json (project.mjs preview --content ${x})`);
} else if (level === 'chua-ro' && !has('questions.md')) missing.push('questions.md');
else if (level === 'can-ba' && !has('app-plan.md')) missing.push('app-plan.md');
else if (level === 'lon' && !has('plan.md')) missing.push('plan.md');
if (!has('pms-reply.md')) missing.push('pms-reply.md');
if (!has('learn.json')) missing.push('learn.json (skill sda-learnings → learnings-commit.mjs: dòng task + bài học, commit kho)');

const fileStats = [];
for (const m of diff.matchAll(/^diff --git a\/(\S+) b\/\S+\n([\s\S]*?)(?=^diff --git |(?![\s\S]))/gm)) {
  const add = (m[2].match(/^\+(?!\+\+)/gm) || []).length; const del = (m[2].match(/^-(?!--)/gm) || []).length;
  fileStats.push(`| \`${m[1]}\` | +${add} | -${del} |`);
}
const verdict = (read('verify.md').match(/^.*(?:Verdict|Kết luận)[^\n]*$/im) || ['(no verdict line)'])[0];
const newLessons = read('timeline.md').split('\n').filter((l) => /^\d\d:\d\d LEARN /.test(l))
  .map((l) => `- ${l.replace(/^\d\d:\d\d LEARN /, '')}`).join('\n');
const section = (title, body) => (body && body.trim() ? `\n## ${title}\n\n${body.trim()}\n` : '');

const out = `# Gói bàn giao ${basename(job)}

- Mức: **${LEVEL_NAME[level] || '?'}** (${c?.type || '?'})${c?.proposed && c.proposed !== level ? ` — đề xuất ban đầu ${LEVEL_NAME[c.proposed]}, nâng do quy tắc` : ''}
- Lý do: ${(c?.reasons || []).join('; ') || c?.reason || '—'}
- Kiểm tra độc lập: ${has('verify.md') ? verdict.trim() : 'chưa có'}
${project ? `- Project: \`${project.projectDir}\` (sửa tại chỗ, chưa commit, chưa push) — xem trước: ${['dev', 'live'].filter((x) => has(`preview-${x}.json`)).join(', ') || 'chưa chạy'}\n` : ''}- Thiếu: ${missing.length ? missing.join(', ') : 'không'}
${section('Bài học đã dùng', read('learnings-used.md'))}${section('Câu hỏi (chờ trả lời)', read('questions.md'))}${section('Plan + ET (chờ duyệt)', read('plan.md'))}${section('Plan cho BA', read('app-plan.md'))}
${fileStats.length ? `## Thay đổi\n\n| File | Thêm | Xoá |\n|---|---:|---:|\n${fileStats.join('\n')}\n\n<details><summary>Diff đầy đủ</summary>\n\n\`\`\`diff\n${diff.trim()}\n\`\`\`\n</details>\n` : ''}
${checks ? `## Tự kiểm tra\n\n\`\`\`json\n${JSON.stringify(checks, null, 2)}\n\`\`\`\n` : ''}${images.length ? `\n## Ảnh\n\n${images.map((f) => `- ${f}`).join('\n')}\n` : ''}${section('Review đa góc', read('review.md'))}${section('Kiểm tra độc lập', read('verify.md'))}${section('Ghi chú cho tester', read('tester-notes.md'))}${section('Bài học mới', newLessons)}${section('Comment PMS soạn sẵn', read('pms-reply.md'))}`;

writeFileSync(p('handoff.md'), out.replace(/\n{3,}/g, '\n\n'));
if (missing.length) { console.error(`HANDOFF INCOMPLETE: missing ${missing.join(', ')}`); process.exit(1); }
console.log(`HANDOFF OK: ${p('handoff.md')}`);
