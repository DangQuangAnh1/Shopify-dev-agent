#!/usr/bin/env node
// Close the "learn" step of a task: check the experience store and COMMIT it (never push — Ánh pushes).
//   node .claude/skills/sda-core/scripts/learnings-commit.mjs <job_dir> [--task <KEY>] [--store <dir>]
// The store (config learnings.repoPath, default <agent>/knowledge) is TRACKED in the agent repo, so lessons travel
// with every clone of the agent. This script:
//   1. requires the task's row in <store>/projects/<prefix>/index.md (skill sda-learnings 2a) — every task, lesson or not;
//   2. runs learnings-check.mjs on the whole store (no customer data, valid frontmatter);
//   3. `git add` + `git commit -- <store>` in the repo that holds the store (only store paths, other changes untouched);
//   4. writes <job_dir>/learn.json { task, store, commit, files } — handoff.mjs requires it.
// Exit 0 ok (also when nothing changed since the last commit) · 2 usage / store missing · 3 task row missing ·
// 4 learnings-check failed · 5 git failed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib/root.mjs';
import { get } from './config.mjs';

const die = (code, msg) => { console.error(`LEARN-COMMIT: ${msg}`); process.exit(code); };
const args = process.argv.slice(2);
const jobArg = args.find((a, i) => !a.startsWith('--') && !['--task', '--store'].includes(args[i - 1]));
if (!jobArg) die(2, 'usage: learnings-commit.mjs <job_dir> [--task <KEY>]');
const job = resolve(jobArg);
if (!existsSync(job)) die(2, `job dir not found: ${job}`);
const ti = args.indexOf('--task');
// Job folder name = <TASK>-<CMT> (or just <TASK>); a task key is "<PREFIX>-<number>".
const task = ti >= 0 ? args[ti + 1] : (basename(job).match(/^([A-Za-z0-9]+-\d+)/) || [])[1];
if (!task) die(2, `cannot read the task key from "${basename(job)}" — pass --task <KEY>`);
const prefix = task.replace(/-\d+$/, '');

const si = args.indexOf('--store');
const repoPath = (si >= 0 && args[si + 1]) || get('learnings.repoPath') || 'knowledge';
const store = isAbsolute(repoPath) ? repoPath : join(ROOT, repoPath);
if (!existsSync(store)) die(2, `store missing: ${store} — git pull the agent repo (knowledge/ is tracked) or run learnings-init.mjs`);

// 1. task row
const index = join(store, 'projects', prefix, 'index.md');
const rowRe = new RegExp(`^\\|\\s*${task.replace(/[-]/g, '\\-')}(#|\\s|\\|)`, 'm');
if (!existsSync(index) || !rowRe.test(readFileSync(index, 'utf8'))) {
  die(3, `no row for ${task} in ${relative(ROOT, index) || index} — add it (skill sda-learnings 2a), lesson or not.`);
}

// 2. store check
const here = dirname(fileURLToPath(import.meta.url));
const chk = spawnSync(process.execPath, [join(here, 'learnings-check.mjs'), store], { encoding: 'utf8' });
if (chk.status !== 0) die(4, `learnings-check failed:\n${(chk.stdout + chk.stderr).trim()}`);

// 3. commit only the store
const git = (...a) => spawnSync('git', a, { encoding: 'utf8' });
const top = git('-C', store, 'rev-parse', '--show-toplevel');
if (top.status !== 0) die(5, `${store} is not inside a git repo`);
const repo = top.stdout.trim();
const rel = relative(repo, store) || '.';
const add = git('-C', repo, 'add', '--', rel);
if (add.status !== 0) die(5, `git add failed: ${add.stderr.trim()}`);
const staged = git('-C', repo, 'diff', '--cached', '--name-only', '--', rel).stdout.split('\n').filter(Boolean);
let commit = git('-C', repo, 'rev-parse', 'HEAD').stdout.trim() || null;
if (staged.length) {
  const msg = `learn: ${task} (${staged.length} file${staged.length > 1 ? 's' : ''})`;
  const ident = git('-C', repo, 'config', 'user.email').stdout.trim() ? [] : ['-c', 'user.name=sda-agent', '-c', 'user.email=sda-agent@local'];
  const c = git('-C', repo, ...ident, 'commit', '-q', '-m', msg, '--', rel);
  if (c.status !== 0) die(5, `git commit failed: ${(c.stderr || c.stdout).trim()}`);
  commit = git('-C', repo, 'rev-parse', 'HEAD').stdout.trim();
}
const dirty = git('-C', repo, 'status', '--porcelain', '--', rel).stdout.trim();
if (dirty) die(5, `store still has uncommitted changes:\n${dirty}`);

writeFileSync(join(job, 'learn.json'), JSON.stringify({ task, store, repo, commit, files: staged, at: new Date().toISOString() }, null, 2) + '\n');
console.log(staged.length
  ? `LEARN COMMITTED ${commit.slice(0, 8)} in ${repo}: ${staged.join(', ')} — not pushed (Ánh pushes)`
  : `LEARN OK: nothing new to commit (store clean at ${commit ? commit.slice(0, 8) : 'no commit'})`);
