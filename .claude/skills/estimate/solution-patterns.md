# Solution patterns — client wish → solution (before any ET)

Use this file for every presale / proposal row, AFTER reading the client's requirement file and BEFORE the ET
(presale-flow.md "Solution first, ET second"). Start with your own reasoning (next section); the tables come from the
team's past presales and are a check, not a template.
- What the client's theme does natively (section / block / setting names, limits): `.claude/skills/estimate/themes/<theme>/FEATURES.md`
  for the client's theme and version (`proposal-framework.md` section 1 item 3). Name the exact one. The area tables
  below name Eurus features; on another theme look up the equivalent in that theme's map, never assume it exists.
- ET numbers: `presale.md` (Team rules first, levels in 1d). This file only says WHICH solution.
- Order of choice: the client's theme / Shopify native → an app → extend an existing section → custom.
- **Shopify plan = by the client's needs**, not the lowest price: list the needs that decide it (markets / countries,
  B2B, live carrier rates, checkout customization, staff accounts, POS, expansion stores, order volume) and name the
  plan that covers them, with the need that forces it ("Grow: live carrier rates").
- **Apps = by features, not price**: pick the app whose features cover the client's need best (feature fit, works
  with the theme / Shopify features in use, reviews, support, speed impact); Shopify's own apps (Forms, Flow, Bundles,
  Subscriptions, Search & Discovery, Translate & Adapt, Shopify Email) and apps already installed are candidates
  like any other, chosen when they fit. The monthly fee is shown as information, never the reason to pick a weaker app.
- Two real options with different cost → PA1 (recommended) / PA2, both in the row, only PA1 counted.
- App prices change: write them as "≈ $X / month (check)" and put them in the Apps tab.

## Think each requirement through — your own reasoning first
Past proposals and the area tables below are a CHECK, not the answer: a copied row fits a different store. For every
requirement do the 7 steps, then compare with the area table (differ → keep yours when the facts support it and say why).
1. **The need behind the wish.** Who uses it (shopper / B2B buyer / staff), what outcome, how often, which data it
   needs and who keeps that data up to date. Write it as one sentence: "<who> needs <outcome> so that <why>".
   Can't write it → rule 5 "Our understanding …" + a question.
2. **What exists today** (read-only):
   - Store: is it already done (installed app, setting, page, metafield)? Is the data there (metafields, tags,
     weights, variants)? Plan, customer accounts (new / legacy), markets, B2B (framework step 3 checklist).
   - Theme: the target theme AND version — `.claude/skills/estimate/themes/<theme>/FEATURES.md`, then the section / block schema from the
     reference source order of `proposal-framework.md` 1.3 (`workspaces/<theme>/repo` first) (does the setting exist, block limits, mobile behaviour, what it can't do).
     A live Shopify store on a customized theme → `theme-pull.sh` into `jobs/<JOB>/` to READ its code (never push)
     and list what the customizations do; a custom that already works may be kept / ported instead of rebuilt.
   - Installed apps: what each one already covers (app blocks / embeds) — reuse before adding a new fee.
3. **Feasibility — find the layer where the logic must run**, then the platform limit of that layer:
   | Layer | Shopify way | Typical limit to check |
   |---|---|---|
   | Display, layout, content | Theme (Liquid / JS / CSS), sections, metaobjects | Almost always feasible; SEO / speed cost of heavy JS |
   | Product data | Variants, options, metafields, metaobjects | Option / variant limits per product, filterable fields |
   | Cart, price, discount logic | Native discounts, Shopify Functions (via an app), Cart transform | Functions in a custom app need Plus; stacking rules |
   | Checkout | Checkout settings, checkout UI extensions, branding | Info / shipping / payment steps editable only on Plus; checkout.liquid is gone |
   | Back office, automation | Shopify Flow, apps, admin | Flow actions available; manual steps for staff |
   | External systems (ERP, POS, 3PL, marketplace) | Existing connector app → middleware → custom app | API rate limits, data owner, sync direction |
   | Access, B2B, markets | Plan features (B2B, catalogs, markets, expansion stores) | Which plan unlocks it — fact from help.shopify.com |
   Verdict per row: **Feasible native · Feasible with app · Feasible with custom · Partly (say what is missing) ·
   Not feasible on this plan / on Shopify** (→ rule 2: reshape / drop / plan upgrade). Cite the limit (FEATURES.md,
   help.shopify.com, theme schema); not sure → write it as an assumption "(check)" + a question, never as a fact.
4. **At least two candidates**, even when one looks obvious: theme setting / native · app (Shopify-made, BSS, or a
   known app — never an invented name) · custom (theme code, metaobject-driven section, custom app / Function) ·
   process (the merchant does it by hand) · reshape / drop.
5. **Compare them on the same criteria**: fit (how much of the wish) · one-time cost (h) · running cost
   (app $/month × 24) · plan dependency · storefront speed (extra scripts) · maintenance and theme updates (app blocks
   survive updates; theme custom must be re-applied — skill theme-customize) · data ownership / lock-in (data kept
   inside the app?) · who manages it day to day (staff need a UI?) · risk and time to launch.
   Rules of thumb — they guide, the comparison decides:
   - Logic outside the theme (pricing, discounts, checkout, subscriptions, collecting reviews, loyalty, email, search
     index, quotes, sync with other systems) → app or Integration; the theme only displays it.
   - Display / layout / content of pages the theme renders → theme setting or custom; not an app.
   - Break-even: custom h × rate < app $/month × 24, the logic is stable and staff need no admin UI → custom;
     otherwise the app.
   - Content the client changes often → metaobjects / settings the client edits, not hard-coded values.
   - An installed app already covers it → reuse it (no new fee), unless that app is the cause of the problem.
   - Several small apps doing what the theme does → remove them (app audit).
6. **Decide and write** (rules 1, 6): `=> decision` + the criterion that decided it in one clause ("app: pricing
   logic + monthly fee lower than ~20h custom over 2 years"); the losing option stays as Option 2 when it is real.
7. **Verify the chosen piece**: app → name, plan support, price, theme app extension (works with the client's OS 2.0 theme without code),
   B2B / markets compatibility, from its App Store listing (link in the Apps tab). The listing can't be opened in this
   run → "≈ $X / month (check)" + internal note "chưa verify listing". Theme feature → the exact setting name.

## How the team writes a solution (learned from the managers' proposals)
1. **Short, concrete, ends with the decision.** What to set up + where (section / setting / admin path / app with
   link), then `=> <decision>`. E.g. "Set up companies => locations => catalogs => custom pricing per catalog".
   Pages the theme already covers (cart, checkout, account, contact): one line, "use the theme's default template".
2. **Platform blocks the wish → fact, consequence, proposal.** Say the limit, what it causes for the shopper, then
   reshape or drop it: "… => We suggest to remove this requirement" / "=> we suggest <smaller version>". Ask WHY
   the client wants it when the cost is high ("Why do you need 2 domains…?") — the answer often shrinks the scope.
3. **Justify an app by the limit it gets around, with the number** ("exceeds the 3-catalog limit for plans below
   Plus"). Also argue AGAINST an app when it hurts: monthly fee vs a one-time custom of similar cost, Core Web
   Vitals impact, compatibility (e.g. supports legacy customer accounts only). Name the winner and why.
4. **Check the client's claims on the live store** (installed apps, settings, the page they reference) with the
   storefront / `shot.mjs` before taking them as facts; a mismatch becomes a feedback line with a screenshot
   ("Actually, we don't see any wishlist app installed…") and a question.
5. **Vague wish → "Our understanding is …"** + numbered readings, a solution per reading, then the suggested MVP;
   the client picks.
6. **Options inside the row**: "Option 1: <how> (+/−) · Option 2: <how> (+/−) => Option 2 is preferred". Bigger
   decisions (one store vs two, Advanced vs Plus, theme A vs B) get a comparison tab that ends with a verdict
   (`matrices[].verdict`).
7. **Say what the client does**: "BSS builds one sample + a guide, the client duplicates the rest"; fill
   `self` (Client can self-handle?) and re-quote when the client takes a part over. In the Solution column the
   subject of a client action is "the client" (Vietnamese: "khách"), never "you" / "your": "the client creates the
   discounts", "the client's existing metafields".
8. **Every open point = question + default + why it matters.** Offer a menu of answers ("what guests see: hide
   all / hide price + add to cart / …"); the default is the native, minimal choice. Status: Confirmed · TBD ·
   Open · Pending data (waiting for client data) · Client-owned (client does it) · Out of scope.
9. **A confirmed requirement stays the default.** Replacing something the client confirmed as automatic (auto tier
   upgrade, auto email) by a manual step of the client's team is a reshape: offer it as an Option with its saving
   (hours, monthly fee) and the manual work per order — never as the silent default that lowers the ET.
10. **Facts beat guessed defaults.** A default that guesses a fact the store can answer (is a listing a duplicate,
   do products have weights, is B2B enabled, which customer accounts, which theme is live) is checked on the store
   first (framework step 3); only facts the client alone knows get a question + default.
11. **By project type**: Plus B2B → walk Shopify's B2B feature list, each needed / not needed · migration →
   Current → Target → Gap table + access list · revamp of a live store → store + app audit (Keep / Remove
   (replaced by <Eurus setting>) / Ask client) · "copy site X" → map to theme sections, list what can't be copied.

## How to write one row
Keep the client's words, then separate fields (xlsx columns) — never one packed line:
`requirement` (client words + source) · `type` · `solution` (feasibility verdict first, then rule 1, `=> decision`) · `app` (+ cost) · ET ·
`status` · `question` (+ menu) · `default` · `why` · `self` · `note` (internal: level L0–L3 + basis of the number).
The PMS reply keeps the one-line summary per requirement (presale-flow.md).

## A. Platform, plan, theme
| Wish signal | PA1 (default) | PA2 / when | Ask · Risk |
|---|---|---|---|
| "Which plan?" | The plan that fits the client's needs, each need named: Basic for a simple store; Grow when live carrier rates / more staff; Advanced for more reporting / staff; Plus for checkout extensibility, expansion stores, native B2B at scale | — | Basic: no third-party live carrier rates, no checkout extensibility |
| Theme choice | Eurus (one-time licence, theme purchase gives Free Setup of home / collection / PDP) | A lighter theme when the client wants a minimal, image-led site with little customization | Speed is a client priority → compare speed before switching |
| Store in a new country under an existing Plus org | Expansion store (own admin, catalog, theme, apps, payments) | Markets on the same store when catalog / payments are shared | Theme licence per store; local gateway apps must accept the org's country |
| Same look as a sister / reference store | Clone that store's theme + customizations after an app / custom-code audit | Eurus preset restyled | Needs access to the source store; check app / metafield dependencies of its code |
| New Eurus theme that copies the client's own live theme (another theme) | Pull the live theme read-only; "copy a section" = find the matching Eurus section and set it up again (never port the old section's code): a table live section → Eurus section → settings to change; no match → nearest section + Custom CSS, else Customize (level L0–L3); re-enter each section's content (texts, images, links), colours, fonts; re-enable app embeds, hand-pasted tags → Additional head / Customer events; compare live vs new on desktop + mobile | — | Section content lives in the old theme's JSON and doesn't move; products, collections, menus, metafields are store data (nothing to move); read the live custom code before keeping / dropping it; same theme, newer version = theme update, not a build. ET one row per page (presale.md "Cloned theme") |
| Two domains, different homepage per domain | One primary domain; secondary domain → landing page template | Separate market / store per domain (Phase 2) | Shopify redirects secondary domains to the primary; duplicate-content SEO |
| Brand showcase, no e-commerce | Say Shopify is overkill; compare with a CMS | Shopify if selling is planned | Shopify minimum yearly fee |

## B. Store setup & data
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Back-order | "Continue selling when out of stock" (bulk edit / import) + Eurus backorder notice | Pre-order app (deposits, pay later) | Deposits are not in the theme |
| Tax incl / excl, tax-exempt wholesale | Shopify tax settings; tax exemption on customer / company location | Tax app (US multi-state: TaxJar-type) | E-invoice (VN) outside Shopify |
| Multi-warehouse | Locations + order routing + Shopify Flow alerts | OMS / 3PL connector | Variant weights needed for rates |
| Product import / migration | Client CSV → Shopify CSV / Matrixify; third-party migrator (LitExtension-type) for platform data | Feed / JSON from the old site mapped to variants + metafields | 2,048 variants / 3 options per product; customer passwords never migrate |
| Rich product data (specs, ingredients, sizes) | Metafields → Eurus Product specifications / Table of information / tabs | Metaobject + custom block when shared across products | Who enters the data (merchant) |
| Records staff add (batch tests, salons, dealers) | Metaobject entries (+ metaobject web pages for own URLs / QR) | Custom section with search | Importing old files is extra |
| Auto-assign filter values | Shopify Flow on product create / update (tag / type → metafield) | Bulk-edit app | Flow: add-only, ~50–100 products per manual run; adding to a collection does not trigger it |

## C. Theme, pages, navigation
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Header / mega menu | Eurus layouts + mega menu types (Simple, Tree ≤ 4 levels, Tabbed, Banner ≤ 5, Product, Blog, Contact) + CTA button | Custom per level (presale.md 1d) | "Like site X" we can't open → screenshots / video |
| Tabbed products, round category menu, countdown, lookbook | Eurus Featured collections (tabs), Collection list, countdown, Shop the look | Client's own code → integrate only after reading it | Read all client code files before the ET |
| Sub-category page | Collection list section (Eurus ≤ 16 per section) on a page | Several sections, or a new section for many / filtered sub-collections | Check the limit in the theme's FEATURES.md for the client's version |
| Landing / campaign / gift guide | Page from Eurus sections (Quiz for ≤ 5 results) | Metafield filters + banner section | Design without mobile mockup → dev makes it responsive |
| FAQ, about, contact, blog hub | Eurus FAQ (schema), static sections, Blog page / Blog post (TOC) | Pages → blog articles hub + 301 redirects | Moving pages changes URLs |
| Store list / salon / dealer finder | Eurus Multiple stores (list + directions links) | Store-locator app with map (≈ $10 / month) or metaobject list + custom search | No search / distance / multi-pin map in Eurus |
| Exact design of a reference site | Designer mockup first (separate fee), then ET per page | Eurus preset restyled (cost first) | Design items not mapped to theme / app at presale become out of scope later |
| Customer account pages | New customer accounts (Shopify-hosted, branding only) | Legacy accounts: theme `customers/*` restyle | B2B needs new accounts; legacy accounts are being phased out |

## D. Product page
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Personalisation (text, engraving, ring size, upload ≤ 5 MB) | Eurus Customizable options / Engraving block (line-item properties); stock by the real variant only | Options app; price formula / live preview → app or custom | Ring size as option keeps variants low; per-product size guides need data |
| Size guide | Eurus Size chart (page or image) | Size-recommender app | — |
| FBT / complete the set / bundles | Eurus FBT, Complementary (Search & Discovery), Complete the set; Shopify Bundles (free) for fixed bundles | Bundle app (mix & match, child inventory) | Eurus bundle sections only DISPLAY the discount → admin automatic discount needed |
| Add-on upsell before ATC (gift items) | Eurus cart upsell / Customizable options with add-on product | Custom add-on block (level L2–L3) or upsell app | Add-on lines carry their own properties |
| Sticky ATC, delivery estimate, pickup, gift wrap, trust badges | Eurus blocks (Sticky add to cart, Estimated delivery with cut-off, pickup availability, Gift wrap, Trust badge) | — | 0h features: don't sell as custom |
| Product compare | Eurus Product comparison table (≤ 5 fixed products) | App for shopper "add to compare" | — |
| Different templates per product group | Alternate product templates + metafields / metaobjects | — | New products must get the right template / metafields |
| Hide price / quote only for some products | Eurus hide price (scope: collections / products) + Quote request block [10.4.1+] | Lock / hide-price app | Prices still leak: predictive search, Shop Pay Installments line, sticky ATC, bundle blocks → check each, code fix |
| Reviews | Judge.me free (CSV import, store-owned) + Eurus Product rating | Paid review app for UX | No native reviews; fix CSV date / quoting before import |
| Subscription | Shopify Subscriptions (free) | Appstle (variant plans, cheaper than Recharge) / Recharge | Restyle the app widget, no custom HTML; subscriptions don't work for B2B → hide the widget |

## E. Cart & checkout
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Free-shipping bar, gift threshold | Shipping rate rule + Eurus cart progress bar | Promotion app (Salepify / EasyGift-type) for tiered gifts | Bar is display only |
| Gift message, delivery date (dates only), terms checkbox, cart note, upsell | Eurus cart settings | Date / slot app for time slots, capacity, per-location cut-off | Line-item properties don't reach order notes → Shopify Flow copies them |
| Minimum order / quantity steps | Eurus Quick order list quantity rules; theme locks the checkout button + message | Order-limit / checkout validation app for a hard block | Theme can't block `/checkout`; dynamic checkout bypasses cart checks |
| Checkout fields (VAT invoice, phone) | Checkout settings; Checkout Blocks-type app | — | Checkout UI extensions need Plus |
| Rounding of totals (e.g. 5-cent) | Out of scope online; set prices pre-rounded | — | Rounding rules only apply to converted market prices |

## F. Customers, B2B, wholesale
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Wholesale + retail on one store | Native Shopify B2B (companies, catalogs, price lists, payment terms) — Plus, and per the team also Basic / Grow / Advanced with new Markets + new customer accounts (check the plan's B2B features first) | Theme + apps on plans without it: tag approval + lock / hide-price app + discount rules | New customer accounts apply to ALL customers; Basic ≤ 3 catalogs |
| Registration + approval | Eurus B2B registration form or Shopify Forms (creates company + location) → merchant approves → Flow emails | Tag `pending` → `B2B` + customer metafields | Forms validation not controllable by the theme |
| Hide prices for guests | Native B2B catalogs; else Eurus hide price | Lock app (prices / products by tag) | Theme hiding is display only — say so |
| Group prices, % per account, volume tiers | B2B price lists / quantity price breaks (+ Eurus Volume pricing table) | Native discounts per segment; discount app | 25 active automatic discounts max |
| Quick order, reorder, CSV order | Eurus Fast order (CSV ≤ 150 rows), Quick order list, Reorder (legacy accounts) | Quick-order app | — |
| Quote / order request instead of checkout | Eurus Quote request [10.4.1+] (email) or Shopify Forms + Flow → metaobject; hide the checkout button | Quote app (draft orders) | Quote = email only; `/checkout` can't be blocked |
| Credit limit / invoice for some customers | Hide / sort payments app by tag + Flow alert / order tag | Plus B2B payment terms | Per-customer balance tracking not native |
| Sales reps | Sales-rep app | Plus B2B staff permissions | How many reps, which actions, commission? |
| Members-only content / prices | Customer tag + theme condition; discount auto-applied by segment | Membership / loyalty app | Popup sign-up can't log the customer in |

## G. Marketing, apps, integrations
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Newsletter, popups, email flows | Shopify Forms + Shopify Email | Klaviyo (install; flows priced separately) | Client must give app admin access |
| GA4, Meta, TikTok, Google Shopping | Native channel apps (Google & YouTube, Facebook & Instagram, TikTok) | GTM data layer when an event list is given | The client connects its own accounts |
| Wishlist, loyalty | One app covering both when possible (Froonze-type) | Separate apps; POS loyalty sync = Phase 2 | No wishlist / loyalty in Eurus |
| Back-in-stock emails | Back-in-stock app | Eurus block only emails the merchant | — |
| Forms (survey, contest, quote with upload) | Shopify Forms (simple) / Eurus contact form + Form item | Form app (Hulk / Globo-type) for upload, many fields | Eurus contact form has no file upload |
| Instagram feed | App block (Instagram feed app) | Manual posts in Eurus | — |
| Translation | Translate & Adapt (2 auto languages) | Weglot / Langify (paid, more languages) | Client verifies translations |
| Cookie / GDPR / accessibility | Shopify cookie banner + Eurus styling; accessibility app | — | — |
| Marketplaces, OMS, 3PL | One OMS covering marketplace sync + 3PL; 3PL's own Shopify app | Custom app via API (TBC, decision matrix) | API docs and real-time needs first |
| ERP / CRM / accounting | Existing connector app | Custom app + hosting (≈ $25 / month server), broken down per flow (presale.md 3b) | Discovery before ET; hours from the backend dev |
| Dropship feed (FTP / CSV) | Feed import app | Custom | — |

## H. Payments, shipping (incl. Vietnam)
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Local gateways | The provider's certified Shopify app per gateway; COD + bank transfer manual | Custom only if no app | Each gateway: own merchant contract (weeks), fees, end-to-end test |
| Pay by invoice | Provider's Shopify app | Hide / sort payments by tag | Credentials from the client |
| Live carrier rates | Grow plan or carrier add-on; carrier connector app | Flat / weight rates on Basic | Product weights needed |
| VN address (province → ward) | VN address app at checkout (Meowcart / Viecheckout-type) | — | App may add a second country field |
| VN carriers | Connector app (Meowship-type) | Custom Carrier Service app (Optional, + hosting) | Remote areas manual |
| Auto PDF invoice by email | Invoice app that emails PDFs | Order Printer prints from admin only | — |

## I. SEO, migration, speed, audit
| Wish signal | PA1 | PA2 / when | Ask · Risk |
|---|---|---|---|
| Keep rankings on migration | 301 redirects + meta + sitemap / robots + schema port; monitoring D+1 / 7 / 14 / 30 | SEO protocol as its own line (crawl, GSC / GA4 baseline, gap memo) when organic revenue matters | Rankings can't be guaranteed; need GSC + GA4 access |
| Filter URLs / duplicate content | Search & Discovery params + Eurus canonical (no issue) | Cleanup of old `/collections/x/tag` URLs | Collection page 2+ repeating SEO text → wrap in page-1 condition |
| Speed, no target | "Pass Core Web Vitals on field data" | Lab-score work per page | Apps and tracking dominate; removing apps is merchant work |
| Too many apps | App audit (keep / remove / replace by Eurus feature) | — | Hard-coded scripts must be ported to the new theme |
| Be found by AI shopping agents | Schema + clear titles / taxonomy | — | Scope after audit |

## J. Migration from another platform — modules / extensions → Shopify
Goal: nothing the old store does disappears without a decision. Think per module with the 7 steps above; the table
is only a starting point.
1. **Inventory the source**: every module / plugin / extension / app, custom-developed feature, integration (ERP,
   POS, accounting, 3PL, marketplace, feeds, tracking) and the data they own (attributes, custom options, customer
   groups, reviews, points, gift cards, subscriptions, URLs). Sources: the client's / BA's list, admin screenshots,
   exports (Magento: `app/code` + `composer.json`, Stores → Configuration; WooCommerce / WordPress: Plugins page;
   Wix / BigCommerce / Haravan / Sapo: installed apps; PrestaShop: Modules). The old site is not on the allowed
   domains → don't open it; no list → `- Cần bổ sung: danh sách module / plugin đang dùng (ảnh chụp hoặc export)`
   and estimate the known ones as `sơ bộ`.
2. **Per module: the job, not the name.** What does it do for the shopper / staff? Is the job still needed on
   Shopify? Many jobs disappear because Shopify hosts them (caching, CDN, security, backups, image optimisation,
   sitemap, SSL) → Drop, one line.
3. **Shopify path** for each needed job: Native · Theme (Eurus setting / section) · Shopify free app · Paid app ·
   Custom (theme / custom app / Function) · Integration · Process (manual) · Drop. Same comparison as step 5 above.
4. **The module's data**: does it move, how, who pays? (reviews → CSV import into the review app; points / gift card
   balances → the target app's import; subscriptions → the subscription app's migration service, depends on the
   payment gateway; customer passwords can't be migrated → invite / reset email; attributes → metafields / options).
5. **Output**: one `gap[]` row per module (Current → Target → Gap → Action), a Requirements row for every module that
   costs hours, the Apps tab for new monthly fees (old vs new running cost when known), a question for each module
   whose use is unclear ("still used? how many orders use it?").

| Source module (any platform) | Shopify path to weigh | Watch |
|---|---|---|
| Page builder (Elementor, WPBakery, Magento Page Builder) | Eurus sections + templates; a page-builder app only when the client builds many landings alone | Content is rebuilt, not migrated |
| SEO plugin (Yoast, Rank Math, Magento SEO) | Native meta + theme schema; URL redirects (CSV import) | Export old titles / descriptions / URLs first |
| Layered navigation / filters | Search & Discovery filters on metafields / tags / vendor / price | Attributes → metafield definitions |
| Attributes, custom options (text, file upload, price add-ons) | Variants + metafields; price add-ons / file upload → product options app | Option and variant limits per product |
| Configurable / bundle / grouped products | Variants · Shopify Bundles or a bundle app · collection / complementary products | Inventory per component |
| Customer groups, tier / wholesale price | Native B2B (catalogs, plan rules) or a B2B app | Plan + catalog limits (section F) |
| Multi-store, store views, multi-currency, GeoIP | Markets (languages, currencies, domains) · expansion stores (Plus) | One catalog vs separate stores (matrix) |
| Translation (WPML, Polylang, Magento store views) | Translate & Adapt or a translation app | Import of existing translations |
| Reviews, Q&A | Review app (CSV import) | Review count / photos to carry over |
| Wishlist, recently viewed, compare | Theme feature first (FEATURES.md), else an app | — |
| Loyalty / reward points | Loyalty app + balance import | Points rules to re-create |
| Subscriptions / recurring | Shopify Subscriptions (simple) or a subscription app | Payment token migration depends on the gateway |
| Abandoned cart, newsletter, email marketing | Shopify Email / Klaviyo-type app | Flows rebuilt, lists imported (consent) |
| Gift cards, store credit | Native gift cards / store credit (check the plan) | Balance migration path |
| One-page checkout, extra checkout fields | Shopify checkout; fields → cart page attributes or checkout UI extension (Plus for info steps) | Can't copy the old checkout |
| Payment gateways | Shopify Payments / local gateway apps | Availability per country, fees |
| Table rates, shipping calculators | Native rates and conditions; live / custom rates → carrier app or Carrier Service | Plan rule for calculated rates (check) |
| Store locator, forms, FAQ | Theme section / Shopify Forms / metaobjects; app when it needs a map backend | — |
| Blog, CMS pages | Native blog / pages + migration app | Images and internal links |
| Product feeds, marketplaces (Google, Meta, Amazon, eBay) | Sales channel apps | Re-approval of the feed |
| ERP, POS, accounting, 3PL connectors | Existing connector app → middleware → custom app (Integration, broken down per presale.md 3b) | Data owner, sync direction, API limits |
| Site search (Algolia, ElasticSuite) | Search & Discovery; advanced → search app | Synonyms, merchandising rules |
| Cookie / GDPR | Shopify customer privacy banner or a consent app | Region rules |
| Caching, CDN, security, backups, image optimisation, sitemap | Drop (Shopify hosts it); backup app only if asked | — |
| In-house custom module | Read what it does → 7 steps above; often Customize or Integration | Ask for its spec / screenshots |

## Before the ET — check each row
- The row went through the 7 steps: need, store + theme checked, feasibility verdict, ≥ 2 candidates compared.
- The solution names a real section / setting of the client's theme (`themes/<theme>/FEATURES.md`) or a real app; "custom" says why native / app don't fit.
- Display-only theme features (bundles, discount bar, hide price, quote, back-in-stock) say what must also exist in
  admin / an app.
- Client data / access / design the solution depends on is listed as a question with a default.
- Then the ET (presale.md); a row without a solution gets no ET.
