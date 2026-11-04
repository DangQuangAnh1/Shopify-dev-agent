# Maximize: knowledge base

Vendor repo: `https://x-gitlab.bsscommerce.com/shopify-development-x-team/shopify-maximize-theme.git` (theme in `src/`). **No release tags** (only `v1.0.1`, `v1.0.2`): each release is a `release/x.y.z` branch merged into `main`. `config/themes.json` `tagReleasesFrom: vendor/main` makes `ensureWorkspace` tag `x.y.z` locally on the last first-parent `main` commit whose `theme_info` is `x.y.z` (2.1.0 = `e80d04194`, 2.2.0 = `b30f8d6bc`).

Shared by every store update on Maximize. Keep entries short and dated. Written by the theme team and the update agent
(skills theme-vendor-notes and theme-update). Fill unknown sections on the first update; never invent facts.

## Architecture (current major version)
<!-- Where the key parts live; what customizations usually hook into. -->
- Product page: sections/… , snippets/…
- Collection / filters:
- Cart / cart drawer (events, custom elements):
- Header / menu / search:
- Global JS (custom elements, events, public API):
- CSS conventions (variables, class naming):
- Files that are build outputs / minified (never line-merge): Tailwind outputs in `config/themes.json` buildOutputs: `theme.css.liquid` + per-breakpoint `theme-sm/max-lg/md/lg/xl.css.liquid` (split in 2.2.0, loaded with media queries from `layout/theme.liquid`), `search-page.css.liquid`, `rtl.css.liquid`, `gift-card.css.liquid`, `section-promotion-grid.css`, `segmented-banner.css`, `bulk-order.css`. Store CSS goes in `assets/bss-custom.css`.

## Setting / section renames
<!-- Also encode confirmed data renames in migrations/<from>_to_<to>.json -->
| Version | Kind | Old | New | Notes |
|---|---|---|---|---|

## Conflict hotspots
<!-- Files that conflict on most stores and the resolution that works. -->
- **Live 2.1.0 builds predate the last 2.1.0 commit** `6fc84e608` "MAX-7: Fix rtl" (2026-09-11): stores on 2.1.0 show a fake customization in `snippets/custom-tooltip.liquid` (no `disable_auto_ltr`) and `snippets/quantity-rule-tooltip.liquid` (no `disable_auto_ltr: true`). Not a store change: take the vendor file and list both in `carryover-accept.json` (fabindia-uk, 2026-10-26).
- **Schemas with trailing commas**: vendor 2.2.0 ships 7 sections whose `{% schema %}` has trailing commas (hero-slideshow-horizontal, media-with-text, product-labels-and-badges, product-showcase, promotional-collections, section-collections-list, section-items-list). Shopify accepts them; validate parses schemas leniently since 2026-10-26.
- **Tailwind purge 2.1.0 → 2.2.0**: `.text-2xl`, `.text-lg`, `.text-xs` are gone from the build. Store markup using them needs the rules in `bss-custom.css` (validate reports `CSS_CLASS_PURGED`).

## Version history
<!-- One heading per hop, newest first. Link version-notes/<from>_to_<to>.md -->
### 2.1.0 → 2.2.0 (released 2026-10-21)
- 441 files modified, 25 added, 2 deleted: typography rework (MAX-134), `visible_if` in schemas (MAX-136), performance CSS split per breakpoint (MAX-21), quantity-rule tooltip colors (MAX-15), mobile dock, image comparison and quote-request-link blocks added.
- No setting renames needed for fabindia-uk (validate: 0 orphan settings after lenient schema parsing).
