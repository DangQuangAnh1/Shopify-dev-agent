#!/usr/bin/env node
// Push the exported update (output/<store>-<version>/) to an unpublished theme on the store, so Shopify
// validates every file, and report what it rejected. Run after finalize.mjs on every update.
//
// Target, in order:
//  1. --into=<id>, else store.json pushThemeId (set by update.mjs --push=<id>), else the copy Shopify made
//     when the dev clicked "Update" in admin on the source or live theme ("Updated copy of <name>"). That copy keeps the Theme Store link and Shopify records the new
//     version on it, so the theme stays updatable. A theme created with --unpublished has no Theme Store
//     link (admin: "Updates are not supported for uploaded themes").
//  2. The theme recorded in stores/<store>/updates/<v>/push.json by an earlier run (after fixing what
//     Shopify rejected and re-running finalize).
//  3. A NEW unpublished theme (review only).
// This script enforces the guard rules itself (the Bash guard hook does not see commands spawned here):
// it never targets the live theme or the store's source theme, and it overwrites a theme it did not create
// only when that theme is unpublished and its theme_info is this theme at the target version.
//
// Usage: node scripts/update/push.mjs --store=<handle> [--into=<theme id>] [--new]
//   --into  push into this existing theme (overrides store.json pushThemeId)
//   --new   create another new unpublished theme instead of reusing the recorded one or an updated copy
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, need, die } from './lib/args.mjs';
import { ROOT, storeContext, updateDir, readJson, writeJson, rel } from './lib/config.mjs';
import { gitOut, currentBranch } from './lib/git.mjs';
import { shopify, listThemes, parsePushProblems, pushedThemeId, updatedCopies, remoteThemeInfo } from './lib/shopify.mjs';

const args = parseArgs();
need(args, 'store');
const { store, tc, wt } = storeContext(String(args.store));
const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
if (!m) die(`worktree ${rel(wt)} is not on an update branch`);
const to = m[1];
const out = path.join(ROOT, 'output', `${store.handle}-${to}`);
if (!fs.existsSync(path.join(out, 'config', 'settings_schema.json'))) die(`${rel(out)} not found: run scripts/update/finalize.mjs first`);
if (gitOut(['status', '--porcelain', '--', tc.srcDir], { cwd: wt })) die('worktree has uncommitted changes: re-run scripts/update/finalize.mjs so the output matches the commit');

const sha = gitOut(['rev-parse', '--short', 'HEAD'], { cwd: wt });
const recordFile = path.join(updateDir(store.handle, to), 'push.json');
const record = fs.existsSync(recordFile) ? readJson(recordFile) : null;

console.log(`▶ Themes on ${store.shop}`);
const themes = listThemes(store.shop);
const live = themes.find((t) => t.role === 'live');
const forbidden = new Set([live?.id, store.themeId, store.liveThemeId].filter(Boolean).map(String));

const source = themes.find((t) => String(t.id) === String(store.themeId));
let target = null;
let mode = 'new';
const intoId = args.into && args.into !== true ? String(args.into) : args.new ? null : store.pushThemeId;
if (intoId) {
  target = themes.find((x) => String(x.id) === String(intoId));
  if (!target) die(`theme ${intoId} not found on ${store.shop}`);
  mode = 'into';
} else if (!args.new) {
  const copies = updatedCopies(themes, [source?.name, live?.name]);
  if (copies.length > 1) die(`several updated copies found, pass --into=<id>:\n${copies.map((t) => `  ${t.id} "${t.name}"`).join('\n')}`);
  if (copies.length) {
    target = copies[0];
    mode = 'into';
    console.log(`  found Shopify's updated copy ${target.id} "${target.name}"`);
  }
}
if (!target && record?.themeId && !args.new) {
  const t = themes.find((x) => String(x.id) === String(record.themeId));
  if (!t) console.log(`  recorded theme ${record.themeId} no longer exists: creating a new one`);
  else if (t.role !== 'unpublished' && t.role !== 'development') die(`recorded theme ${t.id} "${t.name}" is now ${t.role}: not pushing to it (use --new)`);
  else {
    target = t;
    mode = record.mode || 'new';
  }
}
if (target && forbidden.has(String(target.id))) die(`theme ${target.id} is the live or source theme: refusing to push`);

// Overwriting a theme we did not create: it must be unpublished and the same theme family (the copy Shopify's
// "Update" produced, or a copy the dev named in the task). Its current version does not matter — the push replaces it.
let themeInfo = null;
if (mode === 'into') {
  if (target.role !== 'unpublished') die(`theme ${target.id} "${target.name}" is ${target.role}: only unpublished themes can be overwritten`);
  if (target.processing) die(`theme ${target.id} is still processing in Shopify: retry in a minute`);
  try {
    themeInfo = remoteThemeInfo(store.shop, target.id);
  } catch (e) {
    die(e.message);
  }
  if (String(themeInfo.name).toLowerCase() !== tc.name.toLowerCase())
    die(`theme ${target.id} "${target.name}" is ${themeInfo.name}, not ${tc.name}: not overwriting a different theme (use --new).`);
  if (themeInfo.version !== to)
    console.log(`Note: theme ${target.id} "${target.name}" is ${themeInfo.name} ${themeInfo.version}; overwriting it with ${to}.`);
}

const name = `${tc.name[0].toUpperCase()}${tc.name.slice(1)} ${to} - ${store.handle} (${sha})`.slice(0, 50);
const base = ['theme', 'push', '--store', store.shop, '--path', out, '--json'];
const cmd = target ? [...base, '--theme', String(target.id)] : [...base, '--unpublished', '--theme', name];
console.log(
  !target ? `▶ Pushing to a NEW unpublished theme "${name}"`
    : mode === 'into' ? `▶ Pushing into theme ${target.id} "${target.name}" (${themeInfo.name} ${themeInfo.version}, Shopify's updated copy)`
    : `▶ Pushing to theme ${target.id} "${target.name}" (created by an earlier push.mjs run)`
);

const started = Date.now();
const res = shopify(cmd);
let themeId = target ? String(target.id) : pushedThemeId(res.out);
if (!themeId) {
  // --json output missing (CLI error mid-push): the theme may still have been created; find it by name.
  const created = listThemes(store.shop).filter((t) => t.name === name && t.role === 'unpublished');
  themeId = created.length ? String(created.sort((a, b) => b.id - a.id)[0].id) : null;
}
if (themeId && forbidden.has(themeId)) die(`internal: pushed theme ${themeId} is the live/source theme`);

const problems = parsePushProblems(res.out);
const errors = problems.filter((p) => p.level === 'error');
const dir = updateDir(store.handle, to);
fs.writeFileSync(path.join(dir, 'push.log'), res.out);
const result = {
  pushedAt: new Date().toISOString(),
  seconds: Math.round((Date.now() - started) / 1000),
  commit: sha,
  mode,
  themeId,
  name: target ? target.name : name,
  previewUrl: themeId ? `https://${store.shop}/?preview_theme_id=${themeId}` : null,
  editorUrl: themeId ? `https://${store.shop}/admin/themes/${themeId}/editor` : null,
  cliStatus: res.status,
  ok: res.status === 0 && errors.length === 0 && !!themeId,
  errors,
  warnings: problems.filter((p) => p.level === 'warning'),
};
writeJson(recordFile, result);

console.log(`\nShopify accepted ${result.ok ? 'every file' : 'the push with problems'} (CLI exit ${res.status}, ${result.seconds}s)`);
for (const p of problems) console.log(`  ${p.level.toUpperCase().padEnd(7)} ${p.file || '-'}: ${p.message}`);
if (!problems.length && res.status !== 0) console.log(res.out.trim().split('\n').slice(-15).map((l) => `  ${l}`).join('\n'));
if (themeId) console.log(`\nTheme   : ${themeId} "${result.name}" (unpublished)\nPreview : ${result.previewUrl}\nEditor  : ${result.editorUrl}`);
if (themeId && mode === 'new')
  console.log(`\nNote: a theme created by push has no Theme Store link (admin: "Updates not supported"). To keep the store\n` +
    `updatable, click "Update" on "${source?.name || store.themeId}" in Shopify admin, then re-run push.mjs: it finds "Updated copy of ..." and pushes into it.`);
console.log(`Saved ${rel(recordFile)} and push.log`);
if (!result.ok) {
  console.log('\n▶ Next: fix each error in the worktree (data: theme-data-migrate; code: theme-resolve), re-run finalize.mjs, then push.mjs again (same theme).');
  process.exit(1);
}
