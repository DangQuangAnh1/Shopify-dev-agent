#!/usr/bin/env node
// Single source for all tunable limits: config/agent.json (operator-edited; the agent cannot edit it).
// Missing keys fall back to DEFAULTS below.
//   node scripts/config.mjs push.maxLines        → prints the value (for bash scripts)
//   node scripts/config.mjs                       → prints the full effective config
//   import { config } from './config.mjs'         → for node scripts
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULTS = {
  mode: 'test',                       // "auto" = never ask the operator; "test" = ask before push/post (interactive only)
  maxFixRounds: 3,                    // fix → screenshot → check rounds before "Cần dev check"
  maxJobsPerRun: 10,                  // /nhan-viec: tasks per run
  watch: {
    intervalSec: 60,                  // how often the watcher checks PMS
    concurrency: 1,                   // tasks processed at the same time (never two on the same store+theme)
    maxAttempts: 2,                   // failed runs of one request before the watcher gives up (alert)
    claudeCmd: 'claude',              // "claude" = auto-detect (PATH, then the VS Code extension binary)
    model: 'opus',                    // model for task runs (opus | sonnet)
  },
  push: {
    maxFiles: 5,                      // live only if ≤ this many changed files (else → draft copy)
    maxLines: 150,                    // live only if ≤ this many changed lines (else → draft copy)
  },
  maxThemesBeforeCopy: 18,            // theme-copy: refuse to duplicate when the store has this many themes (limit 20)
  data: {
    maxItems: 5,                      // admin data edits (metafield values…) on more items than this → don't, reply plan + ET
  },
  browse: {
    // Chrome may only open these hosts ("*." = any subdomain). Enforced by scripts/guard-browser.mjs (PreToolUse hook).
    allowedDomains: [
      'pms.bssgroup.vn', 'admin.shopify.com', 'dev.shopify.com', 'accounts.shopify.com', '*.myshopify.com',
      'storage.crisp.chat', 'drive.google.com', 'support.omnithemes.com', 'help.shopify.com',
      // read-only evidence for ETs: Theme Store / App Store listings, Xtra vendor docs (CLAUDE.md: /someoneyouknow/ only)
      'themes.shopify.com', 'apps.shopify.com', 'intercom.help',
      // plan / POS pricing pages and the store-migration service's pricing (presale ETs cite them)
      'www.shopify.com', 'shopify.com', 'litextension.com', 'www.litextension.com',
    ],
    // Shopify admin areas the agent must never open (money, orders, customers, store settings, apps, bulk edit).
    blockedAdminPaths: [
      '/orders', '/draft_orders', '/checkouts', '/abandoned_checkouts', '/customers', '/discounts', '/gift_cards',
      '/payouts', '/finances', '/billing', '/markets', '/apps', '/bulk', '/products/inventory', '/inventory',
      '/settings/payments', '/settings/checkout', '/settings/shipping', '/settings/taxes', '/settings/domains',
      '/settings/users', '/settings/account', '/settings/plan', '/settings/billing', '/settings/notifications',
      '/settings/locations', '/settings/markets', '/settings/apps', '/settings/general', '/settings/policies',
      '/settings/customer_accounts', '/settings/customer_privacy', '/settings/brand', '/settings/files',
    ],
  },
  // Our own dev store for reference themes / illustration screenshots when the customer gives no access.
  // scripts/ref-theme.mjs only ever pushes here, only NEW unpublished themes named "<refPrefix>…".
  // maxThemes: refuse to create a REF theme when the dev store already has this many (0 = no limit).
  devStore: { store: 'kizchann', refPrefix: 'REF ', maxThemes: 0 },
  drive: { resultsFolderId: '1sXOVQRZvRIIm4DxZyuIGDZ_QddlGCABb' }, // "ScreenShot - KienTH"
  pms: { baseUrl: 'https://pms.bssgroup.vn', agentAccountName: 'BOT X.XS - Theme Support', agentAliases: [] }, // aliases = old account names
  humanFallback: { default: 'Trần Hữu Kiên', byProject: {} },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) out[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v;
  return out;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let user = {};
try { user = JSON.parse(readFileSync(join(ROOT, 'config', 'agent.json'), 'utf8')); } catch { /* defaults only */ }
export const config = merge(DEFAULTS, user);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const key = process.argv[2];
  if (!key) { console.log(JSON.stringify(config, null, 2)); process.exit(0); }
  const v = key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), config);
  if (v === undefined) { console.error(`unknown config key: ${key}`); process.exit(2); }
  console.log(typeof v === 'object' ? JSON.stringify(v) : v);
}
