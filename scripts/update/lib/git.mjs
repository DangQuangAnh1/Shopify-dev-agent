import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function git(args, { cwd, allowFail = false, env, input } = {}) {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
    input,
    maxBuffer: 1024 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(' ')} failed (${r.status}) in ${cwd}:\n${r.stderr || r.stdout}`);
  }
  return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '' };
}

export const gitOut = (args, opts) => git(args, opts).out.trim();

export function refExists(repo, ref) {
  return git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { cwd: repo, allowFail: true }).code === 0;
}

export const tagRef = (version) => `refs/tags/${version}`;

/** File content at ref, or null if absent. */
export function showFile(repo, ref, filePath) {
  const r = git(['show', `${ref}:${filePath}`], { cwd: repo, allowFail: true });
  return r.code === 0 ? r.out : null;
}

/** Materialize the full tree of `ref` into destDir without touching the repo index or worktree. */
export function exportRef(repo, ref, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const idx = path.join(os.tmpdir(), `theme-agent-idx-${process.pid}-${Date.now()}`);
  const env = { GIT_INDEX_FILE: idx };
  try {
    git(['read-tree', ref], { cwd: repo, env });
    git(['checkout-index', '-a', '-f', `--prefix=${path.resolve(destDir).replace(/\\/g, '/')}/`], { cwd: repo, env });
  } finally {
    fs.rmSync(idx, { force: true });
  }
}

/** Version tags (x.y.z), sorted ascending. */
export function versionTags(repo) {
  return gitOut(['tag', '-l'], { cwd: repo })
    .split('\n')
    .map((s) => s.trim())
    .filter((t) => /^v?\d+\.\d+\.\d+$/.test(t))
    .sort(compareVersions);
}

export function compareVersions(a, b) {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

/** Parse `git diff --name-status -z` output into [{status, path, oldPath?, score?}] */
export function parseNameStatusZ(out) {
  const parts = out.split('\0').filter((s) => s !== '');
  const res = [];
  for (let i = 0; i < parts.length; ) {
    const code = parts[i++];
    const status = code[0];
    if (status === 'R' || status === 'C') {
      const oldPath = parts[i++];
      const p = parts[i++];
      res.push({ status, score: Number(code.slice(1)) || 0, oldPath, path: p });
    } else {
      res.push({ status, path: parts[i++] });
    }
  }
  return res;
}

export function isClean(wt) {
  return gitOut(['status', '--porcelain'], { cwd: wt }) === '';
}

export function currentBranch(wt) {
  return gitOut(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: wt });
}
