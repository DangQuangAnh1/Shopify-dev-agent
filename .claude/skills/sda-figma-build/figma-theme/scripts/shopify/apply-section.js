#!/usr/bin/env node
// The ONLY way to write a section into a templates/*.json file (see docs/playbooks/setup.md) — runs the real
// upsertTemplateSection -> sanitizeSection -> auditSectionAgainstFigma pipeline, so hand-authored
// section objects get schema validation/auto-correction AND a Figma cross-check, never a raw write.
//
// The section JSON file must be the section object itself: { "type", "settings", "blocks",
// "block_order" } — NOT wrapped in { "section_key": ..., ... }.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/apply-section.js <store> <themeId> <template> <sectionKey> <sectionJsonFile> [positionAfter] [figmaDataFile] [merge]
//
//   sectionKey: for a BRAND-NEW section this is only a type hint, not the key that actually gets
//     written — upsertTemplateSection always mints a real Shopify-shaped "<type>_<random6>" key
//     (e.g. "multicolumn_rxMYDJ") for any key not already present in the template, since the Theme
//     Editor's own section deep-linking depends on that shape and a plain descriptive key (e.g.
//     "text_columns_3") breaks it. Read the PRINTED RESULT's own "sectionKey" field to learn the
//     real key — you need it for any later positionAfter/merge call targeting this same section.
//     A key that's already IN the template (an update/reposition/merge call) is always kept as-is.
//   figmaDataFile: optional path to a JSON file already fetched via figma/fetch-node.js /
//     figma/fetch-nodes.js for THIS section — enables the auto-correct/flag cross-check
//     (background color, button style, heading highlights, carousel/rating indicators).
//     Pass "" (empty string) to skip it while still supplying positionAfter/merge.
//   merge: pass the literal string "merge" as the last arg to shallow-merge onto whatever
//     already exists at that section_key instead of a full replace.
require('../../lib/env');
const fs = require('fs');
const path = require('path');
const { upsertTemplateSection } = require(path.join(__dirname, '..', '..', 'src', 'shopify', 'template-section'));

const [, , store, themeId, template, sectionKey, jsonFile, positionAfter, figmaDataFile, mergeFlag] = process.argv;

if (!store || !themeId || !template || !sectionKey || !jsonFile) {
  console.error(
    'Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/apply-section.js <store> <themeId> <template> <sectionKey> <sectionJsonFile> [positionAfter] [figmaDataFile] [merge]'
  );
  process.exit(1);
}

const section = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));

let figmaNodes = [];
if (figmaDataFile) {
  const figmaRaw = JSON.parse(fs.readFileSync(figmaDataFile, 'utf8'));
  figmaNodes = Array.isArray(figmaRaw) ? figmaRaw : [figmaRaw];
}

const result = upsertTemplateSection(
  store,
  themeId,
  template,
  sectionKey,
  section,
  positionAfter || null,
  mergeFlag === 'merge',
  figmaNodes.filter(Boolean)
);
console.log(JSON.stringify(result, null, 2));
