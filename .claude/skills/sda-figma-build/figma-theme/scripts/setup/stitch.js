// Stitch viewport screenshots (top → bottom) into one full-page image, for stores whose storefront is password-protected:
// the BOT's Chrome opens the theme preview from admin (no password needed there), scrolls one viewport at a time and saves
// each screenshot; this joins them. The last image may overlap the previous one — pass --last-offset <px> to crop its top.
//   node .claude/skills/sda-figma-build/figma-theme/scripts/setup/stitch.js <out.png> <shot1> <shot2> … [--last-offset <px>]
const sharp = require('sharp');

const args = process.argv.slice(2);
const i = args.indexOf('--last-offset');
const lastOffset = i >= 0 ? Number(args.splice(i, 2)[1]) || 0 : 0;
const [out, ...files] = args;
if (!out || !files.length || out === '--help') {
  console.error('usage: setup/stitch <out.png> <shot1> <shot2> … [--last-offset <px>]');
  process.exit(out === '--help' ? 0 : 1);
}

(async () => {
  const metas = await Promise.all(files.map((f) => sharp(f).metadata()));
  const width = Math.min(...metas.map((m) => m.width));
  const parts = [];
  for (const [n, f] of files.entries()) {
    let img = sharp(f).resize({ width });
    let buf = await img.png().toBuffer();
    if (n === files.length - 1 && lastOffset > 0) {
      const m = await sharp(buf).metadata();
      const top = Math.min(lastOffset, m.height - 1);
      buf = await sharp(buf).extract({ left: 0, top, width: m.width, height: m.height - top }).png().toBuffer();
    }
    parts.push({ buf, height: (await sharp(buf).metadata()).height });
  }
  const height = parts.reduce((s, p) => s + p.height, 0);
  let y = 0;
  const composite = parts.map((p) => { const c = { input: p.buf, top: y, left: 0 }; y += p.height; return c; });
  await sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).composite(composite).png().toFile(out);
  console.log(`OK ${out} ${width}x${height} from ${files.length} shots`);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
