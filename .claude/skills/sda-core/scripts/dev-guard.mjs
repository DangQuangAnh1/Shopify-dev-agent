#!/usr/bin/env node
// Extra checks before ANY push of a dev task (run BEFORE scripts/push-guard.sh and scripts/theme-push.sh).
//   node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <theme_id> <job_dir>
// Exit codes:
//   0 ok to push to this dev theme
//   7 the theme is LIVE (dev.pushToLive is false) → never push; use/create a dev theme
//   8 the job's level does not allow code yet (no classify.json, chua-ro, can-ba, or lon without approval)
//   6 cumulative change of the task (all runs: work, r2/work, …) is over dev.push.maxFiles / maxLines
//     and no operator approval raises the limit
//   2 usage / errors
// Operator approval of a Lớn task (written by a HUMAN, the agent cannot write under state/approvals/):
//   state/approvals/dev-<JOB>.json  {"by": "Ánh", "maxFiles": 25, "maxLines": 900, "at": "…"}
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';

import { ROOT } from './lib/root.mjs';
const die = (code, msg) => { console.error(msg); process.exit(code); };

const [store, theme, jobArg] = process.argv.slice(2);
if (!store || !/^\d+$/.test(theme || '') || !jobArg) die(2, 'usage: node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <theme_id> <job_dir>');
let job = resolve(jobArg);
if (!existsSync(job)) die(2, `job dir not found: ${jobArg}`);
if (/^r\d+$/.test(basename(job))) job = dirname(job); // a re-run dir counts with its task
const jobName = basename(job);

// 1. never live
if (!config.dev.pushToLive) {
  const r = spawnSync('bash', [join(ROOT, 'scripts', 'theme-info.sh'), store, theme], { encoding: 'utf8' });
  if (r.status !== 0) die(2, `cannot read the role of theme ${theme}: ${(r.stderr || '').trim()}`);
  const role = r.stdout.trim();
  if (role === 'live') die(7, `LIVE THEME: dev tasks never push to live (theme ${theme}). Work on a dev/unpublished theme.`);
}

// 2. level
const approvalPath = join(ROOT, 'state', 'approvals', `dev-${jobName}.json`);
const approval = existsSync(approvalPath) ? JSON.parse(readFileSync(approvalPath, 'utf8')) : null;
const cPath = join(job, 'classify.json');
if (!existsSync(cPath)) die(8, `NO CLASSIFY: run .claude/skills/sda-core/scripts/classify.mjs for ${jobArg} first.`);
const { level } = JSON.parse(readFileSync(cPath, 'utf8'));
if (level === 'chua-ro') die(8, 'LEVEL chua-ro: ask the questions first (questions.md), no code.');
if (level === 'can-ba') die(8, 'LEVEL can-ba: plan for BA only (sda-app-plan), no push to a theme.');
if (level === 'lon' && config.dev.requireApprovalForLarge && !approval) {
  die(8, `LEVEL lon: needs the operator's approval of plan.md (${'state/approvals/dev-' + jobName + '.json'}, written by a human).`);
}

// 3. cumulative size over every run of this task
const workDirs = [];
const walk = (d, depth) => {
  if (depth > 3) return;
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (!statSync(p).isDirectory()) continue;
    if (e === 'work' && existsSync(join(p, '.git'))) workDirs.push(p);
    else if (/^r\d+$/.test(e) || e === 'draft') walk(p, depth + 1);
  }
};
walk(job, 0);
const changed = new Map(); // file → lines (max over runs: a later run redoes the same file from a fresh pull)
// Files equal to the live snapshot (.claude/skills/sda-core/scripts/sync-live.mjs) are content sync, not the task's code.
const liveWork = join(job, 'live', 'work');
const sameAsLive = (w, f) => {
  const a = join(w, f); const b = join(liveWork, f);
  return existsSync(a) && existsSync(b) && readFileSync(a, 'utf8') === readFileSync(b, 'utf8');
};
for (const w of workDirs) {
  const git = (...a) => execFileSync('git', ['-C', w, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const root = git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
  for (const l of git('diff', '--numstat', root).trim().split('\n').filter(Boolean)) {
    const [a, d, f] = l.split('\t');
    if (sameAsLive(w, f)) continue;
    changed.set(f, Math.max(changed.get(f) || 0, (a === '-' ? 0 : +a) + (d === '-' ? 0 : +d)));
  }
  for (const f of git('ls-files', '--others', '--exclude-standard').trim().split('\n').filter(Boolean)) {
    changed.set(f, Math.max(changed.get(f) || 0, readFileSync(join(w, f), 'utf8').split('\n').length));
  }
}
const files = changed.size;
const lines = [...changed.values()].reduce((a, b) => a + b, 0);
const maxFiles = approval?.maxFiles ?? config.dev.push.maxFiles;
const maxLines = approval?.maxLines ?? config.dev.push.maxLines;
if (files > maxFiles || lines > maxLines) {
  die(6, `TOO BIG for a dev task: ${files} file(s), ${lines} line(s) over ${workDirs.length} run(s) (limit ${maxFiles} / ${maxLines}).\n`
    + '→ reclassify as lon (classify.mjs --work …), write plan.md + ET and stop for the operator\'s approval.');
}
console.log(`DEV GUARD OK: theme ${theme} (not live), level ${level}${approval ? ` (approved by ${approval.by})` : ''}, ${files} file(s), ${lines} line(s) cumulative (limit ${maxFiles} / ${maxLines})`);
