# Project / presale ET (Shopify builds, migrations, B2B, setup, audits)

Use this file when the request asks for a **high-level ET of a whole project**: a new store build, a theme migration or
revamp, a platform migration (Woo / Wix / Magento / BigCommerce / Haravan → Shopify), a B2B setup, a store setup,
a speed / SEO / site audit, or a custom feature sized for a proposal.
These ETs are **team dev hours** (a human dev builds it), not agent run time — the SKILL.md table is for support
changes done by the agent. Never mix the two in one total.
Values below are distilled from the team's past presale proposals (dev ET columns reviewed by BA / lead).
**Structure and deliverable** (requirement catalogue, row fields, phases, the proposal xlsx): `proposal-framework.md`.

## 1. How the team builds a presale ET
1. **Flow**: sales / BC collects the request + questionnaire → BA writes the high-level proposal / WBS + open
   questions → dev fills the "Dev ET" column → BA reviews (re-check cells / questions for the client) → designer
   mockups → dev re-checks the ET against the final design → PM → client. Expect at least one re-ET round.
2. **Classify every requirement first**, only customizations get hours:
   | Mark | ET |
   |---|---|
   | Supported (theme / Shopify native / setting) | 0h, or the page / setup row below |
   | Need customization | hours from section 3 |
   | Need integration (app, 3rd-party, API) | app row, or custom integration estimated separately |
   | Merchant / client does it (content, policies, product import, company approval…) | 0h — say so |
   | Out of scope (OMS, 3PL, ERP / CRM backends, licence fees, server, domain) | not estimated — say so |
3. **Path**: native / theme → the app whose features fit the need best (by features, not price; fee shown as info)
   → customize the app by its own docs → custom build. Shopify plan by the client's needs (solution-patterns.md).
   State the trade-off "app = monthly fee, custom = one-time fee".
4. **Columns**: Dev ET, optional items, phase 2. **No go-live ET** (no go-live row / column, not added to totals).
   Write the basis of each number
   ("ET as base settings", "assumes the source of the existing site", "client provides the CSV / price tables").
5. **Over budget** → cut into phases (MVP first; loyalty, wishlist, reviews, compare, delivery date picker,
   post-purchase, unclear pages → phase 2), or give 2 options (low / high). A programmer client may take DIY items.
6. **Totals**: PM / QC / BA = **20 % of dev**; high-level ET deviation **±30 %**, custom code with unknown spec
   excluded until specified. Re-add the rows — sheet totals that differ from the row sum are a common mistake.
   Draft → final ETs often grow once client answers arrive (general setup 3h → 8h, an "app does it" item 0h → 8h).
7. **Storefront password**: a store that has a password now (in development / pre-launch) is estimated as if it had
   none — it will be live without a password once the work is done. No ET for password-page templates, unlock steps
   or password-related workarounds; build pages on normal templates.
8. **Free Setup**: when the client buys the theme from us, the base setup (theme styling, home, collection, cart,
   base PDP, compare / search pages of the theme) is often marked "Free Setup" — 0h in the quote; keep the internal
   hours only in the note (`Free Setup — nội bộ ~Xh`). Follow the sheet's Dev Note when it says so.

## 1b. Match the team's dev ET (lessons from trial runs vs the dev's column)
The first AI drafts came out 2.5–3.3× the dev's ET. The dev counts only the hands-on work that is billed; do the same:
- **One row = one piece of work.** Don't split a row into sub-steps that each get a minimum (0.25–1h); a toggle
  done inside another row's work = 0h there ("làm ở 2.2" → 0h).
- **Native toggles / checks = 0h** (enable B2B, new customer accounts, add a menu link, pay at checkout, tax / shipping
  as retail) unless they need real setup; they ride along with the row that does the work.
- **Testing, UAT, handover guide** are inside the +20 % PM / QC / BA — no separate rows unless the client buys them.
- **Scale by store size**: small store (≤ ~20 products, 1 market, flat rate) → the LOW end or below
  (store setup 2h, app with default settings 1–1.5h, channel app 0.5h).
- **Cheapest native design for custom items**: e.g. metaobject with web pages gives each entry its own URL (QR link,
  no search JS); theme cart-drawer logic before a paid validation app; cart note / attribute before a custom product.
- **Never reuse a designer's ET (or an old quote) as dev ET.** The designer's hours are for the design; the dev only
  sets the page up from existing sections: ~1h per page, a landing of ~10 sections ~2h. Re-estimate every reused
  number from the current solution. QA hours are given by the tester — the agent doesn't estimate them.
- **Unclear item** (needs the client's answer before the work is known: status Open / "cần làm rõ") → **ET 0** + the
  question; write the solution we expect and "dự kiến Xh sau khi KH trả lời" in the internal note, never a guessed ET
  in the total. A row that has a clear default (status TBD) keeps the ET of that default.
- **The Dev Note column is the scope** (it often says what is merged, free or already decided) — follow it.
- **Keep what the dev missed, but say so** ("dev chưa tính"): customer segment for a discount, SEO meta entry, porting app scripts found in an app audit.
- **Check**: AI total > 1.3 × the dev's total → re-walk every row with the rules above before sending.
- **Comparing with a dev / BA proposal file**: go-live, QC, UAT, training and PM rows stay out of both totals (no
  go-live ET even when the file has one — never raise or add it). Also check the file before it reaches the client and
  list what to fix: broken formulas (`#REF!` / `#VALUE!`), totals ≠ row sum, question / default cells shifted to the
  wrong row, summary pointing to wrong IDs, the same work in two rows, a promise the Dev Note says is impossible,
  a deadline already past, an internal column (Dev note) still visible.

## 1c. Proposal from a requirement questionnaire only (no WBS yet)
A "Requirement Collection" sheet (Subject / Details / Options / Client's Answer / Feedback) holds only the client's
answers — the agent writes the WBS itself, the way BA does:
1. **Reuse before build.** The brand already runs a Shopify store elsewhere (another market, Expansion Store in the
   same Plus org, sister brand) → base = clone that theme + its customizations, after an app / custom-code audit of
   that store (~3h); its features (configurator, bundles, filters) are reused, not rebuilt. Theme licences are per
   store (client pays). Needs access to that store → assumption + question. Only when reuse is impossible → Eurus preset.
2. **Sections** (the team's proposal layout): A Platform & apps · B Store setup · C Catalog & data migration ·
   D Theme & design · E Payment, shipping & orders · F Development (custom) · G QC / UAT / training / PM (no ET, inside
   the +20 %; no go-live row) · H Post-launch: warranty, monthly retainer (quoted separately, no ET) · I Project &
   business questions (decision makers, target date, volume, operators, budget — no ET). IDs A1, A2…; every row cites
   its source (`RC Q<n>`, task note).
3. **Per row**: scope / deliverable · app / tool + app cost (monthly, paid by the client) · ET · status (Confirmed /
   TBD / Open / Out of scope) · question for the client + **our default if no answer** + why we ask · Phase (Phase 1 /
   Optional / Phase 2). TBD rows: the ET is for the default, so the total stands before the client answers.
   Open rows ("cần làm rõ"): ET 0 until the client answers (expected hours in the internal note).
4. **One app = one row.** An app listed in "apps" and configured under payments / shipping / promotions is ET'd once.
5. **Fallbacks are Optional.** "Only if the app can't do it" (custom carrier API, custom app) → Optional or Phase 2,
   never in the Phase 1 total. Nice-to-haves (reviews, wishlist, compare, landing, store locator) → Optional.
6. **Two options (low / high)** when asked: Low = native + free apps + reuse / preset; High = Low + named upgrades,
   each priced as a delta (live carrier rates, configurator, more gateways, styled loyalty…). Client says cost first →
   High ≈ 1.3–1.7× Low. A new UX/UI design or rebuilding something reusable goes in only when the client asks
   (design fee separate).
7. **Cost-optimization table** when the client says budget / cost is the priority: area · typical approach · lean
   approach · effort impact · ref ID · trade-off.
8. **Data the build needs** → questions + assumptions: a sample export of the source data (variant structure),
   variant weights when shipping rates depend on weight, compatibility / fitment tables, which products to migrate
   (active only), merchant accounts for gateways and carriers.
9. **Country checklist**: walk section 4 "Local markets" for the store's country — local address format, gateways,
   carriers, tax / invoice — those rows are easy to miss when the questionnaire doesn't ask.
10. **Language**: an English proposal uses English labels too (Total dev ET, Assumptions, Optional / Phase 2,
   Questions for the client, Note) — no Vietnamese labels inside it.

## 1d. Complexity level (custom rows)
A custom row has no fixed ET: read the requirement, compare it with what the theme already does (docs + schema),
give it a level, and take the ET of that level. Write the level and its reason in the row's internal note, e.g.
`L2: Eurus has no Track-order icon in the header`, so the reviewer sees where the number comes from.
- **L0 Setup**: matches an existing setting / section / layout → configure only.
- **L1 CSS / reuse**: size, colour, spacing, show / hide, order; or code reused from the client's other store.
- **L2 Extend**: a new block / setting / small logic on an existing section.
- **L3 New behaviour**: new JS / Liquid logic, new data model, several linked parts → split into rows when large.
A reference site the agent can't open ("like site X") → ask for screenshots / a video, `cần làm rõ`, ET 0 (note:
"dự kiến L3").

**Header / mega menu** (Eurus: 5 desktop + 3 mobile layouts, sticky, transparent, hover / click, hamburger, menu
highlight, CTA button; mega menu Simple / Tree ≤ 4 levels / Banner / Product / Blog / Tabbed / Contact)
| Level | Signs in the requirement | ET |
|---|---|---|
| L0 | Matches a header layout / mega-menu type | inside theme setup; menu entry 0.5–2h by item count |
| L1 | Size, colour, spacing, hide / show, icon order | 0.5–1h |
| L2 | New icon / link (track order, B2B login), search moved, mobile not one of the 3 layouts | 1–2h per point; mobile built differently +1–2h |
| L3 | New open behaviour (full-screen drawer with tabs, sliding panels), > 4 levels, menu per customer group / market, dynamic data | 3–6h; several points → one row each |

**Product finder / configurator** (Eurus: Quiz section — steps, scored matches, 1–5 results, add all to cart, email
step; Shop by attribute — one product option, ≤ 12 tabs; collection filters on metafields via Search & Discovery)
| Level | Signs in the requirement | ET |
|---|---|---|
| L0 | Few questions / products, ≤ 5 results → Quiz section; or one attribute → Shop by attribute / metafield filter | 1–2h + mapping products |
| L1 | Same feature exists on the client's other store → clone the code + new data | 4h (+2h when BSS builds the fitment table) |
| L2 | 2–3 dependent dropdowns (brand → model → year) leading to a filtered collection | 4–8h (ước lượng) |
| L3 | Kit builder (bundle + accessories), "my vehicle" memory, fit badge on PDP / collection, add a whole kit to cart | ~32h + data import 4h → High option / Phase 2 |
Size signs: number of brands / models / SKUs (Quiz mapping only for few products), what the result is (a few
products, a filtered list, a kit in the cart), who supplies the fitment data and in which format (missing → question).

## 2. Ask before giving a number
- Business: B2C / B2B / both, markets, languages, currencies, tax incl / excl, POS, plan (Basic / Grow / Advanced / Plus).
- Catalogue: number of products / variants / collections, attributes for compare / filters, metafields needed.
- Migration: counts of products, customers, orders, blog posts, URLs to redirect; source platform and plugins.
- Store: payments (local gateways need credentials), shipping (flat / weight vs live carrier rates), back order,
  free-shipping threshold, promotions, inventory source of truth, ERP / CRM / 3PL.
- Design: theme decided?, design or reference site, pages list, look & feel, USP, competitors.
- B2B: price tiers / catalogs per company, MOQ, approval flow, payment terms, PO number, what guests see.
- Integrations: which API / app the client buys, tracking event list (GA4 / GTM), existing code to integrate (get it).
- No store access / unclear function → estimate the clear parts, mark the rest "cần làm rõ" with ET 0 instead of guessing.

## 3. Reference values (dev hours, one store)
**Team rules (set by the lead — they win over any other value in this file)**
| Work | ET |
|---|---|
| App install + configure, default features, no styling | 1h |
| App install + configure + style to the theme | 2h |
| Form app (survey, contest, quote form, file upload) — install only, forms built with the app's defaults | 0h; BSS builds the forms (custom fields, upload, placed on a page) → 1h like any configured app |
| Product options / labels app | 0h |
| Social / Instagram feed app | 1h |
| Re-check existing apps on a new theme (app blocks / embeds still work) | 1h |
| Remove apps / replace an app with a native or theme feature | 0h |
| Sales rep app | 2h |
| Email marketing flows / transactional emails (build the flows) | 14h |
| Custom shipping rule (surcharge, rate by customer role) | 2h |
| POS / payment terminal — through the POS / payment provider's own Shopify app when one exists | 3h; no app → Integration row, TBC |
| Tax app | 2h |
| Landing / static page built from existing theme sections | 0.5h per page |
| Page built from a custom design | 1–2h per page |
| Pre-launch / coming-soon page with a form | 3h |
| Metaobject data model (definition for custom records) | 0.5h |
| Product compare (theme feature) | 0h |
| Design questionnaire / style guide / visual direction | 0h |
| UI/UX design mockups | no dev ET (designer's quote) |
| Customer account pages | new customer accounts (default, required for B2B): no ET — hosted by Shopify, the theme can't change them; write it in `Lưu ý` / the question list when the client asks for it. Store still on legacy accounts: the theme's `customers/*` templates can be restyled → Customize row by level (1d) |
| Theme migration · clone UI from a reference store · revamp to a preset / reference design | no package ET — split into rows per action (store setup, each page, each app, each custom feature) and add them up |
| Header / mega menu customize · product finder / configurator | by complexity level, section 1d |
| Theme general settings (colours, fonts, labels, popups, cookie bar) | Free Setup → 0h (internal hours in the note); otherwise 3h, up to 8h with mega menu, several popups, labels |

All other values in this section are accepted by the lead. Rows the team has no number for yet use these agent
estimates — write `(ước lượng)` after the ET and log the team's real number in section 5 when it comes:
| Work | ET |
|---|---|
| Thank-you / order status page (checkout extensibility blocks) | 1h |
| Expansion store / store for a new market | no package row — store setup + theme (clone) + apps rows of that store |
| App selection / advice | 0h (inside PM / BA) |
| Theme selection, comparison, high-level WBS | 0h (inside the presale) |
| Restructure product data (merge variants, split products) via bulk tool | 2h per ~500 products |
| Upload sample content / files / demo products | 0.5h |
| Custom CSV import tool | prefer Matrixify / native import (C01 row); custom → Integration, TBC |
| Basic on-page SEO / automatic meta templates | 0h (theme defaults) |
| B2B tax / shipping different from retail | native B2B (Plus) 0.5–1h; non-Plus via tags / apps 1–2h |
| Order request / quote flow without checkout | quote / draft-order app 2h; custom → level L3 (1d) |
| B2B all-in-one app (registration, pricing, quick order in one app) | 4h for the app; its features are not ET'd again in other rows |
| Wholesale area by customer role (login-gated pages / collections) | lock app by customer tag 1h; custom → level L3 |
| Gift card / gift wrap | 0h (native gift card product, gift wrap = product) |
| Product personalisation (engraving text) | options app 0h; one line-item property field on the PDP 1h |
| Backorder / sell when out of stock | native setting 0h; pre-order label / app 1h |
| Accounting integration (QuickBooks, Xero…) | connector app 0–2h (client connects the account) |
| Product feed / marketplace channel (Google, Meta, TikTok) | same as sales channel app |
| Image optimisation | inside the speed row; bulk compression app 1h |
| Speed audit + recommendations (no fixes) | 3h |
| Internal tool / App Store app | Integration, TBC (one seen at 2h for a tiny tool) |

**Store & theme setup**
| Work | ET |
|---|---|
| Store setup (payments, shipping, tax, checkout settings, native discounts) | 2h small (1 market, flat rate) · 4h standard · 6h many markets / rules / migration |
| Theme general (preset, logo, colours, header / footer, menu, announcement, labels, popups, cookie / free-shipping bar) | Free Setup 0h; else 3h, up to 8h with mega menu, several popups, labels |
| Theme licence (Eurus) | 0h, one-time licence fee |
| Store setup split into rows (proposal): general settings / notifications | 1h |
| Tax & price display · staff accounts & permissions · policy pages | 0.5h each |
| Reports, security, mobile admin (Shopify standard) | 0h |
| Locations (2 warehouses) + order routing | 1h |
| Order workflow + Shopify Flow automations (tags, alerts, low stock) | 3h |
| Promotions: codes, bulk codes, bundles, compare-at sale, stacking rules | 2h |
| App + custom-code audit of an existing store to reuse | 3h |

**Pages (on the chosen theme, following the design, no custom)**
| Work | ET |
|---|---|
| Homepage | 2–3h (+0.5h re-check after final design) |
| Collection | 0.5–2h per template |
| Product page (base) | 2–2.5h; each customization from "Custom features" |
| Cart | 0–1h (theme default) |
| Checkout branding | 0.5–1h (customer account pages: no ET, see team rules) |
| Contact / FAQ / Blog / store locator / search page | 0.25–1h each |
| About / content-heavy static page | 1–2h |
| Policies from Shopify templates | 0–1h (0 when the client writes them) |
| Page built from a custom design | 1–2h per page |
| Cloned theme from an existing store, one row each: general 3h · home 1h · collection 0.5h · PDP 2h · cart 0.5h · footer 0.5h | add up the rows (≈ 7.5h), never one package row |
| Theme strings in a new storefront language | 2h |
| Campaign landing from theme sections | 0.5h per page (Optional unless asked) |

**Apps** (install + configure + basic style with default features)
| Work | ET |
|---|---|
| Sales channel / pixel app, install only, client connects the account | 0.5h |
| Typical app with default settings, app blocks, no own styling (reviews, wishlist, subscriptions on few products) | 1h each |
| Typical app configured + styled (wishlist, live chat, back-in-stock, promotion, newsletter popup, translate & adapt 2 languages, Checkout Blocks field) | 2h each |
| Analytics set (GA4, GTM, Merchant Center, Search Console) | 2–3h |
| Shipping app with carrier setup | 4h |
| Reviews app re-install + rich snippet check | 1h; with review import from CSV 4h |
| Email marketing app: verify existing forms / pixel (no flow rebuild) | 1.5–2h |
| Local payment gateways (each set of 3) | 3h |
| Payments at launch: COD + bank transfer + 1 gateway app | 3h; each extra gateway needing merchant onboarding + end-to-end test +2–4h (Optional) |
| Search & Discovery filters / bundles app / loyalty app with the client's rules | 1h / 1h / 2h |
| GA4 + Meta via the native Google and Facebook channel apps | 1.5h |
| Carrier connector app (create shipment, labels, tracking) | 2h |
| Local address format app at checkout | 1.5–2h |
| Cookie / GDPR / accessibility app | 1–2h |

**Migration & SEO**
| Work | ET |
|---|---|
| Data migration (products, customers, orders, blogs) | 3rd-party migration service (paid by the client) + 3h coordination / check |
| Product import from a client CSV, no metafield mapping | 2h (0h when the client imports) |
| Source platform without a migration app (export → map → CSV): export assessment 3h · data model (variants, metafields) 3h · import 1h · content re-format 2h · collections / navigation 2h · redirects + meta 3h | ≈ 14h for ~500–600 products; inactive SKUs and old orders out of scope |
| 301 redirects | 4–6h per store (~1,500 URLs ≈ 4h) |
| Meta titles / descriptions / content check | 2h |
| Sitemap + robots.txt (SEO migration) | 2h |
| Move SEO code of theme.liquid (meta, schema, canonical, robots) to the new theme | 2.5h (+1h if bugs) |
| H1 / H2 / custom schema per template (home, product, collection, pages) | ~8h |
| Pre-migration SEO crawl audit vs brief | 12h |
| Post-launch SEO monitoring (D+1 / 7 / 14 / 30) | 3h |
| Optional SEO pass (only when the client wants SEO guaranteed) | ~+20h, optional line |
| Core Web Vitals | check after go-live (28 days real-user data), fixes estimated then |

**B2B (Shopify native)**
| Work | ET |
|---|---|
| Enable B2B, new customer accounts, Markets check | 0–0.5h (rides along with the catalog row) |
| Theme B2B registration form page (+1 field) | 0.5h |
| B2B price display / hide a subscription widget for B2B | 0.5h |
| Minimum order total for B2B in the theme (lock checkout in cart + drawer, message) | ~1h |
| One catalog + price list from a CSV / order form, mapped by SKU | 1.5–2h |
| Catalogs / price lists for several company locations | 4–6h (needs companies + price tables) |
| Extra price tier import | +0.5h |
| Company approval / assign customers | 0h — merchant |
| Shared B2C / B2B inventory | 0h — native |
| Registration form → approval | Shopify Forms + Flow (+ metaobject) before any custom app |

**B2B on a non-Plus plan (theme + apps)**
| Work | ET |
|---|---|
| Registration form with company fields + approval by customer tag (pending → B2B) | 4h |
| Email notifications via Flow (new registration → admin, approval → customer, order) | 4h |
| Hide price + ATC for guests (lock app) | 1h; product visibility per group with the same app 3h |
| Quick order page (app) · reorder (Eurus default) | 2h · 0h |
| Minimum order value (app) · free-shipping bar (app) | 2h · 1h |
| Group prices via native discounts per collection | 1h |
| Volume / tier discounts (customer tags + discount app) · free gifts by cart value (app) | 3h · 2h |
| Back-in-stock app + theme compatibility (sold-out button, PDP) | 4h |
| Sales rep app | 2h |
| Barcode scanner to reorder (JS library on a theme page) | 12h — Phase 2 |
| Order above a limit → tag + alert (Flow), hide pay-later methods (app) | 1–2h |
| Pay by invoice through a provider's app | 3h |
| 3PL / WMS | connector app (client + 3PL configure) 0–2h; custom app → TBC after technical evaluation, decision matrix API vs batch |
| Discovery (open integrations / unclear scope) | 8–10h, own row |

**Speed (theme only)**: 2.5h = theme fixes 1.5 + disable unused embeds 0.25 + re-measure 0.5 + deploy 0.25.
App removal / tracking scripts are the merchant's part. Target Core Web Vitals, not the lab score.

**Custom features** (compare with SKILL.md rows for the same kind of work)
| Work | ET |
|---|---|
| Small theme tweak (filter apply button, active-filter chips, title clamp, label position, one-open tabs, cart drawer style) | 0.5–1h each |
| Sort out-of-stock last, banner scheduling, vertical full-size gallery | 1–2h each |
| Sub-collection page from the collection-list section (≤ 50 collections) | 2.5h; > 50 → new section 3.5h |
| Integrate client-provided code + restyle | 3h (copy as is ≈ 1h) |
| Gift message via cart note | 1h |
| Product add-on upsell (tabs + carousel, child quantity, cart `parent`) | 8h (UI 4 + logic 4) |
| Member pricing popup (auto discount 2 + popup 6 + price display from metaobject 12) | ~20h |
| Delivery date picker (postcode, same-day cutoff, blackout dates) | ~20h custom → phase 2 or an app |
| Customer voucher list (custom app + server) | 6h + hosting (~$25 / month per small server) |
| UAT change requests after launch | 0.5–1h each, separate ET (out of scope) |
| Product finder by model (brand → model → compatible products): reuse from an existing store | 4h (+ fitment data from the client) |
| Same, new cascading filter on metafields + Search & Discovery | ~8h |
| Same, full configurator (metaobjects, step selector, add a kit to cart) | ~32h + data import 4h — High option / Phase 2 |
| Custom carrier API app (create shipment, tracking) | 16h — Optional fallback; + live rates at checkout (Carrier Service) ~24h |
| Online ↔ offline loyalty / POS sync via the POS API | ~40h — Phase 2 |

**Audits**
- Types: code audit, full audit, express, speed-up. Full audit = usability + console errors + code / theme vs standard
  + 3rd-party apps + speed (PageSpeed / GTmetrix, screenshots) + security + overall advice + **ET per main finding**.
- Effort seen: full code audit ≈ 3 dev days + 2 review rounds; usability ≈ 1 day.
- Speed-up service: ET only the speed part, with a clear expected result.
- Recommend a rebuild only for a bad theme, edited core, messy / non-standard custom code that will break on update.

**Typical project sizes** (to sanity-check a total)
| Project | Dev ET |
|---|---|
| Plus native B2B MVP (no custom) | 5–7h + merchant work |
| New store on Eurus, client imports products, basic pages + 2 channel apps | ~11h |
| Platform migration B2C (setup, pages, ~8 apps, redirects, SEO basics, migration via 3rd party) | 50–55h |
| Theme migration keeping SEO (+ custom upsell, gift guide) | ~46h + 20 % PM / QC |
| Plus build with local payments, ~10 apps, many theme tweaks | ~62h |
| B2B wholesale on a non-Plus plan with apps (~90 products, 3 languages, Free Setup pages) | Phase 1 ~41h + Phase 2 ~31h (with the team rules: no account-page ET, sales rep app 2h) |
| Plus Expansion Store, cost first: cloned theme + reused finder, ~600 products CSV migration, local payments + carrier app | ~56h Phase 1 (+ Optional ~25h) |

## 4. Shopify facts that change the ET
- B2B / store admin settings apply to LIVE immediately — plan them with the client.
- B2B needs new customer accounts (legacy accounts can't order B2B); social-login apps must support them.
- Basic plan: max 3 B2B catalogs; live carrier rates need Advanced / Plus (or a fee) — else flat / weight rates.
- Login can't be embedded in a popup (register works, no auto-login after); prices can't change without an
  account because cart / checkout show them too.
- Dynamic checkout buttons drop cart attributes; `/checkout` can't be blocked, only the button hidden.
- Customer passwords can't be migrated → pre-cutover email + banner + email flow.
- Blog posts from a source-platform plugin may need extra migration work.
- Eurus is heavy for a very simple site → suggest a lighter theme when the client wants minimal customization.
- Product translation: export → translate → re-import with a bulk tool (Matrixify); menus rebuilt per language.
- Translate & Adapt auto-translates only 2 languages besides the default; a 3rd needs manual translation or a paid
  app (Weglot / Langify — check speed when switching).
- Policy pages from the client's content: 0.25h each; theme install + Git setup 1h.
- Membership / loyalty / QR vouchers / surveys → apps with monthly fees; members-only content by customer tag.
- Expansion Store (Plus org): own admin, catalog, theme, apps, payments, shipping; licence arranged inside the org.
  Check that local gateway apps accept a store whose org is in another country. Plus third-party gateway fee 0.2 %.
- **Local markets** (add these rows even when the questionnaire doesn't ask):
  - Vietnam: two-tier address (province → ward, after 07/2025) at checkout via a VN address app; gateways via apps
    (VNPAY, MoMo, OnePay; the client signs the merchant contract); bank transfer with auto-confirmed QR needs a
    specific app — otherwise static QR + manual confirm; carriers (Viettel Post, GHN, GHTK) via connector apps;
    VAT-inclusive prices, e-invoice issued outside Shopify; Vietnamese notification templates.

## 5. Calibration
When the team's final presale ET for an item differs from these values, append a line to
`state/et-calibration.md` (`… | presale | <row> | ref <X>h | team <Y>h | <why>`) — same rule as SKILL.md section 7.
