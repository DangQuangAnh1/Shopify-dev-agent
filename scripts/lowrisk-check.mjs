#!/usr/bin/env node
// Decide mechanically whether the changes in a work dir are LOW risk (may go straight to a live theme).
//   node scripts/lowrisk-check.mjs <work_dir>      exit 0 = low risk, 4 = high risk (reasons printed), 2 = usage
//
// Low risk = ONLY:
//   - modified (not new/deleted) assets/*.css files
//   - JSON (templates/**, sections/*.json, config/settings_data.json) where every difference is
//       a) a key named `custom_css` or ending in `_css` (section / theme custom CSS), or
//       b) a scalar value of an EXISTING key inside a `settings` object, same type, and the key is not
//          code-like (liquid/html/script/js) — e.g. countdown_position, colors, show_xxx toggles.
// Everything else (Liquid, JS, new/removed sections or blocks, order changes, new files) = high risk.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const work = process.argv[2];
if (!work) { console.error('usage: node scripts/lowrisk-check.mjs <work_dir>'); process.exit(2); }

const git = (...a) => execFileSync('git', ['-C', work, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const root = git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n').pop();
const status = git('diff', '--name-status', root).trim().split('\n').filter(Boolean)
  .map((l) => { const [s, ...p] = l.split('\t'); return { s: s[0], f: p[p.length - 1] }; });
const untracked = git('ls-files', '--others', '--exclude-standard').trim().split('\n').filter(Boolean);

const reasons = [];
const parse = (txt) => JSON.parse(txt.replace(/^﻿/, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
const CSS_KEY = /^custom_css$|_css$/i;
const CODE_KEY = /liquid|html|script|(^|_)js$/i;

function diffJson(a, b, path, file, inSettings) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const key = path[path.length - 1] ?? '';
  if (CSS_KEY.test(String(key))) return; // custom css anywhere
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (isObj(a) && isObj(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a) || !(k in b)) {
        if (CSS_KEY.test(k)) continue;
        if (inSettings && k in b && !(k in a) && !CODE_KEY.test(k) && typeof b[k] !== 'object') continue; // new scalar setting
        reasons.push(`${file}: ${[...path, k].join('.')} ${k in a ? 'removed' : 'added'}`);
        continue;
      }
      diffJson(a[k], b[k], [...path, k], file, inSettings || k === 'settings');
    }
    return;
  }
  const scalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
  if (inSettings && scalar(a) && scalar(b) && typeof a === typeof b && !CODE_KEY.test(String(key))) return;
  reasons.push(`${file}: ${path.join('.')} changed (${Array.isArray(a) ? 'array' : typeof a})`);
}

for (const f of untracked) reasons.push(`${f}: new file`);
for (const { s, f } of status) {
  if (s !== 'M') { reasons.push(`${f}: ${s === 'A' ? 'added' : s === 'D' ? 'deleted' : 'renamed'}`); continue; }
  if (/^assets\/[^/]+\.css$/.test(f)) continue;
  if (/^(templates\/.+|sections\/[^/]+|config\/settings_data)\.json$/.test(f)) {
    try {
      diffJson(parse(git('show', `${root}:${f}`)), parse(readFileSync(join(work, f), 'utf8')), [], f, false);
    } catch (e) { reasons.push(`${f}: cannot compare JSON (${e.message})`); }
    continue;
  }
  reasons.push(`${f}: code/other file`);
}

if (!status.length && !untracked.length) { console.log('LOW: no changes'); process.exit(0); }
if (reasons.length) {
  console.log('HIGH risk — do not push to live; use scripts/theme-copy.sh and work on the draft copy:');
  for (const r of reasons.slice(0, 20)) console.log('  - ' + r);
  process.exit(4);
}
console.log(`LOW risk: ${status.map((x) => x.f).join(', ')} (css / setting values only)`);
