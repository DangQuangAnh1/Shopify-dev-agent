#!/usr/bin/env node
// Record browser console errors / warnings, uncaught page errors and failed requests for ONE storefront URL.
// Used by sda-figma-build self-check (B9). Read-only: loads the page, never clicks or types anything.
//   node .claude/skills/sda-core/scripts/console-check.mjs --url <url> --out <json> [--device desktop|mobile] [--wait 4000] [--ignore <regex>]
// Output JSON: { url, finalUrl, device, passwordPage, counts: {error, warning, pageerror, requestfailed},
//                errors: [...], warnings: [...], pageerrors: [...], requestfailed: [...] }
// Exit: 0 = no console error / pageerror · 1 = errors found (see JSON) · 2 = usage · 3 = page did not load /
// storefront password page (use a preview URL the agent can open; never type a password).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i === -1 ? def : args[i + 1]; };
const url = opt('url');
const out = opt('out');
const device = opt('device', 'desktop');
const wait = Number(opt('wait', '4000'));
const ignore = opt('ignore') ? new RegExp(opt('ignore'), 'i') : null;
if (!url || !out || !['desktop', 'mobile'].includes(device)) {
  console.error('usage: node .claude/skills/sda-core/scripts/console-check.mjs --url <url> --out <json> [--device desktop|mobile] [--wait ms] [--ignore <regex>]');
  process.exit(2);
}

const viewport = device === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const result = { url, finalUrl: null, device, passwordPage: false, counts: {}, errors: [], warnings: [], pageerrors: [], requestfailed: [] };
const skip = (text) => ignore && ignore.test(text);

const browser = await chromium.launch({ headless: true });
let rc = 0;
try {
  const context = await browser.newContext({
    viewport, isMobile: device === 'mobile', hasTouch: device === 'mobile',
    userAgent: device === 'mobile'
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      : undefined,
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    const loc = m.location();
    const entry = { text: m.text().slice(0, 500), source: loc?.url ? `${loc.url}:${loc.lineNumber}` : '' };
    if (skip(entry.text)) return;
    if (m.type() === 'error') result.errors.push(entry);
    else if (m.type() === 'warning') result.warnings.push(entry);
  });
  page.on('pageerror', (e) => { if (!skip(e.message)) result.pageerrors.push({ text: String(e.message).slice(0, 500), stack: String(e.stack || '').split('\n').slice(0, 4).join('\n') }); });
  page.on('requestfailed', (r) => {
    const text = `${r.method()} ${r.url().slice(0, 300)} — ${r.failure()?.errorText || 'failed'}`;
    if (!skip(text)) result.requestfailed.push({ text });
  });
  let resp;
  try {
    resp = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
  } catch (e) {
    result.loadError = e.message.split('\n')[0];
    rc = 3;
  }
  if (rc !== 3) {
    await page.waitForTimeout(wait);
    // Scroll once to trigger lazy sections (their scripts often only run when visible).
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    result.finalUrl = page.url();
    result.status = resp ? resp.status() : null;
    result.passwordPage = /\/password(\?|$)/.test(new URL(page.url()).pathname + new URL(page.url()).search)
      || (await page.locator('form[action*="/password"]').count()) > 0;
    if (result.passwordPage) rc = 3;
  }
} finally {
  await browser.close();
}
result.counts = {
  error: result.errors.length, warning: result.warnings.length,
  pageerror: result.pageerrors.length, requestfailed: result.requestfailed.length,
};
if (rc === 0 && (result.counts.error || result.counts.pageerror)) rc = 1;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 2));
const c = result.counts;
console.log(`${rc === 3 ? 'NOT LOADED' : rc ? 'ERRORS' : 'OK'}: ${device} ${result.finalUrl || url} — ${c.error} console error(s), ` +
  `${c.pageerror} page error(s), ${c.warning} warning(s), ${c.requestfailed} failed request(s)` +
  `${result.passwordPage ? ' — storefront PASSWORD page (use a preview URL; never type the password)' : ''}` +
  `${result.loadError ? ` — ${result.loadError}` : ''} → ${out}`);
process.exit(rc);
