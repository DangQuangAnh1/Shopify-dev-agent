#!/usr/bin/env node
// One-shot start of a theme update:
//   1. pull the store theme (Shopify CLI)          4. branch store/<store> = <base tag> + pulled code
//   2. detect theme (Eurus/Maximize) and version   5. merge vendor tag <version> into update/<store>/<version>
//   3. confirm the base tag by code distance       6. classify changes, apply data rename rules, validate
// Then: resolve conflicts (agent) and run scripts/update/finalize.mjs to get the ready-to-push folder.
//
// Usage:
//   node scripts/update/update.mjs --store=kizchann --pull=189679993196 [--push=<theme id>] [--version=10.3.0]
//        --pull <id>        theme to read the store's code and data from (may be the live theme: only pulled).
//                           --theme is an alias.
//        --push <id>        theme the result will be pushed into: the unpublished "Updated copy of ..."
//                           Shopify creates with the admin Update button. Checked now, saved in store.json
//                           (pushThemeId) for push.mjs.
//        --version <x.y.z>  target version. Default: the --push theme's version, else the latest vendor tag.
//        [--pulled <dir>]   use an already downloaded theme folder instead of pulling
//        [--base <x.y.z>]   force the base version (default: detected from the theme + code distance)
//        [--fresh]          discard an existing update for this store/version and start over
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, need, die } from './lib/args.mjs';
import { ROOT, TOOL_ROOT, rel, readJson, themeConfig, storeFile, updateDir, writeJson } from './lib/config.mjs';
import { git, refExists, tagRef, versionTags, compareVersions, currentBranch } from './lib/git.mjs';
import { readThemeInfo } from './lib/theme-files.mjs';
import { loadShopifyIgnore } from './lib/ignore.mjs';
import { syncLiveInto } from './lib/sync.mjs';
import { rankBases, formatRanking } from './lib/base.mjs';
import { ensureWorkspace } from './lib/workspace.mjs';
import { analyzeUpdate } from './lib/analyze.mjs';
import { listThemes, remoteThemeInfo } from './lib/shopify.mjs';

const args = parseArgs();
need(args, 'store');
const shop = String(args.store).includes('.') ? String(args.store).replace(/^https?:\/\//, '').replace(/\/.*$/, '') : `${args.store}.myshopify.com`;
const handle = shop.split('.')[0].toLowerCase();
const opt = (k) => (args[k] && args[k] !== true ? String(args[k]) : null);
const themeId = opt('pull') || opt('theme');
const pushId = opt('push');
const step = (s) => console.log(`\n▶ ${s}`);

// 0. Push target: checked before any work, so a wrong id fails now and not after resolving -----------
let pushInfo = null;
if (pushId) {
  step(`Check push target ${pushId}`);
  if (pushId === themeId) die('--push must be another theme than --pull (the source stays untouched as the backup)');
  const t = listThemes(shop).find((x) => String(x.id) === pushId);
  if (!t) die(`theme ${pushId} not found on ${shop}`);
  if (t.role !== 'unpublished') die(`theme ${pushId} "${t.name}" is ${t.role}: --push must be an unpublished theme (the "Updated copy of ..." Shopify creates with the admin Update button)`);
  try {
    pushInfo = remoteThemeInfo(shop, pushId);
  } catch (e) {
    die(e.message);
  }
  console.log(`Push target: ${pushId} "${t.name}" (${pushInfo.name} ${pushInfo.version})`);
}

// 1. Pull ------------------------------------------------------------------
let pulled;
if (args.pulled) {
  pulled = path.resolve(String(args.pulled));
} else {
  if (!themeId) die('missing --pull=<theme id> (or --pulled <dir>)');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  pulled = path.join(ROOT, 'workspaces', 'pulls', handle, `${themeId}-${stamp}`);
  fs.mkdirSync(pulled, { recursive: true });
  step(`Pull theme ${themeId} from ${shop}`);
  const cmd = `shopify theme pull --store ${shop} --theme ${themeId} --path "${pulled}"`;
  console.log(cmd);
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true, timeout: 20 * 60 * 1000 });
  if (r.status !== 0) die(`theme pull failed. Log in with "shopify theme list --store ${shop}" in a terminal, or download the theme zip from Shopify admin, unzip it and pass --pulled <folder>`);
}
if (!fs.existsSync(path.join(pulled, 'layout', 'theme.liquid'))) die(`${pulled} is not a theme folder (no layout/theme.liquid)`);

// 2. Detect theme + version --------------------------------------------------
const info = readThemeInfo(pulled);
if (!info?.name) die('cannot read theme_info from config/settings_schema.json');
const all = readJson(path.join(ROOT, 'config', 'themes.json'));
const key = Object.keys(all).find((k) => k.toLowerCase() === info.name.toLowerCase() || (all[k].themeNames || []).some((n) => n.toLowerCase() === info.name.toLowerCase()));
if (!key) die(`theme "${info.name}" is not configured in config/themes.json`);
const tc = themeConfig(key);

ensureWorkspace(tc);
const repo = tc.repo;
const tags = versionTags(repo);
let to;
if (opt('version')) to = opt('version').replace(/^v/, '');
else if (pushInfo && compareVersions(pushInfo.version, info.version) > 0) to = pushInfo.version; // an "Updated copy" already on a newer version
else {
  to = tags[tags.length - 1];
  console.log(`No --version: using the latest ${tc.name} tag ${to} (tags can lag a release; pass --version to choose)`);
}
console.log(`Theme: ${info.name} ${info.version} (${shop}${themeId ? `, theme ${themeId}` : ''}) → target ${to}`);
if (!refExists(repo, tagRef(to))) die(`tag ${to} not found in the ${tc.name} repo (latest: ${tags[tags.length - 1]})`);
// The push target must be the same theme family (Eurus/Maximize). Its version does not matter: pushing the updated
// code replaces it (e.g. a 9.1.0 duplicate becomes 10.4.1). Only Shopify's "Updated copy" keeps the Theme Store link.
if (pushInfo && String(pushInfo.name).toLowerCase() !== tc.name.toLowerCase())
  die(`push theme ${pushId} is ${pushInfo.name}, not ${tc.name}: refusing to overwrite a different theme`);
if (pushInfo && pushInfo.version !== to)
  console.log(`Note: push theme ${pushId} is ${pushInfo.name} ${pushInfo.version}; it will be overwritten with ${to}.`);

// 3–4. Store branch from the base tag ----------------------------------------
const storeBranch = `store/${handle}`;
const updateBranch = `update/${handle}/${to}`;
const wt = path.join(tc.worktrees, handle);

if (refExists(repo, `refs/heads/${updateBranch}`) && !args.fresh) {
  const where = fs.existsSync(wt) ? currentBranch(wt) : '(no worktree)';
  if (pushId && fs.existsSync(storeFile(handle))) {
    writeJson(storeFile(handle), { ...readJson(storeFile(handle)), pushThemeId: pushId });
    console.log(`Saved push target ${pushId} in store.json for push.mjs.`);
  }
  die(`an update ${handle} → ${to} already exists (worktree on ${where}).\n` +
      `  Continue it: resolve conflicts in ${rel(wt)} then run node scripts/update/finalize.mjs --store=${handle}\n` +
      `  Or restart from a fresh pull: add --fresh`);
}

function buildStoreBranch(baseTag) {
  if (fs.existsSync(wt)) {
    git(['worktree', 'remove', '--force', wt], { cwd: repo, allowFail: true });
    fs.rmSync(wt, { recursive: true, force: true });
  }
  git(['worktree', 'prune'], { cwd: repo });
  for (const b of [storeBranch, updateBranch]) if (refExists(repo, `refs/heads/${b}`)) git(['branch', '-D', b], { cwd: repo });
  fs.mkdirSync(tc.worktrees, { recursive: true });
  git(['worktree', 'add', '-b', storeBranch, wt, tagRef(baseTag)], { cwd: repo });
  const src = path.join(wt, tc.srcDir);
  const res = syncLiveInto({ pulledDir: pulled, srcAbs: src, isIgnored: loadShopifyIgnore([wt, src]) });
  git(['add', '-A', '--', tc.srcDir], { cwd: wt });
  git(['commit', '--allow-empty', '-m', `${handle}: live theme ${themeId || ''} on ${baseTag}`.replace('  ', ' ')], { cwd: wt });
  return res;
}

let base = args.base ? String(args.base) : info.version;
if (!tags.includes(base)) {
  const lower = tags.filter((t) => compareVersions(t, base) <= 0).pop() || tags[0];
  console.log(`WARNING: no tag ${base}; starting from ${lower}`);
  base = lower;
}
if (compareVersions(to, base) <= 0) die(`target ${to} is not newer than the store's version ${base}`);

step(`Diff store vs ${tc.name} ${base}`);
buildStoreBranch(base);
const ranking = rankBases(repo, storeBranch, tc.srcDir, { around: base });
console.log(formatRanking(ranking.slice(0, 5), base));
const best = ranking[0];
const declared = ranking.find((r) => r.tag === base);
if (!args.base && best && best.tag !== base && declared && best.lines < declared.lines * 0.5) {
  console.log(`Code is much closer to ${best.tag} than to ${base}: using ${best.tag} as the base.`);
  base = best.tag;
  if (compareVersions(to, base) <= 0) die(`target ${to} is not newer than the detected base ${base}`);
  buildStoreBranch(base);
}
const stat = git(['diff', '--shortstat', tagRef(base), storeBranch, '--', tc.srcDir], { cwd: repo }).out.trim();
console.log(`Customizations vs ${base}: ${stat || 'none'}`);

writeJson(storeFile(handle), {
  handle, shop, theme: tc.name, themeId, pushThemeId: pushId, version: base, target: to, branch: storeBranch,
  pulled: rel(pulled), updatedAt: new Date().toISOString(),
});
const reg = path.join(ROOT, 'stores', handle, 'CUSTOMIZATIONS.md');
if (!fs.existsSync(reg)) {
  const tpl = fs.readFileSync(path.join(TOOL_ROOT, '.claude', 'skills', 'theme-update', 'templates', 'CUSTOMIZATIONS.md'), 'utf8');
  fs.writeFileSync(reg, tpl.replaceAll('{{handle}}', handle).replaceAll('{{theme}}', tc.name).replaceAll('{{version}}', base));
}

// 5. Merge the new version ----------------------------------------------------
step(`Merge ${tc.name} ${to}`);
git(['checkout', '-b', updateBranch], { cwd: wt });
const merge = git(['merge', '--no-ff', '--no-commit', '-m', `${handle}: ${tc.name} ${base} -> ${to}`, tagRef(to)], { cwd: wt, allowFail: true });
const outDir = updateDir(handle, to);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'merge.log'), merge.out + merge.err);

// 6. Classify, data rules, validate ------------------------------------------------
const store = readJson(storeFile(handle));
const a = analyzeUpdate({ tc, wt, store, from: base, to, branch: updateBranch, outDir });
const node = (script) => spawnSync(process.execPath, [path.join(TOOL_ROOT, 'scripts', 'update', script), `--store=${handle}`], { encoding: 'utf8', env: process.env });
const mig = node('migrate-data.mjs');
if (!/Nothing to do|^0 change/m.test(mig.stdout)) process.stdout.write(mig.stdout);

console.log('\n' + Object.entries(a.counts).filter(([, n]) => n).map(([k, n]) => `  ${k.padEnd(15)} ${n}`).join('\n'));
const v = node('validate.mjs');
console.log(v.stdout.split('\n').filter((l) => l && !l.startsWith('Saved')).join('\n'));

step('Next');
console.log(`Working folder : ${rel(path.join(wt, tc.srcDir))}`);
console.log(`Analysis       : ${rel(path.join(outDir, 'ANALYSIS.md'))}`);
if (a.counts.conflict) console.log(`Resolve ${a.counts.conflict} conflict(s), review the rest, then: node scripts/update/finalize.mjs --store=${handle}`);
else console.log(`No conflicts. Review merged-review items, then: node scripts/update/finalize.mjs --store=${handle}`);
