# Theme-specific notes — Maximize (BSS Commerce / Omni Themes)

**Only read this file when the theme being configured self-identifies as Maximize**:
`config/settings_schema.json`'s first entry is `{ "theme_name": "Maximize", ... }`. These notes are
not split by version. Every run uses the latest pulled Maximize, the same rule as Eurus.

**What this file changes.** Setup on Maximize follows `docs/playbooks/setup.md`'s flow step by step: pull, general
config, discover sections, pick the real file, fetch, configure, `shopify/apply-section.js`, validate, push,
report. Maximize's Figma files are built differently from Eurus's, so four parts are replaced:

1. the file structure (§1 here replaces SETUP step 1's 'General Config'/'Template' layout)
2. colors and type scale: Maximize uses **Store colors + Color tones**, kept in Figma **variable
   collections** and switched per section through variable modes, instead of per-section hardcoded
   colors (§2a, §2b; replaces SETUP step 2's 'Colors' and font-size reads)
3. section identity: sections are **component instances with variants** from a design-system page,
   and the variant is a configuration signal (§3)
4. builder sections are started from **listing variants**, which are validated block trees (§5)

**Color system (theme 2.x, MAX-296, Nov 2026) — the old one is gone.** `color_schemes`
(`scheme-N`), `color_scheme_light`/`_dark` and the header/footer/product-card global colors no
longer exist. Now: one global **Store colors** palette (`store_colors` picks a built-in set,
`sc_*_light/_dark` override every role), three global **tones** (`tone_subtle_*`, `tone_bold_*`,
`tone_over_image_*`, light + dark), and on each section/block a single **`color_tone`** select
(`color-store` / `color-tone-subtle` / `color-tone-bold` / `color-tone-over-image`). Older FC
rules below that mention schemes were rewritten for tones; a Figma file built on the old
`Scheme_N` board can't drive this theme — ask for the redesigned file.

Everything docs/playbooks/setup.md doesn't override here still applies in full: the §4 file checks, two-phase
schema reads, the icon export rule, the image_picker filenames, padding auto-apply, and the
validators. These notes were ported from the Maximize team's old `.claude` skills
(`Maximize-auto-setup`). Each rule says whether it was **confirmed** against the real FC-161 file
and theme 1.9.0 source, or is **carried over** from those skills and not yet confirmed in this
project.

**Maintaining this file:** follow setup.md step 0's rule — a new finding goes into the topic
section it belongs to (not a new "Confirmed on FC-xxx" section), a wrong rule is replaced in place,
reusable data goes in a JSON file, and unconfirmed items stay in §7.

## 1. Figma file shape (seen on the "[Maximize] Toys Preset" file, Nov 2026 — still WIP, Homepage only)

Unlike Eurus files, there are no 'General Config' or 'Template' wrapper frames. The file has several
Figma pages; only some matter:

| Where | Node | What it is | Used in |
|---|---|---|---|
| design page (Toys: `Phase 2 · Design`) | SECTION `Design hifi` | the page frames: `Homepage`, `Homepage · Mobile`, `Collection page · <variant>`, `Product page · <variant>`, `Page · <name>`. Each frame is followed by a small `label` TEXT (ignore it). A frame named `… · backup …` is a backup, never a page | §3 |
| same page, top level | FRAME `Color tones · <preset name>` | a **picture** of the palette (Store colors / Subtle / Bold / Over image × Light / Dark cards). Illustration only — the values come from the variables (§2a) | §2a check |
| `0. Design system` | FRAME `Typography` | specimens of the type scale; its modes are the §2b collections | §2b |
| `0. Design system` | FRAME `Color schemes · 7 modes` | the OLD scheme board (collections named `drop - …`). Deprecated, never read | — |
| `Design System Section/Block` | component library | look up what a component/variant means (§3); never configure from it | §3 |
| `1. Plan`, `Phase 1.x`, `Wireframe`, `Store thực screenshot`, `image lib`, moodboards | research / assets | not pages. Skip | — |

- If a `Customer note` frame exists (older files had one), **read its text first**: it names the store and
  the collections the design means, which helps the collection matching in SETUP §5.
- **Section names carry settings.** Toys names sections `<Section> · <Setting> = <Value>` or
  `<Section> · <variant>` (`Hero slideshow · Image overlay opacity = 40%`, `Text columns with icons ·
  Section width = Full width`, `Product bundle · Default`), sometimes with a `NN ` order prefix. The
  part before the first ` · ` is the section; treat the rest as a hint to verify against the render
  and the variables (a variable mode always wins over a name).
- Loose `RECTANGLE`/`FRAME` nodes on the canvas (`download 41`, `img`, `Frame 39412`, `container`, …)
  are parked assets. Not sections. Skip them silently.
- **Desktop + mobile pairs:** Toys has `Homepage` (1920) and `Homepage · Mobile` (390) — SETUP step 1's
  desktop/mobile pairing applies. A file with only ~390–430px frames is mobile-only: SETUP step 1's
  single-viewport rule applies.
- **Pages can be mobile-only.** FC-161's page frames are all 430px wide, so SETUP step 1's
  single-viewport rule applies: configure the `_mobile` fields from real data, leave the desktop-only
  fields at their defaults, and say which viewport was configured in the report.
  **Padding is the exception (confirmed):** Maximize sections have one shared
  `padding_top`/`padding_bottom` that renders at **×0.5 on mobile** (`--mobile-padding-ratio`, in
  61 of 62 sections; `utility-bar` is the exception). `shopify/apply-section.js` reads
  `theme-profiles/maximize/padding.json` and writes a mobile frame's padding as px ÷ 0.5 (24px on
  mobile → `padding_top: 48`), snapped to the field's step. Look for the "÷ this theme's mobile
  padding ratio" note. Don't redo it by hand.
- **Header, footer and announcement bar** are component instances inside every page frame
  (`Announcement Bar`, `Header` / `Header - Mobile`, `Footer`). Configure them once, from the
  Homepage, into `sections/header-group.json` / `sections/footer-group.json`, as in SETUP step 1.
- **Hidden means unused.** The designer hides whatever this store doesn't use: board frames, page
  sections, whole layouts. Every fetch tool already skips hidden nodes. Don't go looking for them,
  and never configure from them.

## 2. General config (replaces SETUP step 2's Colors read; Typography, Product card and Design are adjusted)

### 2a. Store colors + color tones. Read the variables; never read swatches by hand

The Figma file keeps the whole color system in variable collections (names seen on Toys):

| Collection | Modes | Becomes |
|---|---|---|
| `1 · Store colors (preset)` | one mode per palette (e.g. `Maximize Toys (current)`) | every value: `store/<role>/<light\|dark>` → `sc_<role>_<light\|dark>` (+ price/rating/message globals), `tone/<subtle\|bold\|over-image>/<role>/<light\|dark>` → `tone_<tone>_<role>_<light\|dark>` |
| `2 · Appearance` | Light / Dark | which half the canvas shows (pages are drawn Light) |
| `3 · Color tone` | `1 · Store colors` / `2 · Subtle` / `3 · Bold` / `4 · Over image` | per section/block `color_tone` (§4) |
| `drop - Color Scheme`, `drop - Light/Dark Mode` | — | deprecated, ignored |

Reading a variable's value per mode needs the Plugin API (the REST variables endpoint is
Enterprise-only, 403 with a normal token), so this step runs through the **Figma MCP's `use_figma`**:

1. Load the `figma-use` skill (the MCP requires it before any `use_figma` call), then call
   `create_session` for the file as usual.
2. Take the text of `scripts/figma/plugin/read-maximize-tokens.figma.js`, set its `PAGE_IDS` line to
   the page frames being configured (all on one Figma page per call; desktop + mobile of the same page
   together is fine), and pass the whole text as `use_figma`'s `code`. It only reads.
3. Save the returned JSON to a scratch file and run:
   ```
   node scripts/figma/resolve-color-tones.js <dump.json> [<dump2.json> ...] --schema themes/<store>/<themeId>/config/settings_schema.json
   ```

The output carries `settingsPatch` (~170 keys: `store_colors`, every `sc_*` / `tone_*` light + dark,
price/rating/message colors, and the §2b type-scale selects), `pages` (each section's `color_tone`,
`section_width` and nested tones — used in §4), `fonts` (§2b), and these fields to check before
writing anything:

- **`warnings`** — stop and ask on each one:
  - *pages render different presets*, or *a visible color board presents another preset than the
    pages* (Toys while WIP: the hidden board shows `Maximize Toys v2 · Navy Lavender`, the pages use
    `Maximize Toys (current)`). The theme holds ONE palette. The values always come from the preset
    the **pages** render; tell the user about the board and ask if it is the intended palette. Never
    switch silently.
  - an unmapped tone / width / type mode name → add it to `figma-color-map.json`, re-run.
- **`unknownIds`** — ids the theme doesn't have (dropped from the patch). Fix the map, never the theme.
- **`unmapped`** — a variable whose role the map doesn't know. Look the real id up in
  `settings_schema.json`'s Store colors / Color tone groups, add the role to `figma-color-map.json`'s
  `roles`, re-run. Never guess.
- **`noSetting`** — Figma variables the theme has no setting for (expected: `sale_label_background`,
  `tone/over-image/background` — the over-image background is the image overlay itself). Nothing to do.
- **`notes`** — e.g. the theme color settings no variable covered (left at the Store colors set's value).

Rules the script already applies (don't redo them): `store_colors` is set to `maximize_set_1` (the
base set doesn't matter — every role is overwritten); a plain color on a `*_background_gradient_*`
field (and a tone with no gradient variable) is written as `""` = no gradient; colors with alpha are
written as `#rrggbbaa`.

**Dark mode:** the preset always carries `_dark` values; the patch always writes them. Set
`theme_mode_enabled: true` only when the design shows the light/dark toggle (Toys: a `mode toggle`
switch in the header's actions); otherwise `false`. This replaces SETUP step 2's "Light/Dark twin
templates" rule for Maximize.

Then write `settingsPatch` (plus `theme_mode_enabled` and 2b–2d) with `shopify/update-settings.js`
in one patch file.

### 2b. Typography — type-scale modes and the Font collection

The type scale is no longer a set of `*_font_size` percentages. The theme has four selects, and
the Figma file has one variable collection per select (the `Typography` board's own note: "choose
frame › Variables › change mode Heading level / Body level / Menu size / Button size"). The page
frames' modes ARE the values — `resolve-color-tones.js` already puts them in `settingsPatch`:

| Figma collection (modes) | Setting (options) |
|---|---|
| `Heading level` (`S (85%)` / `M (100%)` / `L (120%)` / `XL (140%)`) | `heading_scale` (`small` / `medium` / `large` / `extra-large`) — same 0.85/1/1.2/1.4 ratios as the theme code |
| `Body level` (`14px` … `18px`) | `body_scale` (`"14"` … `"18"`) |
| `Menu size` (`S` / `M` / `L`) | `menu_text_size` (`small` / `medium` / `large`) |
| `Button size` (`S` / `M` / `L`) | `button_text_size` (`small` / `medium` / `large`) |

Mind the defaults: the theme's `menu_text_size` / `button_text_size` default to `small`, while
Figma's default mode is `M` → `medium`. Always write all four. Cross-check once: the dump's
`typeSizes` (`Desktop/Menu`, `Desktop/Button` px) must equal the theme's px for that scale/body pair
in `snippets/typography-tokens.liquid` (Toys: M at body 16 → 16px = `medium`).

**Fonts:** the `Font` collection holds the families and weights (`Heading`, `Text`, `Navigation`,
`Button` + `… weight`), in the dump's `fonts`. Map them to `heading_font` / `body_font` / `menu_font`
/ `button_font` (handle = `family_n<weight digit>`, 600 → `n6`, 400 → `n4`) and run
`shopify/check-font-name.js` first, exactly as SETUP step 2 says. Still cross-check against the page
TEXT nodes' real fonts: on FC-235/238/229 (older files) the Typography labels disagreed with every page
and the user chose the pages. If the variables and the pages disagree, tally the page families and ask.
`Navigation letter spacing` (Toys: `-1`) feeds `menu_letter_spacing` (px) — Figma letter spacing is
usually a % of the font size, so convert with the menu px (−1% × 16px ≈ −0.16 → `0`) before writing.

A section whose `typographyDiffersFromPage` is set uses another heading/body level than the page —
the theme has one global scale, so note it in the report (set the section's own `heading_size` /
custom size fields if the difference matters).

### 2c. Product cards (carried over; confirm on first use)

Maximize's ids differ from Eurus's (`pc_*`, not `*_card`). The design-system components carry the
choice:

- `Product IMG Ratio` variant → `pc_media_ratio`: `1:1`→`"100"`, `3:4`→`"133"`, `4:3`→`"75"`,
  `2:3`→`"150"`, `16:9`→`"56.25"`
- `Product card` variant `… - Padded` → measure the real inset and write it to `pc_padding` /
  `pc_padding_mobile`. A variant without "Padded" → `0`.
- `Product card button` variant (`mobile primary`/`PC Secondary`, `No Quantity`/`Quantity-…`) →
  `pc_button_style` (`primary`/`secondary`) plus `pc_mobile_atc_button_layout` /
  `pc_desktop_atc_button_layout`. Read the instance actually used inside the page's product cards,
  not the library page.
- **The variant names can lie (FC-231):** `Mobile - Padded` had zero real inset (image flush with the
  card) → `pc_padding_mobile: 0`; `mobile primary` was filled `#f3f3f2` with an orange label = the
  tone's *secondary* button → `pc_button_style: secondary`. Measure the geometry and read the fill.
- **Card colors (not yet confirmed on a real file):** `card_color` = `""` (same as the section — the
  default), `color-store`, `color-tone-subtle` or `custom` (+ `card_background_light/_dark`). Read it
  from the product card instance inside a page section: a `3 · Color tone` mode set on the card
  itself (the dump's `nested` entries under a product-card path) → that tone; no own mode → `""`; a
  hardcoded card fill not bound to a variable → `custom` with that hex. `pc_follow_store_colors`
  makes the card's highlight follow the Store colors accent — leave it unless the design asks.
  The old `pc_background_color_*` / `pc_heading_*` / `pc_price_*` … settings no longer exist.

### 2d. Design

Maximize has only `edges_type` (`square`/`rounded_corners`) and **no `buttons_type`**. Read
`edges_type` from the render, as SETUP step 2 says.

## 3. Sections are component instances. Identify them by component set and variant

`figma/fetch-node.js` output carries two fields that matter on Maximize:

- `component: { name, variant }`. `name` is the **component set** name from the design system,
  which is stable even when the instance layer was renamed. `variant` is the designer's explicit
  choice, e.g. `{ "Property 1": "Promotion Grid 2x1" }`.
- `variableModes`: raw mode ids (tone, section width, type scale). REST can't name them — read the
  names from the §2a dump's `pages`, not from here.

`figma/match-section-names.js` (setup.md step 3) matches both the layer name and `component.name`
against the real admin names; use its result for step 2–3 below, and the component table for step 1.
Identify a page section in this order, then still run every SETUP §4 check on the result (schema
name grep, `enabled_on`/`disabled_on`, one Figma section → one real section):

1. **`component.name` / `variant`**, using the table below
2. the layer name, using the keyword table below
3. SETUP §4's own `"name":` grep across `sections/*.liquid`

A plain FRAME section (not an instance), such as FC-161's `Testimonials`, `Custom` or
`Text w/ icons`, has no component, so start at step 2. A generic name with unclear content →
ask the user, as SETUP §3 says.

**Component set → section, variant → settings** (component names confirmed in FC-161's design
system; every target section file and setting id confirmed in the Maximize 1.9.0 schema; the
variant→setting pairing is inferred from the names, so confirm it against the render the first
time it's used):

| Component set (variant) | Section type | Variant → setting |
|---|---|---|
| `Hero Slideshow` (`Width=Full W` / `Full w padded`, `Height=450/550/650/750`) | `hero-slideshow-horizontal` | Width → `section_width` `full-width` / `full-width-padded`; Height → `desktop_height` `"<N>px"` |
| `Hero Slideshow Mobile` (`400px`/`500`/`300`/`250`) | `hero-slideshow-horizontal` | → `mobile_height` `"<N>px"` |
| `Header` (`Width=…`, `Search bar=Yes/No`), `Header - Mobile` (`Header default` / `Header search`) | `header` (header-group) | Width → `section_width` — but `Full width padded` renders as a full-bleed bar with a 32px gutter = **`full-width`** (FC-235; see §6 width note); `Header search` → `show_search_bar_on_mobile: true` |
| `Announcement Bar` / `announcement bar` | `announcement-bar` (header-group) | `color_tone` from §4 |
| `Footer` | `footer` (footer-group) | `color_tone` from §4 — its default is **Bold**, so always write it |
| `Section width` variable mode (every section) | any section with `section_width` | from the dump's `section_width` (§4) |
| `Scrolling Promotion` | `scrolling-banner` | — |
| `Promotion-Grid` / `Promotion Grid` (`2x1`, `2x2`) | `promotion-grid` | 2 columns → `max_columns: 2`; check the rows on the render |
| `Promotional collections` / `Promo-collections` (`Heading Middle` / `heading left`) | `promotional-collections` | → `heading_alignment` `center` / `left` |
| `Featured Collection` / `Featured-Collection` (`1 Collection` / `multiple cols`) | `featured-collections` | — |
| `Collection list - Mobile`: `Collection List` | `collection-list` | — |
| `Collection list - Mobile`: `Collection list (Custom stat counter)` | `section-items-list` (stats-counter listing variant) | — |
| `Collection list - Mobile`: `Collection -Group` / `Collection Group` | `section-items-list` (collection-group listing variant) | — |
| `Collection list - Mobile`: `Banner`, `Variant5`, `Variant6` | unknown | ask |
| `Collection List: Showcase` / `Collection list: Brand` | `section-collections-list` | showcase / brand listing variant |
| `Collection Card` (`Size=1:1`/`3:4`/…, `Padded=Yes/No`) | card inside `collection-list` | `1:1`→`image_ratio: square`, `3:4`→`3/4`; other ratios: read the render |
| `Text w icon` (`… carosel` / `… lưới ngang` / `Dọc Icon ngang` / `… lưới dọc`) | `text-columns-with-icons` | carousel → `enable_desktop_slider: true`; "Icon ngang" (icon beside the text) → `icon_position: next`, otherwise `above` |
| `Blog Posts` (`Vertical`/`Horizontal`) / `Blog Post` | `featured-blog` | layout: read the render |
| `Logo List` / `Logo ` | `logo-list` | — |
| `Testimonials` | `testimonials` | — |
| `FAQs` | `faq` | — |
| `Video` | `video` | — |
| `Promotion Spotlight` | `promotion-spotlight` | — |
| `Segmented banner` | `segmented-banner` | — |
| `Utility bar` | `utility-bar` (header group only) | — |
| `Rêcntly Viewed Products` (`Default`/`Padded`) | `recently-viewed` | Padded → `section_width: page-width` |
| `Collection Description` | `collection-description` (collection template only) | — |
| `Button mobile` / `Button PC` (`Primary`/`secondary`/`Link`) | button inside a section | → that section's button style field (`primary`/`secondary`/`direction_link`-type option; check the field's real options) |

**Layer-name keyword fallback** (carried over from the old skill; case-insensitive "contains", and
a longer, more specific keyword wins): `hero`/`slideshow` → `hero-slideshow-horizontal` ·
`promotion grid`/`promo grid` → `promotion-grid` · `collection list: showcase`/`showcase` →
`section-collections-list` · `collection group` / `stat counter` → `section-items-list` ·
`collection list` → `collection-list` · `featured collection`/`new arrival`/`best seller` →
`featured-collections` · `promotional collection`/`promo collection` → `promotional-collections` ·
`testimonial`/`review` → `testimonials` · `text column`/`text w/ icons`/`icon` →
`text-columns-with-icons` · `logo`/`brand partner` → `logo-list` · `scrolling`/`marquee` →
`scrolling-banner` · `blog`/`article` → `featured-blog` · `rich text` → `rich-text` · `media with text`/
`image with text` → `media-with-text` · `spotlight` → `promotion-spotlight` · `faq` → `faq` ·
`newsletter`/`email signup` → `newsletter` · `video` → `video` · `custom` → `custom-liquid` (only if
it really is custom code; otherwise ask). The old skill fell back to `rich-text` for unmatched
names. Don't. Follow SETUP §3 and ask.

**Page specifics** (carried over):
- **Product page:** the `Product` frame → the `main-product` section (key `main`). A product
  description goes in a separate `product-details` section right after it, **not** a `description`
  block inside `main-product`. `product-details` only accepts `highlight_feature`, `rich_text`,
  `specifications` and `description` blocks. Any other block type gets rejected on push
  (`FileSaveError: Invalid value for type`). `Review (customer's app)` is a third-party app's area:
  report it as merchant follow-up, never fake it with a theme section.
- **Collection page:** banner → `main-collection-banner`, `Product List` / product grid →
  `main-collection-product-grid` (key `product-grid`). Both are collection-template only.
- The old skills always appended `recently-viewed` and `product-recommendations` to the product
  page. This project is Figma-driven: add them only when the page shows them. Otherwise mention
  them in the report as a suggestion.

## 4. Per-section color tone and width (adds to SETUP step 5's color rules)

Every Maximize section with colors has ONE `color_tone` select — no light/dark pair (the tone itself
carries both halves). Many blocks (promotion cards, slides, collection cards, builder groups) have
their own. Take them from `resolve-color-tones.js`'s `pages` output (§2a). Don't infer them from
colors.

- **Where the tone sits in Figma:** on the section's wrapper frame (Toys: the `container` child), not
  always on the section frame itself — a section frame can say `1 · Store colors` while its container
  says `2 · Subtle`. The dump already resolves this (`toneSetOn` shows which node set it); an
  `inherited (page/file default)` tone is the collection default = `color-store`.
- **Value mapping:** `1 · Store colors` → `color-store`, `2 · Subtle` → `color-tone-subtle`,
  `3 · Bold` → `color-tone-bold`, `4 · Over image` → `color-tone-over-image` (in `figma-color-map.json`).
- **Always write the tone explicitly**, even `color-store`: several fields default to something
  else — `footer` and the `promotion_block` of `collection-list` / `main-collection-product-grid` /
  `related-collection` default to Bold, `hero-slideshow-horizontal`'s `image_overlay_slide`,
  `promotion-grid`'s `promotion` and `_collection-card` default to Bold, `email-signup-banner`
  defaults to Subtle. Listing variants (§5) and demo templates carry their own values too.
- **Over image is mostly a BLOCK option.** At section level `color_tone` offers only
  store/subtle/bold (exceptions: `main-collection-banner`, `segmented-banner`). Over image exists on
  the blocks that sit on a photo: hero slide (`image_overlay_slide`), `promotion-grid` `promotion`,
  `_collection-card`, `collections-list`, `_group`, `_items-list`, `_collapsible-tab`,
  `promotional-collections` `collection`, the header menu banners (`color_tone_1..5`), and
  `search_color_tone` / `collection_card_color_tone`. So a section the dump marks `4 · Over image`
  (Toys: `Image with text · Countdown` on a photo) → put `color-tone-over-image` on the block that
  holds the text over the image (`_group` in `media-with-text`), and the section's own `color_tone`
  on the tone of what's around the image (usually `color-store`). `shopify/apply-section.js`'s
  validator (`src/shopify/validate-section.js`) rejects a value outside a field's options.
- **`""` = same as the section.** Block fields that offer an empty option (`_group`, `_items-list`,
  `collections-list`, `_collapsible-tab`, hero slide, promotion card, `_collection-card`, product
  blocks…) inherit the section's tone when `""`. Use `""` for a block with no own mode in Figma; write a
  tone only for the dump's `nested` entries.
- **`nested[]`**: nodes inside the section that switch to another tone (Toys desktop: the bento
  `tile`s → Subtle; the age cards → Store colors inside a Subtle section; one `Promotion grid / Block` →
  Over image, the others Subtle). The tone goes on the block those nodes become (promotion card →
  `promotion.color_tone`; collection card → `_collection-card.color_tone`, or the section-level
  `collection_card_color_tone` on `collection-list` / `main-list-collections` / `related-collection`,
  which covers every card). One Figma group with mixed tones but one theme field (e.g.
  `collection_card_color_tone`) → write the majority and report the rest. No field at all → report.
- **Other container tones:** `email-signup-banner` `container_color_tone`, `registration-form`
  `form_container_color_tone`, `header` `search_color_tone` (the search box) — read the matching
  inner node's mode from the dump's `nested`.
- **Header group:** `announcement-bar`, `utility-bar`, `header` and the footer
  all take a tone like any section — there are no header/footer global colors any more (Toys:
  announcement Bold, utility bar Subtle, header Store colors, footer Bold).
- **Desktop vs mobile disagree** (Toys while WIP: Countdown is Over image on desktop, Bold on mobile;
  several sections are Store colors on desktop, Subtle on mobile). The theme has ONE tone per section
  for both viewports. Use the desktop frame's tone, and list every mismatch in the report.
- **`section_width`**: from the dump's `section_width` (`Full width` → `full-width`, `Page width` →
  `page-width`, `Full width padded` → `full-width-padded`; 52 sections have all three). §6's width note
  still applies (header `Full width padded` renders as `full-width`).
- SETUP step 5's rule against blindly inheriting colors still applies to the section's own color
  fields that aren't tones (e.g. `text_color_light`, `timer_background_light`). Write a hex only when
  the Figma color isn't bound to a variable and differs from what the resolved tone already gives.
  Never as a substitute for the tone.

## 5. Builder sections → start from a listing variant

`section-items-list`, `section-collections-list` and `media-with-text` are "builder" sections. They
nest theme blocks (`_group`, `_items-list`, `collections-list`, …) 3–4 levels deep, with **static
blocks** (`header-static`, `items-list-static`) that the Liquid renders by key. Building that tree
from the schema alone is error-prone. Instead:

1. Look up `theme-profiles/maximize/listing-variants/_index.json` for the section type. It plays the
   role SETUP §5 gives a theme's template index (Eurus: `section-templates/_index.json`). Pick the variant named by the Figma variant (§3
   table). If none is named, use each entry's `match` hints (`desktop_direction`: row/col; `sub_shape`:
   icon-badge = small icon + short text, text-content = big numbers + labels, banner = brand card
   with image + sub-links, group = text columns), read off the render.
2. Use that file's `type`/`settings`/`blocks`/`block_order` as the base. Keep the block tree
   shape. Replace all content (text, images, links, counts) with the Figma data. Add or remove
   repeated item blocks to match the design's real count. For `collection-group`, set
   `column_layout_desktop` to the real card count. Overwrite every `color_tone` (§4).
3. Write it with `shopify/apply-section.js` as usual. The write path validates nested blocks against each
   block file's own schema, keeps static block keys unchanged (renaming one stops it rendering), and
   rewrites only invented keys to Shopify's shape (`group_AbC123` for `_group`). Static blocks never
   go in `block_order`.
4. `promotion-grid`, `promotional-collections` and `promotion-spotlight` also have listing variants.
   They're simpler, traditional sections, so the variants are just a shortcut.

The variants came from Maximize's own demo listings (presets Maximize, Swift, Vast and Various).
They were migrated to 2.x in Nov 2026: every `color_scheme_*` became a neutral `color_tone` (`""`
where the field offers it, else `color-store`) because the source schemes have no tone equivalent —
§4 always writes the real tones; the removed `_group` `inner_padding_*` / `device_inner_padding` and
`promotional-collections` `background_color_product_*` were dropped; the `button` block's
`text-link` became `link`.
Their text and images are demo content, and `validate/text-provenance.js` should flag any that
survives.

## 6. Schema gotchas (carried over from the old skills, which hit them as push errors)

- `show_view_all_button` (collection-list, faq, …) is a **label string**, not a boolean: `"View all"` / `"All Collections"` shows it, `""` hides it.
- Some yes/no settings are `select`s that take `"true"`/`"false"` **strings**. Push error:
  `Setting '…' must be a string`. Check the field's type in phase 2.
- `featured-blog`: `columns_desktop` and `post_limit` max out at 4.
- `section-items-list` top level only accepts `image`, `video` and `_items-list`. `_group` is only valid
  *inside* `_items-list`. A two-column "text + image" layout is `media-with-text`, not `section-items-list`.
- `tabs` → `media_tab` heights use bracketed option values (`"[550px]"`, not `"550px"`).
  `validate/template-types.js` catches a wrong one. Use the option value exactly as listed.
- Rich-text values need a block tag root (`<p>…</p>`). An empty value is `""`, not `"<p></p>"`.
- **`section_width` (confirmed in `assets/theme.css.liquid` + `css-variables.liquid`, 2.1.0):** `full-width` =
  32px side padding on desktop (16px mobile) → a 1920 frame with 32px gutters / 1856 content is `full-width`,
  not `page-width` (1600 cap). `full-width-padded` = that padding PLUS a 32px side margin and rounded corners
  on the section element, i.e. an inset coloured box (FC-235's grey `Tabs` / "Best Sellers" boxes). The
  section's tone background and `padding_top/bottom` sit INSIDE that box, so write the box's inner padding;
  apply-section reads the outer frame and rewrites it — re-merge the inner value without a `figmaDataFile`.
  Same for any section whose real padding is on an inner frame (FC-235 `media-with-text`, `text-columns-with-icons`).
- The `button` theme block's `button_style` text-link option is `"link"`; section/announcement button fields use `"text-link"`.
- `promotion-grid` `height_desktop` caps at 500 and is the height of ONE grid row. A taller card = span rows:
  `number_of_row: 2` + `height_desktop` = (card height − spacing) / 2 (FC-229: 608px cards → 2 × 300 + 8). Column
  widths = (container − gaps) / `max_columns`, so a 1390 + 458 + 458-stacked layout is `max_columns: 4`, big card 3×2.
  Image-only cards (text baked into the image, Figma children hidden): `enable_content_overlay: true`,
  `overlay_opacity: 0`, all text blank.
- `section-collections-list` `collections-list` `column_layout_desktop` maxes at 8 — a 10-card row needs a carousel.
- **3-column PDP (FC-229, "Product Page (3 Collumn Product)")** → `product-three-columns` section, shaped from
  `templates/product.product-three-columns.json`; keep the existing `main` (main-product) section in the template
  with `"disabled": true` (as the demo does) or the product renders twice. Static ids `product_details_mdQQbM` /
  `product_purchase_mNT6ry` must be kept. Description = a `text` block with the bare dynamic source
  `{{ closest.product.description }}` (unwrapped). `payment-methods` `custom_payment` blank = the store's enabled
  types (none on a fresh store → no icons) — set the Figma list explicitly. The gallery always crops (cover) to
  `media_ratio`; there is no contain option, so portrait product photos crop on a 1:1 frame (data fix: square images).
- **Collection template (FC-229):** the banner with the collection's own title/description/photo → `main-collection-banner`
  (`image` blank = each collection's own image; setting it forces one photo on every collection), breadcrumbs as its
  block (renders below the image); the sage title + description box → `collection-description` (blank heading =
  collection.title). Grid promo tile → `main-collection-product-grid` `promotion_block` (`position` = before Nth product).
- `text-columns-with-icons` `background_color_light` paints each COLUMN as a card, not the section; apply-section
  auto-applies the section's Figma fill to it (misfire) — reset it to `rgba(0,0,0,0)` and use `color_tone` for the
  section background.
- `footer` newsletter "Sign Up" button is `button-primary` of the footer's tone (no field); apply-section's
  "no button-color field" flag on it is expected.
- `product-bundle` (FC-229, index-safe): tabs = up to 5 `bundle` blocks (`title` + `image`, falls back to the
  collection image); the panel's "View / Edit My Bundle", "Total", "Add all to cart" are locale strings. The discount
  itself must exist in Admin → Discounts; the section only displays it.
- `featured-blog` (2.1.0, `snippets/article-card-blog-post.liquid`): `show_tag` prints `#tag` pills BELOW the
  excerpt; the plain one-line label ABOVE the article title is `show_name_blog` (= `blog.title`). Article
  title/excerpt/image are article data — list them for the merchant, never hardcode.
- `footer` `email_footer`: with `number_of_columns_wide` >= the section's `number_of_columns` it renders as one
  full-width row (heading + subtext left, form right). A big bold line under a small label → put it in
  `subtext_email` as `<h3>` (24px desktop).
- `text-columns-with-icons` column title renders `h5 heading-{size}` inside `text-[70%]` (no block-title class):
  desktop small ≈ 15.7px, medium = 22.4px.
- `featured-collections` countdown: `timer_background_light` colours the timer boxes AND the ":" separators;
  digits use the tone's button label colour.
- The header group's stock `drawer-menu` section ships demo electronics blocks and renders only once a menu is
  set — disable it when the header's own `drawer_menu` block provides the "Menu" button.
- Confirmed on FC-231 (2.1.0, read from source):
  - `promotion-spotlight` has NO height control — it sizes to its content, the image is `absolute inset-0`. A
    tall photo banner with centred text + button → one-card `promotion-grid` (`height_mobile` 200–500,
    `enable_content_overlay: true`, card `color_tone` on the block), not promotion-spotlight.
  - `promotion-spotlight` `countdown_timer` needs a FUTURE end date — a past date shows 0:0:00:00, it doesn't hide.
  - `hero-slideshow-horizontal` pagination + autoplay ring, `testimonials` swipe, and `announcement-bar` arrows
    all render only with ≥2 blocks.
  - `header`: the bar's background comes from the section's own `color_tone` (store/subtle/bold; there is no
    "no background" option any more).
    The `Header search` variant can still render without a search bar — trust the render.
  - `main-product` `description` with `show_in_tab: false` renders no heading → a "Description" label is a
    separate `text` block. No section-level title checkbox (no duplicate-title risk).
  - Sub-links under a card title ("Men's Fashion / Kids") → `section-items-list` `_group` cards with `text`
    blocks holding `<a>` links; `section-collections-list` cards can't hold free links.
  - `shopify/read-section-schema.js` phase 2 doesn't return theme-block schemas (`_collection-card`,
    `collection-title`, `_collection-image`, …) — read them from `blocks/*.liquid`.

## 6b. Confirmed on FC-224 "Walter" (Maximize 2.1.0, mobile-only file)

- **§3 table correction:** `Collection list` variant `Collection list (Custom stat counter)` rendered
  as collection cards (title + "44 Items" + two product images per card, carousel), not a stats
  counter. It mapped to `section-collections-list` (showcase listing variant + a header `_group`);
  only that section's `_collection-image` has `show_secondary_image`. Trust the render over the
  variant name for this one.
- **Preset icons are the design-system icons.** `text_with_icon` (main-product),
  `text-columns-with-icons` `column`, and product-showcase's `icon` block have NO custom-SVG `html`
  field (only a preset select + image_picker). Figma icon frames named `express-shipping`, `refund`,
  `authentic`, `free-shipping`, `delivery-to-door` are byte-identical to the theme's presets of the
  same name (scaled) — use the preset; apply-section's "possible guessed icon" flag is a false
  positive here. When the Figma icon frames are unnamed (FC-229 `Frame 39362`), export them and rasterise them
  next to `snippets/icon-labels-bags.liquid`'s presets (sharp is in node_modules) — FC-229's four were exact
  `exchange` / `express-shipping` / `live-chat` / `trust`. Header menu-block `icon` only renders inside a non-blank
  `label` badge (`snippets/mega-menu.liquid`), so an icon on a label-less block is invisible.
- `header` has no `enable_sidebar` setting in 2.1.0 — the SETUP standing rule has nothing to set.
- `text-columns-with-icons` `column_layout_mobile` only offers `"1"`/`"2"` — a 3-across mobile row
  can't be reproduced.
- `newsletter` `email_form` block has no button-style/colour field: the Subscribe button always takes
  the section tone's primary button.
- `footer` uses `top_padding`/`bottom_padding`; apply-section's padding auto-apply does recognise them.
- `testimonials` has no card-tone field; `column_background_color_*` only tints the card and card
  text keeps the section tone's colours (light card on a Bold section = unreadable text).
- `featured-collections` `enable_countdown` defaults to TRUE — set it explicitly.
- `product-showcase` `_buy-buttons` ships demo `preorder_message` text — blank it.
- `hero-slideshow-horizontal` `pagination_style: "image"` = prev/next arrows + next-slide thumbnail.
  apply-section's padding is only an *estimate* on this section (no real auto-layout padding) and
  wrongly adds ~100px; set `padding_top/bottom` to 0 for a full-bleed hero.

## 6b-2. Confirmed on FC-221 "Lassine Diawara / KANEIS" (Maximize 2.1.0, mobile-only file)

- `Collection list` variant "Collection list (Custom stat counter)" → `section-collections-list`
  showcase again (2nd confirmation). apply-section's "matches collection-list.liquid by filename"
  flag is a false positive: `collection-list` cards hold one image only, no second product image.
- **PDP collapsible tabs belong in `main-product`** (`collapsible_tab` blocks), not `product-details`
  (which has no collapsible-tab block and renders below main-product, breaking the order). Description
  → main-product `description` block (`show_in_tab: false`); "Secure payment" box → main-product
  `payment_methods` block. Breadcrumbs → main-product `show_breadcrumbs: true`.
- **`main-collection-banner` renders the title BEFORE its blocks**, so breadcrumbs-above-title is
  impossible in one section. Use `main-collection-banner` (title + image off, one `breadcrumbs` block)
  followed by `collection-description` (blank `heading` → shows `collection.title` dynamically).
- `promotional-collections` `collection` block has no tab label/image fields: tab text =
  `collection.title`, tab thumbnail = `collection.featured_image`.
- `bulk-order` has no enabled_on/disabled_on → valid on the index template. Its UI strings are locale
  keys (`bulk_order.*`), not settings.
- `text-columns-with-icons` has no icon-background field: a white icon in a filled square can't be
  reproduced (approximate with `color_icon_*`).
- **apply-section button-style auto-apply bug:** it sets `show_button_style` on EVERY block of a type
  (e.g. all `promotion` blocks) from whichever Figma button it read last. Re-check per-card button
  styles in promotion-grid after writing and re-merge them without a `figmaDataFile`.
- `hero-slideshow-horizontal`: the extra slides were separate top-level `Hero Slideshow` instances on
  the canvas (not `_N` children). The pager ("1/3") confirmed the count.

## 6c. Font sizes (theme 2.x type scale, MAX-296 era)

The old `heading_font_size` / `body_font_size` / `button_font_size` / `menu_font_size` percentages and
the ÷12.6 / ÷30.8 formulas are gone. Sizes now come from a fixed table chosen by the four §2b selects:
`snippets/typography-tokens.liquid` (generated from the theme repo's `tools/typography/spec_round5.json`
— never hand-edited) declares, per `heading_scale` × `body_scale` pair, every `--heading-font-size-*`,
`--h1…h7-font-size`, `--body-font-size-*`, `--subheading-*`, `--button-font-size`, `--menu-font-size`,
with a desktop block and a mobile block.

- **The Figma `Type scale` collection (modes `PC` / `Mobile`) is the same table** at the page's
  Heading level × Body level modes. So set the four selects from the modes (§2b) and never derive a
  percentage from a specimen.
- **Section `heading_size` (small/medium/large/…)**: look the Figma title's px up in that table's
  `--heading-font-size-*` row for the chosen pair; pick the matching option. A size between two options
  → the closer one, noted in the report. Builder sections (`section-items-list`,
  `section-collections-list`, `media-with-text`, …) use the `heading` theme block — set
  `heading_size: "custom"` + the exact px fields instead.
- Footer `enlarged_store_name`: `desktop_font_size` is a % where rendered px = % × 0.01 × heading ratio
  (small 0.85 / medium 1 / large 1.2 / extra-large 1.4) × 2 × root; mobile adds × 0.65
  (`sections/footer.liquid`). Re-derive from the Figma px with that formula.
- These px values are read from source, not yet re-checked against live computed style on 2.x (§7).

## 6d. Confirmed on FC-222 "Pat Heiden / Grumpy Man Cables" (Maximize 1.9.0, DESKTOP-only 1920px file)

- Desktop type scale: superseded — see §6c (`snippets/typography-tokens.liquid` desktop block).
- **Desktop button variants:** `Button PC` `Link desktop` = underlined text link. apply-section's
  button-style auto-apply reads its underline stroke as an outline and writes `secondary` — wrong;
  hit on `announcement-bar` and on every `promotion-grid` card. Re-apply with `text-link` and no
  `figmaDataFile`.
- **Description + spec table under the PDP media:** put a `product-details` section DIRECTLY after
  `main-product` — `assets/product-details.css.liquid` floats `.section-main-product +
  .section-product-details` under the media column. `main-product` has no section-level title
  checkbox in 1.9.0 (no title duplication risk).
- **Live inventory count on PDP:** global `in_stock_message` / `low_stock_message` both support
  `{qty}` (`snippets/inventory-status.liquid`). The same `in_stock_message` also drives product
  cards (`pc-inventory-status.liquid`), so card and PDP wording can't differ.
- **`promotional-collections` always renders its heading wrapper** (26px gap) even with empty
  heading/subheading/view-all. A headless product row → `featured-collections` with blank heading.
  Tabs only render when the section has >1 block.
- `Collection Card` variant "Collection list 2 images" → `section-collections-list` showcase (3rd
  confirmation of §6b). apply-section's padding *estimate* on that frame wrote 0/0 because the real
  32px padding sits on an inner child frame — re-apply with the Figma value.
- A headless "Statcounter Custom group" (heading + N cards of title/text/image, card tone) →
  `section-items-list`. `promotion-grid` only applies a block's `color_tone` class when
  `enable_content_overlay` is on (re-checked in 2.x source); `text-with-image-cards` caps at 4 cards and
  has no card tone.
- The "Text Column" icon strip that repeats above the footer on every page → the footer group's
  existing `text-columns-with-icons` section (configure once, not per template).
- `main-collection-product-grid` `products_per_page` only takes even numbers (6–50).

## 7. Not verified yet

- **Store colors / Color tone flow (§2a, §4)** was built and dry-run on the WIP Toys file (Homepage
  desktop + mobile, Nov 2026): the dump resolved 169 settings with 0 unknown ids against the 2.x schema.
  Not yet pushed to a store and compared live. First real FC run: confirm the tone per section on the
  render, `card_color`, and the over-image-on-block rule, then move them out of this list.
- **Type scale (§2b, §6c):** the mode → select mapping is read from source; check one live
  computed size (e.g. a section title) on the first run.
- **Font sizes auto-apply:** not wired into `shopify/apply-section.js` — Eurus's `font-scale.json`
  shape (numeric range formula) doesn't fit Maximize's table-per-scale model, so `audit-section.js`
  needs a Maximize-aware mapping before it can auto-apply.
- **The variant→setting pairs in §3** are inferred from component names. Confirm each one against
  the render the first time it's used. Then mark it confirmed here or correct it.
- From FC-227 (read from 2.1.0 source, not yet checked live):
  - A tone class on a builder `_group` (`color_tone` ≠ `""`) paints that tone's solid background, so
    text overlaid on a section background image needs the group's tone left `""` or set to
    `color-tone-over-image` (whose background is transparent); otherwise the tone goes on the
    section).
  - Builder gaps (`_group`/`collections-list`/`_collection-card`/section `gap`) render at ×0.5 on
    mobile; block mobile padding renders 1:1.
  - `announcement-bar` arrows only render with more than one announcement block.
  - The header's demo mega-menu blocks render their headings in the mobile drawer even with no menu
    set. Drop them when the design shows none.
  - The footer renders blocks in `block_order` on mobile, and every `link_list` with a heading shows
    a "+" toggle.
  - `promotion-grid` `promotion` blocks size via `number_of_columns`/`number_of_row`, and CSS grid
    auto-placement depends on block order, so a tall right-hand card must come before the small card
    that stacks under the left one.
  - A showcase `_collection-image` with `show_secondary_image` needs `secondary_image_source:
    "first_product_image"` unless a metafield is filled.
