#!/usr/bin/env node
// Match every Figma page section's layer name against the theme's REAL section admin names
// (schema "name", translation resolved) before anything gets configured — so the agent only has to
// judge the few sections a name can't settle, instead of every section on every page.
//
// Names are normalized first (case, accents, punctuation, plural "s", "w/" = with, trailing numbers
// like "Slideshow 8", "[M]"/"Mobile"/"PC" markers), then each section gets one status:
//   exact      normalized layer name == an admin name (or filename) that's allowed on this template
//   similar    no exact match, but one admin name is clearly closest (typos, "Feature collections")
//   ambiguous  two or more admin names are about equally close, or an exact name is shared by
//              several allowed files — decide from the render (see `hints`) or ask
//   none       nothing close — identify from content (setup.md §4) or ask the designer
// A match is still only a candidate: setup.md §4's content/blockTypes checks always apply.
//
// The theme profile's optional section-hints.json (theme-profiles/<theme>/) adds `aliases` (layer
// names no admin name resembles, e.g. "Menu" → mobile-navigation) and `hints` (for a matched type,
// another section to consider and the visible sign that decides it).
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/figma/match-section-names.js <store> <themeId> "<figma-url>" [--template "<page>=<template>"]... [--table]
//   <figma-url>: the 'Template' frame/section (every page inside it), a whole Figma page, or one
//   page frame. Page → template is guessed from the page name (Homepage → index, Product page →
//   product, …); override with --template "Landing=page.landing". Frames whose name doesn't start
//   like a page (overlays, states such as "Sticky add to cart") are listed under `otherFrames`, not
//   matched. Output: minified JSON, or a readable table with --table.
require('../../lib/env');
const fs = require('fs');
const { fetchFigmaNode, fetchFigmaNodes, parseFigmaUrl } = require('../../src/figma/fetch-figma');
const { listSections, allowedOnTemplate } = require('../../src/shopify/section-catalog');
const { themeRefPath } = require('../../src/shopify/template-section');

const SIMILAR_MIN = 0.8;
const AMBIGUOUS_MIN = 0.55;
const CLEAR_MARGIN = 0.1;
const NOISE_TOKENS = new Set(['m', 'mobile', 'desktop', 'pc', 'section', 'new']);
// Maximize files (Toys, 2026) also park color boards ("Color tones · …"), backups ("Homepage · backup
// before WF v2"), moodboards and image libraries next to the page frames.
const NON_PAGE_NAMES = /general config|overlay|color scheme|colou?r tones?|store colou?rs|typography|customer note|design system|\bfilter\b|popup|drawer|backup|moodboard|image lib|wireframe/i;
const SKIP_TYPES = new Set(['RECTANGLE', 'VECTOR', 'TEXT', 'LINE', 'ELLIPSE', 'BOOLEAN_OPERATION', 'STAR', 'POLYGON']);
// Matched against the START of the normalized page frame name, so state frames like "Sticky add to
// cart" or "Collapsible tab - in product page" aren't taken for pages.
const TEMPLATE_GUESSES = [
  [/^(home ?page|home|index)\b/, 'index'],
  [/^(list collection|collection list|all collection)/, 'list-collections'],
  [/^collection\b/, 'collection'],
  [/^(product|pdp)\b/, 'product'],
  [/^cart\b/, 'cart'],
  [/^(article|blog post|blog detail)/, 'article'],
  [/^blog\b/, 'blog'],
  [/^search\b/, 'search'],
  [/^contact\b/, 'page.contact'],
  [/^(404|not found)/, '404'],
  [/^password\b/, 'password'],
  [/^(about|faq|landing|page)\b/, 'page'],
];

function parseArgs(argv) {
  const [store, themeId, url, ...rest] = argv;
  const templateOverrides = {};
  let table = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--table') table = true;
    else if (rest[i] === '--template' && rest[i + 1]) {
      const [page, template] = rest[++i].split('=');
      templateOverrides[normalize(page)] = template;
    }
  }
  return { store, themeId, url, templateOverrides, table };
}

const ABBREVIATIONS = { w: 'with', img: 'image', pdp: 'product', faqs: 'faq' };

function tokens(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // "Rêcntly" → "Recntly"
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => ABBREVIATIONS[t] || t)
    .filter((t) => t && !/^\d+$/.test(t) && !NOISE_TOKENS.has(t))
    .map((t) => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function normalize(text) {
  return tokens(text).join(' ');
}

function bigrams(s) {
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

function editDistance(x, y) {
  const row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[y.length];
}

// Two words count as the same when one is the other plus a short ending ("feature" / "featured")
// or a typo: 1 edit in a 5+ letter word, 2 in a 6+ letter word ("collum" / "column").
function sameWord(x, y) {
  if (x === y) return true;
  const shorter = Math.min(x.length, y.length);
  if (shorter < 4) return false;
  if ((x.startsWith(y) || y.startsWith(x)) && Math.abs(x.length - y.length) <= 2) return true;
  if (shorter < 5) return false;
  return editDistance(x, y) <= (shorter >= 6 ? 2 : 1);
}

// Every word of `a` appears (fuzzily) in `b`: "Blog" → "Blog posts", "Descriptions" →
// "Collection description". Scored below a full match so a real exact name always wins.
const CONTAINED_SCORE = 0.8;

// Average of character-bigram Dice (catches typos) and fuzzy-word Jaccard (catches word order and a
// dropped word); a layer name whose words all sit inside a longer admin name scores at least
// CONTAINED_SCORE.
function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ba = bigrams(a.replace(/ /g, ''));
  const bb = bigrams(b.replace(/ /g, ''));
  const pool = [...bb];
  let hits = 0;
  for (const g of ba) {
    const i = pool.indexOf(g);
    if (i >= 0) { hits++; pool.splice(i, 1); }
  }
  const dice = ba.length + bb.length ? (2 * hits) / (ba.length + bb.length) : 0;
  const ta = [...new Set(a.split(' '))];
  const tb = [...new Set(b.split(' '))];
  const inter = ta.filter((t) => tb.some((u) => sameWord(t, u))).length;
  const jaccard = inter / (ta.length + tb.length - inter);
  const score = (dice + jaccard) / 2;
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return 1; // "Slide show" = "Slideshow"
  if (inter === ta.length && inter === tb.length) return Math.max(score, 0.97);
  if (inter === ta.length) return Math.max(score, CONTAINED_SCORE);
  // The admin name sits inside a longer layer name ("Text columns with icons height - Full",
  // "Timeline/ Carousel inline with Timeline"). Not for one short generic word (Page, Video, Flow).
  const bInA = tb.filter((t) => ta.some((u) => sameWord(t, u))).length;
  if (bInA === tb.length && (tb.length >= 2 || tb[0].length >= 6)) return Math.max(score, CONTAINED_SCORE);
  return score;
}

function guessTemplate(pageName, overrides) {
  const key = normalize(pageName);
  if (overrides[key]) return overrides[key];
  for (const [re, template] of TEMPLATE_GUESSES) if (re.test(key)) return template;
  return null;
}

const PAGE_BATCH = 3;
const RATE_LIMIT_RETRIES = 3;

// Figma answers 429 when a file is fetched too often: wait and retry a short limit, stop with a
// clear message on a long one (seen: ~94 h on a "low" limit-type file).
async function withRetry(call) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      if (err.response?.status !== 429 || attempt >= RATE_LIMIT_RETRIES) throw err;
      const waitS = Number(err.response.headers?.['retry-after']) || 30;
      if (waitS > 120) {
        throw new Error(`Figma rate limit on this file: retry after ~${Math.round(waitS / 3600)}h ` +
          `(plan tier ${err.response.headers['x-figma-plan-tier'] || '?'}, limit type ` +
          `${err.response.headers['x-figma-rate-limit-type'] || '?'}). Use a token with a full seat on this file's team, or wait.`);
      }
      console.error(`Figma rate limit — retrying in ${waitS}s (${attempt + 1}/${RATE_LIMIT_RETRIES})`);
      await new Promise((r) => setTimeout(r, waitS * 1000));
    }
  }
}

function isPageContainer(node) {
  return node.type === 'CANVAS' || node.type === 'SECTION';
}

// Fetch shallow first (a whole Figma page at full depth times out), find the page frames —
// descending into a 'Template' frame/section when there is one — then fetch only those pages, two
// levels deep (sections + a group's children), a few per request.
async function fetchPages(url, token) {
  const { fileKey, nodeId } = parseFigmaUrl(url);
  if (!nodeId) throw new Error('The Figma URL needs a node-id (the Template frame, a Figma page, or one page frame).');
  const nodeUrl = (id) => `https://www.figma.com/design/${fileKey}/f?node-id=${id.replace(/:/g, '-')}`;
  const first = async (u, depth) => {
    const res = await withRetry(() => fetchFigmaNode(u, token, depth));
    return Array.isArray(res) ? res[0] : res;
  };

  let root = await first(url, 1);
  if (!root) throw new Error('Figma returned no node for that URL');
  if (!isPageContainer(root)) return [await first(url, 2)];

  // 'Template', or one per viewport ('Template - mobile' / 'Template - Desktop').
  const templates = (root.children || []).filter((c) => /^template\b/i.test((c.name || '').trim()));
  const containers = templates.length
    ? await Promise.all(templates.map(async (t) => ({ label: templates.length > 1 ? t.name.trim() : null, node: await first(nodeUrl(t.id), 1) })))
    : [{ label: null, node: root }];

  const stubs = containers.flatMap(({ label, node }) => (node?.children || [])
    .filter((c) =>
      ['FRAME', 'INSTANCE', 'COMPONENT'].includes(c.type) &&
      !NON_PAGE_NAMES.test(c.name || '') &&
      (c.box?.width || 0) >= 300)
    .map((c) => ({ id: c.id, label })));
  const pages = [];
  for (let i = 0; i < stubs.length; i += PAGE_BATCH) {
    const batch = stubs.slice(i, i + PAGE_BATCH);
    const fetched = await withRetry(() => fetchFigmaNodes(batch.map((p) => nodeUrl(p.id)), token, 2));
    fetched.forEach((page, j) => {
      if (page) pages.push({ ...page, container: batch[j].label });
    });
  }
  return pages;
}

// A GROUP is unwrapped only when it holds several sections stacked top-to-bottom (e.g. Header +
// Slideshow grouped together); a group whose children overlap (text over an image) is one section.
function stackedSections(group) {
  const kids = (group.children || []).filter((c) => !SKIP_TYPES.has(c.type) && c.box);
  if (kids.length < 2) return null;
  const sorted = [...kids].sort((a, b) => a.box.y - b.box.y);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].box.y < sorted[i - 1].box.y + sorted[i - 1].box.height - 2) return null;
  }
  const width = group.box?.width || 0;
  return sorted.every((c) => c.box.width >= width * 0.85) ? sorted : null;
}

function collectSections(page) {
  const out = [];
  for (const child of page.children || []) {
    if (SKIP_TYPES.has(child.type) || (child.box?.height || 0) < 24) continue;
    const stacked = child.type === 'GROUP' ? stackedSections(child) : null;
    out.push(...(stacked || [child]));
  }
  return out;
}

// A section goes in a section group when its schema only allows groups, or when the theme never
// uses it in a template, only in a group (header, footer, announcement bar) AND the Figma layer sits
// at the top or bottom of the page. Otherwise (e.g. a media gallery the demo happens to keep in
// footer-group, shown mid-page) it goes in the page template.
function placementOf(section, edge) {
  if (section.enabledGroups && !section.templates) return section.enabledGroups.map((g) => `${g}-group`).join(' / ');
  if (edge && section.usedInGroups.length && !section.usedInTemplates.length) return section.usedInGroups.join(' / ');
  return 'template';
}

function matchOne(layer, catalog, template, profile, edge) {
  // Maximize names sections "<Section> · <Setting> = <Value>" / "<Section> · <variant>": the part
  // before the first " · " is the section, so it is tried as its own query too.
  const head = layer.name && layer.name.includes(' · ') ? layer.name.split(' · ')[0] : null;
  const queries = [...new Set([layer.name, head, layer.component?.name].filter(Boolean).map(normalize).filter(Boolean))];
  const result = { name: layer.name, nodeId: layer.id };
  if (layer.component?.name) result.component = layer.component.name;
  if (!queries.length) return { ...result, status: 'none', reason: 'empty name' };

  const alias = queries.map((q) => profile.aliases?.[q]).find(Boolean);
  if (alias) {
    const target = catalog.find((s) => s.type === alias);
    return {
      ...result,
      status: 'exact',
      match: target
        ? describe(target, 1, template, 'alias', edge)
        : { type: alias, adminName: alias === '@app' ? 'app block (not a theme section)' : null, score: 1, via: 'alias', placement: alias === '@app' ? 'app block' : 'unknown' },
      hints: profile.hints?.[alias] || undefined,
    };
  }

  const scored = catalog.map((s) => {
    const byName = s.name ? Math.max(...queries.map((q) => similarity(q, normalize(s.name)))) : 0;
    const byFile = Math.max(...queries.map((q) => similarity(q, normalize(s.type)))) * 0.95;
    return { section: s, score: Math.max(byName, byFile), via: byName >= byFile ? 'admin name' : 'filename' };
  });
  const allowed = scored.filter((c) => c.section.usedInGroups.length || allowedOnTemplate(c.section, template) !== false);
  allowed.sort((a, b) => b.score - a.score);
  const top = allowed.slice(0, 3);
  const candidates = top.map((c) => describe(c.section, c.score, template, c.via, edge));

  // Two allowed files with the same normalized name ("Collection list" / "Collections list") stay
  // ambiguous; layout-only twins (gift-card-header) were already dropped by allowedOnTemplate.
  const exact = allowed.filter((c) => c.score >= 0.999 || (c.via === 'filename' && c.score >= 0.949));
  let status;
  if (exact.length === 1) status = 'exact';
  else if (exact.length > 1) status = 'ambiguous';
  else if (top[0] && top[0].score >= SIMILAR_MIN && (!top[1] || top[0].score - top[1].score >= CLEAR_MARGIN)) status = 'similar';
  else if (top[0] && top[0].score >= AMBIGUOUS_MIN) status = 'ambiguous';
  else status = 'none';

  const out = { ...result, status };
  if (status === 'exact' || status === 'similar') {
    const best = exact[0] || top[0];
    out.match = describe(best.section, best.score, template, best.via, edge);
    // A longer admin name containing every word of this one (Testimonials → Testimonial with
    // cards, Video → Video hero) is the classic near-twin; list it so the render decides.
    const words = normalize(best.section.name || best.section.type).split(' ');
    const twins = allowed
      .filter((c) => c.section !== best.section && c.section.name)
      .filter((c) => words.every((w) => normalize(c.section.name).split(' ').includes(w)))
      .map((c) => c.section.type);
    if (twins.length) out.alsoConsider = twins;
    if (profile.hints?.[best.section.type]) out.hints = profile.hints[best.section.type];
  } else if (status === 'ambiguous') {
    out.candidates = candidates;
    const hints = top.flatMap((c) => profile.hints?.[c.section.type] || []);
    if (hints.length) out.hints = hints;
  } else if (candidates.length) {
    out.closest = candidates[0];
  }
  return out;
}

function describe(section, score, template, via, edge) {
  return {
    type: section.type,
    adminName: section.name,
    score: Math.round(score * 100) / 100,
    via,
    placement: placementOf(section, edge),
    allowedOnTemplate: allowedOnTemplate(section, template),
  };
}

function loadProfile(store, themeId) {
  try {
    const p = themeRefPath(store, themeId, 'section-hints.json');
    return p ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
  } catch {
    return {};
  }
}

function printTable(report) {
  const icon = { exact: '✓', similar: '≈', ambiguous: '?', none: '✗' };
  for (const page of report.pages) {
    console.log(`\n${page.page}  (template: ${page.template || 'unknown'})`);
    for (const s of page.sections) {
      let detail = '';
      if (s.match) detail = `${s.match.type} — "${s.match.adminName || ''}" ${s.match.score} (${s.match.placement})`;
      else if (s.candidates) detail = s.candidates.map((c) => `${c.type} ${c.score}`).join(' | ');
      else if (s.closest) detail = `closest: ${s.closest.type} ${s.closest.score}`;
      console.log(`  ${icon[s.status]} ${s.status.padEnd(9)} ${JSON.stringify(s.name).padEnd(34)} → ${detail}`);
      if (s.alsoConsider) console.log(`      also consider: ${s.alsoConsider.join(', ')}`);
      for (const h of s.hints || []) console.log(`      hint: ${h.consider ? `→ ${h.consider} ` : ''}when ${h.when}`);
    }
  }
  if (report.otherFrames.length) {
    console.log(`\nNot matched (no page template recognised; overlays/states, or pass --template "<name>=<template>"):`);
    console.log(`  ${report.otherFrames.join(' · ')}`);
  }
  console.log(`\nSummary: ${Object.entries(report.summary).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.store || !args.themeId || !args.url) {
    console.error('Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/figma/match-section-names.js <store> <themeId> "<figma-url>" [--template "<page>=<template>"]... [--table]');
    process.exit(1);
  }
  try {
    const catalog = listSections(args.store, args.themeId);
    const profile = loadProfile(args.store, args.themeId);
    const figmaPages = await fetchPages(args.url, process.env.FIGMA_ACCESS_TOKEN);

    const summary = { exact: 0, similar: 0, ambiguous: 0, none: 0 };
    const pages = [];
    const otherFrames = [];
    for (const page of figmaPages) {
      const template = guessTemplate(page.name, args.templateOverrides);
      if (!template) {
        otherFrames.push(page.container ? `${page.name} [${page.container}]` : page.name);
        continue;
      }
      const layers = collectSections(page);
      const sections = layers.map((layer, i) =>
        matchOne(layer, catalog, template, profile, i <= 1 || i === layers.length - 1));
      sections.forEach((s) => summary[s.status]++);
      pages.push({ page: page.container ? `${page.name} [${page.container}]` : page.name, nodeId: page.id, template, sections });
    }
    const report = { store: args.store, themeId: args.themeId, pages, otherFrames, summary };
    if (args.table) printTable(report);
    else console.log(JSON.stringify(report));
  } catch (err) {
    console.error('ERROR:', err.message);
    if (err.response) console.error('status:', err.response.status, JSON.stringify(err.response.data));
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { normalize, similarity, matchOne };
