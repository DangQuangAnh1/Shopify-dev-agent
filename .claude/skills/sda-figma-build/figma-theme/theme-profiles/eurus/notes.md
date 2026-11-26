# Theme profile — Eurus (BSS Commerce)

**Only read this file when the theme being configured self-identifies as Eurus**:
`config/settings_schema.json`'s first entry is `{ "theme_name": "Eurus", ... }`. These notes are not
split by version. Every run uses the latest pulled Eurus. If an older copy ever shows up with a
different `theme_version`, treat this file as a strong hint to spot-check, not a guarantee.

**What this file changes.** Eurus is the reference layout for `docs/playbooks/setup.md`: its Figma
files use the 'General Config' / 'Template' structure that setup.md step 1 describes, so nothing in
setup.md is *replaced* here. This file adds what setup.md can't know about Eurus:

1. how a Eurus Figma file differs from a component-driven one, and what that costs (§1)
2. the verified font-size formulas and which fields code auto-applies vs. you solve by hand (§2b)
3. how to pick the real section without component/variant names (§3, with `section-hints.json`)
4. per-section color/background gates, since there are no color schemes (§4)
5. validated section templates to start from (§5), section-by-section schema facts (§6), and the
   auto-apply misfires to check after every write (§7)

Every rule here was **confirmed** against real Liquid source and/or a live render; the FC build or
store it came from is noted where useful. Anything not yet confirmed is in §8 and nowhere else.

**Maintaining this file** (same rule for every theme profile, see setup.md step 0):
- A new finding goes **into the existing topic section** (§1–§7), next to related rules. Never add a
  "Confirmed in FC-xxx" section at the end.
- A rule that turns out wrong is **replaced in place**. Don't add "the note above was wrong"; put
  the story of the mistake in `CHANGELOG.md` if it's worth keeping.
- Anything code can use (a formula, a name alias, a near-twin hint, a reusable section JSON) goes in
  a data file (`font-scale.json`, `section-hints.json`, `section-templates/`), not prose.
- Unconfirmed ideas go in §8 until they're confirmed.

## 1. Figma file shape

- **Structure:** setup.md step 1's default layout ('General Config' with Colors / Typography /
  Product card, 'Template' with one frame per page, shared Header/Footer, overlays).
- **No component/variant section identity.** Page sections are plain frames named by the designer.
  Identify each one from its content and render (§3), never from the layer name alone.
- **No variable modes.** Colors are hex fills painted on each layer; map them to this theme's
  global tokens and per-section color fields (§2a, §4).
- **Viewport:** most files are mobile-only; some are desktop-only with no mobile frame anywhere.
  A px measured on a mobile frame is a *mobile-rendered* px, so solve formulas with the mobile ratio
  (§2b). With no mobile frame, leave mobile-only fields at their schema default (e.g.
  `columns_mobile: "1"`) and say so in the report.
- **Mixed text styling:** a TEXT node with a differently styled run (e.g. one italic gold word)
  reports only the first run in its top-level `font`/`color`. Check `mixedStyleRuns` on any heading
  that visibly mixes styles. On Eurus that run maps to the highlight mechanism:
  `[words]` + `highlight_type: "font_highlight"` (`snippets/heading-highlight.liquid`), with
  `heading_highlight_font` / `colors_heading_highlight` as the globals. Never `<em>`.
- **"Image Ratio" layer names:** this design kit names almost every photo layer "Image Ratio", so the
  sanitized-filename rule maps many photos to one `Image_Ratio.png`. Use `Image_Ratio_N.png` and list
  each N with its content in the report. This applies ONLY to layers literally named "Image Ratio";
  any other layer name ("Slider", "Img 8_FC243") is sanitized as-is (`Slider.png`, `Img_8_FC243.png`).
  Designers may rename layers to unique names (e.g. `Img N_FC243`) after the build — re-fetch the
  nodes and re-sanitize. When one photo appears on two layers, both point at the same file.
- **Designer placeholder copy** (e.g. "Struktur — Inhalte werden von VALENCONA ergänzt", "Name &
  Beschreibung folgen") is a note from the designer, not display text. Don't write it into any
  field; keep only the real structural labels (e.g. "Wirkstoff 1") and flag prominently that the
  design marks this content as unfinished.
- **Icons:**
  - The built-in icon library (`snippets/icon-alls-old.liquid`) mixes `fill="currentColor"` (33)
    and `stroke="currentColor"` + `fill="none"` (28) icons. The exporter's forced
    `style="fill: none;"` is right for some icons and makes others invisible, so render every
    exported icon once (Theme Editor or `figma/render-images.js`) before calling the section done.
  - Some instances of a component fail export ("Figma returned no render URL for this node") while
    sibling instances of the same component export fine. Reuse the SVG already exported from a
    confirmed-identical instance; don't fall back to a preset.

## 2. General config

### 2a. Colors

Read the 'Colors' frame as setup.md step 2 says. Eurus-specific:

- `header` has **no background color field**. A Figma header fill is the global
  `colors_header_background`. `footer` has no color fields at all; it also follows the globals.
- 10.4.1 adds three optional schemes (`scheme2`–`scheme4`, "Soft"/"Bold"/"Accent", in
  `settings_schema.json`) and a `section_scheme` / `block_scheme` select on most sections (default
  `store` / `section`). Figma files don't use them: keep the defaults and keep setting the explicit
  per-section color fields, which override the scheme. Some only render when a companion gate
  field is set (§4).

### 2b. Typography and the font-size scale

Eurus scales text by percentage multiplication, not a small/medium/large select. Formulas live in
`theme-profiles/eurus/font-scale.json`, which code reads; keep it in sync if a formula is
re-verified. Verified against live render at two base values (100% and 110%), desktop and mobile,
root 16px, no clamp:

| Category | Desktop px | Mobile | Applies to |
|---|---|---|---|
| `heading` | `heading_size% × heading_base_size% × 0.0036` | × 0.6 | a section's own single main heading |
| `text` | `text_size% × text_base_size% × 0.0014` | × 0.9 | body/paragraph fields (section or block) |
| `titleBlock` | `heading_size% × heading_base_size% × 0.0018` | × 0.8 | the title on a block that repeats once per card: `multicolumn`.`column`, `text-column-with-image`.`column`, `image-with-text`.`columns`, `product-highlight`.`columns` |

- `heading_base_size` / `text_base_size` are per-store settings in `settings_data.json` `current`
  (seen: 100% and 110%). Read the real value before solving; never assume 100%.
- **Auto-applied:** `shopify/apply-section.js` detects Eurus, loads `font-scale.json`, reads the live
  base sizes, takes the largest TEXT px in the `figmaDataFile`, and writes `heading_size` /
  `text_size` (look for `"Auto-applied from Figma: ...heading_size ="`). Let it run first and only
  override with a confirmed reason (§7 lists the known misfires).
- **Heading vs. card title:** both commonly use the field id `heading_size`. Ask whether it's a
  section's single main heading (`heading`) or a title on a repeated card (`titleBlock`). For a new
  repeated-card section not yet in `titleBlock.confirmedSections`, check `titleBlock` first by
  grepping its Liquid.
- **Per-block mobile-ratio overrides** (`font-scale.json` `sectionOverrides`, auto-applied):

  | Section | Block types | Rule |
  |---|---|---|
  | `slideshow` | `slide`, `slide_text`, `three_fold` | heading mobile × 0.5 |
  | `slideshow-vertical` | `image_overlay`, `slide_text` | heading mobile × 0.5 |
  | `collection-list-banner` | `slide` | heading mobile × 0.5 |
  | `promotion-banner` | `image_banner` | heading mobile × 0.5 |
  | `side-bar` | `product`, `promotion-banner` | heading mobile × 0.7 (`snippets/promotion-image.liquid`) |
  | `featured-collection` | `collection` | heading mobile × 0.7 (same snippet) |
  | `event-calendar` | `event` | desktop `× 0.00252`, mobile × 0.7 (the section's own `heading_size` stays generic) |

  Overrides are keyed by section **and** block type, so a section-level and a block-level field with
  the same id resolve independently. If a section's live size looks off after the generic formula,
  grep its Liquid for `<field> | times:` (desktop constant and mobile scaling) before assuming
  either the pipeline or the formula is right.

- **Fields to solve by hand.** Auto-apply only matches range fields named `heading_size`,
  `heading_base_size` or `text_size` and skips everything else. Solve with `% = target_px / (base% ×
  desktop constant × mobile ratio)` for a mobile frame, then compare the two nearest steps:

  | Section / block | Field | Formula |
  |---|---|---|
  | `main-collection-banner` | `size_title` | standard `heading` (`× 0.0036`, × 0.6) |
  | `slideshow` slide | `subheading_size` | `text_base_size% × 0.0016`, mobile × 0.9, range 100–200 |
  | `featured-blog` | `title_size` (post title) | `title_size × text_base_size × 0.0014`, mobile × 0.85 when `columns_mobile == "1"`, else × 0.75 |
  | `main-product` `feature_icon` | `heading_size` | the **text** formula (`text_base_size × 0.0014`, × 0.9) — auto-apply *does* write this field, with the wrong (`heading`) formula; re-solve after every write (§7) |
  | `main-product` `price` | `text_size_price` | heading constant `× 0.0036`, mobile **× 0.9** |
  | General Config › Product card | `title_size_card`, `price_size_card` | fixed, no base size: desktop (≥768px) `% × 0.16`, mobile `% × 0.144` |
  | `main-collection-product-grid` `promotion_block` (`snippets/promotion-block.liquid`) | `title_size` / `text_size` | title `% × heading_base × 0.000225` rem, mobile × 0.7; text `% × text_base × 0.0000875` rem, mobile × 0.9 |
  | `product-recommendations` tab labels | `title_size` | `% × text_base × 0.0000875` rem, mobile × 0.8 |
  | `highlight-text-with-image` | `heading_size` | `% × heading_base × 0.000225` rem, mobile × 0.4 — auto-apply writes the generic `heading` formula instead (§7) |
  | `rich-text` `caption`, `scrolling-banner` `text` | `text_size` | `% × text_base × 0.0000875` rem, mobile × 0.9 (same as the `text` category) — auto-apply solves both from the section heading instead (§7) |
  | `scrolling-banner` `icon` | `height_icon` | px on desktop, × 0.7 on mobile |
  | `media-gallery` `media` | `title_size` | `% × heading_base × 0.000225` rem, mobile × 0.7 |

  Other card sub-elements in `card-product.liquid` / `card-product-list-layout.liquid` use further
  constants (`× 0.00009`, `× 0.009 × 0.007875`); re-grep before solving one of them.
- **Plain `rich_text` text** has no per-block size field: it renders at `14px × text_base_size%`. A
  Figma paragraph at a different size there is a theme limitation, not a missing field; note it.

### 2c. Product cards

- `product_image_ratio` (from `snippets/css-variables.liquid`): `portrait` → h/w **1.5**, `3/4` →
  **1.33** ("Standard"), `landscape` → 0.75, `wide` → 0.5625. Compute the real Figma card image's
  h/w and match the table; don't go by the label.
- Card title/price size: see §2b's hand-solve table.

### 2d. Design

- **Corners:** `edges_type` (`square` / `rounded_corners`, Theme Editor "Adapt to edges") is the
  site-wide switch. Decide it once by eye from the section renders and set it with
  `shopify/update-settings.js`. Leave every section's `adapt_radius` at its default `true`; while it
  is true the per-section `image_corner_radius` (0–40px) is ignored and the global gives 10px or 0.
  Only set `adapt_radius: false` + a radius on a section that visibly breaks the site's look (e.g.
  one square outline button where the rest are pills).
- **Buttons:** `show_button_style` = `primary` (filled, `button-solid`) / `secondary` (outline,
  `button-outline`) / `text-link` (underlined, `button-text-link`). Decide from the render, not from
  fills/strokes in JSON.

## 3. Identifying sections (no component names, so names + content + render)

Run `figma/match-section-names.js` (setup.md step 3): it matches layer names against the real admin
names and attaches this theme's `theme-profiles/eurus/section-hints.json`:
- **`aliases`** — layer names no admin name resembles ("Menu" → `mobile-navigation`, "Customer
  Reviews App" → an app block).
- **`hints`** — near-twins and the visible sign that decides them: `image-with-text` vs `collage`
  (text drawn on a full-bleed photo), `testimonials` vs `testimonials-with-card` ("1 / N" counter),
  `video` vs `promotion-banner` (overlaid text/button), `product-attribute-table` vs `multicolumn`,
  `text-column-with-image` vs `collage` (>4 columns), `menu-drawer` vs `mobile-navigation`,
  `footer` vs a separate `newsletter` (filled button), `flow` and `collage` block fit.

A new confirmed near-twin or alias goes in `section-hints.json`, not here. Still run setup.md §4's
checks on every match. Cases a name can't settle, identified by content:

| Figma shows | Real section | Note |
|---|---|---|
| A generic frame ("Frame 2147225480") with a repeated icon + heading + text row | `multicolumn` | Content shape wins over any name. |
| PDP "Order in bulk" table (Product/Variant/Stock/Qty/Price/Total) | `quick-order-list` (product template only) | Table renders from the product's variants; only `subheading`/`heading`/`text` to set. |
| A reviews summary/list | the installed app's block via `main-product`'s `@app` slot (e.g. Judge.me) | Never imitate it with a theme section or invent reviews; merchant/dev follow-up. |
| Collection banner, recently viewed, blog posts, related products | `main-collection-banner`, `recently-viewed`, `featured-blog`, `product-recommendations` | Data-driven: layout/toggle fields only, no subagent needed (§6). |
| A breadcrumb strip above the PDP | part of `main-product` (§6), not a section | |

- **A matching filename proves nothing:** a layer named "Flow" isn't automatically `flow.liquid`;
  read that file's `blockTypes` first.
- **Block type names are scoped per section.** `rich_text`'s `text` block has no `text_size`;
  `scrolling_banner`'s `text` block does. Re-check the schema per section, even for a type name
  you've seen before.

## 4. Section colors and backgrounds (no schemes)

- **Background gate:** on `multicolumn`, the background color only renders when
  `secondary_background` (`none` / `column` / `section`, default `none`) is not `none`. The write
  path handles it: when it auto-applies a background it also flips a sibling `{none, column,
  section}` select to `section` (section color) or `column` (block color). A differently named gate
  on another section → extend `BACKGROUND_GATE_OPTION_PATTERN` in `src/shopify/audit-section.js`.
- **No fallback to the secondary background:** `product-tabs` and `faq` render transparent as white,
  so a light-grey Figma section (e.g. `#f3f6fa`) needs an explicit `background_color_light`.
- **`flow`:** a blank `background_color` falls back to the secondary background and rounds only the
  image's outer corners; an explicit color rounds all four.
- **Text on photos:** `media-gallery` / `collage` title, text and button colors need explicit values
  (usually `#ffffff`) on a photo or colored card; leave them unset on a plain white card.

## 5. Section templates → start from a validated shape

`theme-profiles/eurus/section-templates/_index.json` lists validated, push-confirmed section JSON by
section type (`media-gallery`, `multicolumn`, `flexible-area` ×2, `product-tabs`, `logo-list`,
`collage`, `header`). It plays the same role as Maximize's `listing-variants/_index.json`.

1. Look up the section type. Pick the entry whose `useWhen` matches the render.
2. Use that file's JSON as the base. Change only what `varies` lists, from this section's real Figma
   data; set every placeholder (`<name>`, `<real exported SVG>`, …). Add or remove repeated blocks
   to match the design's count.
3. A field the template doesn't cover → `shopify/read-section-schema.js` for just that field.
4. Write with `shopify/apply-section.js` and run `validate/template-types.js`, as always. A template
   can go stale after a theme update.
5. Not in the index ≠ not supported. It's a cache, not a catalog; still grep every
   `sections/*.liquid` (setup.md §4).
6. A new, reusable *shape* (not just new content) → add a JSON file and an `_index.json` entry.

## 6. Section facts and schema gotchas

### `header` (`sections/header-group.json`, key `header`)
- `logo_position`: `left-left` (default) / `left-center` / `above-center` / `center-left` /
  `left-right`. `mobile_header_layout`: `center-left` / `center-right` / `left-right`; it builds a
  CSS `grid-template-areas` string (`center-left` → `'drawer heading icons'`, `center-right` →
  `'icons heading drawer'`, else `'heading drawer'`). No separate cart/search icon position field.
- `enable_hamburger_menu` / `enable_drawer_menu` (+ computed `enable_compact_menu`) set desktop nav
  vs. icon layout. Other selects: `select_motion` (`hover`/`click`), `sticky_header_type`
  (`none`/`on-scroll-up`/`always`/`reduce-logo-size`), `highlight_style`
  (`marker`/`circle`/`bling_bling`), `label_position` (`above`/`aside`).
- `search_on_header`: the search **icon** always shows (global `settings.search_enabled`).
  `false` = icon opens the overlay; `true` = icon replaced by an inline search **bar** — on mobile a
  full-width pill row under the logo (`mobile_search_position` default `header`). Set `true` only
  when Figma shows a visible input field. The global `mobile_search_position: "navigation"` hides the
  header search icon on mobile (`hidden md:flex`); set it to `header` when Figma shows the icon there.
- `menu` is the real nav (`link_list`). `menus` ("Highlight menus") and `applied_menus` ("Labeled
  menus") are plain-text lists of menu item titles, one per line — not pickers.
- Sidebar toggle icon: `custom_image_header_sidebar` > `custom_icon_header_sidebar` >
  `another_icon_header_sidebar` / preset `icon_header_sidebar`.
- **Blocks change the nav:** adding any block other than `sidebar_content` makes the desktop nav
  ignore `section.settings.menu` (`snippets/header-megamenu-block.liquid` builds it from blocks). A
  header CTA block therefore means rebuilding the nav as `tree_menu` blocks (a blank-menu `tree_menu`
  renders as a plain link). The live demo ships 7 mega-menu blocks; replace the whole set, never
  merge.
- **Transparent header:** `enable_on_homepage` / `enable_on_collection_page` (both default `true`);
  no product-page option. Only aim for a transparent look when Figma shows the header with no fill
  overlapping a hero on that template.

### `slideshow`
- `show_hero` ("Used as Hero") is forced true when the section is 1st or 2nd on the page
  (`section.index <= 2`), so LCP eager-loading is right there regardless. Still set the checkbox to
  match intent.
- Full-bleed slideshow padding is 0 (see §7 for the bad estimate).

### `image-with-text` ("Media with text")
- See §3 for when it fits. Field ids: the `heading` block's size field is `heading_base_size`
  (standard `heading` formula, auto-applied); the `columns` block uses `heading_size` with the
  `titleBlock` formula (§2b).
- Only one `button` block is allowed, so a design with two side-by-side CTAs can show only one;
  report the second as a dev/merchant follow-up.

### `multicolumn`
- Background gate `secondary_background` (§4). Card backgrounds = `"column"`.
- `icon_size` max 100 and renders at `× 0.7` on mobile, so a mobile icon above ~70px can't be
  matched: set 100 and flag the shortfall.

### `flexible-area`
- Section `content_width` accepts only `"75%"` / `"full_width"`; `"75"` silently becomes
  `full_width`. Block `desktop_width` (on `image` / `text-with-icon`) is a different set of bare
  numbers (`16/20/25/30/50/66/70/75/80/83/100`).
- `item-group` `container_type`: **never `"flex"` for a uniform grid** — it overflows to a single
  column unless `flexible-area.js`'s `adjustFlexWidths` runs (timing-fragile, unreliable in the
  editor preview). Use `"carousel"` with `swiper_on_mobile: false` and `enable_desktop_slider:
  false`, which renders as plain CSS grid. `"flex"` only for genuinely uneven widths — or for a
  single vertical stack of full-width blocks (subheading + heading + text): `carousel`'s
  `columns_desktop` has a minimum of 2, so it would split that stack side by side on desktop.
- Section `heading`/`subheading`/`text` always render above the blocks. When the design puts a
  photo first, leave them blank and build the text from `heading` / `rich-text` blocks.
- `image` block `image_style`: `rounded` is a full circle (`rounded-full`); `square` follows the
  site-wide `edges_type` (10px when rounded). A rounded-corner photo is `square`.

### Carousels and columns
- `columns_desktop` and `columns_mobile` (`"1"`/`"2"`, default `"1"`) are independent; mobile never
  derives from desktop.
- `enable_desktop_slider` and `swiper_on_mobile` are independent in every section checked
  (`collection-list`, `testimonials`, `collection-list-carousel`, `related-collections`,
  `text-column-with-image`, `logo-list`). Each is auto-disabled when the block count doesn't exceed
  that breakpoint's columns.
- `collection-list`: `swiper_on_mobile` defaults to `true`, and turns itself off when blocks ≤
  `columns_mobile` — a 2-visible-card + scroll-bar Figma carousel needs ≥3 collection blocks.
- `testimonials-with-card`: arrows + counter need ≥3 blocks; 2 blocks = static 2-column grid.

### `main-product`
- Section-level `background_color_light` only colors the breadcrumb strip (passed to
  `snippets/breadcrumbs.liquid`), not the product area.
- **`feature_icon` block:** six fixed slots (`icon_N` / `title_N` / `text_N`, N = 1–6), no
  enable toggles. A slot shows if icon **or** title **or** text is non-blank, and `title_N` /
  `text_N` ship non-blank defaults — so hiding a slot means `icon_N: "none"` **and** blank title and
  text in the same write. The whole block also only renders when `applied_collections` is set and
  the product is in one of them: always flag `applied_collections` as merchant follow-up.
- **Breadcrumbs:** the section already renders one (`settings.advanced_show_breadcrumbs` +
  `section.settings.show_breadcrumbs`, on by default). Don't also add a `breadcrumb` block (same
  duplication shape as `product_name` / `show_product_name`).
- `icon_text` block: `custom_image` beats `custom_icon` / preset (raster icons go there).
- `buy_buttons.preorder_message` has a non-blank default that only shows on pre-order products.
- `estimate_delivery` `message` default contains live merge tokens (`earliest_delivery_date`,
  `latest_delivery_date`, `time_to_cut_off`). Leave it; never paste the mockup's literal dates.
- Font sizes: `feature_icon` and `price` fields need hand-solving (§2b). Button styles get
  scrambled by a big `figmaDataFile` (§7).

### `main-collection-banner` / `main-collection-product-grid`
- Banner image, title and description are the collection's own data. Real fields are toggles
  (`show_collection_image`, `show_collection_name`, `show_breadcrumb_below_title`, `title_position`)
  plus `size_title` (§2b).
- It **does** have a `description` block type: layout/style only (`desktop_content_alignment`,
  padding, colors). When Figma shows the description as its own frame under the banner, add this
  block with the real alignment/padding and flag the collection's Description in Admin for the text.
- `promotion_block` (product grid) `content_position` options are `start` / `center` / `end`; other
  values are coerced to `center`.

### Data-driven sections
- `recently-viewed`, `featured-blog`, `product-recommendations` (and the collection banner above)
  pull real store data; only layout/toggles to set, no content to transcribe.
- `product-recommendations`: `show_recently_viewed_tab` + `tabs_desktop_alignment` +
  `tab_button_style` already render a "Related products / Recently viewed" two-tab switcher. Don't
  add a separate `recently-viewed` section for it.
- `featured-collection`: tab labels are the `collection` block's `custom_title` (falling back to the
  collection's own title) and render in the heading font (no font option); a blank collection still
  shows its tab label. The block's `heading` field is the promotion card's heading — clear it. The "View all" label comes from locales, not a setting; a different label
  (e.g. "VIEW MORE") needs a locale edit.

### Smaller sections
- `faq`: an item with a blank `row_content` still renders its question (live-checked FC-250); it
  just expands to nothing, so flag the missing answers. Questions use the heading font (`h3`) only
  with `make_full_page_width` (1400px); otherwise body font at 110% in a 768px column.
- `scrolling-banner` `heading` ("Headline") blocks render in the heading font and ignore the
  section's `color_text_light`; set the block's `text_fill` for their color. `text` blocks render in
  the body font and do follow the section text color.
- `image-comparison`: text beside the image (subheading / heading / richtext) goes in the `heading`
  block, which renders in the side column that halves the image width; the section's own `heading`
  renders above. Text-left/image-right = `image_alignment: "md:flex-row-reverse"`. Label colors are
  `heading_color` (text) / `background_color` (pill), defaulting to the dark button colors.
- `media-gallery`: block `title` defaults to the placeholder "Media heading", so always set it.
  Caption in a separate frame below the photo → `enable_content_overlay: false` (`media_position`
  then orders image/text).
- `product-tabs`: `heading` = tab label, `headingcontent` = the panel heading. With
  `tabs_title_style: "button"` the active pill is filled with `--colors-text` and its label uses
  the section background color.
- **No per-section uppercase:** Eurus only has the global `heading_text_tranform`. A Figma heading
  set in UPPER text case must be typed in capitals in the field.
- **"More collections" on a collection page:** `related-collections` picks collections automatically
  (metafield, else the products' own collections). When the design names a specific collection,
  use `media-gallery` with a `collection` block instead (it has an image override).
- `logo-list`: logo field id is `image_logo`.
- `collection-list`: card titles are a plain `<p>` in the body font (`snippets/card-collection.liquid`);
  a heading-font card title needs custom CSS.
- `product-recommendations`: tab labels come from locales and render in the heading font.
- `collage`: the `product` picker has no free-text fallback; leave blank and flag when unsure.
- `fixed-bundle`: `heading`/`subheading`/`text`, `atc_label`, `discount_amount` + `unit`
  (percentage/fixed), `show_step_number`, `oos_behavior`. `product` blocks: `product`, `quantity`,
  `category_label`, `badge` (default "Top sale" — blank it if Figma shows none). No per-block button
  color; the CTA inherits `colors_button`.
- `buy-your-own-bundle`: `heading`/`text`, `button_atb_label` (default "ADD TO BUNDLE" — override),
  `bundler_heading` (default "Bundle Contents"), three tiers `goal_N` / `goal_N_label` /
  `discount_type_N` / `discount_value_N`. `step` blocks: `step_title`, `icon`, `collection`,
  `product_to_show`, `min_required`. Category icons are usually one reused decorative instance;
  confirm (`decorative: true` + same node) before skipping export.
- `comparison-table`: product column header = `alternative_text` (the `product` picker can stay
  blank); other columns = `external_item_labels`, one per line. In a `criterion` cell, `"Yes"` /
  `"No"` render a built-in check / ✕; the built-in check's color is hardcoded to
  `--colors-button-hover`, so a check in another color (e.g. coral) needs `icon_store_item:
  "another_icon"` + `custom_icon_store_item` (exported SVG) with a blank detail. **Theme bug:** with
  a blank detail, the LAST row's icon is hidden behind the highlight column's `:after` extension
  (the icon-only `<span>` in `sections/comparison-table.liquid` lacks the `z-10` the text branch
  has). No setting avoids it; report it to the theme dev. No subheading field — an eyebrow above
  the heading can't be shown.
- `rich-text` has no SVG icon field; an icon above the text goes in a `media` block (`image`
  picker, `media_size` = % of the content width).
- `footer`: copyright is auto-prefixed "© {year}, {shop}." and `add_copyright_text` only appends,
  so a Figma line starting "Copyright ©" can't be matched exactly.

## 7. Auto-apply misfires on Eurus — check after every write

`shopify/apply-section.js` auto-applies font size, padding, background and button style from the
`figmaDataFile`. On Eurus these are the confirmed misfires. The usual fix is to re-apply the section
**without** `figmaDataFile` and set the affected value by hand.

- **Font size takes the largest text in the file.** With a whole-section file it solves:
  repeated-card titles (`multicolumn` / `text-column-with-image` `column.heading_size`) from the
  section heading (23.8px → 100 instead of 16.8px → 110); `promotion-banner` `image_banner.text_size`
  from the banner heading (→ 180 instead of 90); a `media-gallery` media block's `text_size` from the
  section heading even when the block text is empty; a `multicolumn` section `heading_size` from a
  column title when the section has no heading.
  Also: `main-collection-product-grid` `promotion_block.text_size` from the tile heading (→ 200
  instead of 100); `media-gallery` `collection` block `text_size` from the section heading (→ 170);
  `highlight-text-with-image` `heading_size` with the generic heading formula (→ 80 instead of 110);
  `featured-collection` `collection` block `text_size` and `newsletter` `heading` block `text_size`
  from the section heading (→ 180 instead of 100); `rich-text` `caption` block `text_size` from the
  heading (→ 170 instead of 100).
- **Padding estimates:** a full-bleed `slideshow` got 296/280 (real 0); `image-with-text` got
  `bottom_padding_mobile = 1`. When the real auto-layout padding sits on an inner child frame
  (`footer` → "Classic" 80/16; `main-collection-banner`), the "(estimated)" note writes 0/0 — read
  the child frame's padding and re-apply without `figmaDataFile`.
- **Background:** a nested card fill gets copied into the section's `background_color_light`
  (`flexible-area`; `multicolumn` with `secondary_background: "column"`, which is harmless only while
  the gate stays `"column"`). On `flow`, an explicit color equal to the secondary token changes the
  corner rounding (§4). `product-recommendations` / `recently-viewed` get the product-card image
  placeholder fill (`#e8e4f1` "Product card Image") as the section background — revert to
  `rgba(0,0,0,0)` when the section is white.
- **Button style from a sibling:** `promotion_block` inside the product grid got
  `show_button_style: secondary` from the grid's outline "LOAD MORE" button; the tile's own button
  was filled. Underlined text-link buttons get flipped to `secondary` (`collection-list-carousel`
  `featured_collection` blocks, `text-column-with-image` `column` blocks); revert to `text-link`.
- **Highlight bracketing:** a highlighted run that ends in punctuation ("Inspired by you,") gets
  wrapped twice when the heading is already bracketed (`[[Inspired by you],]` on `video-shopping`).
  It also brackets a styled link run inside richtext (`<a …>[Contact us]</a>` in a `main-product`
  `collapsible_tab`), which prints the brackets literally. Check every heading AND richtext field
  for `[` after writing.
- **Not auto-applied:** `quiz` pads its intro screen with `intro_padding_*` (`padding_*` only pads
  the question screen); set those by hand.
- **Button style:** a large multi-button `figmaDataFile` (worst case `main-product`) flips
  `show_button_style` on `buy_buttons` / `frequently_bought` between primary and secondary; the last
  note wins. Re-check against the real button's fill/stroke.
- **Wrong formula on a matched field:** `main-product` `feature_icon` `heading_size` is a range
  field named `heading_size`, so it gets the `heading` formula; the real formula is `text`. Re-solve
  it by hand after writing `main-product` (FC-250: written as 120 from the 28.8px title, real 100).
- **Fields it never touches:** see §2b's hand-solve table.

## 8. Not verified yet

- **Header position lookup:** no table yet from measured Figma logo/icon positions to
  `logo_position` / `mobile_header_layout`. Check the section's CSS grid-area block per build;
  `left-left` doesn't self-evidently mean "logo left, icons left".
- **Mega-menu / dropdown blocks:** `sidebar_content`, `tabbed_menu`, `tree_menu`, `banner_menu`,
  `product_menu`, `blog_menu`, `contact_menu`, `simple_menu`, `button` (several with 100+ settings)
  are undocumented beyond the nav-rebuild rule in §6.
- **`snippets/promotion-image.liquid` callers:** `collage`, `collection-list-carousel` and
  `snippets/header-block-item.liquid` probably share the × 0.7 heading mobile ratio, but their block
  type names aren't confirmed. Verify before adding overrides.
- **`flexible-area` `mobile_width: "50"`** is an assumed default; no mobile Figma evidence yet.
- **4-across tiles on mobile in `flexible-area`:** blocks only offer 50/100 mobile width and
  `item-group` only 1/2 mobile columns. FC-243 nested two 2-column `item-group`s (carousel, sliders
  off) inside a 2-column `item-group` (`@theme` allows it, validator passes). Render not verified yet.
- **Not wired into code:** the §2b hand-solve fields could be added to `font-scale.json` /
  `audit-section.js` so they auto-apply too.
