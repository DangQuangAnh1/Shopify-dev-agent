#!/usr/bin/env node
// PM (điều phối) for the Shopify Dev Agent — every chat request goes through it (skill sda-pm).
// It keeps one checklist per job (jobs/<JOB>/pm.json) and refuses "done" without evidence.
//
//   pm.mjs start --type <question|change|ui|support|theme-update|app-plan> --slug <words> --request "<text>"
//   pm.mjs done <step> --evidence <path or text>     mark a step done (some steps check the evidence)
//   pm.mjs skip <step> --reason "<why>"              only for optional steps of that type
//   pm.mjs wait --question "<what you asked the operator>"   job paused, waiting for the operator
//   pm.mjs resume                                    back to active after the operator answered
//   pm.mjs status [--json]                           checklist of the active job
//   pm.mjs close                                     refused until every required step is done / skipped
//   pm.mjs hook-intake                               UserPromptSubmit hook (stdout = context for the model)
//   pm.mjs hook-stop                                 Stop hook (blocks ending the turn when steps are missing)
// Exit codes: 0 ok · 2 usage · 3 refused (missing evidence / required step) · 4 no active job
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const STATE = join(ROOT, 'state');
const ACTIVE = join(STATE, 'pm-active.json');
const TURN = join(STATE, 'pm-turn.json');
const now = () => new Date().toISOString();
const readJson = (p, d = null) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
const writeJson = (p, o) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(o, null, 2) + '\n'); };
const die = (code, msg) => { process.stderr.write(msg + '\n'); process.exit(code); };

// ---------- steps per request type ----------
// req: required (cannot be skipped) · opt: may be skipped with a reason
const STEPS = {
  intake:    'Phân loại yêu cầu, ghi task.md (yêu cầu nguyên văn, link design, URL preview, file dự kiến sửa)',
  learnings: 'Tìm kho kinh nghiệm (sda-learnings §1) → learnings-used.md',
  design:    'Đọc design (Figma MCP / ảnh) TRƯỚC dòng CSS đầu tiên → figma/ hoặc design/',
  implement: 'Làm: sửa file project tại chỗ / trả lời câu hỏi theo docs',
  compare:   'So design: DevTools, ảnh cạnh nhau đúng độ rộng frame + bảng đo (CLAUDE.md nguyên tắc 7c) → compare.md',
  selfcheck: 'Tự kiểm: theme check / console / preview cả 2 theme (sda-dev-task bước 5)',
  verify:    'Subagent sda-verifier context mới → verify.md dòng cuối ĐẠT',
  review:    'sda-review (code Liquid/JS) → review.md, P0/P1 đã sửa',
  learn:     'Task record projects/<prefix>/index.md + bài học nếu có (sda-learnings §2a/§2), learnings-check OK',
  report:    'Báo cáo cho operator: đã làm gì, bằng chứng, việc người phải làm (push, chữ trong app…)',
};
const TYPES = {
  question:       { req: ['intake', 'implement', 'report'], opt: ['learnings'] },
  support:        { req: ['intake', 'learnings', 'implement', 'selfcheck', 'verify', 'learn', 'report'], opt: ['design', 'compare', 'review'] },
  change:         { req: ['intake', 'learnings', 'implement', 'selfcheck', 'verify', 'learn', 'report'], opt: ['design', 'compare', 'review'] },
  ui:             { req: ['intake', 'learnings', 'design', 'implement', 'compare', 'selfcheck', 'verify', 'learn', 'report'], opt: ['review'] },
  'theme-update': { req: ['intake', 'implement', 'verify', 'learn', 'report'], opt: ['learnings', 'review'] },
  'app-plan':     { req: ['intake', 'learnings', 'implement', 'learn', 'report'], opt: ['review'] },
};

// ---------- args ----------
const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = {}; const pos = [];
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; opt[k] = v; }
  else pos.push(a);
}

// ---------- job helpers ----------
const active = () => readJson(ACTIVE)?.job || null;
const pmPath = (job) => join(ROOT, 'jobs', job, 'pm.json');
const loadJob = (job) => readJson(pmPath(job));
const saveJob = (pm) => { pm.updated = now(); writeJson(pmPath(pm.job), pm); };
const project = () => readJson(join(ROOT, 'project.local.json'));
const missing = (pm) => TYPES[pm.type].req.filter((s) => pm.steps[s]?.status !== 'done')
  .concat(TYPES[pm.type].opt.filter((s) => !['done', 'skip'].includes(pm.steps[s]?.status)));

function checklist(pm) {
  const lines = [`PM job ${pm.job} — loại ${pm.type} — ${pm.status}`];
  for (const s of [...TYPES[pm.type].req, ...TYPES[pm.type].opt]) {
    const st = pm.steps[s] || { status: 'todo' };
    const mark = st.status === 'done' ? '[x]' : st.status === 'skip' ? '[-]' : '[ ]';
    const kind = TYPES[pm.type].req.includes(s) ? 'bắt buộc' : 'tuỳ chọn';
    lines.push(`${mark} ${s} (${kind}) — ${STEPS[s]}${st.evidence ? ` · bằng chứng: ${st.evidence}` : ''}${st.reason ? ` · bỏ qua: ${st.reason}` : ''}`);
  }
  if (pm.status === 'waiting') lines.push(`Đang chờ operator: ${pm.waiting}`);
  return lines.join('\n');
}

// Files of the theme project changed in the working tree (project mode), agent folder and scratch excluded.
function projectChanges() {
  const p = project();
  if (!p?.projectDir || !existsSync(p.projectDir)) return null;
  const r = spawnSync('git', ['-C', p.projectDir, 'status', '--porcelain', '-uall'], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const skip = [`${p.agentFolder}/`, '.playwright-mcp/', '.claude/', 'CLAUDE.local.md', 'theme-guide.md'];
  const files = r.stdout.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => !skip.some((s) => f.startsWith(s)));
  const sig = files.map((f) => {
    const abs = join(p.projectDir, f);
    let h = '-'; try { h = createHash('sha1').update(readFileSync(abs)).digest('hex').slice(0, 12); } catch { /* deleted */ }
    return `${f}:${h}`;
  }).sort();
  return { files, sig: createHash('sha1').update(sig.join('\n')).digest('hex') };
}

// ---------- evidence checks ----------
function checkEvidence(pm, step, ev) {
  const jobDir = join(ROOT, 'jobs', pm.job);
  const file = (name) => { const p = resolve(jobDir, name); return existsSync(p) ? p : null; };
  if (step === 'verify') {
    const p = file(ev && ev !== true ? ev : 'verify.md');
    if (!p) return 'verify: thiếu verify.md (sda-verifier phải viết nó trong jobs/<JOB>/)';
    const last = readFileSync(p, 'utf8').trim().split('\n').filter((l) => l.trim()).pop() || '';
    const head = readFileSync(p, 'utf8').split('\n')[0] || '';
    if (/KHÔNG ĐẠT|CHƯA KIỂM TRA ĐỦ/.test(head + last) || !/ĐẠT/.test(head + last)) return `verify: verify.md chưa ĐẠT (${(head || last).slice(0, 80)})`;
    if (!/sda-verifier|verifier/i.test(pm.steps.verify?.by || opt.by || '')) return 'verify: phải là subagent sda-verifier (--by sda-verifier), phiên viết code không tự verify';
  }
  if (step === 'compare') {
    const p = file(ev && ev !== true ? ev : 'compare.md');
    if (!p) return 'compare: thiếu compare.md (bảng | điểm | design | storefront | + đường dẫn ảnh cạnh nhau)';
    const t = readFileSync(p, 'utf8');
    if (!/\|.*\|.*\|/.test(t) || !/\.png/i.test(t)) return 'compare: compare.md cần bảng đo và ít nhất 1 ảnh .png cạnh nhau';
  }
  if (step === 'learn') {
    const pfx = pm.prefix;
    const idx = join(ROOT, 'knowledge', 'projects', pfx, 'index.md');
    if (!existsSync(idx) || !readFileSync(idx, 'utf8').includes(pm.job)) return `learn: chưa có dòng ${pm.job} trong knowledge/projects/${pfx}/index.md`;
    const r = spawnSync('node', [join(ROOT, '.claude/skills/sda-core/scripts/learnings-check.mjs'), idx], { encoding: 'utf8' });
    if (r.status !== 0) return `learn: learnings-check lỗi: ${(r.stdout + r.stderr).trim().slice(0, 200)}`;
  }
  if (step === 'intake') {
    const p = file('task.md');
    if (!p || readFileSync(p, 'utf8').includes('<điền>')) return 'intake: task.md chưa điền (còn <điền>)';
  }
  if (step === 'learnings' && !file('learnings-used.md')) return 'learnings: thiếu learnings-used.md';
  return null;
}

// ---------- commands ----------
function start() {
  const type = opt.type; if (!TYPES[type]) die(2, `--type phải là: ${Object.keys(TYPES).join(' | ')}`);
  const slug = String(opt.slug || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (!slug) die(2, '--slug <vài từ, không tên khách>');
  const cur = active();
  if (cur && loadJob(cur)?.status !== 'closed') die(3, `Job ${cur} còn mở. Đóng (pm.mjs close) hoặc chờ (pm.mjs wait) trước khi mở job mới.\n${checklist(loadJob(cur))}`);
  const p = project();
  const prefix = (opt.prefix || (p ? `P${String(p.projectDir).match(/p(\d+)/i)?.[1] || 'X'}` : 'SUPPORT')).toUpperCase();
  const d = new Date(); const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const job = `${prefix.toLowerCase()}-${ymd}-${slug}`;
  const dir = join(ROOT, 'jobs', job);
  if (existsSync(pmPath(job))) die(3, `Job ${job} đã tồn tại — dùng slug khác hoặc pm.mjs resume.`);
  mkdirSync(dir, { recursive: true });
  const task = join(dir, 'task.md');
  if (!existsSync(task)) writeFileSync(task, `# ${job}\n\n## Yêu cầu (nguyên văn operator)\n${opt.request && opt.request !== true ? opt.request : '<điền>'}\n\n`
    + `## Loại\n${type}\n\n## Design / link\n<điền hoặc "không có">\n\n## URL preview\n<điền hoặc "không cần">\n\n## File dự kiến sửa\n<điền>\n`);
  const base = projectChanges();
  const pm = { job, type, prefix, status: 'active', created: now(), steps: {}, baseline: base?.sig || null };
  saveJob(pm); writeJson(ACTIVE, { job });
  console.log(`PM START ${job}\n${dir}/task.md — điền các chỗ <điền> rồi: pm.mjs done intake\n\n${checklist(pm)}`);
}

function markDone() {
  const job = active(); if (!job) die(4, 'Không có job PM đang mở (pm.mjs start …).');
  const pm = loadJob(job); const step = pos[0];
  if (!STEPS[step]) die(2, `bước không hợp lệ: ${step}. Có: ${Object.keys(STEPS).join(', ')}`);
  const ev = opt.evidence;
  if (step === 'verify') pm.steps.verify = { ...(pm.steps.verify || {}), by: opt.by || '' };
  const err = checkEvidence(pm, step, ev);
  if (err) die(3, `TỪ CHỐI: ${err}`);
  pm.steps[step] = { status: 'done', at: now(), evidence: ev === true ? '' : (ev || ''), by: opt.by || undefined };
  saveJob(pm); console.log(checklist(pm));
}

function markSkip() {
  const job = active(); if (!job) die(4, 'Không có job PM đang mở.');
  const pm = loadJob(job); const step = pos[0];
  if (!TYPES[pm.type].opt.includes(step)) die(3, `TỪ CHỐI: ${step} là bước bắt buộc của loại ${pm.type} (hoặc không thuộc loại này) — không bỏ qua được.`);
  if (!opt.reason || opt.reason === true) die(2, '--reason "<lý do>" là bắt buộc');
  pm.steps[step] = { status: 'skip', at: now(), reason: opt.reason }; saveJob(pm); console.log(checklist(pm));
}

function wait() {
  const job = active(); if (!job) die(4, 'Không có job PM đang mở.');
  const pm = loadJob(job); pm.status = 'waiting'; pm.waiting = opt.question === true ? '' : (opt.question || ''); saveJob(pm);
  console.log(`PM WAIT ${job}: ${pm.waiting}`);
}
function resume() {
  const job = active(); if (!job) die(4, 'Không có job PM đang mở.');
  const pm = loadJob(job); pm.status = 'active'; delete pm.waiting; saveJob(pm); console.log(checklist(pm));
}
function status() {
  const job = active(); if (!job) { if (opt.json) console.log('{}'); else console.log('Không có job PM đang mở.'); return; }
  const pm = loadJob(job); if (opt.json) console.log(JSON.stringify({ ...pm, missing: missing(pm) })); else console.log(checklist(pm));
}
function close() {
  const job = active(); if (!job) die(4, 'Không có job PM đang mở.');
  const pm = loadJob(job); const m = missing(pm);
  if (m.length) die(3, `TỪ CHỐI đóng job: còn thiếu ${m.join(', ')}\n${checklist(pm)}`);
  pm.status = 'closed'; pm.closed = now(); saveJob(pm); rmSync(ACTIVE, { force: true });
  console.log(`PM CLOSED ${job}`);
}

// ---------- hooks ----------
function readStdin() { try { return JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return {}; } }

function hookIntake() {
  readStdin();
  if (!project()) return;                                  // project mode only; watcher runs keep their own flow
  const ch = projectChanges();
  writeJson(TURN, { at: now(), sig: ch?.sig || null });
  const job = active(); const pm = job && loadJob(job);
  const lines = ['[PM sda-pm] Tin nhắn này PHẢI đi qua skill sda-pm (đọc .claude/skills/sda-pm/SKILL.md nếu chưa đọc trong phiên).',
    'Bước 1: phân loại (question | change | ui | support | theme-update | app-plan). Không sửa file nào trước khi có job PM (pm.mjs start).'];
  if (pm && pm.status !== 'closed') {
    lines.push(`Job đang mở: ${pm.job} (${pm.type}, ${pm.status}). Còn thiếu: ${missing(pm).join(', ') || 'không'}.`,
      'Tin nhắn này là trả lời/tiếp tục job đó → pm.mjs resume; yêu cầu mới → đóng hoặc wait job cũ trước.');
  }
  console.log(lines.join('\n'));
}

function hookStop() {
  const input = readStdin();
  const allow = () => process.exit(0);
  const block = (reason) => { console.log(JSON.stringify({ decision: 'block', reason: `[PM sda-pm] ${reason}` })); process.exit(0); };
  if (input.stop_hook_active) allow();                     // already blocked once this turn → never loop
  if (!project()) allow();                                 // gate only in project mode (interactive)
  const job = active(); const pm = job && loadJob(job);
  const turn = readJson(TURN); const ch = projectChanges();
  const changedThisTurn = !!(ch && turn && ch.sig !== turn.sig);
  if (!pm || pm.status === 'closed') {
    if (changedThisTurn) block(`Lượt này đã sửa file project (${ch.files.slice(0, 5).join(', ')}) mà không có job PM. Chạy pm.mjs start --type … rồi đi đủ checklist; không báo "xong".`);
    allow();
  }
  if (pm.status === 'waiting') allow();                    // waiting for the operator's answer
  const m = missing(pm);
  if (!m.length) block(`Job ${pm.job} đã đủ bước nhưng chưa đóng: chạy pm.mjs close rồi báo cáo.`);
  const touched = changedThisTurn || pm.steps.implement?.status === 'done';
  if (!touched && pm.type !== 'question') allow();         // nothing done yet in this job (e.g. only reading)
  block(`Job ${pm.job} còn thiếu: ${m.join(', ')}. Làm tiếp các bước đó (verify = subagent sda-verifier), hoặc nếu cần hỏi operator thì pm.mjs wait --question "…" rồi mới dừng. Không được báo "xong/khớp" khi còn thiếu.`);
}

const CMDS = { start, done: markDone, skip: markSkip, wait, resume, status, close, 'hook-intake': hookIntake, 'hook-stop': hookStop };
if (!CMDS[cmd]) die(2, `dùng: pm.mjs ${Object.keys(CMDS).join(' | ')}`);
CMDS[cmd]();
