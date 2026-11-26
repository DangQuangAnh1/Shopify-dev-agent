// What a task changed, measured against its baseline.
// - Pulled work dir (jobs/<JOB>/work): baseline = the first commit of that work repo (the pull).
// - Project mode (jobs/<JOB>/project.json, see project.mjs): baseline = the TREE of the project's working tree at task start
//   (tracked + untracked, ignored files excluded), so Ánh's own uncommitted edits made before the task are not counted.
// Trees are built with a throw-away index (GIT_INDEX_FILE) — the project's real index, HEAD and branches are never touched.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const git = (dir, args, env) => execFileSync('git', ['-C', dir, ...args], {
  encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: env ? { ...process.env, ...env } : process.env,
});

// Tree object of the current working tree (tracked + untracked, honouring .gitignore and .git/info/exclude).
export function worktreeTree(dir) {
  const tmp = mkdtempSync(join(tmpdir(), 'sda-idx-'));
  const env = { GIT_INDEX_FILE: join(tmp, 'index') };
  try {
    git(dir, ['add', '-A', '--', '.'], env);
    return git(dir, ['write-tree'], env).trim();
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

export const projectInfo = (job) => {
  const p = job && join(job, 'project.json');
  return p && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
};

// { dir, from, to, files: Map(file → changed lines), diff() } for a job (project mode) or a pulled work dir.
export function changes({ job, work }) {
  const proj = projectInfo(job);
  if (proj) {
    const to = worktreeTree(proj.projectDir);
    return fromTrees(proj.projectDir, proj.baselineTree, to);
  }
  const root = git(work, ['rev-list', '--max-parents=0', 'HEAD']).trim().split('\n').pop();
  return fromTrees(work, root, worktreeTree(work));
}

function fromTrees(dir, from, to) {
  const files = new Map();
  for (const l of git(dir, ['diff-tree', '-r', '--numstat', from, to]).trim().split('\n').filter(Boolean)) {
    const [a, d, f] = l.split('\t');
    files.set(f, (a === '-' ? 0 : +a) + (d === '-' ? 0 : +d));
  }
  return { dir, from, to, files, diff: () => git(dir, ['diff', '--no-color', from, to]) };
}

// Content of a file in a tree (null when absent).
export function showFile(dir, tree, file) {
  try { return git(dir, ['show', `${tree}:${file}`]); } catch { return null; }
}
