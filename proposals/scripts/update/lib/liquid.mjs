// Lightweight Liquid scanners. They are heuristics: they ignore dynamic names
// (variables / interpolation) and are meant to surface likely breakages.

import { parseJsonc } from './jsonc.mjs';

const SCHEMA_RE = /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/;

export function extractSchema(text) {
  const m = text.match(SCHEMA_RE);
  if (!m) return { present: false };
  try {
    // Lenient like Shopify: vendor schemas ship trailing commas (Maximize 2.2.0)
    return { present: true, schema: parseJsonc(m[1]).data };
  } catch (e) {
    return { present: true, error: e.message };
  }
}

/** Remove {% comment %} blocks, {% # %} tags, {% schema %} and {% javascript/stylesheet %} bodies. */
export function stripNonCode(text) {
  return text
    .replace(/{%-?\s*comment\s*-?%}[\s\S]*?{%-?\s*endcomment\s*-?%}/g, '')
    .replace(/{%-?\s*#[\s\S]*?%}/g, '')
    .replace(SCHEMA_RE, '')
    .replace(/{%-?\s*(javascript|stylesheet)\s*-?%}[\s\S]*?{%-?\s*end\1\s*-?%}/g, '');
}

const all = (re, text) => [...text.matchAll(re)].map((m) => m[1]);

export const findRenders = (t) => all(/\b(?:render|include)\s+['"]([^'"{}]+)['"]/g, t);
export const findSectionTags = (t) => all(/{%-?\s*section\s+['"]([^'"{}]+)['"]/g, t);
export const findSectionGroups = (t) => all(/{%-?\s*sections\s+['"]([^'"{}]+)['"]/g, t);
export const findAssetRefs = (t) => all(/['"]([^'"{}\s]+\.[a-z0-9]+)['"]\s*\|\s*asset_(?:url|img_url)\b/gi, t);
export const findSettingsRefs = (t) => all(/(?<![\w.])settings\.([A-Za-z_]\w*)/g, t);
export const findTranslationKeys = (t) => all(/['"]([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+)['"]\s*\|\s*t\b/g, t);

export const MARKER_RE = /BSS-CUSTOM(?:\s+(?:START|END))?\s*:?\s*([A-Z]+-\d+)/g;
