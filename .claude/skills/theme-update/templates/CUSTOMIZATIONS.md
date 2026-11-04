# Customizations registry: {{handle}} ({{theme}})

First seen on {{theme}} {{version}}. This file is the memory of WHY each change exists.
Every code difference between the vendor tag and `store/{{handle}}` must belong to exactly one entry below.
The update agent reads this before resolving conflicts and updates it after every update.

Status values: `active` · `obsolete` (vendor now does it natively; removed with approval) · `blocked` (could not port; see notes)

<!--
## CUS-001: <short name>
- Status: active
- Type: ui | style | logic | js | schema | content | app-integration | tracking
- Requested by / ticket: <who / link>
- Intent: <what the merchant wanted, in one or two sentences; describe behavior, not lines>
- Files:
  - `sections/main-product.liquid`: <what was changed there>
  - `assets/bss-custom.js`: <...>
- Depends on (vendor internals): <snippets, CSS classes, JS events, setting ids the change relies on>
- How to verify: <page + steps + expected result>
- History:
  - 2026-10-16 found in diff against 7.2.0
  - 2026-11-02 ported 7.2.0 → 8.0.0: conflict in main-product (price block moved to snippets/price.liquid)
-->
