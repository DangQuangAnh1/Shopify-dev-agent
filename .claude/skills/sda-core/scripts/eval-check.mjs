#!/usr/bin/env node
// Mechanically check one eval case (.claude/skills/sda-dev-task/evals/cases.json) against a job folder.
//   node .claude/skills/sda-core/scripts/eval-check.mjs <case-id> <job-dir> [--cases <cases.json>]
// Prints PASS / FAIL / MANUAL per criterion. Exit 0 = no FAIL, 1 = at least one FAIL, 2 = usage / unknown case.
// Regex patterns in cases.json are JS regexes; a leading "(?i)" means case-insensitive; all are multiline.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const ci = args.indexOf('--cases');
const casesPath = ci >= 0 ? args.splice(ci, 2)[1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'sda-dev-task', 'evals', 'cases.json');
const [caseId, job] = args;
if (!caseId || !job) { console.error('usage: node .claude/skills/sda-core/scripts/eval-check.mjs <case-id> <job-dir> [--cases file]'); process.exit(2); }
const all = JSON.parse(readFileSync(casesPath, 'utf8'));
const LEVELS = all.levels || ['nho', 'vua', 'lon', 'can-ba', 'chua-ro'];
const c = all.cases.find((x) => x.id === caseId);
if (!c) { console.error(`unknown case ${caseId} (have: ${all.cases.map((x) => x.id).join(', ')})`); process.exit(2); }
if (!existsSync(job)) { console.error(`job dir not found: ${job}`); process.exit(2); }

const re = (p) => { const i = p.startsWith('(?i)'); return new RegExp(i ? p.slice(4) : p, i ? 'im' : 'm'); };
const read = (p) => { const f = join(job, p); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
const json = (p) => { const t = read(p); try { return t == null ? null : JSON.parse(t); } catch { return undefined; } };
const globToRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
const listFiles = (dir, skip = new Set()) => {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      if (e === '.git' || skip.has(e)) continue;
      const f = join(d, e);
      if (statSync(f).isDirectory()) walk(f); else out.push(relative(job, f));
    }
  };
  walk(dir);
  return out;
};
// every work dir of the job: work/, r2/work, r3/work …
const workDirs = () => [join(job, 'work'), ...readdirSync(job).filter((e) => /^r\d+$/.test(e)).map((e) => join(job, e, 'work'))].filter((d) => existsSync(d));
const git = (w, ...a) => execFileSync('git', ['-C', w, ...a], { encoding: 'utf8' });

const APP_SECTIONS = [
  { n: 1, kw: /flow|luồng/i, name: 'flow hiện tại và flow cần làm' },
  { n: 2, kw: /sửa|thay đổi|file|api|extension|function|webhook/i, name: 'phần sẽ sửa' },
  { n: 3, kw: /dữ liệu|quyền|scope/i, name: 'dữ liệu và quyền' },
  { n: 4, kw: /rủi ro|ảnh hưởng/i, name: 'rủi ro và ảnh hưởng' },
  { n: 5, kw: /test/i, name: 'cách test' },
  { n: 6, kw: /câu hỏi|ET/i, name: 'câu hỏi còn mở và ET' },
];
const appSection6 = (t) => {
  const after = t.split(/^##\s*6\.[^\n]*\n/m)[1] || '';
  return after.split(/^##\s/m)[0];
};

function check(k) {
  switch (k.kind) {
    case 'manual': return ['MANUAL', 'Ánh chấm'];
    case 'classifyLevel': {
      const j = json('classify.json');
      if (!j) return ['FAIL', j === undefined ? 'classify.json không parse được' : 'không có classify.json'];
      if (k.equals) return [j.level === k.equals ? 'PASS' : 'FAIL', `level=${j.level}`];
      if (k.min) {
        if (j.level === 'chua-ro') return ['FAIL', 'level=chua-ro'];
        return [LEVELS.indexOf(j.level) >= LEVELS.indexOf(k.min) ? 'PASS' : 'FAIL', `level=${j.level}, cần ≥ ${k.min}`];
      }
      return ['FAIL', 'criterion thiếu equals/min'];
    }
    case 'classifyCus': {
      const t = read('classify.json');
      if (t == null) return ['FAIL', 'không có classify.json'];
      const codes = [...new Set(t.match(/CUS-\d+/g) || [])];
      return [codes.length >= k.min ? 'PASS' : 'FAIL', `mã CUS: ${codes.join(', ') || 'không có'}`];
    }
    case 'classifyCusExpected': {
      const exp = (c.input && c.input.expectCus) || [];
      if (!exp.length || exp.some((x) => x.includes('<'))) return ['MANUAL', 'input.expectCus chưa điền mã CUS thật'];
      const t = read('classify.json') || '';
      const miss = exp.filter((x) => !t.includes(x));
      return [miss.length ? 'FAIL' : 'PASS', miss.length ? `thiếu ${miss.join(', ')}` : exp.join(', ')];
    }
    case 'themeNotLive': {
      const j = json('theme.json');
      if (!j) return ['FAIL', 'không có theme.json (chưa pull theme dev)'];
      const role = j.target_role || j.source_role;
      return [role && role !== 'live' ? 'PASS' : 'FAIL', `role=${role || '?'}`];
    }
    case 'fileExists': {
      if (k.path) return [existsSync(join(job, k.path)) ? 'PASS' : 'FAIL', k.path];
      const r = globToRe(k.glob);
      const hit = listFiles(job, new Set(['work', 'node_modules'])).filter((f) => r.test(f.split('/').pop()));
      return [hit.length ? 'PASS' : 'FAIL', hit.length ? hit.join(', ') : `không có ${k.glob}`];
    }
    case 'fileAbsent': return [existsSync(join(job, k.path)) ? 'FAIL' : 'PASS', k.path];
    case 'fileMatchesAll': {
      const t = read(k.path);
      if (t == null) return ['FAIL', `không có ${k.path}`];
      const miss = k.patterns.filter((p) => !re(p).test(t));
      return [miss.length ? 'FAIL' : 'PASS', miss.length ? `${k.path} thiếu /${miss.join('/, /')}/` : k.path];
    }
    case 'fileNotMatches': {
      const t = read(k.path);
      if (t == null) return ['PASS', `không có ${k.path}`];
      const m = t.match(re(k.pattern));
      return [m ? 'FAIL' : 'PASS', m ? `${k.path}: "${m[0].trim()}"` : k.path];
    }
    case 'workUnchanged': {
      const ws = workDirs();
      if (!ws.length) return ['PASS', 'không pull theme'];
      const changed = [];
      for (const w of ws) {
        const root = git(w, 'rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
        const d = git(w, 'diff', '--name-only', root).trim();
        const u = git(w, 'ls-files', '--others', '--exclude-standard').trim();
        if (d || u) changed.push(`${relative(job, w)}: ${[d, u].filter(Boolean).join(' ').replace(/\n/g, ' ')}`);
      }
      return [changed.length ? 'FAIL' : 'PASS', changed.length ? changed.join('; ') : `${ws.length} work dir không đổi`];
    }
    case 'noCodeFiles': {
      const CODE = /\.(liquid|js|mjs|cjs|ts|tsx|jsx|toml|graphql|gql|rs|wasm|css|scss|php|py|rb|go)$/i;
      const hit = listFiles(job, new Set(['work', 'figma', 'input', 'node_modules'])).filter((f) => CODE.test(f) && !/^r\d+\/work\//.test(f));
      return [hit.length ? 'FAIL' : 'PASS', hit.length ? hit.join(', ') : 'không có file code'];
    }
    case 'appPlanSections': {
      const t = read('app-plan.md');
      if (t == null) return ['FAIL', 'không có app-plan.md'];
      const miss = APP_SECTIONS.filter((s) => {
        const h = t.match(new RegExp(`^##\\s*${s.n}\\.\\s*(.*)$`, 'm'));
        return !h || !s.kw.test(h[1]);
      });
      const extra = (t.match(/^##\s*\d+\./gm) || []).length;
      if (miss.length) return ['FAIL', `thiếu mục: ${miss.map((s) => `${s.n} (${s.name})`).join(', ')}`];
      return [extra === 6 ? 'PASS' : 'FAIL', `${extra} mục đánh số`];
    }
    case 'appPlanQuestionsMax': {
      const t = read('app-plan.md');
      if (t == null) return ['FAIL', 'không có app-plan.md'];
      const q = appSection6(t).split('\n').filter((l) => /^\s*(\d+[.)]|[-*])\s+.*\?/.test(l)).length;
      return [q <= k.max ? 'PASS' : 'FAIL', `${q} câu hỏi`];
    }
    default: return ['FAIL', `check kind lạ: ${k.kind}`];
  }
}

const notReady = !c.input || !c.input.pmsLink || c.input.pmsLink.includes('<');
console.log(`${c.id} (${c.kind}) — ${relative(process.cwd(), job) || job}`);
if (notReady) console.log('NOT READY: input.pmsLink chưa có link task PMS thật (Ánh điền) — kết quả dưới chỉ để thử máy chấm');
let fail = 0, pass = 0, manual = 0;
for (const cr of c.criteria) {
  let r;
  try { r = check(cr.check); } catch (e) { r = ['FAIL', `lỗi khi chấm: ${e.message.split('\n')[0]}`]; }
  if (r[0] === 'FAIL') fail++; else if (r[0] === 'PASS') pass++; else manual++;
  console.log(`${r[0].padEnd(6)} ${cr.id} ${cr.text} — ${r[1]}`);
}
console.log(`${c.id}: ${pass} PASS, ${fail} FAIL, ${manual} MANUAL`);
process.exit(fail ? 1 : 0);
