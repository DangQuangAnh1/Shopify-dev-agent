#!/usr/bin/env node
// Mechanical level floors for a dev task. The model proposes type + level; this script can only RAISE it.
//   node .claude/skills/sda-core/scripts/classify.mjs <job_dir> --store <store> --type <figma-build|custom-feature|custom-app|support>
//        --level <nho|vua|lon|can-ba|chua-ro> --files <f1,f2,…> [--lines N] [--work <job>/work]
//        [--known <lesson path>]… [--missing "<what is missing>"] [--reason "<model's reason>"]
// Writes <job_dir>/classify.json, prints a one-line summary. Exit: 0 ok · 2 usage · 3 tried to lower the level.
// Rules (docs/shopify-dev-agent-plan.md 3.2, sda-classify skill):
//   custom-app → ≥ can-ba · store without CUSTOMIZATIONS.md → ≥ vua · shared file → ≥ vua
//   file carrying 1 active customization → ≥ vua, ≥ 2 → ≥ lon · over dev.push limits → ≥ lon
//   known lesson at the place being edited → +1 level · --missing → chua-ro (stop and ask)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';

import { ROOT } from './lib/root.mjs';
export const ORDER = ['nho', 'vua', 'lon', 'can-ba'];
export const LEVELS = [...ORDER, 'chua-ro'];
export const TYPES = ['figma-build', 'custom-feature', 'custom-app', 'support'];
const rank = (l) => ORDER.indexOf(l);
const max = (a, b) => (rank(a) >= rank(b) ? a : b);

// Files most other code depends on: a change there can break pages the task never mentions.
export const SHARED = [
  /^layout\/[^/]+\.liquid$/,
  /^config\/settings_schema\.json$/,
  /^config\/settings_data\.json$/,
  /^sections\/(header|footer|announcement-bar|cart-drawer|main-cart|predictive-search)[^/]*\.(liquid|json)$/,
  /^snippets\/(header|footer|cart-drawer|product-card|card-product|price|icon|meta-tags|head)[^/]*\.liquid$/,
  /^assets\/(global|theme|base|vendor|main|app|common)[^/]*\.(js|css)$/,
  /^locales\/[^/]+\.json$/,
];
export const isShared = (f) => SHARED.some((re) => re.test(f));

// Active customizations per file from stores/<store>/CUSTOMIZATIONS.md ("## CUS-NNN: name", "- Status:", "- Files:").
export function customizationsByFile(md) {
  const text = md.replace(/<!--[\s\S]*?-->/g, '');
  const out = {};
  for (const block of text.split(/^## /m).slice(1)) {
    const id = (block.match(/^(CUS-\d+)/) || [])[1];
    if (!id) continue;
    const status = ((block.match(/^- Status:\s*(\S+)/m) || [])[1] || 'active').toLowerCase();
    if (status !== 'active') continue;
    const files = block.match(/^- Files:([\s\S]*?)(?=^- [A-Z]|(?![\s\S]))/m);
    for (const m of (files ? files[1] : '').matchAll(/`([^`\s]+\.[a-z]+)`/g)) {
      (out[m[1]] ||= new Set()).add(id);
    }
  }
  return Object.fromEntries(Object.entries(out).map(([f, s]) => [f, [...s].sort()]));
}

function workStats(work) {
  const git = (...a) => execFileSync('git', ['-C', work, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const root = git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
  const files = new Set(); let lines = 0;
  for (const l of git('diff', '--numstat', root).trim().split('\n').filter(Boolean)) {
    const [a, d, f] = l.split('\t'); files.add(f); lines += (a === '-' ? 0 : +a) + (d === '-' ? 0 : +d);
  }
  for (const f of git('ls-files', '--others', '--exclude-standard').trim().split('\n').filter(Boolean)) {
    files.add(f); lines += readFileSync(join(work, f), 'utf8').split('\n').length;
  }
  return { files: [...files], lines };
}

export function classify({ store, type, level, files = [], lines = 0, known = [], missing = '', storesDir, limits }) {
  const reasons = [];
  const evidence = { files, lines, shared: [], customizations: {}, known };
  let out = level;
  const raise = (to, why) => { if (rank(to) > rank(out)) { reasons.push(`${ORDER[rank(out)]} → ${to}: ${why}`); out = to; } else reasons.push(`(≥ ${to}) ${why}`); };

  if (type === 'custom-app') raise('can-ba', 'custom app / checkout / Functions: plan for BA first');
  const cusPath = join(storesDir, store || '_', 'CUSTOMIZATIONS.md');
  if (!store || !existsSync(cusPath)) raise('vua', `store has no customization profile (stores/${store || '?'}/CUSTOMIZATIONS.md)`);
  else {
    const byFile = customizationsByFile(readFileSync(cusPath, 'utf8'));
    for (const f of files) {
      const ids = byFile[f] || [];
      if (!ids.length) continue;
      evidence.customizations[f] = ids;
      if (ids.length >= 2) raise('lon', `${f} carries ${ids.length} customizations (${ids.join(', ')})`);
      else raise('vua', `${f} carries customization ${ids[0]}`);
    }
  }
  for (const f of files) if (isShared(f)) { evidence.shared.push(f); raise('vua', `shared file ${f}`); }
  if (files.length > limits.maxFiles || lines > limits.maxLines) {
    raise('lon', `${files.length} files / ${lines} lines > limit ${limits.maxFiles} / ${limits.maxLines}`);
  }
  for (const k of known) {
    const next = ORDER[Math.min(rank(out) + 1, rank('lon'))];
    if (rank(out) < rank('can-ba')) raise(next, `known lesson at this place: ${k}`);
  }
  if (missing) { reasons.push(`→ chua-ro: missing ${missing}`); out = 'chua-ro'; }
  return { level: out, reasons, evidence };
}

function main() {
  const argv = process.argv.slice(2);
  const job = argv[0];
  const opt = { known: [] };
  for (let i = 1; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''); const v = argv[++i];
    if (v === undefined) usage(`missing value for --${k}`);
    if (k === 'known') opt.known.push(v); else opt[k] = v;
  }
  if (!job || !existsSync(job)) usage('job dir missing');
  if (!TYPES.includes(opt.type)) usage(`--type must be one of ${TYPES.join('|')}`);
  if (!LEVELS.includes(opt.level)) usage(`--level must be one of ${LEVELS.join('|')}`);
  let files = (opt.files || '').split(',').map((s) => s.trim()).filter(Boolean);
  let lines = +(opt.lines || 0);
  if (opt.work) {
    const s = workStats(opt.work);
    files = [...new Set([...files, ...s.files])];
    lines = Math.max(lines, s.lines);
  }
  const startLevel = opt.level === 'chua-ro' ? 'nho' : opt.level;
  const r = classify({
    store: opt.store, type: opt.type, level: startLevel, files, lines, known: opt.known,
    missing: opt.level === 'chua-ro' ? (opt.missing || opt.reason || 'unspecified') : (opt.missing || ''),
    storesDir: join(ROOT, 'stores'), limits: config.dev.push,
  });

  const path = join(job, 'classify.json');
  const prev = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  const history = prev ? [...(prev.history || []), { at: prev.at, level: prev.level, type: prev.type }] : [];
  const prevMax = (prev ? [prev, ...(prev.history || [])] : []).map((h) => h.level).filter((l) => rank(l) >= 0)
    .reduce((a, b) => max(a, b), 'nho');
  if (prev && r.level !== 'chua-ro' && rank(r.level) < rank(prevMax)) {
    console.error(`REFUSED: level ${r.level} is lower than the earlier level ${prevMax} of this job — levels are only raised.`);
    console.error(`Re-run with --level ${prevMax} (or higher).`);
    process.exit(3);
  }
  const outJson = {
    at: new Date().toISOString(), type: opt.type, level: r.level, proposed: opt.level,
    reason: opt.reason || '', reasons: r.reasons, evidence: r.evidence, history,
  };
  writeFileSync(path, JSON.stringify(outJson, null, 2) + '\n');
  console.log(`CLASSIFY ${opt.type} ${opt.level} → ${r.level}` + (r.reasons.length ? ` | ${r.reasons.join(' | ')}` : ''));
}

function usage(msg) {
  console.error(`classify: ${msg}\nusage: node .claude/skills/sda-core/scripts/classify.mjs <job_dir> --store <s> --type <t> --level <l> --files <a,b> [--lines N] [--work dir] [--known path]… [--missing "…"] [--reason "…"]`);
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
