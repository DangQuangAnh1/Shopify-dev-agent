// Level + size limits of a dev task (used by dev-guard.mjs before a push and by project.mjs guard in project mode).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { changes } from './baseline.mjs';

// Top job dir (a re-run dir r2/r3 counts with its task).
export const topJob = (job) => (/^r\d+$/.test(basename(job)) ? dirname(job) : job);

export function approvalOf(root, job) {
  const p = join(root, 'state', 'approvals', `dev-${basename(job)}.json`);
  return { path: `state/approvals/dev-${basename(job)}.json`, data: existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null };
}

// → { code: 0 } or { code: 8, msg }
export function checkLevel(job, approval, config) {
  const cPath = join(job, 'classify.json');
  if (!existsSync(cPath)) return { code: 8, msg: 'NO CLASSIFY: run classify.mjs for this job first.' };
  const { level } = JSON.parse(readFileSync(cPath, 'utf8'));
  if (level === 'chua-ro') return { code: 8, msg: 'LEVEL chua-ro: ask the questions first (questions.md), no code.', level };
  if (level === 'can-ba') return { code: 8, msg: 'LEVEL can-ba: plan for BA only (sda-app-plan), no theme code.', level };
  if (level === 'lon' && config.dev.requireApprovalForLarge && !approval.data) {
    return { code: 8, msg: `LEVEL lon: needs the operator's approval of plan.md (${approval.path}, written by a human).`, level };
  }
  return { code: 0, level };
}

// Changed files of the whole task: project mode → vs the project baseline; pulled mode → every run's work dir
// (work, r2/work, draft/work…), files equal to the live snapshot (sync-live) not counted.
export function taskChanges(job) {
  if (existsSync(join(job, 'project.json'))) {
    const c = changes({ job });
    return { files: c.files, runs: 1 };
  }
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
  const liveWork = join(job, 'live', 'work');
  const sameAsLive = (w, f) => {
    const a = join(w, f); const b = join(liveWork, f);
    return existsSync(a) && existsSync(b) && readFileSync(a, 'utf8') === readFileSync(b, 'utf8');
  };
  const files = new Map(); // max over runs: a later run redoes the same file from a fresh pull
  for (const w of workDirs) {
    for (const [f, n] of changes({ work: w }).files) {
      if (sameAsLive(w, f)) continue;
      files.set(f, Math.max(files.get(f) || 0, n));
    }
  }
  return { files, runs: workDirs.length };
}

// → { code: 0|6, msg, files, lines, maxFiles, maxLines }
export function checkSize(job, approval, config) {
  const { files, runs } = taskChanges(job);
  const n = files.size;
  const lines = [...files.values()].reduce((a, b) => a + b, 0);
  const maxFiles = approval.data?.maxFiles ?? config.dev.push.maxFiles;
  const maxLines = approval.data?.maxLines ?? config.dev.push.maxLines;
  if (n > maxFiles || lines > maxLines) {
    return { code: 6, files: n, lines, maxFiles, maxLines,
      msg: `TOO BIG for a dev task: ${n} file(s), ${lines} line(s) over ${runs} run(s) (limit ${maxFiles} / ${maxLines}).\n`
        + '→ reclassify as lon (classify.mjs --work …), write plan.md + ET and stop for the operator\'s approval.' };
  }
  return { code: 0, files: n, lines, maxFiles, maxLines };
}
