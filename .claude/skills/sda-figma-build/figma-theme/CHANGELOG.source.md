# Changelog / lessons learned

Full history behind the terse rules in `CLAUDE.md`'s "Known real mistakes" list — not auto-loaded
into every session's context like `CLAUDE.md` is, so read this on demand when you want the "why"
behind a rule, not by default.

## 2026-11-09 — Maximize color schemes → Store colors + color tones (theme MAX-296)

The Maximize theme replaced `color_schemes` / `color_scheme_light|dark` and the header/footer/
product-card global colors with one Store colors palette (`store_colors` + `sc_*`), three global tones
(`tone_subtle|bold|over_image_*`) and a single `color_tone` select per section/block; the
`*_font_size` percentages became `heading_scale` / `body_scale` / `menu_text_size` /
`button_text_size`. The Figma files moved the same way: palette, tones and type scale are variable
collections (`1 · Store colors (preset)`, `3 · Color tone`, `Heading level`, …), not a `Scheme_N` board.

- `scripts/figma/resolve-color-schemes.js` (REST, board swatches) is removed. Mode values and names
  need the Enterprise variables API over REST, so the new reader is Plugin API code run through the
  Figma MCP's `use_figma` (`scripts/figma/plugin/read-maximize-tokens.figma.js`), and
  `scripts/figma/resolve-color-tones.js` maps its dump to setting ids. Dry run on the WIP Toys file:
  169 settings, 0 ids unknown to the 2.x schema.
- Section tones sit on the section's `container` child, not the section frame; Page-width containers
  are ~73% of the frame width, so the wrapper rule is ≥90% height + ≥60% width.
- Toys' visible color board is an illustration: its cards aren't bound to the preset the pages use
  (and the hidden board shows a second preset). Values always come from what the pages render; a
  board on another preset is a warning, never a source.
- `listing-variants/*.json` migrated: schemes → neutral `color_tone`, the removed `_group`
  `inner_padding_*` / `device_inner_padding` dropped. First attempt wrongly folded `inner_padding_*`
  into `desktop|mobile_padding_*` (the old `_group` had both groups; only the inner one was removed) —
  caught by diffing values and redone.

## 2026-10-21 — Password cookie lost on custom-domain redirect (FC-250 Test)

`screenshot-sections.js baharzaf-ebjentvg …` captured only the password page on every path: the
`.myshopify.com` host 301s to the primary domain (fotainbeauty.com), so the password POST's cookie was
scoped to the wrong host. `src/storefront/primary-domain.js` now follows that redirect once before the
POST; `screenshot-sections.js`, `check-computed-style.js` and `measure-gap.js` use the final host.

## 2026-10-21 — Blank video picker failed push verification (FC-250)

`push-theme.js`'s live == local check failed on `templates/index.json`: Shopify strips a `video`
picker stored as `""` (slideshow `video`/`mobile_video`, product-tabs `video`), so the pulled-back
file never matched. `snapValue` in `validate-section.js` now drops a blank/null `video` value
instead of writing it.

## 2026-10-20 — Missed pages, dropped Figma text, destructive deep merge (FC-229)

- **Collection + Product pages never built.** The "Design" canvas had 72 visible children; `fetch-figma.js`
  capped every node at `MAX_CHILDREN` 40 and only set `truncatedChildren: 32`, which nobody read, so the
  two page frames past #40 were invisible. DOCUMENT/CANVAS/SECTION listings are now never capped, and any
  cap prints a stderr WARNING.
- **PDP delivery-tile text vanished.** `MAX_DEPTH` 12 cut TEXT nested 13+ levels deep. The cut parent then
  had "no text" and was pruned as `decorative`, so 8 real labels disappeared with no sign. Now
  `MAX_DEPTH` is 30 and a depth-capped node is never decorative (`depthCapped`, plus a WARNING).
- **Dynamic source broken by sanitizer.** `validate-section.js` wrapped a richtext `{{ closest.product.description }}`
  in `<p>`, which breaks the binding. Bare `{{ … }}` values are now left as-is.
- **`apply-section … merge` wiped nested theme blocks.** It merged one block level only, so a patch for
  one deep block (product-three-columns > product-information > details > group > payment-methods)
  replaced 95 blocks with 5. `mergeSectionObjects` now recurses through every block level.

## 2026-10-20 — Silent settings_data rejection (FC-229)

Every color scheme, global color and font from general config was missing on the live theme. Shopify
had rejected the whole `config/settings_data.json` because of one font handle: `eb_garamond_n7`
(real: `ebgaramond_n7`). Three gaps let it through:
- `check-font-name.js` only knew family names, and setup.md said the handle is the underscored
  family name — wrong for EB Garamond. `src/shopify/shopify-fonts.json` now carries every family's
  real handles (`scripts/shopify/refresh-fonts.js` regenerates it), checked by `src/shopify/fonts.js`.
- Nothing validated font_picker values on write. `update-settings.js` and `apply-section.js`
  (`validate-section.js`) now auto-correct fixable handles and refuse unfixable ones.
- The Shopify CLI exits 0 on "pushed with errors", so `push-theme.js` printed "Pushed". `pushFiles`
  now throws on a rejection and pulls the pushed files back to confirm live == local.

## 2026-10-06 — Repo restructure

Playbooks moved to `docs/playbooks/` (`SETUP.md` → `setup.md`, `AUTOTEST.md` → `auto-test.md`,
`SMOKE-TEST.md` → `smoke-test.md`, `TEST-SCOPE.md` → `test-scope.md`); `theme-refs/` →
`theme-profiles/`; pulled themes `theme/` → `themes/`. Scripts grouped by area — old → new:

| Old `scripts/…` | New `scripts/…` |
|---|---|
| `figma-fetch-node.js` / `figma-fetch-multi.js` | `figma/fetch-node.js` / `figma/fetch-nodes.js` |
| `figma-fetch-image.js` / `figma-fetch-icon.js` | `figma/render-images.js` / `figma/export-icon-svg.js` |
| `figma-color-schemes.js` / `figma-section-facts.js` | `figma/resolve-color-schemes.js` / `figma/extract-section-facts.js` |
| `pull-theme.js` / `push-theme.js` / `read-theme-file.js` | `shopify/` (same names) |
| `read-section-schema.js` / `apply-section.js` / `migrate-block-keys.js` / `check-font-name.js` | `shopify/` (same names) |
| `read-settings-current.js` / `update-settings-current.js` | `shopify/read-settings.js` / `shopify/update-settings.js` |
| `fetch-shopify-collections.js` | `shopify/fetch-collections.js` |
| `validate-template-types.js` / `validate-section-values.js` / `validate-text-provenance.js` | `validate/template-types.js` / `validate/section-values.js` / `validate/text-provenance.js` |
| `screenshot-theme-page.js` / `check-computed-style.js` / `measure-gap.js` | `storefront/screenshot-sections.js` / `storefront/check-computed-style.js` / `storefront/measure-gap.js` |
| `build-verify-gallery.js` / `log-to-sheet.js` | `report/build-gallery.js` / `report/log-to-sheet.js` |
| `format-test-sheet.js` / `embed-images-in-sheet.js` | `report/format-sheet.js` / `report/embed-sheet-images.js` |

Entries below still describe the bugs as they happened; file names in them were updated to the new
paths.

## 2026-10-06 — Section names matched by code (`figma/match-section-names.js`)

Picking the section file was a per-section judgment call even when the Figma layer name was the
admin name with a typo or plural off. The new script matches every page section's layer (and
component) name against the theme's real admin names after normalizing case, accents, plurals,
"w/" = with, typos (1–2 letters), trailing numbers and `[M]` markers, and checks template
restrictions (including `main-*` sections, allowed only where the theme's own templates use them).
Results on real files: FC-223 (Eurus) exact 32 / similar 4 / ambiguous 0 / none 1; FC-215 (Eurus,
mobile + desktop templates) exact 46 / similar 13 / ambiguous 0 / none 3 — every `none` is a
"Frame 2147…" layer or the PDP breadcrumb strip. Maximize was checked offline against
component names from its notes (its Figma files were rate-limited, see below).

- New `src/shopify/section-catalog.js` keeps every section incl. duplicate admin names; the older
  `buildSectionNameIndex` in `audit-section.js` is a name → type Map, so of Eurus's two "Collection
  banner" files only one survives there.
- The Eurus §3 near-twin table moved into `theme-profiles/eurus/section-hints.json`; Maximize got
  its own (`Collection list` vs `Collections list` differ by one letter, so the confirmed
  Showcase / Brand / Custom stat counter → `section-collections-list` mappings are aliases).
- Figma rate limits: FC-222 / FC-224 returned 429 with `Retry-After` ≈ 94 h
  (`x-figma-plan-tier: pro`, `x-figma-rate-limit-type: low`) on the first request of the day, while
  FC-223 in another team answered normally. The script waits and retries a short 429 but stops on
  a long one.

## 2026-10-06 — Eurus profile rewritten to the Maximize layout

`theme-profiles/eurus/notes.md` was a chronological log (topic sections plus "Confirmed in FC-215 /
FC-223 / FC-232" appendices, with later notes correcting earlier ones). It is now organized by setup
step like Maximize's (§1 Figma shape … §8 not verified), each rule stated once in its final form.
`section-templates.md` became `section-templates/<type>/<slug>.json` + `_index.json` (8 templates,
all sanitize-clean against two real Eurus themes). setup.md step 0 now says how to add to a
profile so it doesn't drift back into a log. The history the notes used to carry:

- **"One universal font formula" was over-generalized.** Verified only on
  `blocks/heading.liquid` / `rich-text.liquid`, then assumed theme-wide. A slideshow title rendering
  too small led to a grep across 8 pulled copies, which found per-block mobile ratios (0.5 / 0.7) and
  two different desktop constants → `sectionOverrides` keyed by section + block type.
- **Repeated-card titles used the wrong formula for 5 build sessions (traced in FC-223).** Only one
  `heading` category existed, so card titles silently got it (70% instead of 110% for a 16.8px
  title). Fixed by the separate `titleBlock` category in `font-scale.json`.
- **A hand-solved size dropped the mobile ratio (FC-223):** 23.8px at base 110 solved to 60% instead
  of 100%. Auto-apply corrected it; the rule is now "let auto-apply run first".
- **"Media with text" was force-split ~7 times in one build (FC-223)** into media-gallery / collage /
  multicolumn, although `image-with-text` (admin name "Media with text") covered it and the
  ambiguous-name audit flagged it every time.
- **`main-collection-banner` was first documented as having no description at all;** it does have
  a layout-only `description` block.
- **Product-card title/price constant × 0.144 was the mobile value only (FC-215);** desktop is × 0.16.
- **Corrected during the rewrite, from reading `sizeFieldSlots` in `src/shopify/audit-section.js`:**
  the old notes said auto-apply never touches `main-product` `feature_icon` `heading_size`. It does
  (any range field named `heading_size` matches) and applies the `heading` formula, while the real
  formula is `text`. Likewise `image-with-text`'s `heading` block field `heading_base_size` *is*
  auto-applied. Not yet observed in a build.

## Fixed bugs

### 2026-07-20 — `number` schema type silently corrupted to `""`

`src/shopify/validate-section.js`'s `snapValue()` had no case for schema `"type": "number"` (a
real, distinct Shopify type — free numeric input, no min/max/step, used e.g. by `announcement`'s
`end_year`). It fell through to the generic string catch-all, which treats any non-string as "a
number that slipped into a string-only field" and resets it to `""`. Writing a real number (e.g.
`end_year: 2026`) into a `number` field via `shopify/apply-section.js` silently corrupted it to an empty
string, which passed `validate/template-types.js` too (that script had the identical gap — only
`range` was checked for being numeric) and only surfaced as a real `shopify theme push` failure
("Setting 'end_year' must be a valid number") — reported 3 times before being root-caused.

Both files now handle `number` explicitly (clamped/coerced like `range`, minus the min/max/step).

**Rule that exists because of this** (see CLAUDE.md §5): whenever a section schema has a field
typed `"number"` (grep the raw `.liquid` file for `"type": "number"` — don't assume "range" is the
only numeric type), verify after writing that `validate/template-types.js` actually still reports
the real value type by spot-checking the written JSON directly — a clean validator run is not proof
if the validator itself has a blind spot for that type.

### 2026-07-20 — Figma decorative-pruning bug (`figma-decorative-pruning-bug`)

`src/figma/fetch-figma.js`'s decorative-prune heuristic used to fire on ANY container node with no
TEXT/IMAGE found in `out.children` — but at a capped `depth`, `out.children` is only a partial
view, so real content sitting deeper than the requested depth looked identical to a genuinely empty
icon and got silently deleted. Confirmed on a live file: three full mobile page frames, a popup's
own heading/body/CTA copy, and an entire header hamburger-menu flyout all vanished during ordinary
depth-2-to-4 discovery scans this way.

Fixed by only applying the prune on unlimited-depth fetches; a capped-depth fetch now sets
`needsDeeperFetch: true` instead and keeps whatever partial children it has.

**Rule that exists because of this** (see CLAUDE.md's `figma/fetch-node.js` bullet): never trust a
`decorative: true` you see in an OLD cached JSON file fetched before this fix landed — re-fetch it.
Any `needsDeeperFetch: true` (or old `decorative: true`) on a node whose box is clearly bigger than
an icon (rule of thumb: bigger than ~60×60px) is almost certainly real content — re-fetch that exact
node at full depth before concluding it has nothing to configure.

### 2026-08-05 — `image_picker` filenames used raw Figma layer names, spaces and all

The rule (CLAUDE.md / setup.md) used to say "use the Figma layer's own name, verbatim — do NOT
slugify/lowercase/hyphenate it," on the theory that Figma's own Export names the downloaded file
after the layer as-is, so matching it exactly (including spaces/parens/emoji) was the safest way to
guarantee a merchant's uploaded file matched. In practice this produced real
`shopify://shop_images/<filename>` values with literal spaces (e.g. `Social image 2.png`,
`Image Ratio (1).png`) — fragile in ways a plain "verbatim" rule didn't anticipate (raw spaces don't
reliably round-trip through every upload path/URL context).

**Rule updated**: filenames are now sanitized, not verbatim — replace every run of non-alphanumeric
characters (spaces, `()`, `-`, `–`, `/`, emoji, punctuation, ...) with a single `_`, trim leading/
trailing `_`, keep case as-is (still no lowercasing/rewording). E.g. `"Image Ratio (1)"` →
`Image_Ratio_1`. The merchant-facing instruction changed to match: export the layer from Figma (file
downloads with the original, unsanitized name), then **rename it to the sanitized form** before
uploading — a small manual step, but a far more reliable one than hoping a raw space survives
untouched everywhere. No code enforces this (it's a manual-construction rule the orchestrator/
subagents follow when writing `image_picker` values, not a script) — see setup.md's "image_picker
fields ARE pre-filled" bullet for the full current wording.

This was a docs/convention-only fix — no script or `src/` code changed, since none ever implemented
filename construction in the first place (confirmed: `shop_images` only appeared in setup.md and
ONBOARDING.md prose before this fix; the repo's only `slugify()` is in
`src/shopify/audit-section.js`, used for section-file name matching, unrelated to image filenames).

### 2026-10-01 — Maximize support exposed seven write-path/fetch gaps

Found while porting the Maximize team's old skills (see `theme-profiles/maximize/notes.md`) and
dry-running their listing variants plus a real FC-161 section through `shopify/apply-section.js` on a local
copy of Maximize 1.9.0. All of these were theme-agnostic code bugs, not Maximize quirks:

1. **Schema tag matched literally.** `extractSchema` looked for exactly `{% schema %}`. Maximize
   ships `{% schema  %}` (two spaces), so `section-items-list` threw "No sections/… exists" and
   `_items-list` lost every setting. The tag is now matched by regex. `//` comments inside schema
   JSON (Maximize's `header.liquid`) are stripped too, string-aware. Every schema in both Maximize and
   Eurus now parses.
2. **Theme block referenced by type was treated as an empty inline block.** A section schema listing
   `{ "type": "_items-list" }` (no inline `name`/`settings`) means "the blocks/_items-list.liquid
   theme block". It's now resolved from that file.
3. **Nested blocks were never validated.** Only top-level blocks were checked. Theme blocks nest 3–4
   levels deep in Maximize builder sections. `sanitizeSection` and `validate/template-types.js` now
   recurse, each level checked against its parent block file's schema. On Maximize's own demo
   templates this cut 182 reported issues (121 false positives) to 61 real stale values.
4. **Static blocks were renamed.** A `"static": true` block's key is the id the Liquid renders it by
   (`content_for 'block', id: 'header-static'`). The key rewrite renamed it, so the block would stop
   rendering. Static blocks are now never renamed (template-section.js and shopify/migrate-block-keys.js) and
   are accepted without being listed in the parent's `blocks`.
5. **Generated keys weren't Shopify's shape.** Shopify drops a leading `_` and turns hyphens into
   underscores (`group_izU6KH` for `_group`, `media_gallery_KkKjH8` for `media-gallery`). Real
   Shopify keys like `group_izU6KH` were flagged as invented and churned. New keys now use Shopify's
   shape. The old `<type>_<6>` shape is still accepted, so nothing already written gets renamed.
6. **Figma padding sides equal to 0 were lost.** The REST API omits a padding side that's 0. Only
   `paddingLeft` was checked, so a 0 left side dropped the whole padding object, and a 0 bottom stayed
   `undefined` and was never written. Missing sides now default to 0.
7. **App blocks were silently deleted.** A block like `shopify://apps/judge-me-reviews/…` in a parent
   that allows `@app` was dropped as an unknown type. Re-writing a real Eurus `main-product` lost its
   Judge.me badge and Rapi bundle blocks this way (11 sections across the pulled Eurus themes). App
   blocks now pass through unchanged, and their keys are never renamed.

Added alongside: `component`/`variableModes` on fetched nodes, `figma/resolve-color-schemes.js`, deep-merge
in `shopify/update-settings.js` (patching `color_schemes` used to replace the whole object, and
promoting a preset-string `current` was a shallow copy that would have rewritten the preset too),
and a per-theme mobile padding ratio (`theme-profiles/<theme>/padding.json`) with step snapping.

## Other real mistakes from past sessions (not code bugs — judgment errors, still worth avoiding)

- Picked `email-signup-banner.liquid` for a homepage newsletter section without checking
  `enabled_on`/`disabled_on` — it's password-page-only, broke on push.
- Guessed built-in preset icon names (`award`, `check-mark`, ...) instead of exporting the real
  Figma vector for a `custom_icon` (SVG) field, even though the export tool was available the whole
  time.
- Set a heading/breadcrumb alignment to "left" because the individual TEXT node's `font.align` said
  "LEFT", when the actual centered block (measured via parent-box gaps) was dead-center.
- Wrote `""` into `product_list`/`collection_list`-type fields (Shopify requires an array) — passed
  local checks silently because `sanitizeSection` only checked range/richtext/select at the time;
  fixed in `src/shopify/validate-section.js` to check every real schema type.
- Picked `product-attribute-table.liquid` for a static ingredient name/description table — the real
  schema needs actual Shopify product/metafield references per block, not free text; the design
  needed `product-specifications.liquid` instead, whose blocks are real free-text rows.
- Read the ENTIRE `main-product.liquid` file (15,000+ lines, ~200K tokens in one subagent call) just
  to configure a handful of blocks a design actually used out of its ~35 available types —
  `shopify/read-section-schema.js`'s two-phase index-then-detail flow exists specifically to avoid this.
- Mobile header/menu icon (hamburger) is not a real Figma-driven config target — it renders by
  default on mobile regardless of settings; any header-group "icon style" field only affects
  desktop. The only real content inside a mobile menu flyout is the actual link labels (→ Shopify
  navigation linklist, not a section setting) and anything unrelated to icon/open-close behavior.

## Token-cost investigation (2026-07-20)

A single 3-page theme build (General Config + Header/Footer/Overlay + 22 page sections via parallel
subagents) measured at ~1.75M tokens summed across the 22 subagents alone, likely ~2.2-2.5M total
including orchestrator overhead and retried/interrupted agents — found to exceed a Pro plan's
per-task budget. Root causes identified and partially fixed:

1. **Schema re-read redundancy**: every icon-picker `select` field repeats the same ~80-option
   preset list verbatim — measured 26% of one real section's phase-2 schema payload. Fixed:
   `shopify/read-section-schema.js` now compresses this to a short note (see CLAUDE.md). Also drops
   `header`/`paragraph` doc-only entries (no `id`, never writable). Measured 61% size reduction on
   `main-product`'s schema with zero field-id loss.
2. **Pretty-printed JSON overhead**: every Figma/schema fetch script was outputting 2-space indented
   JSON meant for human terminal reading, but these outputs are only ever read by Claude (directly
   or via a file an agent Reads) — indentation is pure whitespace with zero information value.
   Fixed: `figma/fetch-node.js`, `figma/fetch-nodes.js`, `shopify/read-section-schema.js`,
   `shopify/read-settings.js` now output minified JSON. Measured 63-72% size reduction, byte-identical
   after `JSON.parse` either way.
3. **Not yet fixed** (architectural, not script-level): 22 separate subagents each re-read schema/
   Figma data independently even when several share identical content (e.g. 3x "Email signup" with
   byte-identical text across pages); a single subagent's own conversation carries its early tool
   results (Figma JSON, schema) through every remaining turn, multiplying their effective cost by
   however many turns remain. These would need either consolidating near-duplicate sections into
   fewer agent dispatches, pre-fetching shared schema once at the orchestrator level instead of
   per-agent, or restructuring section configuration as a multi-stage pipeline (separate short-lived
   agent per stage) so large early reads don't ride along through a long tail of later turns.

## New capabilities added (2026-07-20)

- `figma/render-images.js` — renders real PNG screenshots of Figma nodes (not just JSON), added after
  repeated alignment/carousel/column-count mistakes from JSON-only inference. See CLAUDE.md for
  workflow integration (step 1 discovery cross-check, step 5 per-section visual reference).
- `shopify/fetch-collections.js` — fetches a store's real collection list via the storefront's
  public `/collections.json` endpoint (with storefront-password bypass support), so `collection`
  reference fields can be matched against real data instead of always left blank. Verified against
  a real password-protected store and a real live store on a custom domain. See CLAUDE.md for the
  matching-confidence rule and the "don't mix collection data across different stores" gotcha (hit
  once during testing — a collection handle only resolves within the same store it came from).
