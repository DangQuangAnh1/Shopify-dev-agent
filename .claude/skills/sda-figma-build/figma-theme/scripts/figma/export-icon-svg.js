#!/usr/bin/env node
// Export ONE Figma node as real, normalized SVG markup (width/height rewritten to 100%,
// style="fill: none;" added so it inherits the theme's icon-color setting) — use this whenever a
// section/block schema has a "Custom icon (SVG code)" field and the design shows a specific icon.
// Never guess the closest-sounding built-in preset icon name when the real vector is one call away.
//
// **Pass the node-id of the OUTERMOST icon container (the GROUP/FRAME/COMPONENT flagged
// `"decorative": true` by figma/fetch-node.js/figma/fetch-nodes.js), never an inner child VECTOR/path
// node.** Confirmed real bug: exporting an inner path instead of the whole icon group produces a
// small, wrong-looking fragment of the real icon (confirmed real case — a 4-path truck icon
// exported as just 1 of its paths, ~44% the real icon's byte size, a different `viewBox` aspect
// ratio entirely). If you already know the REAL node's own width/height (from the section's
// full-depth JSON you already fetched, before ever calling this script), pass them as the 2nd/3rd
// arg — this script then sanity-checks the exported SVG's own `viewBox` aspect ratio against them
// and warns loudly on a mismatch, catching exactly this failure mode before the wrong icon ever
// reaches a section's config.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/figma/export-icon-svg.js "<figma-url-with-node-id-of-the-icon-itself>" [expectedWidth] [expectedHeight] > icon.svg
require('../../lib/env');
const { fetchFigmaIconSvg } = require('../../src/figma/fetch-figma');

const [, , url, expectedWidthArg, expectedHeightArg] = process.argv;

if (!url) {
  console.error('Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/figma/export-icon-svg.js "<figma-url>" [expectedWidth] [expectedHeight]');
  process.exit(1);
}

function checkAspectRatio(svg, expectedWidth, expectedHeight) {
  const match = svg.match(/viewbox\s*=\s*"([^"]+)"/i);
  if (!match) {
    console.error('WARNING: could not read viewBox from the exported SVG — can’t sanity-check node choice.');
    return;
  }
  const parts = match[1].trim().split(/\s+/).map(Number);
  const [, , vw, vh] = parts;
  if (!vw || !vh) return;
  const exportedRatio = vw / vh;
  const expectedRatio = expectedWidth / expectedHeight;
  const relDiff = Math.abs(exportedRatio - expectedRatio) / expectedRatio;
  if (relDiff > 0.15) {
    console.error(
      `WARNING: exported SVG's viewBox aspect ratio (${vw}x${vh} = ${exportedRatio.toFixed(2)}) differs ` +
        `from the real node's own box (${expectedWidth}x${expectedHeight} = ${expectedRatio.toFixed(2)}) ` +
        `by ${(relDiff * 100).toFixed(0)}% — this node-id may be a CHILD path inside the real icon, not ` +
        'the whole icon group. Re-check which node-id you passed before trusting this export.'
    );
  }
}

(async () => {
  try {
    const svg = await fetchFigmaIconSvg(url, process.env.FIGMA_ACCESS_TOKEN);
    if (expectedWidthArg && expectedHeightArg) {
      checkAspectRatio(svg, parseFloat(expectedWidthArg), parseFloat(expectedHeightArg));
    }
    console.log(svg);
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  }
})();
