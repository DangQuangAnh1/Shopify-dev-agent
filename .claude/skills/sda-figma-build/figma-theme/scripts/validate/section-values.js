#!/usr/bin/env node
// Deterministic VALUE validator — the missing half of validate/template-types.js. That script only
// checks a field's TYPE (is it a number, is it in range); it happily passes a plausible-looking
// WRONG number (e.g. 28 when the real Figma value is 80) because 28 is a perfectly valid range
// value. This script checks the actual VALUE against a real, computed expected value, and FAILS
// (exit 1) on any mismatch — a hard gate, not a note the model has to remember to apply.
//
// Confirmed real motivation: comparing real AI-Setup output against a developer's hand-corrected
// version of the same theme found ~17 wrong padding values and 7 wrong heading-size values in ONE
// build alone — every one of them a case where the correct number was already sitting in the
// fetched Figma JSON (padding) or computable from a verified formula (heading size), yet a plausible
// wrong number was written and nothing caught it before the section was called "done".
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/validate/section-values.js <store> <themeId> <template> <sectionKey> <checksJsonFile>
//   checksJsonFile: JSON array of checks, each either:
//     { "field": "settings.padding_top", "expected": 80 }
//       — direct value check. `field` is a dot-path into the section object as written in
//       templates/<template>.json (e.g. "settings.padding_top", "blocks.slide-1.settings.heading_size").
//       `expected` is the exact value YOU (the orchestrator) computed ahead of time — from
//       figma/extract-section-facts.js's own `padding`/`itemSpacing` fact for a padding/gap check (direct
//       copy, Figma already gives the exact number), or from the theme's verified font-scale formula
//       (theme-profiles/<theme>/font-scale.json) for a heading_size/text_size check. This script never
//       re-derives either value itself — it only compares. Numeric checks pass if within tolerancePx
//       (default 1) of the expected value; non-numeric checks (strings, booleans) require an exact
//       match.
//     { "field": "...", "expected": 80, "tolerancePx": 2 }
//       — same, with a wider tolerance for a specific check (e.g. font-size where sub-pixel rounding
//       is expected).
//
// Exits 1 and prints every mismatch if ANY check fails — never silently downgrade a mismatch to a
// warning. Exits 0 with a pass count if everything matches.
require('../../lib/env');
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('../../src/shopify/cli');

const [, , storeArg, themeId, template, sectionKey, checksFile] = process.argv;
if (!storeArg || !themeId || !template || !sectionKey || !checksFile) {
  console.error(
    'Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/validate/section-values.js <store> <themeId> <template> <sectionKey> <checksJsonFile>'
  );
  process.exit(1);
}

function stripHeader(raw) {
  return raw.replace(/^\/\*[\s\S]*?\*\//, '');
}

function getByPath(obj, dotPath) {
  return dotPath.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

const themeDir = getThemeDir(storeArg, themeId);
const templatePath = path.join(themeDir, 'templates', `${template}.json`);
if (!fs.existsSync(templatePath)) {
  console.error(`ERROR: template file not found: ${templatePath}`);
  process.exit(1);
}
const templateJson = JSON.parse(stripHeader(fs.readFileSync(templatePath, 'utf8')));
const section = templateJson.sections && templateJson.sections[sectionKey];
if (!section) {
  console.error(`ERROR: section "${sectionKey}" not found in ${template}.json`);
  process.exit(1);
}

const checks = JSON.parse(fs.readFileSync(checksFile, 'utf8'));

let passCount = 0;
let failCount = 0;
for (const check of checks) {
  const { field, expected, tolerancePx = 1 } = check;
  const actual = getByPath(section, field);

  let match;
  let reason = '';
  if (typeof expected === 'number') {
    const a = typeof actual === 'string' ? parseFloat(actual) : actual;
    if (typeof a !== 'number' || Number.isNaN(a)) {
      match = false;
      reason = 'actual value is not numeric';
    } else {
      match = Math.abs(a - expected) <= tolerancePx;
    }
  } else {
    match = actual === expected;
  }

  if (match) {
    passCount += 1;
    console.log(`PASS  ${sectionKey}.${field} -> ${JSON.stringify(actual)} (expected ${JSON.stringify(expected)})`);
  } else {
    failCount += 1;
    console.log(
      `FAIL  ${sectionKey}.${field} -> ${JSON.stringify(actual)} (expected ${JSON.stringify(expected)})${reason ? ` [${reason}]` : ''}`
    );
  }
}

console.log(`\n${passCount}/${checks.length} checks passed.`);
if (failCount > 0) {
  console.error(
    `\n${failCount} value mismatch(es) — DO NOT report this section as done or push it. Fix the ` +
      'real values (re-run shopify/apply-section.js with corrected settings) and re-run this validator ' +
      'until it passes clean.'
  );
  process.exit(1);
}
