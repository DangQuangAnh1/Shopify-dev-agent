import fs from 'node:fs';
import path from 'node:path';
import { git, parseNameStatusZ, tagRef } from './git.mjs';
import { isDataFile } from './theme-files.mjs';
import { MARKER_RE } from './liquid.mjs';
import { compilePatterns } from './ignore.mjs';
import { writeJson, rel } from './config.mjs';

const UNMERGED = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);
const CONFLICT_MEANING = {
  UU: 'both modified',
  AA: 'both added',
  UD: 'store modified, vendor deleted',
  DU: 'store deleted, vendor modified',
  AU: 'added by store',
  UA: 'added by vendor',
  DD: 'both deleted',
};

export const CATEGORIES = {
  conflict: 'Git conflict: resolve by re-applying the store intent onto the new vendor code',
  'merged-review': 'Store and vendor both changed it; git merged cleanly. Review for semantic breakage',
  'vendor-renamed': 'Vendor renamed the file; git carried the store changes to the new path. Verify',
  'vendor-deleted': 'Vendor deleted a file the store modified. Find where the logic moved',
  'store-added': 'File created for the store. Carried over; check its dependencies still exist',
  'store-deleted': 'Store deleted a vendor file. Confirm the deletion is still wanted',
  carried: 'Only the store changed it; carried over as-is',
  'data-kept': 'Merchant data (settings_data / JSON templates); store version kept',
};

/**
 * Classify every store customization against the vendor changes of this update.
 * Must be called while the worktree is in the merge state produced by update.mjs.
 */
export function analyzeUpdate({ tc, wt, store, from, to, branch, outDir }) {
  const repo = tc.repo;
  const S = tc.srcDir.replace(/\/$/, '');
  const pre = S + '/';
  const base = tagRef(from);
  const newRef = tagRef(to);
  const storeRef = store.branch;
  const strip = (p) => (p.startsWith(pre) ? p.slice(pre.length) : p);

  const ns = (a, b, renames) =>
    parseNameStatusZ(git(['diff', '--name-status', '-z', renames ? '-M' : '--no-renames', a, b, '--', S], { cwd: repo }).out);
  const custom = ns(base, storeRef, false);
  const vendor = ns(base, newRef, true);
  const vendorByOld = new Map(vendor.map((v) => [v.oldPath || v.path, v]));

  const numstat = new Map();
  for (const line of git(['diff', '--numstat', '--no-renames', base, storeRef, '--', S], { cwd: repo }).out.split('\n')) {
    const [a, d, p] = line.split('\t');
    if (p) numstat.set(p, { add: a === '-' ? null : Number(a), del: d === '-' ? null : Number(d) });
  }

  const unmerged = new Map();
  const st = git(['status', '--porcelain=v1', '-z'], { cwd: wt }).out.split('\0');
  for (const e of st) {
    const code = e.slice(0, 2);
    if (UNMERGED.has(code)) unmerged.set(e.slice(3), code);
  }

  const markers = new Map();
  const grep = git(['grep', '-n', '-E', 'BSS-CUSTOM', storeRef, '--', S], { cwd: repo, allowFail: true }).out;
  for (const line of grep.split('\n')) {
    const m = line.slice(storeRef.length + 1).match(/^(.+?):(\d+):(.*)$/);
    if (!m) continue;
    const ids = [...m[3].matchAll(MARKER_RE)].map((x) => x[1]);
    if (!ids.length) continue;
    const set = markers.get(m[1]) || new Set();
    ids.forEach((id) => set.add(id));
    markers.set(m[1], set);
  }

  const isBuildOutput = compilePatterns(tc.buildOutputs || []);
  const items = [];
  const seen = new Set();
  for (const c of custom) {
    seen.add(c.path);
    const r = strip(c.path);
    const v = vendorByOld.get(c.path);
    const u = unmerged.get(c.path) || (v?.status === 'R' ? unmerged.get(v.path) : undefined);
    let category;
    if (isDataFile(r)) category = u ? 'conflict' : 'data-kept';
    else if (u) category = 'conflict';
    else if (c.status === 'A') category = 'store-added';
    else if (c.status === 'D') category = 'store-deleted';
    else if (!v) category = 'carried';
    else if (v.status === 'R') category = 'vendor-renamed';
    else if (v.status === 'D') category = 'vendor-deleted';
    else category = 'merged-review';
    items.push({
      path: c.path,
      category,
      storeStatus: c.status,
      vendorStatus: v?.status || null,
      vendorNewPath: v?.status === 'R' ? v.path : null,
      conflict: u ? `${u} (${CONFLICT_MEANING[u]})` : null,
      ...(numstat.get(c.path) || {}),
      markers: [...(markers.get(c.path) || [])],
      buildOutput: isBuildOutput(r) || undefined,
    });
  }
  for (const [p, code] of unmerged) {
    if (seen.has(p) || items.some((i) => i.vendorNewPath === p)) continue;
    items.push({ path: p, category: 'conflict', storeStatus: null, vendorStatus: null, conflict: `${code} (${CONFLICT_MEANING[code]})`, markers: [] });
  }

  const counts = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, items.filter((i) => i.category === k).length]));
  const vendorCounts = vendor.reduce((acc, v) => ((acc[v.status] = (acc[v.status] || 0) + 1), acc), {});

  fs.mkdirSync(outDir, { recursive: true });
  const patch = git(['diff', '--no-color', '--no-renames', base, storeRef, '--', S, `:(exclude)${S}/config/settings_data.json`, `:(exclude,glob)${S}/templates/**/*.json`, `:(exclude,glob)${S}/sections/*.json`], { cwd: repo }).out;
  fs.writeFileSync(path.join(outDir, 'customizations.patch'), patch);

  const analysis = { store: store.handle, theme: tc.name, from, to, branch, storeRef, generatedAt: new Date().toISOString(), counts, vendorCounts, items, vendorRenames: vendor.filter((v) => v.status === 'R'), vendorDeleted: vendor.filter((v) => v.status === 'D').map((v) => v.path) };
  writeJson(path.join(outDir, 'analysis.json'), analysis);
  fs.writeFileSync(path.join(outDir, 'ANALYSIS.md'), renderMarkdown(analysis, { wt, from, to, storeRef }));
  return analysis;
}

function renderMarkdown(a, { wt, from, to, storeRef }) {
  const L = [];
  const fmt = (i) => {
    const stat = i.add != null ? ` +${i.add}/-${i.del}` : '';
    const mk = i.markers?.length ? ` · markers: ${i.markers.join(', ')}` : '';
    const extra = i.conflict ? ` · **${i.conflict}**` : i.vendorNewPath ? ` → \`${i.vendorNewPath}\`` : '';
    const build = i.buildOutput ? ' · ⚠️ **BUILD OUTPUT** (generated/minified: take vendor file, move store CSS to bss-custom.css)' : '';
    return `- [ ] \`${i.path}\`${stat}${extra}${mk}${build}`;
  };
  L.push(`# Update analysis: ${a.store} (${a.theme} ${from} → ${to})`, '');
  L.push(`- Branch: \`${a.branch}\` (merge of tag \`${to}\` into \`${storeRef}\`, not committed yet)`);
  L.push(`- Worktree: \`${rel(wt)}\``);
  L.push(`- Customizations diff: \`customizations.patch\` (= git diff ${from} ${storeRef}, data files excluded)`);
  L.push(`- Generated: ${a.generatedAt}`, '');
  L.push('## Summary', '', '| category | files | meaning |', '|---|---:|---|');
  for (const [k, desc] of Object.entries(CATEGORIES)) L.push(`| ${k} | ${a.counts[k]} | ${desc} |`);
  L.push('', `Vendor changes ${from} → ${to}: ` + Object.entries(a.vendorCounts).map(([k, v]) => `${k}=${v}`).join(', '), '');
  L.push('Inspect any file:', '```', `git diff ${from} ${storeRef} -- <path>   # what the store changed`, `git diff ${from} ${to} -- <path>          # what the vendor changed`, 'git show :1:<path> | :2:<path> | :3:<path>   # base | store | new (conflicted files)', '```', '');
  const order = ['conflict', 'vendor-deleted', 'vendor-renamed', 'merged-review', 'store-added', 'store-deleted', 'carried', 'data-kept'];
  for (const k of order) {
    const list = a.items.filter((i) => i.category === k);
    if (!list.length) continue;
    L.push(`## ${k} (${list.length})`, '', `_${CATEGORIES[k]}_`, '');
    list.forEach((i) => L.push(fmt(i)));
    L.push('');
  }
  if (a.vendorRenames.length) {
    L.push(`## Vendor renames ${from} → ${to}`, '');
    a.vendorRenames.slice(0, 100).forEach((r) => L.push(`- \`${r.oldPath}\` → \`${r.path}\` (${r.score}%)`));
    L.push('');
  }
  if (a.vendorDeleted.length) {
    L.push(`## Vendor deleted files ${from} → ${to}`, '');
    a.vendorDeleted.slice(0, 100).forEach((p) => L.push(`- \`${p}\``));
    L.push('');
  }
  return L.join('\n');
}
