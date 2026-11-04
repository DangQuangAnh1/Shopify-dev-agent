# Eurus: knowledge base

Shared by every store update on Eurus. Keep entries short and dated. Written by the theme team and the update agent
(skills theme-vendor-notes and theme-update). Never invent facts; cite the source (vendor CLAUDE.md, commit, version notes).

Vendor repo: `https://x-gitlab.bsscommerce.com/bsssupport/shopify-x-theme.git` (tags `x.y.z`, linear history, theme in `src/`).

## Architecture (10.x), from the vendor repo CLAUDE.md, 2026-10-16

- **Two layers**: `src/` = Shopify theme; `tailwind/` = CSS pipeline. `npm run build` compiles `tailwind/tailwind-source.css` into `src/assets/theme.css.liquid` (minified with cssnano). The `/split-css` skill then splits it into `theme-md/lg/xl.css.liquid`, `rtl.css.liquid`, `secondary-css.css.liquid`. All of these are **build outputs** (listed in `config/themes.json` → `buildOutputs`).
- **Tailwind purge**: only classes found in the vendor's Liquid (plus `tailwind/pre-process-template/`) survive the build. A utility class a store added in Liquid works only if the vendor happened to use it too, and it can vanish in a later build. `validate.mjs` reports this as `CSS_CLASS_PURGED`. The fix is to add the rule to `assets/bss-custom.css`.
- **`src/listings/<preset>/`**: 5 preset configurations (templates and section-group JSON) for the Theme Store. Not part of a store theme; never pulled, never exported.
- **`src/.shopifyignore`**: `config/settings_data.json`, `templates/*`, `sections/*.json`. This protects editor data during development only; store exports must include those files (finalize.mjs does).
- **Alpine.js**: components are `Alpine.data('xName', ...)`. Global stores (`Alpine.store('xCart' | 'xCartHelper' | 'xSplide' | 'xModal' | 'xPopup' | 'xQuickView' | ...)`) live in `assets/theme.js` and feature files. Store JS should hook through these and events rather than patching vendor files.
- **Events**: `eurus:<scope>:<action>` CustomEvents (cart, product-page-variant-select, product-card-variant-select, product-bundle, byob, popup, `eurus:{block.id}:splide-ready`). Use `grep "eurus:"` for the catalog. These are the preferred hook points for store JS.
- **JS is not bundled**: each file loads via `asset_url | script_tag`. Core files load from `layout/theme.liquid`; feature files load per section or per setting.
- **Icons**: `render 'icon-<family>', icon: '<name>'` routers dispatch to `-new` / `-old` variants by `settings.icon_options`. Render the family, not the variant.
- **Product cards**: `snippets/card-product*.liquid` (9 variants). The param is `card_product:`, **not** `product:`.
- **Locales**: 29 storefront locales + 23 schema locales. Files contain escaped `\/`. **Never round-trip locales through JSON.parse/stringify**; resolve locale conflicts with targeted text edits.
- **Scoped CSS**: `{% style %}` blocks with `section.id` / `block.id` in class names. Colors are `rgb(R,G,B)` triples used as `rgba(var(--colors-*), a)`.
- **Theme check**: pre-existing errors exist in vendor files (inline SVG syntax, `volume-pricing-progress-bar.liquid`, unclosed divs). Report only offenses in store-customized files.

## Customization hotspots (expected conflicts)

- `sections/main-product.liquid`: very large and changes a lot between versions (10.2.0 → 10.3.0: +634 lines). Prefer one-line `render 'bss-…'` hooks.
- `snippets/card-product.liquid`: changes often (10.2.0 → 10.3.0: 251 lines).
- `assets/theme.css.liquid`: build output. Never keep store CSS in it; move it to `bss-custom.css` during the update.
- `locales/en.default.json`: vendor adds keys every release, so adjacent-line conflicts with store text edits are normal. Keep the vendor key and the store value.

## Base detection pitfalls (2026-10-16, kizchann 9.1.0)

- **9.1.0 is not tagged upstream** (tags jump 9.0.0 → 9.1.1). The release is commit `9cd15fccb` "upgrade to version 9.1.0"; it is tagged locally as `9.1.0` in `workspaces/eurus/repo`. Without it update.mjs falls back to 9.0.0 (5× more diff, 173 vs 37 conflicts). **10.4.1** was tagged upstream late (2026-10-19, after a local tag on the same commit `b9878811d` = head of `dev-10.4.0`): if a release tag is missing, the vendor may just not have pushed it yet; ask, or tag the dev-x.y.z head locally and replace it with the official tag later (`git tag -d v && git fetch vendor tag v --no-tags`). For any other missing version, search `git log -S'"theme_version": "<v>"' -- src/config/settings_schema.json`, check code distance, and tag locally.
- **Tags can lag the release** (2026-10-19): 10.4.1 was released on `dev-10.4.0` (head `b9878811d` "update 10.4.1") before its tag was pushed. Ask the theme team or tag the dev-x.y.z head locally; when the official tag arrives: `git tag -d <v> && git fetch vendor tag <v> --no-tags`, and check it is the same commit.
- Exclude `src/listings/` when measuring code distance by hand; preset JSON there inflates distances by tens of thousands of lines.
- **Shopify auto-rewrite noise**: on upload Shopify rewrites invalid Liquid (filters inside `render` args such as `columns_mobile: x | plus: 0`, `icon: 'x' | class: …`, missing commas) and appends a `This file has been rewritten to preserve the original behavior` comment with a YAML from/to list. Not store intent. 10.x assigns those values before `render`, so take the vendor file; `check-carryover` reports these as `NOISE_ONLY`. In 10.3.0, `featured-blog` and `related-blog-posts` still miss a comma before `index:` in the article-card renders (10.4.1 too). A missing comma alone does **not** trigger the rewrite (9.4.0 map/promotion-block/header-block-item had them and were not rewritten on 3z2qve-zq); only filters inside render args do, so leave the vendor file as is.

## Admin "Update to Eurus x.y.z" button (2026-10-22, tasharose)

- The button comes from Shopify's Theme Store link on the theme record (theme installed from the Theme Store, and every admin duplicate of it). Shopify keeps the version it recorded at install time; pushing new files does not change it, even with `theme_info.theme_version` = the new version. So the old theme and any duplicate the update was pushed into keep showing the button. Clicking it runs Shopify's own update, which keeps settings but drops code customizations: not for customized stores. Confirmed 2026-10-26 (four-season-products #168166129829): a theme created by `push.mjs` (CLI `--unpublished`) has no Theme Store link. Admin shows "Updates not supported: Updates are not supported for uploaded themes". Fix (2026-10-26): the dev clicks "Update" in admin on the source/live theme. Shopify creates an unpublished "Updated copy of <name>" with the Theme Store link and the new version recorded. push.mjs finds it (or `--into=<id>`), checks theme_info = target version, and pushes the customized code into it. The result stays updatable. Pushing into the old theme instead keeps the old recorded version, so the button keeps offering the same version.

## Setting type changes break the push (2026-10-22, tasharose)

- Shopify validates setting **values** against the new schema on push: richtext must have only <p>/<ul>/<ol>/<h1-6> at top level, select/radio must be an option, range within min..max. A renamed id is silently ignored, but a type change fails the whole file. `validate.mjs` reports these as `INVALID_SETTING_VALUE` (error). Find type changes for a hop by comparing schema setting types per section between the two tags.

## Preset templates and src/listings (2026-10-22, tasharose 8.1.0)

- 8.x shipped ~120 preset templates (`*.breath*`, `*.breeze*`, `*.puff*`, `*.swirl*`, `*.whiff*`, `*.jewelry*`) that 10.x deleted or moved to `src/listings/<preset>/templates/`. Stores from 8.x get >100 UD conflicts on them. They are merchant data: keep every store template at its original path with the live content (`git show store/<store>:<path>`), including vendor-deleted ones the store never edited, or products/pages assigned to them fall back to the default template.
- Git rename detection maps `templates/collection.puff-*.json` etc. onto `src/listings/...`, merging store data into vendor presets and deleting the store path. Fix: `git checkout <to> -- src/listings` and restore the store paths. Restoring overwrites data rules already applied by update.mjs: re-run `migrate-data.mjs`.
- Restore **only the JSON** templates (`git ls-tree -r --name-only store/<store> -- src/templates | grep '.json
- **Judge.me CSS**: up to 9.x it was in the theme.css build unconditionally; 10.x outputs it from `snippets/app-review-css.liquid` only when `settings.product_reviews_app == 'judge'` (default `other`). A store with Judge.me app blocks and the default setting loses the styling: copy the `.jdgm-*` rules to `bss-custom.css`.

## 9.1.0 → 10.3.0 structural changes that move customizations

- `card-product` split: grid/list layout → `snippets/card-product-list-layout.liquid` (used by main-collection-product-grid, main-search), complementary → `snippets/card-product-complementary.liquid`. Card customizations must be applied in all three.
- `layout/theme.liquid`: body `x-data`/`x-init` removed (x-init only in design mode on index); `setWidthScrollbar` moved to `x-intersect.once`; `menu_font_400` style moved to `snippets/font-face.liquid`.
- `assets/theme.js`: `xHeaderMenu` sticky logic moved to `assets/header.js`; `showLogoTransparent` gone.
- Cart drawer: inline discount accordion replaced by `x-cart-interact-group` buttons + slide-up panels (`$store.xCartHelper.openField`).
- `sections/main-cart-items.liquid` uses `lg:w-2/3` / `lg:w-1/3` natively. `labels-and-badges.js` label offsets are `-3`.
- Native B2B price visibility (`snippets/b2b-price-hidden|visibility|customer-approved`, `settings.b2b_enable_price_visibility`); no wholesale signup flow.
- de.json: `sections.cart.total_savings` → `total_savings_html`; "Speisekarte" fixed to "Menü".

## Setting / section renames
<!-- Also encode confirmed data renames in migrations/<from>_to_<to>.json -->
| Version | Kind | Old | New | Notes |
|---|---|---|---|---|
| 8.2.0 | newsletter email_form block → section | `form_width` (block) | `form_width` (section, default large) | Moved up; migrate-data cannot move block→section, rule drops the block value. Harmless when "large". Rules in migrations/8.1.0_to_8.2.0.json |
| 8.5.0 | products-bundle section setting | `subheading` (text) | `description` (textarea) | Same default/label. `95a643f7a`. migrations/8.4.0_to_8.5.0.json |
| 8.5.0 | products-bundle section setting type | `bundler_text` text | `bundler_text` richtext | `bc2e5de34`. Plain values make `shopify theme push` fail ("All top level nodes must be <p>…"); rule `transform: richtext` wraps in <p>. Only risky type change 8.1.0→10.4.1 (others are text→textarea, accepted). |
| 10.4.0 | section setting (14 carousel sections) | `enable_arrow_mobile` (checkbox) | `pagination_mobile` (adapt/none/line/dots/arrows) | true→arrows, false→line (old mobile progress bar); item-group block false→none. SCRUM-270 `03893c15d`. Rules in migrations/10.3.0_to_10.4.1.json |
| 10.4.0 | testimonials | `show_pagination` | `pagination_desktop` + `pagination_mobile` | true→dots, false→none |
| 10.4.0 | video-looping | `show_pagination` | `pagination_desktop` + `pagination_mobile` | true→dots, false→none (same commit `03893c15d`) |

## Known vendor data leftovers (not store problems)

- Preset section groups (`sections/aside-group-*.json`) carry settings that no longer exist in the schema (`ORPHAN_BLOCK_SETTING`, for example `view_detail.show_button_style`). They are pre-existing, and validate hides them through the baseline.
- `settings.heading_dark` (video-looping, video-shopping) and `settings.color_background` (gift_card) are referenced but not defined in settings_schema.

## Version history
<!-- One heading per hop, newest first. Link version-notes/<from>_to_<to>.md -->
- 9.1.0 → 10.4.1: A=236, M=334, D=76, R=7. b3ksv1-mf theme #204158664968 updated 2026-10-26 (44 conflicts, 17 Shopify rewrite/whitespace noise).
  - **Shop the look card padding.** 10.4.x removed the padding utilities from the `card-product-shop-the-look` root and sets padding in that snippet's `{% style %}` (`.x-container-shop-the-look .card-product:not(.recommendations)`, desktop `0 0 20px 0`). Store padding classes on the card get overridden; add a `bss-*` class and a more specific rule in the same style block.
  - **Cart drawer discount.** 9.x inline accordion became a button in `.x-cart-interact-group` + slide-up panel (`$store.xCartHelper.openField == 'discount_field'`). The `xCouponCode` component (`assets/coupon-code.js`) works in any container, so an always-visible inline field can reuse it; `applyCouponCode` clears only `#x-cart-discount-field`, so give a copy another id.
  - **Body x-init.** Store logic that lived in the 9.x `<body x-init>` (removed in 10.x) goes in a `<div hidden x-init="…">` right after `<body>`.
  - **theme.js.** `reCalculateHeaderHeight` / `handleChangeThemeMode` no longer exist; store fixes to them are obsolete.
  - **Slider progress bars.** 10.4 renders one progress div per slider section, shown by `desktop_pagination_style` / `mobile_pagination_style == 'line'`; store classes on the old mobile/desktop progress divs go on that div.
  - **check-carryover false DROPPED.** When the vendor ships the store change on different lines (main-cart-items `lg:w-1/3` on a new wrapper) or deletes the patched code (header `@mouseleave`), list the file with a reason in `carryover-accept.json`.
  - **Shopify CLI crash on Windows.** The first `push.mjs` run exited 3221225477 (0xC0000005) after "Theme upload complete", leaving `push.json` `ok:false` with no file errors. Re-running push.mjs to the same theme returned "accepted every file".
- 8.4.0 → 10.4.1: A=303, M=289, R=9, D=122. four-season-products theme #168165998757 updated 2026-10-26 (116 conflicts: 98 preset templates, 19 Shopify rewrite noise across conflicts and clean merges, 4 real). First push accepted.
  - **Quick view view_detail.** `68d6a9e3c` [ShopifyTheme-1403] removed every view_detail block setting (button style, colors, `show_add_to_cart`). It is now always a text link. Store values show as `ORPHAN_BLOCK_SETTING` in `aside-group.json`. Harmless as long as quick view has its own buy_buttons block. Mention the look change in the report.
  - **Judge.me false positive.** `CSS_CLASS_PURGED jdgm-widget` only counts asset stylesheets. With `product_reviews_app = judge`, `app-review-css.liquid` styles it. Check the setting before copying CSS.
- 8.1.0 → 10.4.1: A=317, M=277, R=9, D=122. tasharose theme #180760871105 updated 2026-10-22 (137 conflicts: 122 preset templates, 15 Shopify rewrite noise, 2 real card customizations). See "Preset templates and src/listings".
- 9.5.0 → 10.4.1: A=153, M=409, R=8, D=64. bab461-ff theme #191021678870 updated 2026-10-19 (30 conflicts, 14 Shopify auto-rewrite noise).
  - **Scripts.** 10.4.1 loads `video.js` once from `layout/theme.liquid` and dropped the per-section `video.js` / `preview-color-swatches.js` tags. Store removals of those tags are absorbed.
  - **Card splits.** Collection/search cards are in `card-product-list-layout.liquid` and complementary cards in `card-product-complementary.liquid`, so card customizations must be applied there too. 10.4.1 cards always wrap the image in `x-splide splide visible` and add mobile swipe and dots when `count_media > 1`.
  - **Footer.** Its 2 layouts were merged into 1 (contact text blocks appear 3 times instead of 6).
  - **Slideshow.** Hero preload `image_tag`s are in a single place.
  - **Judge.me CSS** (`.jdgm-*`) was removed from the vendor CSS build. Stores using Judge.me need the 9.x rules in `bss-custom.css`.
  - **mobile-navigation.** `menu_font_size` "medium" (the default) changes menu sizes. Stores running pre-9.5 mobile-navigation code never saw it.
  - **Customer-event JSON.** Never put HTML filters (`link_to_vendor`) in it: unescaped quotes break the JSON.
  - **ar.json.** Shopify's language editor adds top-level `shopify` / `customer_accounts` blocks. Carry them by appending the text to the vendor file.
- 9.6.0 → 10.4.1: A=150, M=412, R=8, D=64. tecbears-3d-store theme #188072263850 updated 2026-10-19 (3 conflicts). 10.4.1 `product-tabs` ships `x-splide splide visible` on `.x-block-tab-titles` natively. `header-block-item` mega menu: 9.6.0 per-link `count` loop became `product_links_count = link.links | where: 'type', 'product_link' | size`; horizontal titles and panels merged into one captured loop. Store `settings_schema.json` may contain trailing commas (Shopify accepts them); scripts must parse with `parseJsonc`.
- 9.4.0 → 10.4.1: A=161, M=401, R=9, D=61. 3z2qve-zq theme #189110976574 updated 2026-10-19 (18 conflicts, all but one Shopify auto-rewrite noise). 10.4.x adds `pagination_desktop` (default dots) to sliders that showed a progress line on desktop in 9.x: visual change on desktop, no data to migrate.
- 9.1.0 → 10.3.0: A=199, M=296, D=71, R=12. kizchann theme #193238761836 updated 2026-10-16 (37 conflicts, 20 were Shopify auto-rewrite noise).
- 10.2.0 → 10.3.0: 302 files changed (M 249, A 26, D 23, R 4). Smoke-tested 2026-10-16 with a simulated store.
`). `templates/gift_card.liquid` is code: a blanket `git checkout store/<store> -- src/templates` reverts it to the old vendor version (carry-over reports it UNEXPECTED). Seen on four-season-products 2026-10-26.
- **Judge.me CSS**: up to 9.x it was in the theme.css build unconditionally; 10.x outputs it from `snippets/app-review-css.liquid` only when `settings.product_reviews_app == 'judge'` (default `other`). A store with Judge.me app blocks and the default setting loses the styling: copy the `.jdgm-*` rules to `bss-custom.css`.

## 9.1.0 → 10.3.0 structural changes that move customizations

- `card-product` split: grid/list layout → `snippets/card-product-list-layout.liquid` (used by main-collection-product-grid, main-search), complementary → `snippets/card-product-complementary.liquid`. Card customizations must be applied in all three.
- `layout/theme.liquid`: body `x-data`/`x-init` removed (x-init only in design mode on index); `setWidthScrollbar` moved to `x-intersect.once`; `menu_font_400` style moved to `snippets/font-face.liquid`.
- `assets/theme.js`: `xHeaderMenu` sticky logic moved to `assets/header.js`; `showLogoTransparent` gone.
- Cart drawer: inline discount accordion replaced by `x-cart-interact-group` buttons + slide-up panels (`$store.xCartHelper.openField`).
- `sections/main-cart-items.liquid` uses `lg:w-2/3` / `lg:w-1/3` natively. `labels-and-badges.js` label offsets are `-3`.
- Native B2B price visibility (`snippets/b2b-price-hidden|visibility|customer-approved`, `settings.b2b_enable_price_visibility`); no wholesale signup flow.
- de.json: `sections.cart.total_savings` → `total_savings_html`; "Speisekarte" fixed to "Menü".

## Setting / section renames
<!-- Also encode confirmed data renames in migrations/<from>_to_<to>.json -->
| Version | Kind | Old | New | Notes |
|---|---|---|---|---|
| 8.2.0 | newsletter email_form block → section | `form_width` (block) | `form_width` (section, default large) | Moved up; migrate-data cannot move block→section, rule drops the block value. Harmless when "large". Rules in migrations/8.1.0_to_8.2.0.json |
| 8.5.0 | products-bundle section setting | `subheading` (text) | `description` (textarea) | Same default/label. `95a643f7a`. migrations/8.4.0_to_8.5.0.json |
| 8.5.0 | products-bundle section setting type | `bundler_text` text | `bundler_text` richtext | `bc2e5de34`. Plain values make `shopify theme push` fail ("All top level nodes must be <p>…"); rule `transform: richtext` wraps in <p>. Only risky type change 8.1.0→10.4.1 (others are text→textarea, accepted). |
| 10.4.0 | section setting (14 carousel sections) | `enable_arrow_mobile` (checkbox) | `pagination_mobile` (adapt/none/line/dots/arrows) | true→arrows, false→line (old mobile progress bar); item-group block false→none. SCRUM-270 `03893c15d`. Rules in migrations/10.3.0_to_10.4.1.json |
| 10.4.0 | testimonials | `show_pagination` | `pagination_desktop` + `pagination_mobile` | true→dots, false→none |
| 10.4.0 | video-looping | `show_pagination` | `pagination_desktop` + `pagination_mobile` | true→dots, false→none (same commit `03893c15d`) |

## Known vendor data leftovers (not store problems)

- Preset section groups (`sections/aside-group-*.json`) carry settings that no longer exist in the schema (`ORPHAN_BLOCK_SETTING`, for example `view_detail.show_button_style`). They are pre-existing, and validate hides them through the baseline.
- `settings.heading_dark` (video-looping, video-shopping) and `settings.color_background` (gift_card) are referenced but not defined in settings_schema.

## Version history
<!-- One heading per hop, newest first. Link version-notes/<from>_to_<to>.md -->
- 9.1.0 → 10.4.1: A=236, M=334, D=76, R=7. b3ksv1-mf theme #204158664968 updated 2026-10-26 (44 conflicts, 17 Shopify rewrite/whitespace noise).
  - **Shop the look card padding.** 10.4.x removed the padding utilities from the `card-product-shop-the-look` root and sets padding in that snippet's `{% style %}` (`.x-container-shop-the-look .card-product:not(.recommendations)`, desktop `0 0 20px 0`). Store padding classes on the card get overridden; add a `bss-*` class and a more specific rule in the same style block.
  - **Cart drawer discount.** 9.x inline accordion became a button in `.x-cart-interact-group` + slide-up panel (`$store.xCartHelper.openField == 'discount_field'`). The `xCouponCode` component (`assets/coupon-code.js`) works in any container, so an always-visible inline field can reuse it; `applyCouponCode` clears only `#x-cart-discount-field`, so give a copy another id.
  - **Body x-init.** Store logic that lived in the 9.x `<body x-init>` (removed in 10.x) goes in a `<div hidden x-init="…">` right after `<body>`.
  - **theme.js.** `reCalculateHeaderHeight` / `handleChangeThemeMode` no longer exist; store fixes to them are obsolete.
  - **Slider progress bars.** 10.4 renders one progress div per slider section, shown by `desktop_pagination_style` / `mobile_pagination_style == 'line'`; store classes on the old mobile/desktop progress divs go on that div.
  - **check-carryover false DROPPED.** When the vendor ships the store change on different lines (main-cart-items `lg:w-1/3` on a new wrapper) or deletes the patched code (header `@mouseleave`), list the file with a reason in `carryover-accept.json`.
  - **Shopify CLI crash on Windows.** The first `push.mjs` run exited 3221225477 (0xC0000005) after "Theme upload complete", leaving `push.json` `ok:false` with no file errors. Re-running push.mjs to the same theme returned "accepted every file".
- 8.1.0 → 10.4.1: A=317, M=277, R=9, D=122. tasharose theme #180760871105 updated 2026-10-22 (137 conflicts: 122 preset templates, 15 Shopify rewrite noise, 2 real card customizations). See "Preset templates and src/listings".
- 9.5.0 → 10.4.1: A=153, M=409, R=8, D=64. bab461-ff theme #191021678870 updated 2026-10-19 (30 conflicts, 14 Shopify auto-rewrite noise).
  - **Scripts.** 10.4.1 loads `video.js` once from `layout/theme.liquid` and dropped the per-section `video.js` / `preview-color-swatches.js` tags. Store removals of those tags are absorbed.
  - **Card splits.** Collection/search cards are in `card-product-list-layout.liquid` and complementary cards in `card-product-complementary.liquid`, so card customizations must be applied there too. 10.4.1 cards always wrap the image in `x-splide splide visible` and add mobile swipe and dots when `count_media > 1`.
  - **Footer.** Its 2 layouts were merged into 1 (contact text blocks appear 3 times instead of 6).
  - **Slideshow.** Hero preload `image_tag`s are in a single place.
  - **Judge.me CSS** (`.jdgm-*`) was removed from the vendor CSS build. Stores using Judge.me need the 9.x rules in `bss-custom.css`.
  - **mobile-navigation.** `menu_font_size` "medium" (the default) changes menu sizes. Stores running pre-9.5 mobile-navigation code never saw it.
  - **Customer-event JSON.** Never put HTML filters (`link_to_vendor`) in it: unescaped quotes break the JSON.
  - **ar.json.** Shopify's language editor adds top-level `shopify` / `customer_accounts` blocks. Carry them by appending the text to the vendor file.
- 9.6.0 → 10.4.1: A=150, M=412, R=8, D=64. tecbears-3d-store theme #188072263850 updated 2026-10-19 (3 conflicts). 10.4.1 `product-tabs` ships `x-splide splide visible` on `.x-block-tab-titles` natively. `header-block-item` mega menu: 9.6.0 per-link `count` loop became `product_links_count = link.links | where: 'type', 'product_link' | size`; horizontal titles and panels merged into one captured loop. Store `settings_schema.json` may contain trailing commas (Shopify accepts them); scripts must parse with `parseJsonc`.
- 9.4.0 → 10.4.1: A=161, M=401, R=9, D=61. 3z2qve-zq theme #189110976574 updated 2026-10-19 (18 conflicts, all but one Shopify auto-rewrite noise). 10.4.x adds `pagination_desktop` (default dots) to sliders that showed a progress line on desktop in 9.x: visual change on desktop, no data to migrate.
- 9.1.0 → 10.3.0: A=199, M=296, D=71, R=12. kizchann theme #193238761836 updated 2026-10-16 (37 conflicts, 20 were Shopify auto-rewrite noise).
- 10.2.0 → 10.3.0: 302 files changed (M 249, A 26, D 23, R 4). Smoke-tested 2026-10-16 with a simulated store.
