#!/usr/bin/env node
// Build the dev review page of an update: the store's code customizations before (vendor <from> → live
// store) and after (vendor <to> → update result), with a note per file, as one self-contained HTML file
// stores/<store>/updates/<to>/review.html. The agent publishes it as an Artifact for the dev to approve.
//
// Usage: node scripts/update/review.mjs --store=<shop>
//
// Notes (optional, written by the agent): stores/<store>/updates/<to>/review-notes.json
//   {
//     "summary": "one paragraph for the reviewer",
//     "before": { "layout/theme.liquid": { "cus": "CUS-001", "text": "what the store changed", "why": "context" } },
//     "after":  { "layout/theme.liquid": { "cus": "CUS-001", "text": "how it was carried", "why": "..." } }
//   }
//   Paths are relative to the theme root. Files that no longer differ from the new vendor version are
//   listed automatically, with the carry-over reason (ACCEPTED, ABSORBED, ...) unless "after" overrides it.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, need, die } from './lib/args.mjs';
import { TOOL_ROOT, storeContext, updateDir, readJson, rel } from './lib/config.mjs';
import { git, gitOut, currentBranch, tagRef } from './lib/git.mjs';

const args = parseArgs();
need(args, 'store');
const { store, tc, wt } = storeContext(String(args.store));
const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
if (!m) die(`worktree ${rel(wt)} is not on an update branch; run scripts/update/update.mjs first`);
const to = m[1];
const from = store.version;
const dir = updateDir(store.handle, to);

// Code only: merchant data has its own migration report. Locales stay in: store edits there are customizations.
const s = tc.srcDir.replace(/\/$/, '');
const spec = [s, `:(exclude)${s}/config/settings_data.json`, `:(exclude,glob)${s}/templates/**/*.json`, `:(exclude,glob)${s}/sections/*.json`];
const diff = (...refs) => git(['diff', '--no-color', '--no-ext-diff', '-M', ...refs, '--', ...spec], { cwd: wt }).out;
const before = diff(tagRef(from), store.branch);
const after = diff(tagRef(to)); // working tree, so the page is right before and after finalize commits

const srcPrefix = s ? `${s}/` : '';
const strip = (p) => (p.startsWith(srcPrefix) ? p.slice(srcPrefix.length) : p);
const changed = (text) => new Set([...text.matchAll(/^diff --git a\/.* b\/(.*)$/gm)].map((x) => strip(x[1])));

const optJson = (f) => (fs.existsSync(f) ? readJson(f) : null);
const notes = optJson(path.join(dir, 'review-notes.json')) || {};
const carry = optJson(path.join(dir, 'carryover.json'));
const valid = optJson(path.join(dir, 'validate.json'));

// Carry-over findings per file. Info-level ones explain why a customized file is now identical to vendor.
const issues = {};
const goneReason = {};
for (const i of carry?.issues || []) {
  const p = strip(i.path);
  if (i.level === 'info') goneReason[p] = `${i.code}: ${i.msg}`;
  else (issues[p] ||= []).push({ level: i.level, code: i.code, msg: i.msg });
}
const afterSet = changed(after);
const gone = [...changed(before)]
  .filter((p) => !afterSet.has(p))
  .map((p) => ({ path: p, reason: notes.after?.[p]?.text || goneReason[p] || '' }));

const count = (o) => (o ? { errors: (o.errors || []).length, warnings: (o.warnings || []).length } : null);
const carryCount = carry ? { errors: carry.issues.filter((i) => i.level === 'error').length, warnings: carry.issues.filter((i) => i.level === 'warning').length } : null;

const data = {
  meta: {
    store: store.handle,
    shop: store.shop,
    themeId: store.themeId || '',
    themeName: tc.name[0].toUpperCase() + tc.name.slice(1),
    from,
    to,
    storeRef: store.branch,
    updateRef: `update/${store.handle}/${to}`,
    sha: gitOut(['rev-parse', '--short', 'HEAD'], { cwd: wt }),
    dirty: Boolean(gitOut(['status', '--porcelain', '--', s || '.'], { cwd: wt })),
    generatedAt: new Date().toISOString(),
  },
  srcPrefix,
  diffs: { before, after },
  notes: { summary: notes.summary || '', before: notes.before || {}, after: notes.after || {} },
  issues,
  gone,
  checks: { validate: count(valid), carryover: carryCount },
};

// "<" is escaped so "</script>" inside a diff cannot end the page script; U+2028/2029 break JS string literals.
const BS = String.fromCharCode(92);
const json = JSON.stringify(data)
  .replace(/</g, `${BS}u003c`)
  .replace(new RegExp(String.fromCharCode(0x2028), 'g'), `${BS}u2028`)
  .replace(new RegExp(String.fromCharCode(0x2029), 'g'), `${BS}u2029`);
const tpl = fs.readFileSync(path.join(TOOL_ROOT, 'scripts', 'update', 'lib', 'review-template.html'), 'utf8');
const title = `${store.handle} ${to} Review`.replace(/[<>&]/g, '');
const html = tpl.replace('__TITLE__', () => title).replace('/*__REVIEW_DATA__*/', () => json);

const out = path.join(dir, 'review.html');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(out, html);
const noted = Object.keys(data.notes.before).length + Object.keys(data.notes.after).length;
console.log(`Review page: ${rel(out)} (${changed(before).size} files before, ${afterSet.size} after, ${gone.length} no longer customized, ${noted} notes, ${Math.round(html.length / 1024)} KB)`);
if (!noted) console.log('  no review-notes.json yet: write it, then re-run node scripts/update/review.mjs');
