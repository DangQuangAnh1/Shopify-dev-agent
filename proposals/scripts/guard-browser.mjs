#!/usr/bin/env node
// PreToolUse hook for Claude in Chrome navigation.
// Blocks (exit 2, reason on stderr):
//   - hosts not in config browse.allowedDomains
//   - Shopify admin areas in browse.blockedAdminPaths (orders, discounts, payments, customers, settings, apps, bulk…)
// Fails closed if the input can't be read.
import { readFileSync } from 'node:fs';
import { config } from './config.mjs';

const block = (msg) => { process.stderr.write(`BLOCKED by guard-browser: ${msg}\n`); process.exit(2); };

let input;
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { block('cannot read hook input'); }
const raw = input?.tool_input?.url;
if (!raw || ['back', 'forward'].includes(raw)) process.exit(0);

let url;
try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { block(`invalid URL: ${raw}`); }
if (!['https:', 'http:'].includes(url.protocol)) block(`protocol not allowed: ${url.protocol}`);

const host = url.hostname.toLowerCase();
const allowed = config.browse.allowedDomains.some((d) => {
  d = d.toLowerCase();
  return d.startsWith('*.') ? host.endsWith(d.slice(1)) || host === d.slice(2) : host === d;
});
if (!allowed) block(`${host} is not an allowed domain (config browse.allowedDomains). Don't open links outside the task's scope.`);

// Shopify admin: admin.shopify.com/store/<handle>/<area>…  or  <store>.myshopify.com/admin/<area>…
let adminPath = null;
if (host === 'admin.shopify.com') adminPath = url.pathname.replace(/^\/store\/[^/]+/, '');
else if (host.endsWith('.myshopify.com') && url.pathname.toLowerCase().startsWith('/admin')) adminPath = url.pathname.replace(/^\/admin/i, '');
if (adminPath !== null) {
  const p = adminPath.toLowerCase().replace(/\/+$/, '') || '/';
  const hit = config.browse.blockedAdminPaths.find((b) => p === b || p.startsWith(b + '/'));
  if (hit) block(`Shopify admin area "${hit}" is off-limits for the agent (prices/orders/customers/settings/apps). Hand it to a human.`);
}
process.exit(0);
