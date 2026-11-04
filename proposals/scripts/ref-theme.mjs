#!/usr/bin/env node
// Reference theme on OUR dev store (config devStore, default kizchann), built from the vendor git repo, for
// illustration screenshots (theme editor) when the customer gives no store access.
//
//   node scripts/ref-theme.mjs --theme eurus [--version 10.4.1] [--preset Whiff] [--refresh] [--dry-run]
//
// - version: default = latest vendor tag; preset: default = the theme's default preset.
// - Reuses an existing reference theme ("REF Eurus 10.4.1 - Whiff") when it is still on the store; --refresh re-pushes it.
// - Otherwise exports the tag's src/, applies the preset (settings_data "current" + listings/<preset> templates and
//   section groups), and pushes it as a NEW unpublished theme.
// Safety: only the dev store; never the live theme; only creates new unpublished themes, or (with --refresh)
// overwrites an unpublished theme whose name starts with refPrefix. Refuses when the store is near the 20-theme limit.
// --dry-run: build the theme folder only (no store calls) and print its path.
// Prints one JSON line: { ok, id, name, store, editor, preview, reused }.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './config.mjs';
import { ROOT, themeConfig, readJson, writeJson } from './update/lib/config.mjs';
import { ensureWorkspace } from './update/lib/workspace.mjs';
import { versionTags, refExists, tagRef, exportRef } from './update/lib/git.mjs';
import { shopify, listThemes, pushedThemeId } from './update/lib/shopify.mjs';

let tmp = null;
const fail = (msg) => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify({ ok: false, error: msg }));
  process.exit(1);
};
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => {
  if (x.startsWith('--')) a.push([x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return a;
}, []));

const dev = config.devStore || {};
const store = String(dev.store || '');
const prefix = String(dev.refPrefix || 'REF ');
if (!/^[a-z0-9][a-z0-9-]*$/.test(store)) fail('config devStore.store is not set');
if (!args.theme || args.theme === true) fail('usage: node scripts/ref-theme.mjs --theme eurus|maximize [--version x.y.z] [--preset Name] [--refresh]');

const tc = themeConfig(String(args.theme).toLowerCase());
try { ensureWorkspace(tc, { log: () => {} }); } catch (e) { fail(e.message); } // also fetches new vendor tags
if (!fs.existsSync(path.join(tc.repo, '.git'))) fail(`no vendor repo for ${tc.name}`);
const tags = versionTags(tc.repo);
const version = args.version && args.version !== true ? String(args.version).replace(/^v/, '') : tags[tags.length - 1];
if (!refExists(tc.repo, tagRef(version))) fail(`tag ${version} not found (latest ${tags[tags.length - 1]})`);

// Export src/ of the tag.
tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ref-theme-'));
const exp = path.join(tmp, 'export');
exportRef(tc.repo, tagRef(version), exp);
const src = path.join(exp, tc.srcDir || 'src');
if (!fs.existsSync(path.join(src, 'layout', 'theme.liquid'))) fail(`no theme in ${tc.srcDir}/ of ${version}`);

// Preset: settings_data.json "current" + listings/<preset>/{templates,sections}.
const sdFile = path.join(src, 'config', 'settings_data.json');
const sdRaw = fs.readFileSync(sdFile, 'utf8');
const header = (sdRaw.match(/^\s*\/\*[\s\S]*?\*\/\s*/) || [''])[0];
const sd = JSON.parse(sdRaw.slice(header.length));
const presets = Object.keys(sd.presets || {});
let preset = args.preset && args.preset !== true ? presets.find((p) => p.toLowerCase() === String(args.preset).toLowerCase()) : null;
if (args.preset && args.preset !== true && !preset) fail(`preset "${args.preset}" not in ${version} (have: ${presets.join(', ')})`);
preset ||= typeof sd.current === 'string' ? sd.current : presets[0];
if (typeof sd.current === 'string') sd.current = preset;
fs.writeFileSync(sdFile, header + JSON.stringify(sd, null, 2) + '\n');
const listing = path.join(src, 'listings', preset.toLowerCase());
if (fs.existsSync(listing)) {
  for (const sub of ['templates', 'sections']) {
    const from = path.join(listing, sub);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(src, sub), { recursive: true, force: true });
  }
}
// Not part of a pushable theme: Theme Store listings, release notes, and the ignore file that would skip
// settings_data.json / templates / section groups.
for (const extra of ['listings', 'release-notes.md', '.shopifyignore']) fs.rmSync(path.join(src, extra), { recursive: true, force: true });

const Theme = tc.name ? tc.name[0].toUpperCase() + tc.name.slice(1) : String(args.theme);
const name = `${prefix}${Theme} ${version}${preset && preset.toLowerCase() !== tc.name ? ` - ${preset}` : ''}`.slice(0, 50);
const key = `${tc.name}@${version}#${preset}`;
if (args['dry-run']) {
  console.log(JSON.stringify({ ok: true, dryRun: true, store, name, version, preset, dir: src }));
  process.exit(0);
}
const mapFile = path.join(ROOT, 'state', 'ref-themes.json');
const map = fs.existsSync(mapFile) ? readJson(mapFile) : {};

let themes;
try { themes = listThemes(store); } catch (e) { fail(e.message); }
const known = map[key] && themes.find((t) => String(t.id) === String(map[key].id));
const byName = themes.find((t) => t.name === name);
const existing = known || byName;
const links = (id) => ({
  editor: `https://admin.shopify.com/store/${store}/themes/${id}/editor`,
  preview: `https://${store}.myshopify.com/?preview_theme_id=${id}`,
});

if (existing && !args.refresh) {
  if (existing.role !== 'unpublished') fail(`theme ${existing.id} "${existing.name}" is ${existing.role}, not a reference theme`);
  map[key] = { id: existing.id, name: existing.name, at: map[key]?.at || new Date().toISOString() };
  writeJson(mapFile, map);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(JSON.stringify({ ok: true, reused: true, store, id: existing.id, name: existing.name, version, preset, ...links(existing.id) }));
  process.exit(0);
}

let pushArgs;
if (existing) { // --refresh: overwrite only our own unpublished REF theme
  if (existing.role !== 'unpublished' || !existing.name.startsWith(prefix)) fail(`refusing to overwrite ${existing.id} "${existing.name}"`);
  pushArgs = ['theme', 'push', '--store', store, '--path', src, '--theme', String(existing.id), '--json'];
} else {
  const max = Number(dev.maxThemes || 0); // 0 = no limit (dev store); Shopify itself refuses when really full
  if (max && themes.length >= max) fail(`dev store ${store} has ${themes.length} themes (limit ${max}): a human must delete old "${prefix}…" themes first`);
  pushArgs = ['theme', 'push', '--store', store, '--path', src, '--unpublished', '--theme', name, '--json'];
}
const { status, out } = shopify(pushArgs);
const id = existing ? existing.id : pushedThemeId(out);
fs.rmSync(tmp, { recursive: true, force: true });
if (status !== 0 || !id) fail(`push failed:\n${out.trim().slice(-1500)}`);
if (String(id) === String(themes.find((t) => t.role === 'live')?.id)) fail('internal: pushed into the live theme?!');
map[key] = { id: Number(id), name, at: new Date().toISOString() };
writeJson(mapFile, map);
console.log(JSON.stringify({ ok: true, reused: false, store, id: Number(id), name, version, preset, ...links(id) }));
