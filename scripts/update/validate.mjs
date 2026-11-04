#!/usr/bin/env node
// Static validation of a theme. With --store, validates the store worktree and reports only
// issues that are NEW compared to the store's live snapshot (pre-existing noise is filtered).
// On an update branch it also checks for utility-CSS classes purged by the new build.
//
// Usage:
//   node scripts/update/validate.mjs --store acme [--all]
//   node scripts/update/validate.mjs --dir path/to/theme [--baseline path/to/other/theme]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, die } from './lib/args.mjs';
import { storeContext, updateDir, writeJson, rel } from './lib/config.mjs';
import { exportRef, currentBranch, tagRef } from './lib/git.mjs';
import { validateTheme, newIssues, purgedClasses } from './lib/validate.mjs';

const args = parseArgs();
let dir, baselineDir, vendorNewDir, outFile;
const temps = [];
const exportTo = (repo, ref, srcDir) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-validate-'));
  temps.push(tmp);
  exportRef(repo, ref, tmp);
  return path.join(tmp, srcDir);
};

if (args.store) {
  const { store, tc, src, wt } = storeContext(args.store);
  dir = src;
  baselineDir = exportTo(tc.repo, store.branch, tc.srcDir);
  const m = currentBranch(wt).match(/^update\/[^/]+\/(.+)$/);
  if (m) {
    outFile = path.join(updateDir(store.handle, m[1]), 'validate.json');
    vendorNewDir = exportTo(tc.repo, tagRef(m[1]), tc.srcDir);
  }
} else if (args.dir) {
  dir = path.resolve(args.dir);
  if (args.baseline) baselineDir = path.resolve(args.baseline);
} else die('pass --store <handle> or --dir <theme>');

let report;
let hidden = 0;
try {
  const issues = validateTheme(dir);
  if (baselineDir && !args.all) {
    report = newIssues(issues, validateTheme(baselineDir));
    hidden = issues.length - report.length;
  } else report = issues;
  if (baselineDir) report.push(...purgedClasses({ dir, oldDir: baselineDir, vendorNewDir }));
} finally {
  temps.forEach((t) => fs.rmSync(t, { recursive: true, force: true }));
}

const errors = report.filter((i) => i.level === 'error');
const warnings = report.filter((i) => i.level === 'warning');
const scope = baselineDir && !args.all ? 'new vs live snapshot' : 'all';
console.log(`Validated ${rel(dir) || dir}: ${errors.length} error(s), ${warnings.length} warning(s) [${scope}]` + (hidden ? `; ${hidden} pre-existing issue(s) hidden` : ''));
for (const i of [...errors, ...warnings]) console.log(`  ${i.level.toUpperCase().padEnd(7)} ${i.code.padEnd(24)} ${i.file}: ${i.msg}`);
if (outFile) {
  writeJson(outFile, { validatedAt: new Date().toISOString(), scope, errors, warnings });
  console.log(`\nSaved ${rel(outFile)}`);
}
process.exit(errors.length ? 1 : 0);
