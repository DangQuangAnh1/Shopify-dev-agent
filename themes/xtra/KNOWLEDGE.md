# Xtra: knowledge base

Third-party theme (not built by BSS). Keep entries short and dated; cite the source. No client data.

## Basics (2026-11-27)
- Vendor: **Someone You Know** (NL). Theme Store, one-time **$150 USD**. Presets: Xtra, Seed, Calm, Vault
  (wholesale), Rover.
- Latest version read: **8.3.0** (Theme Store release notes; demo store `schema_version` 8.3.0).
- **No code on our side**: no vendor repo, no `workspaces/xtra`, not in `config/themes.json` (theme-update scripts
  don't support it). To read code: a person adds the theme to a dev store (Theme Store → "Try theme", free while
  unpublished) — the agent never adds themes — then pull it read-only:
  `bash scripts/theme-pull.sh <dev store> <theme id> jobs/<JOB>` and read `jobs/<JOB>/work/config/settings_schema.json`
  + `sections/*.liquid` schemas. A verdict checked in that code → `verified_in: code <version> <file>`, confidence
  High; until then every Xtra verdict is Medium at most.
- Feature map for presale / ET: `.claude/skills/estimate/themes/xtra/FEATURES.md` (every row marked docs / listing /
  demo; none verified in code → a verdict resting on it has confidence Medium at most).

## Sources
- Listing + feature list: https://themes.shopify.com/themes/xtra/presets/xtra
- Release notes (all versions): https://themes.shopify.com/themes/xtra/presets/xtra/modal_version_details
- Vendor docs (Intercom): https://intercom.help/someoneyouknow/en/collections/3431583-theme-xtra-for-shopify
  — many articles predate the v5.0 header rewrite and the v8.0 Overlay group; check the release notes when they
  disagree.
- Demo stores (one per preset): xtra-warehouse, xtra-diy, xtra-minimal, xtra-wholesale, xtra-rover `.myshopify.com`
  (product / collection pages rate-limit automated reads — HTTP 429).

## Changes that matter when estimating
- **v8.0**: cart drawer, shop-the-look drawer, newsletter popup, age verification popup and cookie bar moved from
  theme settings into a separate **Overlay group** (release notes 8.0.0).
- **v8.1**: the theme's **cookie banner section was removed** — use Shopify's own banner (Settings › Customer privacy)
  (release notes 8.1.0, checked 2026-11-27).
- 7.0.0 was rolled back by 7.1.0; 8.0.0 re-shipped most of 7.0.0 except the theme-blocks product card rewrite.
- Sibling products shown as one listing only through Shopify **Combined Listings (Plus)**; other plans → custom
  (metafield links).
- Age verification popup exists (Overlay group); docs show yes / no buttons only, a date-of-birth field is not
  confirmed (ask the vendor). Either way it is display only, not an ID check.

## Checked in the theme editor (trial copy, 2026-11-27)
A Theme Store **trial** can't be pulled: `shopify theme list` doesn't show it and `theme pull --theme <id>` says no
theme matches; help: "You can't edit the theme code … when the theme is on trial"
(https://help.shopify.com/en/manual/online-store/themes/adding-themes). Read the editor instead (view only, never Save)
— the editor is a cross-origin iframe, so read it from screenshots, not page text. Verdicts from it = `verified_in: editor`.
- **Add section** (template): Flexible grid banners, Image gallery, Promo gallery, Slideshow · Collection list ·
  Image banner + products, Image comparison, Image hotspot banner, Image specs banner, Image with banners, Shop the look ·
  Contact form, Newsletter · Background, Custom HTML, Custom Liquid, Custom section, Divider, Spacing · Featured
  collection, Featured product, Featured products, Recently viewed products · Blog posts, Brand logo slider, Collapsible
  content, Countdown, Counters, Events calendar, Image with text, Information bar, Kinetic text banner, Multicolumn,
  Rich text, Testimonials, Video banner. No map, bundle builder, cookie bar or toast section.
- **Overlay group**: Cart drawer, Shop the look drawer, Newsletter popup, Age verification popup (heading, text,
  Yes / No buttons, "declined" text — no date-of-birth field). No cookie banner (removed v8.1).
- **Header blocks**: Menu button (1), Top bar information (**max 3**), Menu subs with promo banner, Menu promo
  collections, Custom Liquid.
- **Product section blocks**: Content, Disclosures, Custom HTML, Custom Liquid, Information, Inventory & delivery time,
  Product codes, Quantity rules, Shipping timer, Short product description, Spacing, Stock urgency, Trustbadge, Upsell,
  Volume pricing, Complementary products; Apps tab accepts app blocks. Section settings: thumbnails vertical /
  horizontal, description, Pros & cons, **Product specifications = one richtext** (one dynamic source).
- **Collection section**: products per page, pagination "Show more" button, total count, grid/list toggle, filters /
  menu / collections sidebar, sticky filters, "show more" after N filter values, visual filters, quick shop drawer.
- **Theme settings › Product cards**: Sale label (percentage / amount), "Last stock!" threshold, New label, price range,
  **one** custom label metafield (`custom.label`), stock, ratings from the review app, vendor, short description metafield.
- **Theme settings › Shipping and delivery**: free-shipping threshold (one amount, warning for multi-currency),
  delivery-time metafields in / out of stock + info popup, shipping timer = one cut-off time + start time + weekday toggles.
