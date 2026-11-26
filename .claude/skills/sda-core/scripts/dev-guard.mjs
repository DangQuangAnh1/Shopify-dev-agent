#!/usr/bin/env node
// Extra checks before ANY push of a dev task (run BEFORE scripts/push-guard.sh and scripts/theme-push.sh).
//   node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <theme_id> <job_dir>
// Exit codes:
//   0 ok to push to this dev theme
//   9 project mode (jobs/<JOB>/project.json): the agent edits the project folder and NEVER pushes a theme
//   7 the theme is LIVE (dev.pushToLive is false) → never push; use/create a dev theme
//   8 the job's level does not allow code yet (no classify.json, chua-ro, can-ba, or lon without approval)
//   6 cumulative change of the task (all runs: work, r2/work, …) is over dev.push.maxFiles / maxLines
//     and no operator approval raises the limit
//   2 usage / errors
// Operator approval of a Lớn task (written by a HUMAN, the agent cannot write under state/approvals/):
//   state/approvals/dev-<JOB>.json  {"by": "Ánh", "maxFiles": 25, "maxLines": 900, "at": "…"}
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { config } from './config.mjs';
import { ROOT } from './lib/root.mjs';
import { topJob, approvalOf, checkLevel, checkSize } from './lib/limits.mjs';

const die = (code, msg) => { console.error(msg); process.exit(code); };

const [store, theme, jobArg] = process.argv.slice(2);
if (!store || !/^\d+$/.test(theme || '') || !jobArg) die(2, 'usage: node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <theme_id> <job_dir>');
if (!existsSync(resolve(jobArg))) die(2, `job dir not found: ${jobArg}`);
const job = topJob(resolve(jobArg));

// 0. project mode: no theme push at all
if (existsSync(join(job, 'project.json')) || existsSync(join(ROOT, 'project.local.json'))) {
  die(9, 'PROJECT MODE: the agent edits the project folder only and never pushes a theme. '
    + 'Check with: node .claude/skills/sda-core/scripts/project.mjs preview <job> --content dev|live');
}

// 1. never live
if (!config.dev.pushToLive) {
  const r = spawnSync('bash', [join(ROOT, 'scripts', 'theme-info.sh'), store, theme], { encoding: 'utf8' });
  if (r.status !== 0) die(2, `cannot read the role of theme ${theme}: ${(r.stderr || '').trim()}`);
  if (r.stdout.trim() === 'live') die(7, `LIVE THEME: dev tasks never push to live (theme ${theme}). Work on a dev/unpublished theme.`);
}

// 2. level, 3. cumulative size over every run of this task
const approval = approvalOf(ROOT, job);
const lv = checkLevel(job, approval, config);
if (lv.code) die(lv.code, lv.msg);
const sz = checkSize(job, approval, config);
if (sz.code) die(sz.code, sz.msg);
console.log(`DEV GUARD OK: theme ${theme} (not live), level ${lv.level}${approval.data ? ` (approved by ${approval.data.by})` : ''}, ${sz.files} file(s), ${sz.lines} line(s) cumulative (limit ${sz.maxFiles} / ${sz.maxLines})`);
