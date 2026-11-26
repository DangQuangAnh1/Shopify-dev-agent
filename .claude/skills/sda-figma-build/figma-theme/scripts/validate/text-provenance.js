#!/usr/bin/env node
// Flags text content that has no real source in the fetched Figma JSON — the deterministic check
// behind the "never invent content" rule, which prose alone hasn't been enough to enforce: real
// AI-Setup output was found to have fabricated a copyright line naming the THEME VENDOR
// ("Designed by Omni Themes"), a several-paragraph brand story where the design had one sentence,
// and a whole invented "Save $25 bundle" upsell in place of a real ingredient list — none of which
// a human reviewer should have to catch by re-reading every section by hand.
//
// This is a SIMILARITY check, not a spellchecker — it doesn't validate grammar or correctness, only
// whether a written string plausibly traces back to SOMETHING in the real Figma text pool (allowing
// for minor rewording, punctuation differences, capitalization). A low-similarity result means "this
// looks invented, go verify by hand" — it is a flag for human/model review, not an auto-reject.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/validate/text-provenance.js <writtenTextsJsonFile> <figmaTextsJsonFile> [minSimilarity]
//   writtenTextsJsonFile: JSON array of strings — every text/richtext field VALUE you actually wrote
//     for this section (strip HTML tags yourself before passing them in; this script compares plain
//     text only). Short strings (<15 chars — a button label, a single price, a short title) are
//     skipped entirely: provenance-checking something that short produces too many false positives
//     to be useful, so only check body copy/paragraphs/long headings here.
//   figmaTextsJsonFile: JSON array of strings — the section's own `texts` array, exactly as
//     `figma/extract-section-facts.js` already collects it (recursive TEXT.characters walk) — the real
//     source pool to check against.
//   minSimilarity: optional, 0-1, default 0.5 — a written string scoring BELOW this against every
//     real Figma text is flagged. Lower = more lenient (fewer false flags, may miss real
//     fabrications); higher = stricter.
const fs = require('fs');

const [, , writtenFile, figmaFile, minSimArg] = process.argv;
if (!writtenFile || !figmaFile) {
  console.error(
    'Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/validate/text-provenance.js <writtenTextsJsonFile> <figmaTextsJsonFile> [minSimilarity]'
  );
  process.exit(1);
}
const minSimilarity = minSimArg ? parseFloat(minSimArg) : 0.5;

const written = JSON.parse(fs.readFileSync(writtenFile, 'utf8'));
const figmaTexts = JSON.parse(fs.readFileSync(figmaFile, 'utf8'));

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Token-overlap similarity (Jaccard on word sets) — cheap, no dependencies, and robust to
// paraphrase-level rewording (word order, minor synonym swaps) while still catching wholesale
// invention (a written string sharing almost no real words with anything in the Figma pool).
function similarity(a, b) {
  const setA = new Set(normalize(a).split(' ').filter(Boolean));
  const setB = new Set(normalize(b).split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) if (setB.has(w)) intersection += 1;
  const union = setA.size + setB.size - intersection;
  return intersection / union;
}

// A long written string can legitimately be a CONCATENATION of several separate Figma text nodes
// (e.g. a heading + a paragraph read as one richtext block) — so also check similarity against the
// ENTIRE figma text pool joined together, not just the single best-matching individual node.
const joinedFigmaPool = figmaTexts.join(' ');

let flaggedCount = 0;
for (const text of written) {
  const plain = normalize(text);
  if (plain.length < 15) continue; // too short to meaningfully check — skip (see header comment)

  let best = 0;
  let bestSource = null;
  for (const source of figmaTexts) {
    const sim = similarity(text, source);
    if (sim > best) {
      best = sim;
      bestSource = source;
    }
  }
  const poolSim = similarity(text, joinedFigmaPool);
  const finalScore = Math.max(best, poolSim);

  if (finalScore < minSimilarity) {
    flaggedCount += 1;
    console.log(`FLAG  "${text.slice(0, 80)}${text.length > 80 ? '…' : ''}"`);
    console.log(`      best match in Figma texts (score ${best.toFixed(2)}): ${bestSource ? `"${bestSource.slice(0, 60)}"` : '(none)'}`);
    console.log(`      whole-pool score: ${poolSim.toFixed(2)} — below threshold ${minSimilarity}, no real source found`);
  } else {
    console.log(`OK    "${text.slice(0, 60)}${text.length > 60 ? '…' : ''}" (score ${finalScore.toFixed(2)})`);
  }
}

console.log(`\n${flaggedCount} of ${written.length} written text(s) flagged as possibly fabricated (no real Figma source found).`);
if (flaggedCount > 0) {
  console.log(
    'A flag is not automatically wrong — re-read the section\'s real Figma text yourself and confirm ' +
      'whether this is genuinely invented content or just a legitimate paraphrase/concatenation this ' +
      'similarity check underestimated. Never silently ignore a flag without that check.'
  );
}
