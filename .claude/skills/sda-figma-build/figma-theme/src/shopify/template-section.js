// Splices ONE section into a template JSON file (e.g. templates/index.json) without the caller
// ever needing to read or hold the rest of the file in its own context. This is what lets each
// page section be configured as its own short-lived subagent dispatch (see docs/playbooks/setup.md step 5) —
// each subagent only ever knows about its own section object, never the other 13 on the same page.
const fs = require('fs');
const path = require('path');
const { getThemeDir } = require('./cli');
const { sanitizeSection, extractSchema } = require('./validate-section');
const { auditSectionAgainstFigma, findBetterFileMatch, reportMissingFields, reportUnexportedIcons } = require('./audit-section');

const COMMENT_HEADER = /^\/\*[\s\S]*?\*\//;

// Loads the calling theme's own verified font-scale formula (theme-profiles/<slugified-theme-name>/
// font-scale.json), if one exists for whichever real theme this is — resolved from the theme's own
// self-identifying `theme_name` (config/settings_schema.json's first entry), never assumed. Returns
// null (not a guess) when no such file exists yet for this theme — auditSectionAgainstFigma then
// skips font-size auto-apply entirely rather than inventing a conversion for an unverified theme.
function themeRefPath(store, themeId, fileName) {
  const schemaRaw = fs.readFileSync(path.join(getThemeDir(store, themeId), 'config/settings_schema.json'), 'utf8').replace(COMMENT_HEADER, '');
  const themeName = JSON.parse(schemaRaw)[0]?.theme_name;
  if (!themeName) return null;
  const slug = themeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const refPath = path.join(__dirname, '..', '..', 'theme-profiles', slug, fileName);
  return fs.existsSync(refPath) ? refPath : null;
}

// Same per-theme lookup for theme-profiles/<theme>/padding.json — how a theme renders ONE shared
// padding_top/padding_bottom on mobile (Maximize: `calc(padding_top * var(--mobile-padding-ratio))`,
// ratio 0.5). Null when the theme has no such file: a mobile frame's padding is then only written
// to a real `_mobile` field, never converted by a guessed ratio.
function loadPaddingConfig(store, themeId) {
  try {
    const refPath = themeRefPath(store, themeId, 'padding.json');
    return refPath ? JSON.parse(fs.readFileSync(refPath, 'utf8')) : null;
  } catch {
    return null;
  }
}

function loadFontScaleConfig(store, themeId) {
  try {
    const themeDir = getThemeDir(store, themeId);
    const refPath = themeRefPath(store, themeId, 'font-scale.json');
    if (!refPath) return null;
    const scale = JSON.parse(fs.readFileSync(refPath, 'utf8'));

    const dataRaw = fs.readFileSync(path.join(themeDir, 'config/settings_data.json'), 'utf8').replace(COMMENT_HEADER, '');
    const data = JSON.parse(dataRaw);
    const current = typeof data.current === 'string' ? data.presets?.[data.current] || {} : data.current || {};
    if (current.heading_base_size == null && current.text_base_size == null) return null;

    return { ...scale, headingBaseSize: current.heading_base_size, textBaseSize: current.text_base_size };
  } catch {
    return null; // missing/unreadable schema or ref file — never guess, just skip font-size auto-apply
  }
}

function readTemplateData(filePath) {
  if (!fs.existsSync(filePath)) return { header: '', data: { sections: {}, order: [] } };
  const raw = fs.readFileSync(filePath, 'utf8');
  const commentMatch = raw.match(COMMENT_HEADER);
  const header = commentMatch ? `${commentMatch[0]}\n` : '';
  const jsonText = commentMatch ? raw.slice(commentMatch[0].length) : raw;
  const data = JSON.parse(jsonText);
  data.sections = data.sections || {};
  data.order = data.order || [];
  return { header, data };
}

// Returns the CURRENT object for one section (or null if the template/section doesn't exist yet)
// without the caller ever needing to read or hold the rest of the file — the read-side counterpart
// to upsertTemplateSection, for when you need to know what's already configured (e.g. refining an
// existing section's mobile settings) before merging in a change.
function readTemplateSection(store, themeId, templateKey, sectionKey) {
  const filePath = path.join(getThemeDir(store, themeId), templateKey);
  const { data } = readTemplateData(filePath);
  return data.sections[sectionKey] || null;
}

// Shallow-merges `patch` settings/blocks onto `existing`, key by key — a key present in `patch`
// overrides that same key in `existing`; every key NOT mentioned in `patch` is left untouched.
// Blocks merge the same way at EVERY nesting level (per block key, then per setting id inside it,
// then that block's own nested blocks) — a patch naming one deep theme block (Maximize
// product-three-columns: product-information > product_details > group > payment-methods) must not
// wipe that block's siblings or its ancestors' other children. (It used to merge one level only,
// which replaced a 95-block tree with the patch's 5 placeholder blocks.)
function mergeBlocks(existingBlocks, patchBlocks) {
  const merged = { ...(existingBlocks || {}) };
  for (const [blockKey, block] of Object.entries(patchBlocks)) {
    const existingBlock = merged[blockKey];
    if (!existingBlock) {
      merged[blockKey] = block;
      continue;
    }
    const next = { ...existingBlock, ...block, settings: { ...(existingBlock.settings || {}), ...(block.settings || {}) } };
    if (block.blocks) next.blocks = mergeBlocks(existingBlock.blocks, block.blocks);
    else if (existingBlock.blocks) next.blocks = existingBlock.blocks;
    next.block_order = block.block_order && block.block_order.length ? block.block_order : existingBlock.block_order;
    if (next.block_order === undefined) delete next.block_order;
    merged[blockKey] = next;
  }
  return merged;
}

function mergeSectionObjects(existing, patch) {
  if (!existing) return patch;
  const merged = { ...existing, ...patch };
  merged.settings = { ...(existing.settings || {}), ...(patch.settings || {}) };
  if (patch.blocks) {
    merged.blocks = mergeBlocks(existing.blocks, patch.blocks);
  } else if (existing.blocks) {
    merged.blocks = existing.blocks;
  }
  // block_order: only take the patch's order if the caller actually supplied one AND intends to
  // reorder/add blocks; otherwise keep the existing order untouched (a mobile-only refinement pass
  // should never silently reshuffle or drop blocks it didn't mean to touch).
  merged.block_order = patch.block_order && patch.block_order.length ? patch.block_order : existing.block_order;
  return merged;
}

// Shopify's own section keys always look like "<type>_<6-char-random-suffix>" (e.g.
// "multicolumn_rxMYDJ", "featured_collection_z9r7qr") — the Theme Editor's own section-settings
// deep-linking depends on this shape, and a plain descriptive key (e.g. "text_columns_3") breaks
// it. Mixed-case letters + digits, matching every real example seen in this theme's own
// Shopify-generated demo content. The exact same requirement applies to BLOCK ids one level down
// (e.g. "column_pR3xQ1", not "column_1") — confirmed real failure mode: a block written under a
// plain descriptive key like "column_1"/"heading_1" is not reliably editable in the Theme Editor
// (block-settings deep-linking and drag-reorder both key off this shape same as sections do), yet
// nothing in this file enforced it for blocks until this fix — every block key written before it
// needs a one-off migration pass, see scripts/shopify/migrate-block-keys.js.
const SECTION_KEY_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function randomSectionKeySuffix(length = 6) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += SECTION_KEY_ALPHABET[Math.floor(Math.random() * SECTION_KEY_ALPHABET.length)];
  }
  return out;
}

// A key already shaped like real Shopify output ("<type>_<6-char-alnum>") is left alone even if
// it happens to already exist — re-randomizing on every touch would churn block ids for no reason
// (customer-facing state, e.g. a cart-drawer deep link, can reference one). Only a plainly
// invented/descriptive key (e.g. "column_1", "heading_1") gets rewritten.
// Shopify's own key prefix for a type: leading underscores dropped, hyphens -> underscores
// (confirmed real keys: "media_gallery_KkKjH8" for type "media-gallery", "group_izU6KH" for the
// private theme block "_group", "collections_list_Q64RUL" for "collections-list").
function shopifyKeyBase(type) {
  return type.replace(/^_+/, '').replace(/-/g, '_');
}

// Accepts Shopify's own shape AND the literal "<type>_<6>" shape this project wrote before
// shopifyKeyBase existed (e.g. "text-with-icon_k7OEaH"), so neither gets churned.
function looksLikeRealKey(key, type) {
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^(${esc(type)}|${esc(shopifyKeyBase(type))})_[A-Za-z0-9]{6}$`).test(key);
}

// Rewrites every block key in `blocks`/`block_order` that doesn't already look like a real
// Shopify-generated id to a fresh "<blockType>_<random6>" key, recursing into any block that
// itself carries a nested `blocks`/`block_order` (e.g. flexible-area's `item-group` block). A key
// already present in `existingBlocks` (this exact section's on-disk blocks map before this write)
// is preserved as-is even if it doesn't match the shape — it was presumably written by a real
// Shopify save at some point and rewriting it now would silently orphan any customer-facing
// reference to it. A `"static": true` block is never renamed either: its key IS the `id` the
// parent's Liquid renders it by (`{% content_for 'block', id: 'header-static', ... %}`), so a
// renamed static block simply stops rendering. Returns the same shape `{ blocks, block_order }`
// with keys rewritten in place.
function rewriteBlockKeys(blocks, blockOrder, existingBlocks = {}) {
  if (!blocks) return { blocks, block_order: blockOrder };
  const renameMap = {};
  const newBlocks = {};
  for (const [key, block] of Object.entries(blocks)) {
    let finalKey = key;
    const isAppBlock = String(block?.type).includes('://'); // "shopify://apps/..." — key is the app's own
    if (!(key in existingBlocks) && block?.type && !block.static && !isAppBlock && !looksLikeRealKey(key, block.type)) {
      do {
        finalKey = `${shopifyKeyBase(block.type)}_${randomSectionKeySuffix()}`;
      } while (finalKey in newBlocks || finalKey in blocks);
      renameMap[key] = finalKey;
    }
    const nested = block?.blocks
      ? rewriteBlockKeys(block.blocks, block.block_order, {})
      : null;
    newBlocks[finalKey] = nested ? { ...block, blocks: nested.blocks, block_order: nested.block_order } : block;
  }
  const newOrder = (blockOrder || []).map((k) => renameMap[k] || k);
  return { blocks: newBlocks, block_order: newOrder, renameMap };
}

function upsertTemplateSection(store, themeId, templateKey, sectionKey, rawSectionObject, positionAfter, merge = false, figmaNodes = null, svgExportCount = 0) {
  const filePath = path.join(getThemeDir(store, themeId), templateKey);
  const { header, data } = readTemplateData(filePath);

  // A key already present in this template is an update/reposition call — always keep it as-is
  // (the aside-group "reuse the EXISTING key" convention, and any merge/mobile-refinement pass,
  // depend on this). A key that doesn't exist yet is a brand-new section: whatever descriptive
  // key the caller passed (or invented) is only ever a type hint here — it gets replaced with a
  // real Shopify-shaped "<type>_<random6>" key so the file never ends up with a key the Theme
  // Editor itself wouldn't have produced.
  const isNewKey = !(sectionKey in data.sections);
  const requestedType = rawSectionObject?.type;
  const finalKey = isNewKey && requestedType ? `${shopifyKeyBase(requestedType)}_${randomSectionKeySuffix()}` : sectionKey;

  const objectToValidate = merge ? mergeSectionObjects(data.sections[finalKey], rawSectionObject) : rawSectionObject;

  // Same "<type>_<random6>" enforcement as the section key above, one level down — a block written
  // under a plain descriptive key (e.g. "column_1") isn't reliably editable in the Theme Editor.
  // existingBlocks is this exact section's on-disk blocks map (empty for a brand-new section) so a
  // key that was already real (written by an earlier real save) is never churned.
  const existingBlocksOnDisk = data.sections[finalKey]?.blocks || {};
  let blockKeyRenames = {};
  if (objectToValidate.blocks) {
    const { blocks: rekeyedBlocks, block_order: rekeyedOrder, renameMap } = rewriteBlockKeys(
      objectToValidate.blocks,
      objectToValidate.block_order,
      existingBlocksOnDisk
    );
    objectToValidate.blocks = rekeyedBlocks;
    objectToValidate.block_order = rekeyedOrder;
    blockKeyRenames = renameMap || {};
  }

  // Hard gate: a section "type" with no matching real sections/<type>.liquid file is always an
  // invented/mistaken file choice (a real design never maps to a file that doesn't exist in this
  // theme) — reject outright instead of writing it "unvalidated", which would silently ship a
  // section Shopify can't actually render.
  const schema = extractSchema(store, themeId, objectToValidate.type);
  if (!schema) {
    throw new Error(
      `No sections/${objectToValidate.type}.liquid exists in this theme — refusing to write section "${finalKey}" with an invented/nonexistent type. Pick a real file from list_theme_files.`
    );
  }

  // Auto-correct in code rather than rejecting and making the caller spend another turn fixing
  // it: out-of-range/off-step numbers get clamped+snapped, invalid "select" values fall back to
  // the field's own default, unknown/invented field ids get dropped. The write always proceeds;
  // `notes` just says what (if anything) was corrected, for the caller to report back.
  const { section: sectionObject, notes } = sanitizeSection(store, themeId, objectToValidate);
  if (Object.keys(blockKeyRenames).length) {
    notes.push(
      `Auto-renamed block key(s) to real "<type>_<random6>" shape (plain descriptive keys aren't ` +
      `reliably editable in the Theme Editor): ${Object.entries(blockKeyRenames).map(([o, n]) => `"${o}" -> "${n}"`).join(', ')}.`
    );
  }

  // Deterministic cross-check against whatever Figma node(s) this same conversation already
  // fetched — catches the semantic gaps sanitizeSection can't see (schema-valid but missing bg
  // color / highlight brackets / enough repeated blocks). Same auto-correct policy as
  // sanitizeSection above: when there's exactly one color field and one matching Figma fill, it's
  // applied directly (not just reported) — only genuinely ambiguous cases (which of several
  // fields/fills pair up, how many blocks to duplicate, which field to bracket) fall back to a
  // "Flagged" note instead. See audit-section.js for the exact rules.
  if (figmaNodes && figmaNodes.length) {
    const fontScale = loadFontScaleConfig(store, themeId);
    notes.push(...auditSectionAgainstFigma(figmaNodes, sectionObject, schema, fontScale, loadPaddingConfig(store, themeId)));
    for (const node of figmaNodes) {
      const fileNote = findBetterFileMatch(store, themeId, node?.name, sectionObject.type);
      if (fileNote) notes.push(fileNote);
    }
  }

  // Report-only (never auto-fills — see reportMissingFields' own docstring for why): every schema
  // field the model didn't explicitly write, flagged louder when its default is a non-blank
  // placeholder that would otherwise render as real, unintended content.
  notes.push(...reportMissingFields(sectionObject, schema));

  // Flags a built-in icon-select value with no matching real SVG export attempted this whole
  // conversation — catches the "guessed a built-in icon instead of fetching the real Figma vector"
  // failure mode the MAPPING_RULES icon rule warns against but can't itself enforce.
  notes.push(...reportUnexportedIcons(sectionObject, schema, svgExportCount));

  const existingIndex = data.order.indexOf(finalKey);
  data.sections[finalKey] = sectionObject;

  // Re-insert this key at its requested position, without disturbing any other key's position.
  // Updating an already-placed section with no explicit position_after keeps its current spot —
  // only a brand-new key with no position_after falls back to appending at the end.
  data.order = data.order.filter((key) => key !== finalKey);
  if (positionAfter === 'start') {
    data.order.unshift(finalKey);
  } else if (positionAfter && data.order.includes(positionAfter)) {
    data.order.splice(data.order.indexOf(positionAfter) + 1, 0, finalKey);
  } else if (positionAfter == null && existingIndex !== -1) {
    data.order.splice(existingIndex, 0, finalKey);
  } else {
    data.order.push(finalKey);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${header}${JSON.stringify(data, null, 2)}\n`, 'utf8');

  // sectionKey echoes back the REAL key this ended up written under — when isNewKey generated a
  // fresh "<type>_<random6>" key, this is the only way the caller learns what it actually is (it
  // no longer gets to choose), e.g. for a later positionAfter call that targets this section.
  return { sectionKey: finalKey, sections: Object.keys(data.sections), order: data.order, notes, blockKeyRenames };
}

module.exports = { upsertTemplateSection, readTemplateSection, shopifyKeyBase, looksLikeRealKey, themeRefPath };
