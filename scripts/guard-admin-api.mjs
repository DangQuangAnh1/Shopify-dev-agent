#!/usr/bin/env node
// PreToolUse hook for Claude in Chrome page scripts (javascript_tool, and javascript_tool items inside browser_batch).
// The agent may call the Shopify Admin GraphQL API from the admin tab (docs/shopify-admin-ui.md, helper adminGql).
// guard-browser.mjs only sees navigations, so this hook checks the script itself. Blocks (exit 2, reason on stderr):
//   - any GraphQL mutation whose root field is not in ALLOWED (orders, prices, discounts, deletes, publishing…)
//   - collectionUpdate / collectionCreate that sets ruleSet (smart-collection conditions change live products)
//   - non-GET calls to the REST Admin API (/admin/api/…)
//   - obfuscated admin calls (eval, atob, Function, fromCharCode next to an admin API call)
// Scripts that do not touch the admin API pass untouched. Fails closed if the input can't be read.
import { readFileSync } from 'node:fs';

const ALLOWED = new Set([
  'menuCreate', 'menuUpdate',
  'pageCreate', 'pageUpdate',
  'collectionCreate', 'collectionUpdate', 'collectionAddProducts', 'collectionAddProductsV2', 'collectionReorderProducts',
  'stagedUploadsCreate', 'fileCreate', 'fileUpdate',
  'metafieldsSet', 'metafieldDefinitionCreate', 'metafieldDefinitionUpdate',
  'metaobjectDefinitionCreate', 'metaobjectDefinitionUpdate', 'metaobjectCreate', 'metaobjectUpdate', 'metaobjectUpsert',
]);

const block = (msg) => { process.stderr.write(`BLOCKED by guard-admin-api: ${msg}\n`); process.exit(2); };

let input;
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { block('cannot read hook input'); }
const ti = input?.tool_input || {};
const scripts = [];
if (typeof ti.text === 'string') scripts.push(ti.text);
for (const a of ti.actions || []) if (/javascript_tool/.test(a?.name || '') && typeof a?.input?.text === 'string') scripts.push(a.input.text);

for (const s of scripts) {
  const admin = /\/api\/shopify\/|\/admin\/api\/|adminGql|graphql/i.test(s);
  if (!admin) continue;
  if (/\beval\s*\(|\batob\s*\(|new\s+Function\s*\(|fromCharCode/.test(s)) block('obfuscated code next to an admin API call');
  if (/\/admin\/api\//i.test(s) && /method\s*:\s*['"`](POST|PUT|PATCH|DELETE)/i.test(s)) block('REST Admin API writes are not allowed; use adminGql with an allowed mutation');
  // Every `mutation … { field(` block: check the root fields called in it.
  for (const m of s.matchAll(/\bmutation\b[^{]*\{([\s\S]*?)(?:`|$)/g)) {
    const body = m[1];
    let depth = 0;
    const roots = [];
    // root fields = identifiers at brace depth 0 of the mutation body that are followed by "(" or "{"
    for (const t of body.matchAll(/[{}]|([A-Za-z_]\w*)\s*(?=[({])/g)) {
      if (t[0] === '{') depth++;
      else if (t[0] === '}') depth--;
      else if (depth === 0) roots.push(t[1]);
    }
    for (const r of roots) {
      // Making a collection visible on the Online Store is allowed; publishing products (or anything else) is not.
      if (r === 'publishablePublish') {
        const gids = s.match(/gid:\/\/shopify\/\w+\//g) || [];
        if (!gids.length || gids.some((g) => g !== 'gid://shopify/Collection/' && g !== 'gid://shopify/Publication/')) {
          block('publishablePublish is only allowed for collections, with the collection id written in the script');
        }
        continue;
      }
      if (!ALLOWED.has(r)) block(`mutation "${r}" is not allowed for the agent (allowed: ${[...ALLOWED].join(', ')}, publishablePublish for collections)`);
      if (/^collection(Create|Update)$/.test(r) && /ruleSet/.test(s)) block('changing smart-collection conditions (ruleSet) is not allowed');
    }
  }
}
process.exit(0);
