#!/usr/bin/env node
// One-off migration: rewrites every block key across the given template/section-group files that
// doesn't already look like a real Shopify "<type>_<random6>" id (e.g. rewrites "column_1" but
// leaves "column_ZT5QRq" alone) — see src/shopify/template-section.js's own rewriteBlockKeys for
// why this shape matters. Only needed once per theme to clean up sections written before that fix
// existed; new writes via shopify/apply-section.js already get this automatically.
//
// CAUTION: this processes EVERY section currently in each given file, including any section-group
// entries (header-group.json/aside-group.json etc. routinely carry several sections the AI-Setup
// pipeline never touched — real theme-vendor demo content like "mobile-navigation"/"quick-view").
// Rewriting a pre-existing, already-real key on a section you never wrote is pure unnecessary risk
// (possible hardcoded references elsewhere) with zero benefit. Pass `--sections
// key1,key2,...` to restrict the migration to only the section keys you actually authored this
// session — omitting it processes the whole file and is only safe for a template you reset and
// rebuilt from scratch yourself (e.g. templates/index.json after step 6's reset-to-empty).
//
// Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/migrate-block-keys.js <store> <themeId> [--sections key1,key2,...] <file1> [file2 ...]
require('../../lib/env');
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('../../src/shopify/cli');
const { shopifyKeyBase, looksLikeRealKey: looksReal } = require('../../src/shopify/template-section');

const rawArgs = process.argv.slice(2);
const store = rawArgs.shift();
const themeId = rawArgs.shift();
let sectionAllowlist = null;
const sectionsFlagIndex = rawArgs.indexOf('--sections');
if (sectionsFlagIndex !== -1) {
  sectionAllowlist = new Set(rawArgs[sectionsFlagIndex + 1].split(','));
  rawArgs.splice(sectionsFlagIndex, 2);
}
const files = rawArgs;
if (!store || !themeId || !files.length) {
  console.error('Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/migrate-block-keys.js <store> <themeId> [--sections key1,key2,...] <file1> [file2 ...]');
  process.exit(1);
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function randomSuffix(length = 6) {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}

function rewrite(blocks, blockOrder) {
  if (!blocks) return { blocks, block_order: blockOrder, renames: {} };
  const renames = {};
  const newBlocks = {};
  for (const [key, block] of Object.entries(blocks)) {
    let finalKey = key;
    // Static block key = its render id; an app block ("shopify://apps/...") key is the app's own — never rename either.
    if (block?.type && !block.static && !String(block.type).includes('://') && !looksReal(key, block.type)) {
      do {
        finalKey = `${shopifyKeyBase(block.type)}_${randomSuffix()}`;
      } while (finalKey in newBlocks || finalKey in blocks);
      renames[key] = finalKey;
    }
    let finalBlock = block;
    if (block?.blocks) {
      const nested = rewrite(block.blocks, block.block_order);
      finalBlock = { ...block, blocks: nested.blocks, block_order: nested.block_order };
      Object.assign(renames, Object.fromEntries(Object.entries(nested.renames).map(([k, v]) => [`${key}.${k}`, v])));
    }
    newBlocks[finalKey] = finalBlock;
  }
  const newOrder = (blockOrder || []).map((k) => renames[k] || k);
  return { blocks: newBlocks, block_order: newOrder, renames };
}

for (const f of files) {
  const filePath = path.join(getThemeDir(store, themeId), f);
  const raw = fs.readFileSync(filePath, 'utf8');
  const commentMatch = raw.match(/^\/\*[\s\S]*?\*\//);
  const header = commentMatch ? `${commentMatch[0]}\n` : '';
  const jsonText = commentMatch ? raw.slice(commentMatch[0].length) : raw;
  const data = JSON.parse(jsonText);

  let totalRenames = 0;
  for (const [sectionKey, section] of Object.entries(data.sections || {})) {
    if (sectionAllowlist && !sectionAllowlist.has(sectionKey)) continue;
    if (!section.blocks) continue;
    const { blocks, block_order, renames } = rewrite(section.blocks, section.block_order);
    if (Object.keys(renames).length) {
      section.blocks = blocks;
      section.block_order = block_order;
      console.log(`${f} :: ${sectionKey} ::`, JSON.stringify(renames));
      totalRenames += Object.keys(renames).length;
    }
  }
  fs.writeFileSync(filePath, `${header}${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`${f}: ${totalRenames} block key(s) renamed`);
}
