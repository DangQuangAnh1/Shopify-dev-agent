#!/usr/bin/env node
// Shrink a screenshot to a small JPEG for upload (keeps tokens low when base64 is needed).
//   node scripts/tojpg.mjs <src.png> <out.jpg> [width=600] [quality=50]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const [src, out, w = '600', q = '50'] = process.argv.slice(2);
if (!src || !out) {
  console.error('usage: node scripts/tojpg.mjs <src.png> <out.jpg> [width] [quality]');
  process.exit(2);
}
const b64 = readFileSync(src).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(w), height: 100 } });
await page.setContent(`<style>body{margin:0}img{width:${Number(w)}px;display:block}</style><img src="data:image/png;base64,${b64}">`);
await (await page.$('img')).screenshot({ path: out, type: 'jpeg', quality: Math.round(Number(q)) });
await browser.close();
