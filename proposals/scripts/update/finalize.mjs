#!/usr/bin/env node
// Finish an update: check nothing is left unresolved, commit the merge, and export the
// complete theme (new version + store customizations + store data) to output/<store>-<version>/,
// ready for `shopify theme push`.
//
// Usage: node scripts/update/finalize.mjs --store=kizchann [--force]
//   --force  export even if validate / carry-over report errors (they are still printed)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, need, die } from './lib/args.mjs';
import { ROOT, TOOL_ROOT, storeContext, rel } from './lib/config.mjs';
import { git, gitOut, currentBranch } from './lib/git.mjs';
import { listThemeFiles } from './lib/theme-files.mjs';
import { compilePatterns } from './lib/ignore.mjs';

const args = parseArgs();
need(args, 'store');
const { store, tc, wt, src } = storeContext(String(args.store));
const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
if (!m) die(`worktree ${rel(wt)} is not on an update branch; run scripts/update/update.mjs first`);
const to = m[1];

const unmerged = gitOut(['diff', '--name-only', '--diff-filter=U'], { cwd: wt });
if (unmerged) die(`unresolved conflicts:\n  ${unmerged.split('\n').join('\n  ')}\nResolve them and "git add" each file.`);

const run = (script) => {
  const r = spawnSync(process.execPath, [path.join(TOOL_ROOT, 'scripts', 'update', script), `--store=${store.handle}`], { encoding: 'utf8', env: process.env });
  process.stdout.write(r.stdout.split('\n').filter((l) => !l.startsWith('Saved')).join('\n'));
  return r.status === 0;
};
console.log('▶ Checks');
const ok = [run('validate.mjs'), run('check-carryover.mjs')].every(Boolean);
if (!ok && !args.force) die('fix the errors above (or re-run with --force to export anyway)');

git(['add', '-A', '--', tc.srcDir], { cwd: wt });
const gitDir = gitOut(['rev-parse', '--git-dir'], { cwd: wt });
const merging = fs.existsSync(path.resolve(wt, gitDir, 'MERGE_HEAD'));
if (merging || gitOut(['diff', '--cached', '--name-only'], { cwd: wt })) {
  git(['commit', '--no-edit', '-m', `${store.handle}: ${tc.name} ${store.version} -> ${to}`], { cwd: wt });
}
const sha = gitOut(['rev-parse', '--short', 'HEAD'], { cwd: wt });

// Export: every file of the standard theme folders. .shopifyignore is NOT applied on purpose
// (vendor repos ignore templates/settings_data for development; a full theme needs them).
const out = path.join(ROOT, 'output', `${store.handle}-${to}`);
try {
  fs.rmSync(out, { recursive: true, force: true });
} catch (e) {
  // Windows locks a folder that a terminal (e.g. the one that just ran `shopify theme push`) has as cwd; empty it instead.
  if (!['EPERM', 'EBUSY'].includes(e.code)) throw e;
  for (const f of fs.readdirSync(out)) fs.rmSync(path.join(out, f), { recursive: true, force: true });
}
const excluded = compilePatterns(tc.pushExclude || []);
let n = 0;
for (const r of listThemeFiles(src)) {
  if (excluded(r)) continue;
  const dest = path.join(out, r);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(src, r), dest);
  n++;
}

const name = `${tc.name[0].toUpperCase()}${tc.name.slice(1)} ${to} - ${store.handle} (${sha})`;
console.log(`\n▶ Done: ${n} files → ${rel(out)}`);
console.log(`${tc.name} ${to} + customizations of ${store.handle} (base ${store.version}), commit ${sha}${ok ? '' : '  ⚠️ exported with errors'}`);
console.log('\nPush as a new unpublished theme:');
console.log(`  shopify theme push --store ${store.shop} --path "${out}" --unpublished --theme "${name}"`);

// Dev review page (published as an Artifact by the agent). A failure here must not undo the export.
console.log('');
const review = spawnSync(process.execPath, [path.join(TOOL_ROOT, 'scripts', 'update', 'review.mjs'), `--store=${store.handle}`], { encoding: 'utf8', env: process.env });
process.stdout.write(review.stdout);
if (review.status !== 0) console.log(`⚠️ review page not built: ${(review.stderr || '').trim()}`);
