# Proposal framework — requirement → solution → ET (all project / presale tasks)

One frame for every task that asks to analyse requirements and estimate a project or a feature set: `Presale-<n>`,
project tasks asking for an ET / WBS / proposal, and support requests with several features to estimate (≥ 3 points
or > 8h). Single small support changes keep the SKILL.md one-line ET.
Numbers come from `presale.md` (section 3); this file says WHAT to cover and HOW to deliver it.
The deliverable has 3 tabs: Overview (with the estimate totals) · Requirements & ET · Apps & running cost.
**`SKILL.md` section 0 wins over everything here**: an ET means it can be done — no guessing, every claim with its
evidence, every row names its path (có sẵn / app / custom).

## 0. The frame — same 9 steps for every task (start here)
| # | Step | How / tool | Output |
|---|---|---|---|
| 1 | **Read everything** | Task description + all comments; every linked file: `drive-download.sh` → `sheet-copy.mjs dump` (xlsx), docs / PDF; images | Source list; unreadable → `- Cần bổ sung: share …` (never invent its rows) |
| 2 | **Fix the context** | Section 1 item 3 (plan, theme, B2B / B2C, markets, size, source platform, budget, deadline, cost-first) | Context lines for the Overview |
| 3 | **Check the live store** (when there is one), read-only | `theme-info.sh <store> --list` (live theme name / id) · `shot.mjs --inspect` (theme + version, installed apps, the pages / features the client mentions) · storefront `/products/<handle>.js` / `/products.json` (listings, variants, weights) · Admin GraphQL read queries per `docs/shopify-admin-api.md` when access exists. Checklist: live theme vs. the name in the brief · B2B enabled + customer accounts (new / legacy) · markets + currencies · suspected duplicate listings · products without weight (weight-based shipping) · apps already installed | Facts in the rows; feedback lines where the brief and the store differ (solution-patterns rules 4, 10) |
| 4 | **List the requirements** | In the file's order and numbering; then walk the catalogue (sections 2–3) for rows the build needs | One row per wish (+ missing rows as TBD) |
| 3b | **Migration from another platform: inventory the source** | `solution-patterns.md` section J: every module / plugin / integration + the data it owns; each → job → Shopify path | `gap[]` row per module; missing list → `- Cần bổ sung` |
| 5 | **Solution per row — before any ET** | Own reasoning first: `solution-patterns.md` "Think each requirement through" (need → store + theme → feasibility layer → ≥ 2 candidates → compare app vs custom → decide → verify), then the team's writing rules + area tables as a check; `themes/<theme>/FEATURES.md` + theme schema of the client's version (section 1 item 3) | Feasibility verdict, solution `=> decision` + deciding criterion, options, reshape / drop, our understanding, `self`, question + default + why, status |
| 6 | **Level + ET** | `presale.md`: Team rules → level L0–L3 (1d) → section 3 values | ET per row; internal note `L<n>: <reason>` |
| 7 | **Totals + sanity** | +20 % PM / QA / QC / BA, ±30 % (±40 % before discovery), 1b checks, typical project sizes | Phase 1 / Optional / Phase 2 totals |
| 8 | **Deliverable — one mode** | **A. The task asks to fill an existing file** (client questionnaire, BA WBS, dev ET sheet): a COPY with the ET columns of `lessons.md` (default `New ET (h)` · `Hạ tầng` · `Note` · `Cần hỏi KH`) — `sheet-copy.mjs fill` (add `AI Question` / `AI Default` / `AI Status` when the file has no such columns; totals as `notes` rows under the table). With a dev ET column → also compare (presale.md 1b). **B. Default**: `proposal.json` started from `proposal-template.json` → `proposal-xlsx.mjs` (section 6). Never edit the original. `drive-upload.sh` the result. | Drive link |
| 9 | **Reply + hand back** | presale-flow.md reply (one line per requirement, totals, assumptions, Optional / Phase 2, questions, the link) | PMS comment, log time, status, assignee |

**The common template.** Every presale / project deliverable has the same 3 tabs, nothing more:
- **Overview**: estimate totals on top (dev Phase 1, PM %, total, Optional, Phase 2), then summary, scope, assumptions,
  client actions, access.
- **Requirements & ET**: one row per requirement; the question, our default and the options live in the row (no
  separate Questions / decision-matrix tab: options go in the solution text as "Option 1 … · Option 2 … => …").
- **Apps & running cost**: apps + monthly cost; on an existing store the installed-apps audit (keep / remove /
  replace) is a block under it.
The long format (Questions, decision matrices, Current → Target, Client brief, Guide tabs) only when the task asks for
it: `"extraTabs": true` in `proposal.json`. Start every `proposal.json` from `proposal-template.json` (placeholders `<…>` = what to
write; groups A–I = the team layout; delete the placeholder rows / tabs you don't use) and build it with
`proposal-xlsx.mjs`. The blank workbook for people is `templates/BSS-proposal-template.xlsx` (rebuild it from the
template JSON with `"extraTabs": true` after changing the structure). Mode A (fill a COPY of the client's file) is only for tasks that ask to
fill / add columns to that file; the structure of its AI columns follows the same fields.
`appAudit[{app,purpose,inUse,decision,replacement,cost,note}]` (existing store; decision Keep / Remove / Replace / Ask
client) → block in the Apps tab. Only with `extraTabs`: `gap[{area,current,target,gap,action}]` (migration / revamp),
`matrices[]` (each with a `verdict`), `brief`. Warranty / quotation validity: Overview defaults, `overview.warranty` / `overview.validity` override.

`sheet-copy.mjs` commands (headless runs allow `node -e`):
- `node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.dump('<file>.xlsx'))"` → `row: A=… | B=…` per tab
  (tabs named like access / login / password are skipped).
- `node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.fill(['<in>.xlsx','jobs/<JOB>/<TASK>-AI.xlsx','jobs/<JOB>/fill.json']))"`
  with `fill.json` = `{"sheet":"<tab>","headerRow":<n>,"columns":["New ET (h)","Note"],"rows":{"<row>":["…",2,"…"]},"notes":[["<row>","Total AI ET: …"]]}`.
  The AI columns go right of the last column holding a value (formatted empty cells don't count), or right after
  `"after": "<letter>"`; ET values as numbers; `"styleFrom"` copies the style of a neighbour column; a value
  `{"f":"SUM(I30:I159)"}` writes a formula (AI total row).
- `node -e "import('./.claude/skills/estimate/sheet-copy.mjs').then(m=>m.check(['<file>.xlsx','<tab>']))"` → numbers
  stored as text, merged multi-row cells, SUM totals that differ from their rows. Run it on every input sheet.
- Writing into the ORIGINAL only when the operator explicitly asks: same path for in and out + `"inPlace": true`
  (the script copies it to `<name>.bak-<time>.xlsx` first and prints the backup path — say it in the reply).

## 1. Intake
1. Collect every source: task description, all comments, linked sheets / docs (`drive-download.sh`), attachments.
   Figma links → the agent's Figma API token scripts (presale.md 1e). Other domains that can't be opened → say so; ask for PDF / images.
   Keep a source list in `jobs/<JOB>/sources.md` (file / link, what it covers, date read) so a reviewer can re-open
   the same inputs.
2. Keep the client's own words: every wish becomes ≥ 1 row with its source (`brief`, `RC Q12`, `comment 17:14`).
3. Fix the context first (they change every ET): platform / plan, theme (the rule below; reuse an existing store's
   theme when the brand has one — presale.md 1c), B2C / B2B / both, markets + languages + currencies, number of
   products / variants, source platform, budget signal, deadline, "cost first" or "quality first".
   **Theme + version before any row** (most "Supported" verdicts depend on it):
   - Sources: the brief / WBS / questionnaire, the task comments, the live store (`shot.mjs --inspect` → theme name +
     version). They disagree, or no source names it → ask the person who assigned the task (interactive: the
     operator; watcher run: a PMS question) and wait; never take one file's value silently, never assume Eurus when a
     file names another theme. Write `Theme: <name> <version> (source: …)` in the Overview / summary note.
   - **Reference for that theme's features**, first one that exists; every row records which one it used
     (`verifiedIn`, section 4):
     1. `workspaces/<theme>/repo` at the client's version (git tag).
     2. A project folder on this machine with the same theme + version — read only. It is another client's copy:
        sections / blocks / settings that are not in the vendor's code are that client's customizations, never
        "Supported" for this client.
     3. `themes/<theme>/FEATURES.md` — check its `[since x.y.z]` markers against the client's version.
     4. Vendor docs, the theme-store listing, the vendor demo store.
   - No code and no `themes/<theme>/FEATURES.md` for the theme → first write one from the docs / listing / demo
     (same layout as `themes/eurus/FEATURES.md`, every row marked (docs) / (listing) / (demo)), at least for the
     features the requirements touch. A verdict that rests only on docs / listing / demo has confidence Medium at most.
   - Figma: read it with the agent's Figma API token scripts (no PDF needed) — presale.md 1e.

4. **Solution before ET.** Read the client's requirement file first, then write the solution of every row
   (`solution-patterns.md` "Think each requirement through": check the store and the theme, decide feasibility,
   compare native / app / custom on cost, running fee, maintenance, speed — options PA1 / PA2),
   and only then put the ET on the chosen solution. A row without a solution gets no ET.

## 2. Walk the catalogue (section 3) — area by area
For each area: take the client's rows, then check the area's checklist for rows the client did not mention but the
build needs (address format, notifications, policies, tracking…). Add those as rows with status TBD and a default.

## 3. Requirement catalogue
`Default` = native / theme first (theme names in this table, e.g. Eurus, are examples — use the client's theme map) → the app whose features fit best (not the cheapest) → extend theme → custom.
ET values: presale.md section 3.

| Area | Checklist rows | Default | Standard questions |
|---|---|---|---|
| A. Platform & plan | Shopify plan · store creation / access · theme licence · existing store / app audit | The plan that fits the client's needs (name the need behind it) | Which plan? Existing store to reuse? Who owns the accounts? |
| B. Store setup | General settings · markets, languages, currencies · tax & price display · shipping zones, rates, free-ship threshold · locations & order routing · staff accounts · notification templates · policies | Shopify settings, default templates | VAT incl / excl? Shipping rules? How many staff / roles? |
| C. Catalog & data | Product count / variants · data model (metafields, metaobjects) · import / migration · collections & menu · filters · redirects & SEO meta | Client CSV → Shopify CSV / Matrixify; Search & Discovery filters | Sample export? Active products only? Keep the domain? |
| D. Theme & design | General styling (header, footer, labels, popups, cart drawer) · home · collection · product · search · cart · checkout branding · thank-you · account pages (no ET — Shopify-hosted, note only) · static pages (about, contact, FAQ, blog, store locator, landing) · responsive devices | Eurus preset / clone, Free Setup pages | Design or reference site? Colours, fonts, USP? Which static pages? |
| E. Customer & access | Customer accounts (new) · registration form fields · approval flow · hide price / login to buy · product visibility by group | Theme form + customer tags + Flow; lock app for hide price / products | Customer types (guest / B2C / B2B)? Approval manual? What guests see? |
| F. Pricing & promotions | Discount codes · automatic / per group · volume / tier · free gifts · bundles · free-ship bar · MOQ / min order value · quantity steps · stacking rules | Native discounts, then a discount app | Rules per group? Can promotions combine? |
| G. Order functions | Quick order · reorder · order limits / approval · notifications (admin + customer) · sales rep · barcode / special input | Eurus reorder, quick-order app, Flow emails | How many sales reps, which actions? Limit per client? |
| H. Payments, shipping, fulfillment | Gateways (local, invoice, COD, bank) · carrier / connector app · live rates · 3PL / WMS · local address format | Provider's Shopify app, connector app; custom app = Optional + decision matrix | Which providers / contracts? Real-time sync needed? |
| I. Marketing & apps | Reviews · wishlist · back-in-stock · newsletter / email · loyalty · analytics & pixels · chat · translation · cookie / GDPR | Free / native apps (Forms, Email, Translate & Adapt, channel apps) | Which tools today? Paid plans OK? |
| J. Integrations | ERP / CRM / POS / PIM · custom app + hosting · API sync | Existing connector; custom = breakdown per flow (presale.md 3b), hours from the backend dev | API docs? Sync direction and frequency? |
| K. Content, SEO, speed | Blog migration · meta / schema · speed · accessibility | Shopify defaults; SEO pass optional | SEO guarantee wanted? |
| L. QC, PM, discovery | QC, UAT, training, user guide, PM | No rows: +20 % PM / QA / QC / BA; discovery 8–10h only when integrations are TBC | — |
| M. Post-launch | Warranty (60 days) · retainer | No ET, quoted separately | Monthly support expected? |
| N. Project | Decision makers · deadline · budget · operators · volume | No ET | Who approves? Target date? Budget? |

No go-live row and no storefront-password work (presale.md section 1).

## 4. Per row
1. **Solution type** (dropdown in the xlsx, use exactly these values): Supported (theme / native) · App · Customize · Integration · Merchant (client does it) · Out of
   scope. Name the exact section / setting / app; app rows carry the link and the monthly cost.
2. **Options**: two real ways with different cost → keep both (PA1 / PA2 or Low / High), mark the recommended one;
   only that one is counted, both written in the row's solution. Integration with real alternatives (API vs batch,
   app vs custom) → the comparison in the solution text; a decision-matrix tab only with `extraTabs`.
3. **Phase**: Phase 1 (counted) · Optional (client may add) · Phase 2 (indicative). Nice-to-haves, fallbacks and
   "cần RQM" items go to Optional / Phase 2 with a small ET or TBC.
4. **Question + default**: every open point gets a question for the client AND our default. Status TBD → the ET is
   for the default. Status Open (unclear, the work depends on the answer) → ET 0, the expected hours in the internal
   note ("ET = 0 vì chờ khách làm rõ; dự kiến Xh").
   Status (dropdown, exactly these values): Confirmed · TBD (default applies) · Open (needed before the final quote) ·
   Pending data (waiting for client data) · Client-owned (client does it) · Out of scope.
   Writing style of solution / options / questions: `solution-patterns.md` "How the team writes a solution".
   Part the client can do itself → `self`; a requirement the platform blocks → propose to reshape or drop it.
5. **ET**: presale.md 1b rules (one row = one piece of work, native toggles 0h, store size, Dev Note = scope).
   The "Team rules" table at the top of presale.md section 3 wins over every other value. Custom rows (header / menu,
   finder, any Customize row) → complexity level L0–L3 (presale.md 1d); write `L<n>: <reason>` in the internal note.
   Theme migration / clone UI / revamp is never one package row — one row per action.
6. **An ET is a promise — first rule of every row.** Hours go only on a solution shown to work on the client's theme
   version / plan / app plan, with evidence a reviewer can open: theme code at that version, the vendor doc / release
   note URL (from the `Doc` column of `themes/<theme>/FEATURES.md` — the FEATURES row alone is not evidence), the app
   listing / app help page naming the feature, a help.shopify.com page, or the Figma frame. Then:
   - no evidence, sources disagree, or the feature is in FEATURES.md "Unverified / ask the vendor" → not priced as
     sure: status `Open`, ET 0, `expected` hours + `cần xác minh: <what> (<where: trial theme / app vendor / client>)`;
   - evidence is docs / listing / demo only (no code) → the ET may stand, confidence Medium, the note says
     `xác minh trên theme trial trước khi chốt`;
   - part of the wish can't be done (platform, plan, theme, app limit) → say so in the row with the link to the
     limit, and a concrete suggestion (reshape, other app, plan upgrade + cost, Phase 2). Never hide it in hours.
7. **Note (Note column / Dev Note — the reviewer's proof; Vietnamese is fine, hidden before sending)**. Every row:
   - **Supported (theme)**: `<Theme> <version>: <section / block / setting exact name> — <doc URL>` + limits that matter.
   - **App**: `<App> <plan, $/month>: dùng tính năng <feature> — <listing / doc URL>` + what the app does NOT cover
     and who covers it (theme, custom, client). One feature per claim, each with its link.
   - **Native Shopify**: `<setting / feature> — help.shopify.com/<page>` (+ the plan when it is plan-gated).
   - **Customize / UI from a design**: split the row by part — `Làm sẵn: <section / block> (L0)` ·
     `CSS: <what> (L1)` · `Custom Liquid / block mới: <what> (L2)` · `Logic mới: <what> (L3)` — hours per part, the
     Figma frame link, and one sentence why the theme part is not enough.
   - **Không làm được / ngoài phạm vi**: `<part>: không làm được vì <limit> — <link>` → `Đề xuất: <option + cost / ET>`.
   - Then the basis of the number (table row / level), risks, "Free Setup — nội bộ ~Xh".
   Example (UI row, docs-only evidence → confidence Medium, `xác minh trên theme trial trước khi chốt`): `Xtra 8.3.0: Product section › Shipping timer block (cut-off) — <doc URL>; Specs từ metafield list
   — <doc URL> (L0, 0.5h) · CSS badge + spacing theo Figma <frame URL> (L1, 1h) · "Complete the collection" + ATC:
   Custom Liquid block đọc metafield product list (L2, 2h) · Không làm được: countdown theo ngày lễ (theme chỉ 1
   cut-off chung — <doc URL>) → Đề xuất: lấy cut-off từ app delivery date (đã có ở C.4), 0h thêm.`
8. **Evidence fields** (internal columns, every row):
   - `level`: L0–L3 (1d) for Supported / Customize rows; `-` for Merchant / Out of scope.
   - `verifiedIn`: what the verdict was checked against — `<theme> <version> <file>` (e.g. `sections/collection-list.liquid
     max_blocks 16`), `FEATURES.md (docs)`, `Figma <frame>`, `help.shopify.com <page>`, `app listing`, or `none`.
   - `confidence`: **High** = checked in the client's theme version code / the design frame / the official page ·
     **Medium** = docs, listing, demo, another version or a partial design · **Low** = nothing checked (no design,
     no source, assumption). Low rows are listed in the reply as `cần dev review`.
   - `expected`: Open rows only — the hours expected once the client answers (feeds the "if Open rows are confirmed"
     line; never in the Phase 1 total).

## 5. Totals and texts
- Dev Phase 1 + 20 % PM / QA / QC / BA (+ discovery when used) = total. Optional and Phase 2 shown separately.
- Extra lines (not in the total): `If Open rows are confirmed: +Xh` (sum of `expected`) · `Integration: not estimated
  (N rows)` when integration rows wait for the backend dev (presale.md 3b) · confidence count `High / Medium / Low`.
- Deviation: ±30 % high-level; ±40 % before discovery or with TBC integrations. Re-add rows; never trust a sheet total.
- Cost = total × blended rate (left blank unless the task gives it) + apps / services paid by the client.
- Overview texts (scope, change request, risk, quality devices, document, communication, warranty 60 days, quotation
  60 days) are standard — the script fills them; only overview, purpose, timeline and assumptions change per project.
- Language: the proposal follows the request (English request → English everywhere except the internal note).

## 6. Deliverable
1. Write `jobs/<JOB>/proposal.json` (fields as in `proposal-example.json`):
   `title, lang, overview{summary,overview,purpose,timeline?}, estimation{pmPct,deviation,discovery,rate}, assumptions[],
   outOfScope[], clientActions[], access[], apps[{group}|{name,purpose,link,cost,scheme}],
   rows[{group,id,item,requirement,source,scope,type,solution,app,p1,optional,p2,status,question,default,why,answer,
   self,note}], questions[], matrices[{name,title,columns,rows,verdict}], brief`. Every matrix has a `verdict`.
2. Build the workbook:
   `node -e "import('./.claude/skills/estimate/proposal-xlsx.mjs').then(m=>m.cli(['jobs/<JOB>/proposal.json','jobs/<JOB>/<TASK>-proposal.xlsx']))"`
   → prints the totals; use THOSE numbers in the reply. Tabs: Overview · Requirements & ET · Apps & running cost
   (`"extraTabs": true` adds Questions · decision matrices · Current → Target · Client brief · Guide).
3. `drive-upload.sh` it, link it in "Kết quả".
4. PMS comment (presale-flow.md reply): one line per area or main row, the totals, assumptions, Optional /
   Phase 2, top questions for the client.
5. A team sheet already exists (dev / BA ET, "điền vào file") → still never edit the original: fill a copy with
   AI columns (presale-flow.md); compare per presale.md 1b.

## 7. Check before sending
- Every client wish has a row (or "Out of scope" with the reason); every row has a source.
- Area checklists walked — local market rows (presale.md section 4) added.
- No duplicate work across rows; fallbacks not in Phase 1; no go-live / password rows.
- Each TBD / Open row has a question + default; totals from the script output.
- AI total vs the "Typical project sizes" in presale.md: far off → re-walk the rows.
- Theme + version stated with its source; every row has `verifiedIn` + `confidence`; Low rows listed.
- Every row with hours has ≥ 1 openable evidence link per claim in its note (section 4 items 6–7); no row prices a
  feature from FEATURES.md "Unverified"; every "không làm được" part has a suggestion.
- Design used → `design-inventory.md` exists, every WBS page is either mapped to frames or marked "no design".
- No hour value on an integration row that the backend dev hasn't given (presale.md 3b).
- `sheet-copy.mjs check` run on the file (text numbers, merged cells, totals ≠ row sum) and its warnings handled.
