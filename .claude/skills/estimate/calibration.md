# ET calibration log (one file for support and presale ETs)

Append one line whenever a dev / lead ET or the real time spent differs from the AI ET for the same work.
No client names, store domains or task titles: the task id and a generic row type are enough.
Read it before a presale ET: a row type that is off in the same direction ≥ 3 times → propose a new value in
`presale.md` / `SKILL.md` to the operator (never change the tables silently).

Columns:
`date | task#cmt | kind (support / presale) | row type (table row or level) | theme + version | AI h | dev h | actual h | why`
- `dev h`: the dev's / lead's ET for the same row (`-` when none).
- `actual h`: time really spent after the work is done (`-` until known; add it later on the same line).
- `why`: the reason of the gap in a few words (scope merged elsewhere, native feature missed, design changed…).

| date | task#cmt | kind | row type | theme + version | AI h | dev h | actual h | why |
|---|---|---|---|---|---|---|---|---|
| 2026-11-27 | V546-WBS | presale | theme general setup (preset, colours, fonts) | Xtra 8.3 (trial) | 3 | 4 | - | mega menu / popups / labels have own rows |
| 2026-11-27 | V546-WBS | presale | header + footer + mega menu, layout matches theme (L1), agent-assisted | Xtra 8.3 (trial) | 4 | 10 | - | header matches demo; 1 USP over block limit; menus via API |
| 2026-11-27 | V546-WBS | presale | homepage, every section exists in theme (L0–L1) | Xtra 8.3 (trial) | 3 | 9 | - | 5/5 Figma sections are theme sections |
| 2026-11-27 | V546-WBS | presale | product card + collection + S&D filters, agent-assisted | Xtra 8.3 (trial) | 4.5 | 20 | - | labels / delivery line are settings; 1 custom badge |
| 2026-11-27 | V546-WBS | presale | PDP, every block exists (L0–L1) | Xtra 8.3 (trial) | 3 | 7 | - | only 2-column CSS custom |
| 2026-11-27 | V546-WBS | presale | search page + drawer / cart page / cart drawer / blog pages, no design | Xtra 8.3 (trial) | 1–1.5 each (blog 0.5) | 2–4 each | - | theme default until design exists |
| 2026-11-27 | V546-WBS | presale | native shipping rates + rules | - | 3 | 11 | - | native rate types cover it; no customer-group rates |
| 2026-11-27 | V546-WBS | presale | GA4 + Meta + Google feed via channel apps | - | 4 | 10 | - | team rule 1.5h for GA4 + Meta |
| 2026-11-27 | V546-WBS | presale | structured data JSON-LD (5 schema types), agent-assisted | Xtra 8.3 (trial) | 5 | 8 | - | theme already outputs 4 types |
| 2026-11-27 | V546-WBS | presale | migration via 3rd-party service (orders, customers, products, blog) | - | 3 | 20 | - | team's usual row: service + 3h coordination |
| 2026-11-27 | V546-WBS | presale | 301 redirects, 5k–10k URLs, agent script | - | 4 | 4 | - | match |
| 2026-11-27 | V546-WBS | presale | POS setup for ~10 outlets (locations, staff, settings) | - | 0 (client, BSS sends guides) | 0 (client) | - | operator: on-site POS work stays with the client |
| 2026-11-27 | V546-WBS | presale | ERP (SAP) custom app, code only, 5 flows + base | - | 32 (Low) | 6 (hosting only) | - | discovery / SAP tests / UAT not included |
| 2026-11-27 | V546-WBS | presale | GA4 + Meta + Google feed via channel apps, team-rule ET | - | 2.5 | 10 | - | operator: app rows take the team-rule ET (was 4) |
| 2026-11-27 | V546-WBS | presale | custom app hosting + fixed IP (operator final) | - | 2 | 4 | - | operator edit in the shared sheet |
| 2026-11-27 | V546-WBS | presale | custom app base (framework, DB, queue, log) code (operator final) | - | 12 | 10 | - | operator edit |
| 2026-11-27 | V546-WBS | presale | cookie banner (Shopify privacy) + theme age popup (operator final) | Xtra 8.3 (trial) | 1 | 1.5 | - | operator edit |
| 2026-11-27 | V546-WBS | presale | SEO basic + 301 map, ~7k SKUs (operator final) | - | 4 / 4 | 3 / 3 | - | operator edit |
| 2026-11-27 | V546-WBS | presale | extra JSON-LD types (operator final) | Xtra 8.3 (trial) | 5 | 4 | - | operator edit |
| 2026-11-27 | V546-WBS | presale | migration via 3rd-party service (operator final) | - | 3 | 4 | - | operator edit |
| 2026-11-27 | V546-WBS | presale | collection bottom-content metafield (operator final) | Xtra 8.3 (trial) | 0.5 | 0 | - | operator edit |
