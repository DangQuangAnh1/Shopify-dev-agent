#!/usr/bin/env node
// Keep the agent copy inside a project and the MAIN agent repo in step (nothing is committed or pushed).
//   node .claude/skills/sda-core/scripts/agent-sync.mjs status          what this copy changed in the agent itself
//   node .claude/skills/sda-core/scripts/agent-sync.mjs to-main          apply those changes to the main repo's working tree
//                                                                        (3-way; the operator reviews and commits there)
//   node .claude/skills/sda-core/scripts/agent-sync.mjs from-main        update this copy to the main repo's committed branch
//                                                                        (only when this copy has no unsynced changes)
// Main repo = this copy's `origin` when it is a local folder (git clone <main> <project>/.shopify-dev-agent), or --main <dir>.
// Only tracked agent files count; gitignored runtime data (jobs/, state/, config/agent.json, .env, project.local.json,
// node_modules) never moves. knowledge/ is tracked but committed by learnings-commit.mjs (main store when setup found the
// main repo, else this copy's own knowledge/ — push this copy to share it).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { ROOT } from './lib/root.mjs';
import { worktreeTree } from './lib/baseline.mjs';

const die = (code, msg) => { console.error(msg); process.exit(code); };
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const args = process.argv.slice(2);
const cmd = args[0];
const mi = args.indexOf('--main');

function mainRepo() {
  let m = mi >= 0 ? args[mi + 1] : null;
  if (!m) {
    try { m = git(ROOT, 'remote', 'get-url', 'origin').trim().replace(/^file:\/\//, ''); } catch { /* none */ }
  }
  if (!m || !isAbsolute(m) || !existsSync(join(m, '.git'))) die(2, 'main agent repo not found: pass --main <dir> (a local git folder)');
  if (resolve(m) === resolve(ROOT)) die(2, 'this IS the main repo — run agent-sync in the copy inside a project');
  return resolve(m);
}

// Changes of this copy vs its HEAD (tracked + new non-ignored files).
function localChanges() {
  const head = git(ROOT, 'rev-parse', 'HEAD').trim();
  const tree = worktreeTree(ROOT);
  const files = git(ROOT, 'diff-tree', '-r', '--name-status', `${head}^{tree}`, tree).trim().split('\n').filter(Boolean);
  return { head, tree, files, patch: () => git(ROOT, 'diff', '--binary', `${head}^{tree}`, tree) };
}

function status() {
  const c = localChanges();
  console.log(c.files.length ? `UNSYNCED agent changes (${c.files.length}) since ${c.head.slice(0, 8)}:\n  ${c.files.join('\n  ')}` : 'NO agent changes in this copy.');
  if (existsSync(join(ROOT, 'project.local.json'))) console.log('(project mode — run `agent-sync.mjs to-main` to bring them to the main repo)');
}

function toMain() {
  const main = mainRepo();
  const c = localChanges();
  if (!c.files.length) { console.log('NOTHING to sync.'); return; }
  try { git(main, 'cat-file', '-e', `${c.head}^{commit}`); } catch {
    die(3, `the main repo does not have this copy's base commit ${c.head.slice(0, 8)} — run from-main first (or fetch).`);
  }
  const tmp = mkdtempSync(join(tmpdir(), 'sda-sync-'));
  try {
    const patch = join(tmp, 'agent.patch');
    writeFileSync(patch, c.patch());
    const r = spawnSync('git', ['-C', main, 'apply', '--3way', '--whitespace=nowarn', patch], { encoding: 'utf8' });
    if (r.status !== 0) die(4, `CONFLICT applying to ${main}:\n${(r.stderr || '').trim()}\nResolve in the main repo, nothing was committed.`);
    console.log(`SYNCED ${c.files.length} file(s) into ${main} (working tree, NOT committed):\n  ${c.files.join('\n  ')}`);
    console.log(`Review there: git -C ${main} diff — then commit. After that: agent-sync.mjs from-main in this copy.`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

function fromMain() {
  const main = mainRepo();
  const branch = git(ROOT, 'rev-parse', '--abbrev-ref', 'HEAD').trim();
  git(ROOT, 'fetch', '-q', main, branch);
  const target = git(ROOT, 'rev-parse', 'FETCH_HEAD').trim();
  const c = localChanges();
  // Files already brought to main and committed there are identical in FETCH_HEAD → drop them here, then fast-forward.
  const blob = (tree, p) => { try { return git(ROOT, 'rev-parse', `${tree}:${p}`).trim(); } catch { return null; } };
  const still = c.files.map((f) => f.split('\t').pop()).filter((p) => blob(target, p) !== blob(c.tree, p));
  if (still.length) die(5, `this copy has changes the main branch does not have yet:\n  ${still.join('\n  ')}\nRun to-main, commit in the main repo, then from-main.`);
  for (const f of c.files) {
    const path = f.split('\t').pop();
    spawnSync('git', ['-C', ROOT, 'checkout', '-q', 'HEAD', '--', path]);         // tracked edits
    if (f.startsWith('A')) rmSync(join(ROOT, path), { force: true });              // new files (come back with the merge)
  }
  git(ROOT, 'merge', '-q', '--ff-only', target);
  console.log(`UPDATED to ${branch} @ ${target.slice(0, 8)} from ${main}`);
}

const cmds = { status, 'to-main': toMain, 'from-main': fromMain };
if (!cmds[cmd]) die(2, 'usage: agent-sync.mjs status | to-main | from-main [--main <dir>]');
cmds[cmd]();
