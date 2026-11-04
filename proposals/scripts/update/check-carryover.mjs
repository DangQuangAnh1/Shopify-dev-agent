#!/usr/bin/env node
// Safety net after resolving: compare "customizations on the old version" (git diff <from> store/<h>)
// with "customizations on the new version" (git diff <to> <worktree>).
//  DROPPED    : a file the store customized no longer differs from vendor -> customization lost (error)
//  SHRUNK     : the customization got much smaller -> possibly partially lost (warning)
//  UNEXPECTED : file differs from vendor but was never customized -> vendor change reverted? (warning)
//  ACCEPTED   : listed with a reason in stores/<store>/updates/<version>/carryover-accept.json (info)
//  NOISE_ONLY : store diff was whitespace or a Shopify auto-rewrite of invalid Liquid -> vendor file is fine (info)
//
// Usage: node scripts/update/check-carryover.mjs --store acme
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, need, die } from './lib/args.mjs';
import { storeContext, updateDir, readJson, writeJson, rel } from './lib/config.mjs';
import { git, parseNameStatusZ, currentBranch, tagRef } from './lib/git.mjs';
import { listThemeFiles } from './lib/theme-files.mjs';
import { compilePatterns } from './lib/ignore.mjs';

const args = parseArgs();
need(args, 'store');
const { store, tc, wt } = storeContext(args.store);
const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
if (!m) die('worktree is not on an update/<store>/<version> branch');
const to = m[1];
const from = store.version;
const S = tc.srcDir.replace(/\/$/, '');
const spec = ['--', S, `:(exclude)${S}/config/settings_data.json`, `:(exclude,glob)${S}/templates/**/*.json`, `:(exclude,glob)${S}/sections/*.json`];

const nameStatus = (argv, cwd) => parseNameStatusZ(git(['diff', '--name-status', '-z', '--no-renames', ...argv, ...spec], { cwd }).out);
const numstat = (argv, cwd) => {
  const map = new Map();
  for (const l of git(['diff', '--numstat', '--no-renames', ...argv, ...spec], { cwd }).out.split('\n')) {
    const [a, d, p] = l.split('\t');
    if (p) map.set(p, a === '-' ? null : Number(a) + Number(d));
  }
  return map;
};

const oldList = nameStatus([tagRef(from), store.branch], tc.repo);
const oldSize = numstat([tagRef(from), store.branch], tc.repo);
const newList = nameStatus([tagRef(to)], wt); // tag vs working tree (includes uncommitted resolution)
const newSize = numstat([tagRef(to)], wt);
const newSet = new Map(newList.map((x) => [x.path, x]));

const aFile = path.join(updateDir(store.handle, to), 'analysis.json');
const renames = new Map();
if (fs.existsSync(aFile)) for (const i of readJson(aFile).items) if (i.vendorNewPath) renames.set(i.path, i.vendorNewPath);

// Build outputs (e.g. Eurus theme.css.liquid) are expected to be reset to the vendor file with the
// store CSS moved to another stylesheet: accept that when every added line is found in another CSS asset.
const isBuildOutput = compilePatterns(tc.buildOutputs || []);
const prefix = S + '/';
const addedLines = (p) =>
  git(['diff', '--no-renames', '-U0', tagRef(from), store.branch, '--', p], { cwd: tc.repo }).out
    .split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1).trim()).filter(Boolean);
// The vendor made the same change itself (e.g. fixed the same bug): every line the store added
// is already in the new vendor file, so nothing was lost.
const absorbedByVendor = (p, target) => {
  const added = addedLines(p);
  const abs = path.join(wt, target);
  if (!added.length || !fs.existsSync(abs)) return false;
  const lines = new Set(fs.readFileSync(abs, 'utf8').split(/\r?\n/).map((l) => l.trim()));
  return added.every((l) => lines.has(l));
};
// Noise that is not store intent: whitespace-only edits, or Shopify's upload-time auto-fix of invalid
// Liquid ("This file has been rewritten to preserve the original behavior" + a from/to list). Accepted
// only when undoing exactly the listed substitutions gives back the vendor base file.
const REWRITE_MARK = 'This file has been rewritten to preserve the original behavior.';
const showFile = (ref, p) => git(['show', `${ref}:${p}`], { cwd: tc.repo, allowFail: true }).out;
const noWs = (s) => s.replace(/\s+/g, '');
// Decode one YAML scalar (plain, "double", 'single' or |- block). Whitespace is ignored by the caller.
const yamlScalar = (raw) => {
  const s = raw.trim();
  if (s.startsWith('"')) return s.slice(1, s.lastIndexOf('"')).replace(/\\(.)/gs, (_, c) => ({ n: '\n', t: '\t', ' ': ' ', '"': '"', '\\': '\\' }[c] ?? c));
  if (s.startsWith("'")) return s.slice(1, s.lastIndexOf("'")).replace(/''/g, "'");
  if (/^[|>][-+]?/.test(s)) return s.replace(/^[|>][-+]?/, '');
  return s;
};
// The Changes list: "- from: ..." / "  to: ..." / "  position: ..." keys at indent <= 2, values may wrap.
const rewritePairs = (comment) => {
  const pairs = [];
  let cur = null, key = null, buf = [];
  const flush = () => { if (cur && key) cur[key] = yamlScalar(buf.join('\n')); key = null; buf = []; };
  for (const line of comment.split(/\r?\n/)) {
    const m = line.match(/^(- |  )?(from|to|position):(.*)$/);
    if (m && (m[1] || '').length <= 2 && !/^\s{3,}/.test(line)) {
      flush();
      if (m[2] === 'from') pairs.push((cur = {}));
      key = m[2]; buf = [m[3]];
    } else if (key) buf.push(line.replace(/\{%-?\s*endcomment\s*-?%\}.*$/, ''));
  }
  flush();
  return pairs.filter((x) => x.from != null && x.to != null);
};
const noiseOnly = (p) => {
  const base = showFile(tagRef(from), p);
  const cur = showFile(store.branch, p);
  if (!base || !cur) return null;
  if (noWs(base) === noWs(cur)) return 'whitespace only';
  const at = cur.lastIndexOf(REWRITE_MARK);
  if (at < 0) return null;
  const start = cur.lastIndexOf('{%', at);
  const comment = cur.slice(start);
  let body = noWs(cur.slice(0, start));
  const pairs = rewritePairs(comment.slice(comment.indexOf(REWRITE_MARK)));
  if (!pairs.length) return null;
  for (const { from: f, to: t } of pairs) body = body.split(noWs(t)).join(noWs(f));
  return body === noWs(base) ? 'Shopify auto-rewrite only' : null;
};
const movedToOtherCss = (p) => {
  const added = addedLines(p);
  const others = listThemeFiles(path.join(wt, S))
    .filter((r) => /^assets\/.+\.css(\.liquid)?$/.test(r) && `${prefix}${r}` !== p)
    .map((r) => fs.readFileSync(path.join(wt, S, r), 'utf8')).join('\n');
  return added.length > 0 && added.every((l) => others.includes(l));
};

// Reviewed decisions to take the vendor file for a customized file ({ "<path>": "<reason>" }), e.g. the
// patched vendor code no longer exists. Each reason goes into REPORT.md; nothing is dropped silently.
const acceptFile = path.join(updateDir(store.handle, to), 'carryover-accept.json');
const accepted = fs.existsSync(acceptFile) ? readJson(acceptFile) : {};

const issues = [];
const expected = new Set();
for (const o of oldList) {
  const target = renames.get(o.path) || o.path;
  expected.add(target);
  const n = newSet.get(target);
  if (o.status === 'D') {
    if (!n) issues.push({ level: 'warning', code: 'DELETION_NOT_CARRIED', path: o.path, msg: 'store deleted this vendor file but it exists in the result (fine if intentional)' });
    continue;
  }
  if (!n && isBuildOutput(target.slice(prefix.length)) && movedToOtherCss(o.path)) {
    issues.push({ level: 'info', code: 'MOVED_CSS', path: target, msg: 'build output reset to vendor; store CSS found in another stylesheet' });
    continue;
  }
  if (!n && o.status === 'M' && absorbedByVendor(o.path, target)) {
    issues.push({ level: 'info', code: 'ABSORBED', path: target, msg: `vendor ${to} already contains the store's change; nothing left to carry` });
    continue;
  }
  const noise = !n && o.status === 'M' ? noiseOnly(o.path) : null;
  if (noise) {
    issues.push({ level: 'info', code: 'NOISE_ONLY', path: target, msg: `store diff was ${noise} (no store intent); vendor file taken` });
    continue;
  }
  if (!n && accepted[target]) {
    issues.push({ level: 'info', code: 'ACCEPTED', path: target, msg: `vendor file taken on purpose: ${accepted[target]}` });
    continue;
  }
  if (!n) {
    issues.push({ level: 'error', code: 'DROPPED', path: target, msg: `customized on ${from} but identical to vendor ${to}: customization lost` });
    continue;
  }
  const before = oldSize.get(o.path);
  const after = newSize.get(target);
  if (before != null && after != null && before >= 6 && after < before * 0.5)
    issues.push({ level: 'warning', code: 'SHRUNK', path: target, msg: `customization diff ${before} → ${after} lines; check nothing was lost` });
}
for (const n of newList) {
  if (!expected.has(n.path))
    issues.push({ level: 'warning', code: 'UNEXPECTED', path: n.path, msg: `differs from vendor ${to} but was not customized on ${from}: reverted vendor change?` });
}

const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
console.log(`Carry-over ${from} → ${to}: ${oldList.length} customized files before, ${newList.length} after; ${errors.length} error(s), ${warnings.length} warning(s)`);
for (const i of issues) console.log(`  ${i.level.toUpperCase().padEnd(7)} ${i.code.padEnd(20)} ${i.path}: ${i.msg}`);
const out = path.join(updateDir(store.handle, to), 'carryover.json');
writeJson(out, { checkedAt: new Date().toISOString(), from, to, issues });
console.log(`\nSaved ${rel(out)}`);
process.exit(errors.length ? 1 : 0);
