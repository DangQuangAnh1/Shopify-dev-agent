<!-- sda copy of agent-setup-theme docs/playbooks/setup.md (commit 7bfc5b3), trimmed for the Shopify Dev Agent.
REMOVED: Trigger, Prerequisites (pull-theme / Sheet / chat password), step 7 Report, Setup2 smoke test,
fetch-collections (storefront password via chat), pull-theme / push-theme and both auto-push blocks.
KEPT: the script catalogue, steps 0-6 (Figma reading, section matching, section config, validation),
and "Known real mistakes". -->

> **Agent overrides (win over anything below):**
> - Run scripts from the agent root as `node .claude/skills/sda-figma-build/figma-theme/scripts/<dir>/<file>.js …` and add
>   `--theme-dir=jobs/<JOB>/work` to every script that takes `<store> <themeId>`: the theme lives in the job's work
>   dir pulled by `bash scripts/theme-pull.sh`, not in `themes/<store>/<id>/`.
> - Scratch files (Figma JSON, section payloads, PNGs) go to `jobs/<JOB>/figma/`, reused for the whole job.
> - Never push from this playbook (see the two "Do not push here" notes). Never pass or ask for a storefront password.
> - Collections / products for a block: read only, from the theme / admin (docs/shopify-admin-api.md) or ask via PMS.
> - Maximize colors / tones / type scale: `figma/plugin/read-maximize-tokens.figma.js` is Figma Plugin API code run through
>   the Figma MCP `use_figma` tool, which this agent does not have. A PERSON runs it in Figma and attaches the JSON dump
>   to the task (→ `jobs/<JOB>/input/`); the agent only runs `figma/resolve-color-tones.js` on that dump. No dump →
>   leave Store colors / tone settings unchanged, list them as guesses in the handoff and ask for the dump.

# AI Support Theme — Figma → Shopify page build playbook

**This is the Auto-SETUP playbook** (build/reconfigure a theme's pages from Figma). It's read on
demand from `CLAUDE.md` — the file Claude Code auto-loads into every session regardless of task —
only when a message actually triggers Auto-setup (see Trigger below); this keeps an Auto-test session
from paying the token cost of loading a 7-step build playbook it never uses. A separate, independent
task — verifying an already-built theme against Figma and logging results to the team's tracking
sheet — has its OWN playbook in [`auto-test.md`](auto-test.md), read on demand the same way. The two
never run together in the same pass.

This project builds/reconfigures a Shopify theme's pages from a Figma design. A Claude Code session
performs every step itself, using the CLI tools in `scripts/` — this entire file is that playbook.
Follow it top to bottom in a fresh session — don't ask the user to re-explain the process each time.

## The scripts you have (all in `scripts/`, all read `.env` themselves)

- All `scripts/figma/*`/`shopify/read-section-schema.js` output is **minified JSON, never pretty-printed**.
  This is read by Claude (directly or via a file an agent Reads), never scanned line-by-line by a
  human in a terminal — 2-space indentation on a deeply-nested Figma tree is pure whitespace with
  zero information value, measured at ~63-72% of a real fetched section's file size. If you need to
  eyeball one yourself for debugging, pipe it through `node -e "console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')),null,2))"`
  rather than asking the fetch scripts themselves to pretty-print by default (Node is the only
  runtime this project depends on — don't reach for python/python3, it's not guaranteed to be
  installed). (This does NOT apply to the actual theme files under `themes/<store>/<themeId>/` —
  `templates/*.json`, `config/settings_data.json`, etc. stay pretty-printed, matching Shopify CLI's
  own convention and staying readable for a human opening them in an IDE or reviewing a git diff.)
- `figma/fetch-node.js "<url>" [depth]` — fetch one Figma node's full design JSON to stdout.
  Omit depth for a single small section; pass 2-8 for a whole-file/whole-page shallow scan.
  **Reading the result when `depth` was passed:** any container node that comes back with
  `"needsDeeperFetch": true` means the API's own depth cutoff stopped before reaching that node's
  real content — it is NOT confirmed empty, just not-yet-resolved. Never skip a node on the strength
  of this flag; re-fetch that specific node (deeper `depth`, or omit `depth` entirely if it's small)
  before deciding it has nothing worth configuring. Only `"decorative": true` (which the tool only
  ever sets on an unlimited-depth fetch, where the whole subtree was actually walked) means "real
  vector/icon artwork, genuinely nothing else in here, safe to leave as a flat stub." Rule of thumb:
  a flagged node whose box is clearly bigger than an icon (bigger than ~60×60px) is almost certainly
  real content, not decoration. Never trust a `decorative: true` in an OLD cached JSON file fetched
  before this behavior existed — re-fetch it. See `CHANGELOG.md` for the full bug history.
- **Two extra fields on fetched nodes, when present:** `component: { name, variant }` on an
  INSTANCE — `name` is its component SET's design-system name (stable even when the instance layer
  was renamed), `variant` is the designer's explicit variant choice (e.g. `{ "Property 1": "Promotion
  Grid 2x1" }`); and `variableModes` — the variable-collection mode this node switches its subtree
  to (raw mode ids — on Maximize a color-tone / section-width / type-scale switch; REST can't name the
  modes, so Maximize reads them through its Plugin API dump instead). Both are configuration
  signals, not noise — see the theme's notes file for how that theme uses them.
- `figma/fetch-nodes.js <list-file> <out-dir> [depth]` — batch-fetch several sibling nodes from
  the SAME file in one Figma API call (list-file: lines of `key|url`). Always prefer this over N
  separate `figma/fetch-node.js` calls when you already know you need several sections' data.
- `figma/export-icon-svg.js "<url>" [expectedWidth] [expectedHeight]` — export ONE icon/vector node as
  real, normalized SVG (for any schema field labeled "Custom icon (SVG code)"). **Never** substitute
  a guessed built-in preset icon name when a schema has this field — always export the real vector.
  **The url's node-id must be the OUTERMOST icon container (the node flagged `"decorative": true` by
  the fetch tools), never an inner child VECTOR/path.** Confirmed real bug: exporting a child path
  instead of the whole icon group produced a small, wrong-looking SVG fragment (~44% the real byte
  size, a completely different `viewBox` aspect ratio) that still "looked like a valid icon" to a
  quick glance. Pass the real node's own `box.width`/`box.height` (already in the section JSON you
  fetched before ever calling this) as the 2nd/3rd arg — the script then compares the exported SVG's
  own `viewBox` aspect ratio against them and warns loudly on a mismatch, catching exactly this
  failure mode instead of relying on you noticing a wrong-looking icon by eye.
- `figma/render-images.js <list-file> <out-dir> [scale]` — batch-render one or more Figma nodes as
  real PNG screenshots (same list-file format as `figma/fetch-nodes.js`; a single-line file renders
  just one node). Use this to actually SEE a section, not just read its JSON tree — column count,
  whether a pagination-dot strip means a real carousel, true center/left/right alignment, are all
  things the JSON-only pipeline can only infer indirectly (box-gap math, layer names) and gets wrong
  often enough that this project's own past-mistakes list is full of alignment/carousel misses. This
  does NOT replace `figma/fetch-node.js`/`figma/fetch-nodes.js` — exact text, hex colors, and every
  written setting still has to come from the JSON data, never guessed off pixels. Use images as a
  visual cross-check alongside the JSON, at two points in the workflow:
  1. **Step 1 (discover file structure):** render each page's own top-level children (the same
     nodes you're about to list from JSON) and count how many distinct visual blocks you actually
     see. If the image shows more blocks than the JSON's top-level children list, something is
     missing from the JSON side (a `MAX_CHILDREN` truncation, a node visibility quirk, etc.) —
     investigate before finalizing the section list, don't just trust the JSON count.
  2. **Step 5 (fetch full data, configure):** render each confirmed section's own node ALONGSIDE
     its Figma JSON, and hand both files to whichever subagent (or yourself) configures it. Read the
     image first for layout facts (columns, carousel yes/no, alignment), then use the JSON for exact
     content/values — never the reverse, and never skip the JSON in favor of eyeballing the image for
     text/colors.
  A single very tall page frame (e.g. a long mobile homepage) renders as one extremely tall/narrow
  image that gets downscaled illegibly by the viewer — don't render an entire page as one image.
  Render each already-identified top-level child/section node as its own separate image instead
  (one call, many node ids, same batching this script already does) — every section's own frame is a
  reasonable, legible aspect ratio on its own.
- `figma/extract-section-facts.js <sectionJsonFile>` — pre-computes, BY CODE (zero model reasoning,
  near-free), the handful of facts a developer would read off a Figma section at a glance:
  background color, column count (only when genuinely unambiguous — see below), padding/itemSpacing
  (real auto-layout ground truth, same source `figma/render-images.js`'s own alignment work already
  reads), and real `primaryAxisAlign`/`counterAxisAlign` (Figma's own auto-layout alignment property
  — read this DIRECTLY instead of inferring alignment from box-gap math whenever a section has
  `layoutMode` set; box-gap math is still the fallback for a `layoutMode: "NONE"` frame, which has no
  such property). Run this on a section's own already-fetched JSON (full depth) right after step 2 of
  the fetch pipeline, BEFORE handing the section to a configuring subagent — hand the subagent this
  SMALL flat facts object first, and only the full raw JSON as a fallback for whatever this script
  flagged as ambiguous (or for genuinely deep detail — icons, block-level content — it was never
  meant to cover). **Every fact carries a `confidence`: `"confirmed"` (trust it) or `"ambiguous"` (a
  `reason` string explains why the structure didn't match this script's assumptions — fall back to
  reading the raw section JSON, or the rendered PNG, for THAT SPECIFIC fact; never treat an ambiguous
  fact as if it were confirmed).** This is a FAST PATH for the clean/common case, not a universal
  replacement for reading real Figma data — confirmed real case this guards against: a mobile
  single-card carousel section's only `HORIZONTAL`-layout frame was one card's own internal badge
  row, not a repeated grid of cards; a naive "count children of the first HORIZONTAL frame found"
  would have silently reported a wrong column count, whereas this script correctly refuses to guess a
  `columns` value unless the section's OWN direct children (not some arbitrarily-nested frame) are
  structurally homogeneous in a `HORIZONTAL` layout. Same discipline for `background` (only trusts
  the section's own fill, or exactly one large covering child rectangle — multiple candidates or none
  at all → ambiguous, don't guess). **Deliberately does NOT compute full-width/contained, carousel
  detection, corner-rounding, or button style** — these are genuinely visual questions answered from
  the rendered PNG (see the vision-checklist bullet under step 5), not structural ones; an earlier
  version of this script tried to infer full-width from comparing `box.width` to the page's own
  width, which is a confirmed real bug (Figma auto-layout sections always stretch to their parent's
  width and use `padding` for margins, so that ratio is ~1.0 for every section regardless of how
  visually contained it is) — removed, not worth re-attempting in code.
- `figma/plugin/read-maximize-tokens.figma.js` + `figma/resolve-color-tones.js <dump.json> [...]
  --schema <theme>/config/settings_schema.json` — for a theme whose Figma color system lives in
  VARIABLE COLLECTIONS (Maximize — see its notes file §2a). The first is NOT a Node script: it is
  Plugin API code passed as `use_figma`'s `code` (Figma MCP; load the `figma-use` skill first), which
  dumps the Store-colors preset values, every page section's color tone / section width, and the
  type-scale modes — values per mode can't be read over REST without an Enterprise plan. The second
  maps that dump to setting ids (via `theme-profiles/<theme>/figma-color-map.json`) and prints a
  `settingsPatch` ready for `shopify/update-settings.js`, the per-section `pages` table, and
  `warnings`/`unknownIds`/`unmapped` that must be read before writing.
- `figma/match-section-names.js <store> <themeId> "<figma-url>" [--template "<page>=<template>"] [--table]`
  — matches every page section's Figma layer name (and component name) against the theme's REAL
  admin section names, after normalizing case, plurals, typos, trailing numbers and `[M]`-style
  markers. Takes the 'Template' frame, a whole Figma page, or one page frame. Each section comes back
  `exact` / `similar` / `ambiguous` / `none`, with the allowed-on-this-template check, the placement
  (template vs. header/footer group), near-twin names to also consider (Testimonials → Testimonial
  with cards), and the theme profile's `section-hints.json` hints. Run it once in step 3 (below).
- `shopify/fetch-collections.js` — **not copied** (it takes a storefront password from the chat). Get real
  collection handles read-only from the store admin (docs/shopify-admin-api.md, query only) or ask via PMS.

- `shopify/read-theme-file.js <store> <themeId> <file-key>` — read a local theme file with every `t:...`
  translation key already resolved to real English text. Use this for markup/logic (`.liquid`
  render code above `{% schema %}`), `locales/*.json`, `config/settings_schema.json` — anything
  that isn't "give me a section's schema" or "give me the live theme settings", which each have
  their own cheaper dedicated script (below) — **never** `shopify/read-theme-file.js` on
  `config/settings_data.json`, see the two settings scripts below.
- `shopify/read-settings.js <store> <themeId>` / `shopify/update-settings.js <store> <themeId>
  <patchJsonFile>` — read/patch ONLY the theme's live (light-mode) settings, never the whole
  `config/settings_data.json` file (which also carries N full preset objects, each nearly as large
  as the live settings themselves — on a real theme this was 84% of the file's bytes for something
  a colors/typography sync never needs). See step 2 below for the full usage pattern, including how
  these transparently handle a never-customized theme's `"current"` being a bare preset-name string
  instead of a real object. A plain-object value in the patch (e.g. a theme's `color_schemes`) is
  deep-merged, never swapped in whole — untouched nested keys stay as they were.
- `shopify/check-font-name.js "<family name OR full handle>"` — validates a font against Shopify's own real
  font_picker library (`src/shopify/shopify-fonts.json`, store/theme-independent). Accepts either a
  bare family name as read off a Figma Typography specimen (e.g. `"Questrial"`) OR a full handle
  exactly as it's actually stored in `settings_data.json` (e.g. `"poppins_n4"`,
  `"playfair_display_i7"`) — parses the trailing `_[ni][1-9]` off a handle automatically before
  looking up the family, so you can check either form the same way. **Always** run this before
  writing any `font_picker` value — see step 2's dedicated note for why neither local validation nor
  Shopify itself reliably catches a typo'd or genuinely-unavailable font name otherwise.
- `shopify/read-section-schema.js <store> <themeId> <sectionType> [blockType ...]` — the ONLY way to read a
  section's `{% schema %}`. **Never** use `shopify/read-theme-file.js` on a `sections/*.liquid` file just to
  see its settings/blocks — that reads the WHOLE file (markup + schema together), and for a section
  with many block types (e.g. `main-product.liquid` defines ~35) the schema alone can be 10,000+
  lines; reading it in full every time is pure waste when a given Figma design only ever uses a
  handful of those block types. Read this two-phase instead:
  1. **Phase 1 — index (call with no block-type args):** returns the section's own top-level
     `settings` array in full (always small) PLUS just the LIST of available block types (`type` +
     admin `name` + how many fields each has) — no per-block field details yet. Compare this list
     against what the Figma design actually shows and decide which block types this design needs.
  2. **Phase 2 — detail (call again, passing only the block type names you decided you need):**
     returns the same section settings PLUS the FULL field definitions for ONLY those requested
     block types. Never request a block type "just in case" — only the ones you already matched to
     something visible in the Figma frame.
  On a small section (few block types total) this two-phase split still costs almost nothing extra
  and is never worse than a one-shot read — always use it, not just for the obviously huge files.
  **Icon-picker `select` fields (the ~80-value preset icon list) come back pre-compressed** to just
  `{ type, id, label, default, iconPickerNote }` — the options array itself is never repeated (it's
  identical across every icon field in this theme; measured 26% of one real section's entire
  phase-2 payload, all from this one static list copy-pasted per field). This loses NO information
  you actually need: per §5's own rule, a real exported `custom_icon` SVG always overrides whichever
  preset this field holds at render time, so the field's value only ever needs to be non-`"none"`
  (e.g. `"another_icon"`) — you never need the full option list to decide that. Only pick a real
  preset name from it (truck, gift, heart, star, leaf, award, ...) in the rare case where no Figma
  vector exists for that icon at all. `header`/`paragraph` schema entries (no `id` — pure Theme
  Editor UI text, never a writable field) are dropped from the output for the same reason: zero
  configuration information, never worth the tokens.
- `shopify/apply-section.js <store> <themeId> <template> <sectionKey> <sectionJsonFile> [positionAfter] [figmaDataFile] [merge]`
  — the ONLY way to write a section into a `templates/*.json` file. Runs the real
  `sanitizeSection` (type/range/select auto-correction) + `auditSectionAgainstFigma` (Figma
  cross-check, when `figmaDataFile` given) pipeline — never hand-edit template JSON with a raw
  `fs.writeFileSync`/Edit tool, you'll skip this validation.
  **`sectionKey` for a BRAND-NEW section is only a type hint, not the key that gets written.** Real
  Shopify section keys always look like `<type>_<random6>` (e.g. `multicolumn_rxMYDJ`) — the Theme
  Editor's own section deep-linking depends on that exact shape, and a plain descriptive key (e.g.
  `text_columns_3`) breaks it. `upsertTemplateSection` (`src/shopify/template-section.js`) enforces
  this: any `sectionKey` not already present in the template's own `sections` map gets silently
  rewritten to a real `<type>_<random6>` key (Shopify's own shape: hyphens → underscores, leading
  `_` dropped — type `media-gallery` → `media_gallery_KkKjH8`, theme block `_group` →
  `group_izU6KH`) before anything is written — pick whatever readable
  key you like when calling this for a new section, but then **read the printed result's own
  `"sectionKey"` field** to learn the real key, and use THAT (not your original guess) for any
  later `positionAfter`/`merge` call targeting this same section. A key already present in the
  template (an update/reposition/merge call) is always kept exactly as passed.
  **The exact same rule applies one level down to every BLOCK key inside `blocks`/`block_order`** —
  a plain descriptive block key (e.g. `column_1`, `heading_1`) is not reliably editable in the Theme
  Editor either, same as a plain section key. You never need to pick real-looking block keys
  yourself: `upsertTemplateSection` auto-rewrites any block key that isn't already shaped like real
  Shopify output (`<blockType>_<random6>`) and isn't already present in that section's on-disk
  `blocks` map, updates `block_order` to match, and reports every rename as a `blockKeyRenames` map
  plus a note in the printed result. A `"static": true` block is never renamed — its key is the id
  the parent's Liquid renders it by (`{% content_for 'block', id: 'header-static' %}`), so renaming
  it would silently stop it rendering. Nested theme blocks (any depth) are validated against their
  own `blocks/<type>.liquid` schema — pick whatever readable key you like per block when writing the
  JSON, it gets replaced automatically. (This was a real gap until it was fixed — every block key
  written before the fix needed a one-off `scripts/shopify/migrate-block-keys.js` pass; see that script's own
  header for the safety caveat about NOT blanket-running it across a section-group file's untouched,
  theme-vendor-authored sections.)
- `validate/template-types.js <store> <themeId> [template ...]` — read-only, full type audit of
  every field in one or more templates against their real schema. Run this after EVERY batch of
  `shopify/apply-section.js` calls, no exceptions. Exit code 1 if anything's wrong. **This only catches a
  wrong TYPE (a string where a number belongs), never a wrong VALUE of the right type** — a plausible
  wrong number (e.g. `28` when the real Figma value is `80`) passes this cleanly. This is exactly the
  gap `shopify/apply-section.js`'s own padding/font-size auto-apply (see its entry above, and step 5) now
  closes AT WRITE TIME instead of relying on a separate check-then-retry pass — the two scripts below
  are for whatever that auto-apply doesn't cover (a theme with no `font-scale.json` yet, or a field
  this pattern-match genuinely can't recognize), not the primary correctness mechanism anymore.
- `validate/section-values.js <store> <themeId> <template> <sectionKey> <checksJsonFile>` —
  deterministic VALUE check: given a small JSON list of `{field, expected}`, reads what was ACTUALLY
  written into the template and fails loudly on any mismatch. **Confirmed real motivation**: comparing
  a real AI-Setup build against a developer's hand-corrected version of the exact same theme found
  ~17 wrong padding values and 7 wrong heading-size values in ONE build — this is what exposed the gap
  that `shopify/apply-section.js`'s own auto-apply (above) now fixes directly, so on a theme WITH a verified
  `font-scale.json` this check should simply always pass (confirming the auto-apply worked, not
  fixing a guess after the fact). Still worth running on a NEW theme with no font-scale.json yet, or
  for any other computed-not-guessed value you've derived yourself outside the auto-apply's coverage.
- `validate/text-provenance.js <writtenTextsJsonFile> <figmaTextsJsonFile> [minSimilarity]` — flags
  written text with no real match anywhere in the section's own fetched Figma text pool (the same
  `texts` array `figma/extract-section-facts.js` already collects). **Confirmed real motivation**: real
  AI-Setup output has fabricated a copyright line naming the THEME VENDOR ("Designed by Omni
  Themes"), a multi-paragraph invented brand story where the design had one real sentence, and a
  whole invented "Save $25 bundle" upsell in place of a real ingredient list — content a human
  reviewer has to catch by re-reading every section by hand today. Run this on every section with a
  long text/richtext field (short strings like a button label are skipped automatically — too short
  to check meaningfully). A flag is a signal to re-verify by hand, not an automatic rejection — see
  the script's own output for why a specific string was flagged.
- Pull: `bash scripts/theme-pull.sh <store> <theme_id> jobs/<JOB>` (agent script, git baseline in `work/`).
- Push: never from this playbook — see the agent overrides at the top.

Put scratch files (fetched Figma JSON, section JSON payloads) in your scratchpad dir, never in
`scripts/` or the repo.

## Step-by-step

### 0. Check for theme-specific notes — before anything else

Once the theme is pulled (Prerequisite #3), read its own self-identifying `theme_name` — the FIRST
entry of `config/settings_schema.json`'s array:
```
node -e "console.log(JSON.stringify(require('./themes/<store>/<themeId>/config/settings_schema.json')[0]))"
```
If a matching `theme-profiles/<slugified-theme-name>/notes.md` file exists in this repo (e.g.
`theme-profiles/eurus/notes.md`), **Read it now, in full, before step 1.** Not split per version — every
run always works against the latest pulled version of the theme. This is where real,
previously-VERIFIED theme-specific quirks live (exact field enums, font-size scale formulas, known bugs, per-theme conventions) —
kept OUT of this always-read file specifically so a session configuring a DIFFERENT theme never
pays to load quirks that don't apply to it (the same reasoning that split `setup.md`/`auto-test.md`
out of `CLAUDE.md` in the first place). If no matching file exists for this theme, that's
completely normal for a theme not yet encountered — skip and continue, don't try to construct one
speculatively. When a Setup run discovers a genuinely new, confirmed (not guessed) theme-specific
quirk worth keeping, add it to that theme's own notes file (create the file/folder if this is the
first time) rather than writing it into this shared file. **How to add it, so profiles stay
organized instead of growing a log:**
- Put the finding **into the existing topic section** it belongs to (Figma shape, general config,
  section identification, colors, templates, section facts, auto-apply misfires). Never append a
  "Confirmed in FC-xxx" section at the end of the file.
- If it contradicts an existing rule, **replace that rule in place** — no "the note above was
  wrong". The story of the mistake, if worth keeping, goes in `CHANGELOG.md`.
- Anything code can use (a formula, a field mapping, a reusable section JSON) goes in the profile's
  data files (`font-scale.json`, `section-hints.json`, `section-templates/`, `listing-variants/`, …), not prose.
- Not confirmed yet → the profile's "Not verified yet" section only.

**A theme's notes file can REPLACE parts of steps 1-2, not just add quirks.** Figma files for
different themes come from different design teams with different conventions — e.g.
`theme-profiles/maximize/notes.md` replaces step 1's 'General Config'/'Template' structure (Maximize
files keep page frames in a design section), step 2's Colors and font-size reads (Maximize keeps
Store colors, color tones and the type scale in Figma variable collections, read through
`figma/plugin/read-maximize-tokens.figma.js` + `figma/resolve-color-tones.js`), and adds component-variant-based section
identification. Where a notes file says it replaces a step, follow the notes for that part and this
file for everything else.

### 1. Discover the file structure

(The structure below is the Eurus-style layout. If step 0's notes file declares its own Figma file
shape — Maximize's does — use that instead for this step.)

This project's Figma files follow a standardized top-level structure that mirrors the Shopify Theme
Editor's own navigation. The names in single quotes below are LITERAL — match them as exact strings
(verify with the real `name` field, not a semantic guess), the same way you'd verify a code
identifier:

- **'General Config'** — a top-level page/frame containing exactly these named children, each
  mapping 1:1 to a real "Theme settings" tab in Shopify's Theme Editor:
  - **'Colors'** → Theme settings > Colors.
  - **'Typography'** → Theme settings > Typography.
  - **'Product card'** (singular — confirmed exact name) → Theme settings > Product cards (see
    step 2's dedicated note for this group's real fields).
  All three live in `config/settings_data.json`'s `current` object (via
  `shopify/read-settings.js`/`shopify/update-settings.js`) — none of them are page templates.
- **'Template'** — a top-level page/frame containing every real page (Homepage, Product page,
  Collection page, custom pages) — map each to its Shopify template file as before (home→
  `templates/index.json`, product→`templates/product.json`, collection→`templates/collection.json`,
  anything else→`templates/page.<slug>.json`). Each page inside 'Template' may further split into
  **'Desktop layout'** / **'Mobile Layout'** children — one of the two, or both, can be present;
  for now just detect and report which exist per page (deeper dual-viewport handling logic is still
  being finalized, don't build it out further until told to).
- **Header/Footer.** These are shared across every page, so configure them ONCE (from whichever
  page you read them from — Homepage if there's a choice) BEFORE any per-page template work, never
  re-derive them separately per page. They can show up in either of two real shapes — check for
  both, don't assume one:
  1. As their own standalone Figma section/group somewhere under 'Template' (naming varies — this
     project's own files have used both `'Header'` and `'Sections - Header group'` for the same
     thing; match by what's actually inside it — menu/logo/announcement-bar content — not by
     expecting one exact literal string for this one specifically).
  2. Nested as direct children INSIDE a page frame itself (e.g. a page's own "Announcement bar" +
     "Logo above, menu center" children for Header, a "Footer" child for Footer) — if no standalone
     group exists, this is where to look instead, same as earlier sessions handled it.
  Map to `sections/header-group.json` / `sections/footer-group.json` either way. **Always set the
  `header` section's own `enable_sidebar` setting to `false`** regardless of what the Figma design
  shows — this is a standing project rule, not a per-design judgment call.
- **'Overlay'** — 1 Figma section/group (found nested under 'Template') containing whichever
  overlay-type sections this specific design actually uses — confirmed real examples so far:
  `'Popup'`, `'Product labels and badges'` (multiple individual badge variants get merged into ONE
  frame like this, each variant becoming one block of that real section — don't treat each variant
  as its own separate section). `Quick view` is a plausible other example but confirm the REAL list
  actually present, never assume a fixed set. Maps to `sections/aside-group.json`.
  `shopify/read-theme-file.js <store> <themeId> sections/aside-group.json` FIRST to see the real existing
  keys/types already in that file, then match each Figma child to the correct EXISTING key by its
  `type` — reuse existing keys, never invent new ones or place content in whatever slot seems
  convenient. (See the dedicated "Popup" note under step 3 for the specific rules on configuring a
  popup card once matched; the same read-real-keys-first discipline applies to every other type
  found in this group, not just popups.)
- **Anything else at the top level that doesn't match 'General Config', 'Template', or a
  Header/Footer/Overlay shape** (e.g. a leftover legacy color-reference section from before this
  file adopted the standardized structure) — don't force-fit it into one of the categories above.
  Don't stop to ask — skip it and continue, but call it out plainly in the final report (step 7)
  so it's a visible, reviewable decision rather than a silent omission.

`figma/fetch-node.js` the root/canvas URL at depth 1, then depth 2 (deeper as needed to look inside
'Template' for Header/Footer/Overlay), to locate all of the above and confirm exactly which
pages/groups exist.

**Check each page frame's own root `box.width` — desktop (~1280px+) vs mobile (~320-480px).** This
project's Figma files are usually desktop-only (as this session's was), but don't assume that by
default — some files provide a SEPARATE mobile frame per page (e.g. sibling frames "Homepage
Desktop" / "Homepage Mobile", or a whole separate page-frame set under a "Mobile" canvas/section).
Once `Template` is found, explicitly enumerate ALL of its direct children and look for both a
`Desktop Layout`-shaped group/frame set AND a `Mobile Layout`-shaped one, independently — don't stop
looking the moment you find one; only conclude a file is single-viewport after fully expanding every
top-level child, not from a shallow scan going quiet. If only one viewport exists for a page, that's
a completely normal, sufficient input — configure
every field you have real data for and leave the OTHER viewport's `_mobile`-suffixed (or plain,
if the data you have is mobile) fields at schema default; state plainly in your final report which
viewport was actually configured from real data, so it's obvious what's still open.
**Exception — section padding:** the missing viewport is NOT left at default — desktop = mobile × 2,
mobile = desktop ÷ 2 (team convention), snapped to that field's own range/step.
`shopify/apply-section.js` does this automatically (see §5's padding rule); don't write it by hand. If BOTH exist,
treat them as two data sources for the SAME section (shared content fields — text/images/links — set
from either, once; layout fields — columns, spacing, alignment — set separately per viewport's own
`_mobile` vs plain field ids). Never reuse desktop absolute px thresholds/measurements on mobile data
or vice versa — always convert to a percentage of that frame's own width before comparing.

**Light/Dark twin templates.** Some files provide a whole SEPARATE top-level template pair for the
same page — confirmed real pattern: sibling frames/sections named like `Template - Light mode` /
`Template - Dark mode` (can appear standalone at the top level, not nested under the standard
'General Config'/'Template' structure above), structurally identical (same blocks, same layout, same
text/images) but with different color fills. Detect this the same way as the Desktop/Mobile
viewport case above — don't assume it from a name alone, confirm the two frames genuinely mirror
each other's structure. When confirmed:
- Do full structural analysis (schema, blocks, block_order, every non-color field) from the LIGHT
  template ONLY, exactly as any normal page — this is the one real source of truth for content/
  layout.
- Do NOT run a second full schema-driven analysis pass over the Dark template — same content
  decisions would just be repeated for zero new information, wasted schema-read + subagent dispatch.
  Instead walk the Dark template's Figma JSON only to pull the corresponding real color values
  (matched by the same structural position as the Light template) and write those into each field's
  `_dark` counterpart.
- This is what should drive `theme_mode_enabled: true` in step 2's General Config — see that step's
  rule for the full detail.

**Cross-check the section count visually before finalizing this list.** Render each page's own
top-level children as PNGs via `figma/render-images.js` (one batched call, all children of a page at
once) and count the distinct visual blocks you actually see. If the image shows more blocks than
the JSON's top-level children list, something is missing from the JSON side (truncation, a
visibility quirk, a node the fetch never surfaced) — go find it before finalizing, don't trust the
JSON child count alone. This is the single cheapest place to catch a missed section, before any
deep-fetch or subagent work has been spent on an incomplete list.

Tell the user this file/page breakdown (including which viewport(s) you found per page), then
proceed straight into full-depth fetching — don't stop and wait for a go-ahead. This report is
informational, not a checkpoint; if something in it turns out wrong, it gets caught and fixed
during step 5/6's own validation rather than by pausing here.

### 2. General config ('Colors' + 'Typography' + 'Product card' + Design corner-rounding) — do this FIRST, before any page

**`theme_mode_enabled` default depends on whether the Figma file actually has a real dark-mode
design.** Default to `false` (this site-wide "Theme mode"/dark-light-switcher toggle lives at the
very top of `config/settings_schema.json`, default `true` on a fresh theme) UNLESS the file provides
a genuine dedicated dark-mode design — confirmed real pattern: a sibling pair of frames/sections
named like `Template - Light mode` / `Template - Dark mode` (can appear at the top level alongside
or instead of the standard 'General Config'/'Template' structure — see step 1's file-structure rules
for where this can show up), structurally identical to each other but with real dark color fills,
not just a name. When that pair exists: set `theme_mode_enabled: true` instead and configure real
`_dark` fields from the dark-mode template's actual colors (see step 1's Light/Dark twin-template
rule for how to read it without redundant work). Patch via `shopify/update-settings.js` in the same
patch file as the Colors/Typography/Product card changes below either way. **A theme whose dark values
come from Figma variables (Maximize, notes §2a) follows its notes instead:** the variables always
carry real `_dark` values (write them), and `theme_mode_enabled` follows whether the design shows a
light/dark toggle.

**Never read `config/settings_data.json` directly for this step** (via `shopify/read-theme-file.js` or any
other means) — it also carries N full preset objects (each nearly as large as the live settings
themselves; on a real theme this was 84% of the file's bytes) that a colors/typography sync never
needs to see. Use the two dedicated scripts instead:
- `shopify/read-settings.js <store> <themeId>` — prints ONLY the resolved live settings object.
  Handles both real `settings_data.json` shapes transparently: a merchant-customized theme where
  `"current"` is already a full object, AND a never-customized theme where `"current"` is just a
  bare string naming which preset is active (Shopify's own untouched-since-install state) — either
  way you get back the real effective values, never the raw presets blob.
- `shopify/update-settings.js <store> <themeId> <patchJsonFile>` — `patchJsonFile` is a small JSON
  object of ONLY the `{ "setting_id": newValue }` pairs you're actually changing (never the full
  settings object). If `"current"` is still a bare preset-name string (never-customized theme), this
  always promotes it to a real object first (cloning that preset's values), same as Shopify's own
  theme editor does the moment anything is changed — this happens on every call, even one whose
  patch turns out to match already, so only call this once you're sure at least one value genuinely
  needs to change (compare against `shopify/read-settings.js`'s output yourself first). Never touch
  `_dark` keys unless a real dark-mode design was confirmed (see the `theme_mode_enabled` rule
  above) — inventing `_dark` values with no real Figma dark design to read them from is still off
  limits. Prints only the changed keys (old → new), never the whole file.

**Colors**: `figma/fetch-node.js` the Colors frame at depth ~9 (yes, this deep — the real swatch
color lives in a nested `_colorbox-thumb` instance one level past where it first becomes visible;
depth 6 will show you the outer chip's own fill, which is often just a neutral wrapper color, not
the real swatch — verify by walking to the `_colorbox-thumb` child specifically, don't stop at the
first fill you see). Match each swatch's label (its sibling TEXT node's `characters`, not the Figma
layer `name`, which can be stale) against `shopify/read-theme-file.js ... config/settings_schema.json`'s
light-mode `colors` settings group, by resolved label semantics — cross-check against
`shopify/read-settings.js`'s output for the values already there, and only include an id in your
patch file whose Figma value actually differs.

**Typography**: `figma/fetch-node.js` the Typography frame, full depth (it's small). It's laid out
as label/value row pairs sorted by `box.y` then `box.x` — do NOT trust the frame's own rendered
font style for family/weight (the specimen text is often set in a generic UI font like Roboto to
LABEL a family name, it is not a live sample of that family). To get the real weight, fetch a real
page (e.g. the Homepage) and read actual heading/body TEXT nodes using that family — their own
`font.weight` is the ground truth. Shopify font handles are `{prefix}_{n|i}{first-weight-digit}`, but the
prefix is NOT always the underscored family name ("Raleway" → `raleway_n7`, yet "EB Garamond" →
`ebgaramond_n7`) and each family ships only some weights — take the exact handle from
`shopify/check-font-name.js "<family>"`, which prints every real handle for it.

**Before writing ANY font_picker handle, run `shopify/check-font-name.js "<family name>"` first.** An
unknown handle in `settings_data.json` makes Shopify reject the WHOLE file on push (FC-229: one
`eb_garamond_n7` dropped every color scheme, global color and font). Three guards now enforce this
by code: `shopify/update-settings.js` auto-corrects a fixable handle (spelling / unavailable weight →
nearest real one, printed as `AUTO-CORRECTED`) and refuses to write an unfixable one;
`shopify/apply-section.js` does the same for section-level font_picker fields; and
`shopify/push-theme.js` fails on a rejected file and pulls every pushed file back to confirm the live
theme matches local. A typo'd FAMILY (`ralewey`) or a non-Shopify custom font is never auto-picked —
it stops with suggestions:
- **Exact match** → proceed, compute the handle normally.
- **Not found, but a close suggestion exists** (small edit distance, e.g. "Ralewey" → "Raleway") →
  this is almost always a typo in the Figma layer/text itself — flag it in your summary and use the
  suggested REAL name, don't silently "correct" it without saying so.
- **Not found, no close suggestion** → this is very likely a genuinely custom font that Shopify's
  font_picker cannot reference at all (it only supports fonts from its own library, mostly Google
  Fonts — it can't point at an arbitrary uploaded font file). Do NOT invent a handle for it. Flag
  this explicitly: using a real custom font requires uploading a font asset and writing custom
  `@font-face` CSS (a Workflow-B-style global-CSS change), which is out of scope for a
  `settings_data.json` font_picker patch — surface this to the user/developer as a decision point,
  don't silently substitute the closest-sounding real font instead.
- This local list (`src/shopify/shopify-fonts.json`) was scraped from Shopify's own published font
  documentation and can go stale as Shopify adds fonts over time — treat "not found" as a strong
  signal to double-check by hand in the real Theme Editor's Font Picker, not as absolute proof the
  font doesn't exist.

**Product card**: `figma/fetch-node.js` the 'Product card' frame (singular — that's the real Figma
name; the Shopify setting it maps to is titled "Product cards", plural, don't confuse the two names
when grepping for either), full depth (it's a small specimen, usually one or two sample
product-card mockups showing image/title/price treatment, not a real page). This group's real
fields live under the "Product cards" header inside
`config/settings_schema.json`'s bigger cart/product settings group — bounded from that header down
to the NEXT header (`grep -n '"type": "header"' config/settings_schema.json` to find both
boundaries, don't assume the field list from memory since it can drift). The real ids you're
looking for (verify against the actual file, this is what existed at the time of writing):
`title_size_card`/`price_size_card` (heading/price font-size scale — same `%`-of-base-size formula
as any other heading_size field, see the box-gap/formula rules under step 5), `product_image_ratio`
(select: natural/square/landscape/portrait/wide/3:4 — measure the card's real image box aspect
ratio and pick the closest), `product_image_type` (select: none / hover-to-reveal-second-image /
slide — only set to something other than the schema default if the Figma mockup actually shows
evidence of a second image or a slide indicator, otherwise you have no way to know from a static
card and should leave the default), `card_product_padding` / `card_product_padding_mobile` (px
range — measure the real padding around the card's content, not a guessed round number),
`card_product_background_color_light`/`_dark` (background — check the fallback-token rule from
step 5 before overriding), `info_alignment_card_product` (select: left/center/right — compute from
box-gap math against the card's own width, never from `font.align`, same rule as everywhere else).
Skip `product_card_effect_reveal_image`, `number_of_additional_images`, `transition_arrows*`,
`show_arrow`, `change_slides_speed` unless the Figma card specifically shows evidence of a
hover/slide image transition (these only matter when `product_image_type` isn't `none`) — don't set
them just because they exist in the schema.

**Design (corner rounding)**: two real fields live under the "Design" settings group (`grep -n
'"type": "header"' config/settings_schema.json` to find the group's own boundaries, same as Product
card above) — `edges_type` (select: `square`/`rounded_corners`, default `square` — general
containers/cards/images) and `buttons_type` (select: `square`/`rounded`/`rounded_corners`/`mixed`,
default `square` — buttons specifically, a separate real field from `edges_type` since a design can
treat buttons differently from cards, e.g. pill-shaped buttons on otherwise square cards). Neither
is computed by code (`figma/extract-section-facts.js` deliberately skips this, see its own entry above) —
both are a coarse categorical read of the rendered PNGs from step 1's own cross-check images (or a
couple of representative sections re-rendered now if those weren't kept), looked at ONCE for the
whole project, not per-section: does this design's cards/containers generally lean square or
rounded (→ `edges_type`), and separately, do its buttons lean square/softly-rounded/fully-pill (→
`buttons_type`)? Do not tally individual `cornerRadius` JSON values to decide this — real Figma
files are noisy at the pixel level (one button at 4px, another at 6px, purely by designer
imprecision) while the schema field only ever accepts one coarse sitewide choice, so per-element
precision here would just be fitting noise. This is General Config, not a per-section decision —
never dispatched to a per-section subagent (§5), decided and written here by you (the orchestrator)
alongside Colors/Typography/Product card, in the same patch file, pushed together.

Report the diff (`shopify/update-settings.js`'s own printed output already gives you old → new per
changed id).

**Do not push here (agent override).** Keep the change in `jobs/<JOB>/work`. The dev task pushes once, after the
self-check, through `node .claude/skills/sda-core/scripts/dev-guard.mjs` → `bash scripts/push-guard.sh` → `bash scripts/theme-push.sh`
on the job's DEV theme (skill sda-figma-build). If a later check needs the change on the store first, that same
guarded push is the only way — never `push-theme.js`, never `--allow-live`.


### 3. Per page: discover sections

`figma/fetch-node.js` the page frame at depth 3 to list its top-level children. From that list:
- **Exclude**: Announcement bar, Logo/menu/header frames (→ `header-group.json`, separate concern),
  Footer (→ `footer-group.json`), any bare decorative divider/line with no real content.
- **PDP special case**: the "Product information" (or similarly named) frame — the media gallery +
  title/price/variant/buttons column — is NOT a normal stacked section. It configures the single
  `main-product` section's block order + section-level gallery settings (see step 5).
- **Collection special case**: "Collection banner" + "Product grid" (or similarly named) are the
  two fixed `main-collection-banner` / `main-collection-product-grid` sections — usually the ONLY
  two sections on this page.
- Anything left is a normal stacked page section, one per visually distinct block.

**'Overlay' group.** This is a standalone Figma group (see step 1) containing every overlay-type
section this design actually uses — commonly a promo popup, `product-labels-and-badges`, and/or
`quick-view`, but confirm the REAL children present, don't assume a fixed set. None of these are a
page or a page section — they all live inside `sections/aside-group.json` (the theme's "overlay"
group file, alongside `cookie-banner`/`store-selector`, which you should leave untouched unless the
'Overlay' group's own children actually include them).
0. `shopify/read-theme-file.js <store> <themeId> sections/aside-group.json` FIRST, for every child in this
   group — find the EXISTING key whose `type` matches what that Figma child actually is (e.g. a key
   with `type: popup-promotion` for a popup card, `type: product-labels-and-badges` for a badges
   spec, `type: quick-view` for a quick-view card). Reuse the exact existing key every time — never
   invent a new one or duplicate an existing type. Configure each child with its own
   `shopify/read-section-schema.js` call (two-phase, same as any normal section) and write it with
   `shopify/apply-section.js` against `sections/aside-group.json`, passing that child's real existing key.

**Popup card specifics** (when one of the 'Overlay' children is a popup): a frame showing a full
page mockup dimmed behind a semi-transparent overlay, with a smaller floating card
(heading/body/email-field/button/close-control) as a sibling of that dimmed background, is what you
configure — only the floating card itself, never the dimmed backdrop (that's just Figma's way of
showing context). Don't misclassify an ordinary full-width stacked section (even one with a form)
as a popup just because it has similar content.
1. `shopify/read-section-schema.js <store> <themeId> popup-promotion` — typical blocks:
   heading/text/button/email_form/countdown_timer/social-icons, but verify the real list, it can
   drift. Only add blocks the card actually shows (e.g. don't add `countdown_timer` unless a
   visible countdown is in the design).
2. `popup_position` is a real 3x3-grid select field (`top-left` … `bottom-right`, plus `center`).
   Compute it from the card's own box against the FULL FRAME's box (not the dimmed-background
   instance specifically, though it's normally the same box): left gap = `card.box.x - frame.box.x`,
   right gap = `frame.box.x + frame.box.width - (card.box.x + card.box.width)`, same for top/bottom.
   Equal gaps on an axis → centered on that axis; a much smaller gap on one side → anchored there. A
   card roughly centered both ways is a modal-style popup → use this schema's own "center"/"middle
   center" option, don't default to a corner just because that's the schema default.
3. Any `content_position`/image-vs-text-side field on this schema must be verified against the
   section's own `{% liquid %}` class-assignment logic (near the top of `popup-promotion.liquid`)
   before setting — the same rule as any other section's layout field, never inferred from the
   option's label text alone.
4. Write it via `shopify/apply-section.js` against `sections/aside-group.json`, using the EXISTING key from
   step 0, and do NOT pass a `positionAfter` — leave the popup's current position in that file's own
   `order` untouched.

**Other 'Overlay' children** (`product-labels-and-badges`, `quick-view`, etc.): no special
position/backdrop math needed — configure them exactly like a normal section (§4-§5's rules apply
in full), just writing to `sections/aside-group.json` with their own existing key instead of a page
template.

If any frame's name is generic (`Frame 2147225xxx`) and its content isn't obviously nameable, say so
and ask the user to rename the Figma layer to something descriptive — don't guess a section type
from an unclear name. (They may rename mid-session; re-fetch depth 3 once more before finalizing if
so — renamed layers routinely resolve real ambiguity, e.g. "Frame 2147225582" → "Product
specifications" told us exactly which real section file to use.)

**Match names before judging content.** Run `figma/match-section-names.js` once over the Template
(all pages in one call) and use its result as the section-file mapping:
- `exact` / `similar` → that file is the candidate; still run §4's checks (blockTypes fit the
  content, template allowed). Read any `alsoConsider` / `hints` and settle them from the render —
  e.g. a "Testimonials" layer with a "1 / N" counter is `testimonials-with-card`.
- `ambiguous` → decide between the listed candidates from the render and the hints; ask if neither
  settles it.
- `none` → identify from content (§4), or ask for a rename as above when the name is generic.
- `otherFrames` (overlays, states like "Sticky add to cart") aren't pages; handle them as overlays
  or ignore them.
A name match is a candidate, never proof — the content checks in §4 still decide.

Present the full section list (with your best-guess section-file mapping per item), then move
straight into fetching full data / dispatching work — don't stop for a go-ahead here. (The generic
frame name case just above is the one real exception: that's missing information, not a plan to
approve, so it still needs an actual answer before you can name that one section.)

**Cross-page duplicate detection (compare across ALL pages' section lists together, not per-page in
isolation).** The same Figma component/instance is sometimes reused verbatim across multiple pages
(e.g. the same "Newsletter" or "Trust badges" section appearing on both Homepage and Collection
page) — configuring it fresh per page wastes a full schema-read + subagent dispatch on content
that's already been analyzed once. After listing every page's sections (this step), before moving to
step 5:
- Same Figma node name + same child count/structure + matching visible text → treat as a confirmed
  duplicate directly from THIS signal (the already-rendered image from this step's own visual
  cross-check, plus the text already visible in it/in the lightweight discovery JSON) — **don't fetch
  the full-depth JSON separately just to re-confirm it.** A dedicated JSON-diff confirmation step
  sounds safer but isn't actually buying much here: whatever a static image/text comparison can't see
  (a button href, a collection handle) is either itself DERIVED from the same visible signal anyway
  (e.g. a collection reference is matched by title, so matching title → matching collection follows
  naturally, see §5's collection-matching rule) or low-stakes/easily caught later if it did somehow
  differ (a merchant clicking through and noticing the wrong collection is an easy, obvious, cheap
  fix — nothing like the silent, invisible-until-push failure classes elsewhere in this project, e.g.
  the `image_picker` URL-prefix or `number`-type corruption bugs, that genuinely warrant this level
  of caution). Reserve real skepticism for genuine structural mismatches (different child count,
  different visible text) — those are correctly NOT treated as duplicates in the first place.
Once confirmed: fetch full data and dispatch exactly ONE subagent for that section (§5), not one per
page it appears on — this is the ONE real JSON fetch this section ever needs, not a separate
pre-check plus a real one. Once that subagent returns its section JSON, YOU apply the SAME resulting
JSON to every template that needs it via separate `shopify/apply-section.js` calls (different `template`/
`sectionKey` args, identical `settings`/`blocks` payload) — never re-analyze or re-dispatch a second
subagent for content already configured once. If, once that one real fetch happens, it turns out the
instances are near- but not byte-identical (e.g. same layout, one button link differs) — a real but
uncommon case — still reuse the first result as a base and hand a follow-up pass only the specific
fields that differ, rather than a full fresh analysis.

**Multi-slide/multi-state sections (slideshows, scrollable carousels/rows).** A single static Figma
frame can only ever show ONE state of anything that changes over time or scroll position — a
slideshow's page frame shows just its first slide, a horizontally-scrolling category row shows just
its initial scroll position. The required convention for this project: the designer nests every
extra slide/state directly INSIDE the section's own node as child frames, named `<section
name>_<N>` (e.g. a page section named "Slideshow" contains children "Slideshow_1", "Slideshow_2",
"Slideshow_3" — sequential numeric suffix, one child per slide, in top-to-bottom/order-in-panel
order). No separate grouping container elsewhere on the canvas is needed — the section node being
BOTH the thing you'd normally treat as one inline section AND the parent of its own N numbered
slide children is what signals "this is N slides of one section," not N separate sections. Do NOT
accept bare naming coincidence (frames that just happen to share a name with no actual parent/child
nesting relationship) as reliable enough to treat as the same section's extra slides — the nesting
itself is the signal, not the name alone.

When discovering sections (this step), for any top-level section frame, check whether ITS OWN
children (one level deeper than the page's own top-level scan) are named `<that section's own
name>_1`, `<...>_2`, etc. If so, that section has N slides/states, not "just some nested content" —
note the count when presenting the plan to the user (e.g. "Slideshow (3 slides: Slideshow_1,
Slideshow_2, Slideshow_3)").

### 4. Pick the REAL section file — do not skip this even when a name seems obvious

1. `grep -rn '"name":' themes/<store>/<themeId>/sections/*.liquid` for the schema's own admin-facing
   `name` field and compare against the Figma layer's name — a matching *schema name* (not
   filename) is strong evidence, but ALSO check the file actually fits the content (some homonyms
   exist, e.g. two different "Collection banner"-named files for different templates — see below).
2. **Always check `enabled_on`/`disabled_on` in the candidate file's own `{% schema %}` before
   committing to it.** This is not optional. A file can have the exact right-sounding name/content
   shape and still be restricted to a completely different template (e.g.
   `email-signup-banner.liquid` is `"templates": ["password"]`-only — wrong for a homepage
   newsletter block even though its content matches; `main-collection-list-banner.liquid` shares its
   schema `name` with `main-collection-banner.liquid` but is `"templates":
   ["list-collections"]`-only — wrong for a single collection page). Grep the raw file for
   `"templates"`, `"enabled_on"`, `"disabled_on"` — don't rely on `shopify/read-theme-file.js`'s
   translation-resolved output alone catching this, read the raw structural JSON keys directly.
3. If the content genuinely doesn't fit ANY real file's schema (e.g. a Figma "ingredient table" that
   turns out to need per-product/metafield references, not free-text rows — always verify a
   candidate file's block settings actually hold what the design shows, don't assume from the
   file's general category), say so explicitly and look for a better real file rather than
   force-fitting fake block content into the wrong one.
4. When judging a candidate file's real capability, read its whole phase-1 schema — top-level
   `settings` AND `blockTypes` — not one or the other. `shopify/apply-section.js` itself now enforces this at
   write time (a `Flagged (ambiguous, needs review)` note when the Figma layer name matches a
   *different* real file's admin name than the one chosen) — treat that note with the same hard-stop
   weight as any other ambiguous flag (§6): don't move on until you've actually re-read the named
   file's full schema and confirmed it doesn't fit.
5. **One Figma section maps to exactly one real section — never split it into multiple real sections,
   and never merge multiple Figma sections into one, based on your own judgment of "this content fits
   better as two."** The matching key is the admin `name` (point 1), and that name decision is
   authoritative by itself — it is not a proposal to weigh against how the content *feels* like it
   should be organized. Confirmed real failure mode: a Figma layer named "Media with text" containing
   an image + heading + button + an icon list was judged (wrongly, without checking) to need two
   separate real sections (`media-gallery` + `multicolumn`), when a single real file
   (`image-with-text.liquid`, admin name literally `"Media with text"`) already had block types
   (`heading`, `button`, `columns` — "Text columns with icons") covering the exact combined shape.
   The only legitimate exceptions to "one Figma section → one real section" are the ones already
   documented elsewhere in this file with their own explicit structural signal from Figma itself, never
   from your own read of the content: the numbered-slide nesting convention (§3), a confirmed
   cross-page duplicate (§3), and the Light/Dark twin-template pair (§1/§2). If a Figma section's
   content doesn't obviously fit one file, that means keep searching — grep more candidate files' real
   `blockTypes` (a generic block like "columns"/"Text columns with icons" can hold content that looks
   at first glance like it needs its own section) — it does not mean you've found a real gap that
   justifies inventing a split.
6. **A theme profile's section templates (Eurus `section-templates/_index.json`, Maximize
   `listing-variants/_index.json`) are a cache of shapes already validated in a *previous*
   build, not the master catalog of what this theme supports.** A Figma section's admin-name not
   appearing there is not evidence that no real section matches it — it only means nobody has needed
   that section type yet. Point 1's grep across *every* `sections/*.liquid` file is still mandatory
   whenever the name doesn't already have a cached template; do not let "not in the template index"
   quietly narrow your search to only the section types you already recognize.
7. **When dispatching a subagent (§5) to configure a section, do not pre-fill "real section file: X" in
   its prompt unless point 1's grep has already been run and confirmed by you.** A subagent handed a
   pre-picked file has no reason to question it, even when `shopify/apply-section.js`'s own ambiguous-name flag
   later points at a better match — you will have already biased the one check that could have caught
   the error. If you haven't done the grep yet, hand the subagent the open question (the Figma admin
   name to search for) instead of an answer.
8. **Every `Flagged (ambiguous, needs review)` note is a separate, independent hard stop — reading one
   earlier in the same session and confirming it was a false positive is never evidence about the next
   one.** Do not let a real false-positive pattern (e.g. a section's own root frame name coincidentally
   matching an unrelated file) train you to start batch-dismissing later flags without opening the named
   file's schema each time. Confirmed real cost of skipping this: the exact same "Media with text" flag
   fired on every one of ~7 separate sections across one build and was dismissed every single time
   without ever being checked once.

### 5. Fetch full data, then configure

Batch-fetch every confirmed section's Figma node via `figma/fetch-nodes.js` (one API call, not N).
**For a section flagged as a cross-page duplicate (§3)**: batch-fetch it once, dispatch exactly one
subagent for it, and re-apply that one result to every page's template that needs it — never
re-fetch or re-dispatch per page it appears on.
**For a section with numbered `_N` slide children (§3)**: fetch each numbered child (`Slideshow_1`,
`Slideshow_2`, `Slideshow_3`, ...) as its own entry in the SAME batched fetch, using keys that
preserve the number (e.g. `slideshow_1`, `slideshow_2`, `slideshow_3`) — never fetch just the parent
"Slideshow" node alone and assume it shows everything, the individual slide content lives in the
numbered children. Hand ALL of these files to the SAME single subagent for that section (never
split one section's slides across multiple subagents) and tell it plainly: "these N files are N
slides of the SAME section, in this exact numeric order — build one `block_order` covering all of
them," rather than letting it discover the relationship itself.

Also render each confirmed section's own node as a PNG via `figma/render-images.js` (batch these in
the same pass, one call, many node ids — never N separate calls) alongside the JSON fetch.

For each section, either configure it yourself or dispatch one Agent-tool subagent per section to
run in parallel — give each subagent: the theme dir path, its own pre-fetched Figma JSON file
path(s) AND the matching pre-rendered PNG file path (tell it to Read the files directly, not call
any Figma tool itself), and the section's confirmed file/type. Ask each subagent to return ONLY a
fenced JSON section object as its final message (`{ "type", "settings", "blocks", "block_order" }`)
plus a short prose summary — never have subagents call `shopify/apply-section.js` themselves, since
concurrent writes to the same template file race. YOU write all of them sequentially and in the
page's real top-to-bottom order once every subagent has returned.

**Tiered dispatch — a subagent call is not free, don't pay its overhead for a trivial section.**
Every subagent call carries a fixed token tax (its own system prompt + its full tool-schema set,
resent on every turn it takes) regardless of how small the task is — confirmed real case: a
logo-list section (8 image fields + 1 heading, zero icons, zero layout judgment) cost as much
overhead as a section needing genuine reasoning. Classify each remaining section before deciding:
- **Trivial** (a handful of plain text/settings/image_picker fields, no icon export, no PNG-driven
  layout judgment call) → configure it yourself, inline, no subagent at all. Confirmed real
  examples: logo-list, a plain rich-text banner with no highlight/button ambiguity, a purely
  data-driven section (`featured-blog`, `recently-viewed`, `main-collection-banner`).
- **Real subagent-worthy work** (icon SVG export + embedding, multi-block layout read off a rendered
  PNG, ambiguous schema-vs-Figma matching that needs its own investigation) → dispatch, but batch
  3-5 such sections into ONE subagent call rather than one call per section, so the fixed overhead
  is paid once and amortized across all of them instead of once per section.
- Don't drag a trivial section into a complex one's batch "to save a slot" — it doesn't need a
  subagent at all, so there's nothing to save by including it, only more content for the agent to
  keep straight.

**Batching safely — avoid cross-section content bleed when one subagent handles several sections.**
- Delimit each section in the prompt with a hard boundary (a `### Section: <key>` heading, its own
  file paths directly underneath) — never let two sections' data run together with no marker.
- Require ONE JSON object keyed by section id as the response (`{ "<section_key_1>":
  {type,settings,blocks,block_order}, "<section_key_2>": {...} }`), never freeform prose per
  section — a keyed structure forces the model to keep every section's output partitioned, and
  makes a bleed (e.g. an icon or color meant for section A showing up in section B) visually obvious
  to you when you review the result, before you ever write it to a template.
- Cap a batch at ~3-5 sections. Past that, attention dilutes across many unrelated instruction
  blocks in one context — a real mistake risk — while the marginal token savings from one more
  section in the batch keep shrinking.

**Check for a known-good template before reading full schema, for either tier above.** If this
theme's profile has a template index (named in its `notes.md` — Eurus:
`theme-profiles/eurus/section-templates/_index.json`, Maximize:
`theme-profiles/maximize/listing-variants/_index.json`) with a validated example for the section TYPE
you're about to configure, start from that JSON file instead of a fresh
`shopify/read-section-schema.js` two-phase read — a real worked example is shorter than an abstract
field-by-field schema dump and less ambiguous to copy from. Only change what the index entry's
`varies` note (or the profile's own instructions) calls out, driven by this section's real Figma
facts; fall back to a real schema read only for a field the template genuinely doesn't cover. Still
run `validate/template-types.js` afterward, same as always — a template can go stale exactly like
any other cached theme knowledge. When you produce a new section JSON that's a genuinely different,
reusable shape (not just new content in an existing shape), add it as a new JSON file plus an index
entry so the next build benefits too.

**Before dispatching, YOU (not the subagent) must handle every icon in that section's Figma JSON —
this is not optional and not the subagent's judgment call to skip.** Walk the section's JSON
yourself for icon-shaped nodes (small `decorative: true` instances, or anything sitting behind an
`icon`/`custom_icon` schema field pair) and, for each one, either (a) already export its real SVG
via `figma/export-icon-svg.js` yourself before dispatch and paste the SVG content straight into that
subagent's prompt, or (b) at minimum hand the subagent the exact `node-id` URL so it can run
`figma/export-icon-svg.js` itself. De-dupe identical reused icon instances (e.g. 4 blocks sharing one
icon only need one export). "The subagent wasn't given a direct Figma URL" is never a valid reason
for a preset guess to reach the final section JSON — if that happens, it means YOU skipped this
step before dispatch, not that a preset was an acceptable fallback. Only fall back to a built-in
preset name when a real vector genuinely doesn't exist for that node (confirmed, not assumed).

**This list keeps growing as new field-specific gotchas get discovered — don't dump it wholesale
into every subagent's prompt.** When dispatching, YOU (the orchestrator) select only the bullets
below that actually apply to that section's real field types (e.g. only pass the `icon_size` bullet
if that section has an `icon_size` field, only pass the `main-product` title-duplication bullet when
dispatching `main-product` itself) — a subagent configuring "Newsletter" doesn't need the
`popup_position` or PDP-title-duplication rules. setup.md itself stays the complete reference for
you to pick from; only the relevant subset should ride along in each subagent's own prompt. The
handful of rules with no section-specific gate (box-gap alignment, color-token inheritance, "write
every field explicitly", schema two-phase reading) still apply universally — include those in every
dispatch.

Rules every subagent (or you, doing it directly) must follow:
- **Run `figma/extract-section-facts.js` on the section's fetched JSON BEFORE dispatching it** — hand the
  subagent this small facts object (background/columns/padding/itemSpacing/alignment, each with a
  `confidence`) alongside the raw JSON, not instead of it. This settles the "confirmed" facts by
  code, for free, so the subagent's own reading time goes toward the fields this script couldn't
  determine (see its own `needsDeeperCheck` list) and toward genuinely deep detail (icons, block
  content) it was never meant to cover — never toward re-deriving a fact the script already confirmed.
- **Look at the section's rendered PNG first for layout facts** — this is what the image is for;
  never guess these from box-gap math or JSON coordinates when a real screenshot is sitting right
  there. Specifically answer, from the image, every one of:
  - Column count as actually rendered, and whether a pagination-dot strip/next-prev arrows/a
    partially-visible "peek" card means a real carousel (never trust a layer's own name for either —
    confirmed real case: a section literally named "Carousel/4cols" had 5 real children and zero
    carousel affordance in the render).
  - **`columns_mobile` and `swiper_on_mobile`/`enable_desktop_slider`: answer each from ITS OWN
    viewport's render, as two SEPARATE, independent questions — never assume one from the other, and
    never apply a fixed default.** Confirmed real evidence directly refutes both common shortcuts:
    comparing a real build against a developer's correction found `columns_mobile` needing `"2"`
    on a section (not a universal `"1"` default), and found `swiper_on_mobile` wrong in every single
    section that had the field (sometimes `false→true`, sometimes `true→false` on a DIFFERENT
    section in the same build) — there is no consistent direction to guess, and no evidence desktop
    and mobile carousel settings move together. If the Figma file provides a real separate Mobile
    Layout frame for this section (see step 1's Desktop/Mobile rule), render and look at THAT
    specific frame to answer `columns_mobile`/`swiper_on_mobile`.
    **Exception — `swiper_on_mobile` only, when NO mobile frame exists at all**: this is a
    deliberate accepted-tradeoff default (a UX/business call, not a data-derived one) — set it to
    `true` rather than leaving it unconfirmed, and flag in the report that this was an assumed
    default with no real mobile design to confirm it, not a value read from Figma. This does NOT
    extend to `columns_mobile` (still no real source without a mobile frame — report unconfirmed,
    never default) or to `enable_desktop_slider` — confirmed in real section code (e.g.
    `collection-list-carousel.liquid`) to gate the DESKTOP (`lg:`) breakpoint specifically, entirely
    independent of `swiper_on_mobile`'s own mobile-only effect; whether a Mobile Layout frame exists
    has no bearing on it at all — keep answering it from the DESKTOP render, same as always.
  - True center/left/right alignment.
  - **Full-width (edge-to-edge) vs. contained (visible side margins)** — a section's own Figma
    `box.width` is NOT a reliable signal for this (see the `figma/extract-section-facts.js` entry above);
    the rendered image answers it directly and reliably.
  - **Button style** (filled background = primary-type, outline/stroke-only = secondary-type, plain
    text (possibly underlined) = text-link-type) — an instant visual read, no need to inspect
    `fills`/`strokes` in the JSON for this.
  This is exactly the fallback path for whatever `figma/extract-section-facts.js` flagged `ambiguous` (its
  `reason` string says why) — treat its `needsDeeperCheck` list as your checklist for what the image
  still needs to answer, rather than re-checking everything from scratch.
  Then **analyze the Figma JSON for every visually distinct piece, then read schema — never the
  other way round.** Walk the section's pre-fetched Figma JSON and list, in plain words, every
  visually distinct piece it shows (title, price, a 3-item icon row, an accordion group, a CTA
  button, etc.) BEFORE reading any schema. Only then call `shopify/read-section-schema.js <store> <themeId>
  <sectionType>` with NO block-type
  args (phase 1 — the cheap index) and match each piece you listed against the returned block-type
  names. Call it a SECOND time passing only the block type(s) you actually matched (phase 2 — full
  field detail for just those) — never request a block type "just in case", and never fall back to
  reading the whole `.liquid` file with `shopify/read-theme-file.js` to "see everything" instead. For
  multi-block-type files like `main-product.liquid` (~35 types) this is the difference between
  reading ~700-800 lines and reading 15,000+.
- Never memorize/guess a field id — every id you write must come from what phase 2 actually
  returned for that block type.
- Write EVERY field explicitly (except `_dark`/"(dark)" fields — see the dedicated `_dark` bullet
  below for when those DO need a real value) — an omitted field falls back to its schema default,
  which is very often non-blank placeholder content.
- `richtext` fields need a `<p>/<ul>/<ol>/<h1-6>` root — wrap bare strings; plain `text` fields take
  bare strings as-is.
- **Alignment/position fields: prefer the node's own real `primaryAxisAlign`/`counterAxisAlign`
  (present whenever `layoutMode` is set — `figma/extract-section-facts.js` surfaces these directly) over
  box-gap math, and NEVER from a single TEXT node's own `font.align`.** `font.align` only describes
  how text wraps within one run — a centered block routinely contains a TEXT node whose own align is
  "LEFT". This was the single most common real mistake this project has produced — check it twice.
  Box-gap math (child box vs. parent box, left-gap vs. right-gap) is still the right fallback ONLY
  when the node has no `layoutMode` at all (a `"NONE"`/absolutely-positioned frame has no real
  alignment property to read).
- **Color fields defaulting to `rgba(0,0,0,0)` ("inherit the global theme color") may ONLY be left
  blank when the Figma value ACTUALLY, CONFIRMED equals that global token — never as a default
  low-effort choice, and never just because "no color override evidence" was found without actually
  checking.** Many theme fields (`color_text`, `color_button`, `color_heading_highlight_light`, etc.)
  fall back to a sitewide token (`settings.colors_text`, `settings.colors_button`, ...) when left
  transparent — leaving them blank is only equivalent to the real Figma color when that Figma color
  and the token are genuinely the same value. **This equivalence breaks down completely for any
  section whose own visual context differs from the general page background** — a hero image, a
  photo overlay, a dark-background card, a colored banner. Figma routinely specifies WHITE text/
  button colors for legibility on a photo or dark backdrop, which is a deliberate, local design
  choice completely different from the sitewide default (dark body text, purple buttons meant for
  the light page background) — leaving those fields blank in that case inherits the WRONG color and
  silently renders illegible/mismatched text. The check every time: read the actual TEXT node's own
  `color` (and any button fill/stroke) directly from the Figma JSON for THAT section, and only treat
  it as "matches the token, leave blank" when the hex values genuinely agree — if they differ (e.g.
  Figma says `#ffffff`, the token is `#4a403a` or a brand purple), hardcode the real color explicitly,
  every time, no matter how many other sections in the same build correctly inherited theirs. Any
  section with its own image/photo background, overlay, or non-default color block is a standing
  flag to verify every text/heading/button color field against Figma's real per-node color before
  assuming inheritance applies.
- **`_dark` color fields at the section level: skip by default, EXCEPT on a section that already
  needed a hardcoded light-mode color override.** When `theme_mode_enabled` is `true` (a real
  Light/Dark twin-template design exists — see step 1), most sections need no `_dark` work at all:
  if a section's light-mode color field was left blank (safely inheriting the sitewide light token,
  per the rule above), the matching dark token almost always covers it too — leave `_dark` blank,
  same as normal, no Dark-tree fetch needed. The exception is any color field THIS section already
  had to hardcode in light mode (hero image, photo overlay, dark-background card, colored banner —
  the same "standing flag" cases above): the real reason for that override (a fixed photo/background,
  not the sitewide page background) doesn't go away in dark mode, so leaving `_dark` blank there
  would silently inherit the wrong token and render illegible/mismatched text, same failure as the
  light-mode mistake. For exactly those already-flagged nodes only, fetch that specific node's
  counterpart in the Dark twin template (by matching structural position — same group/order, not the
  same Figma id) — a handful of targeted node lookups or one small crop via `figma/render-images.js`,
  never a full re-fetch of the Dark template's whole section tree just to pull a couple of colors.
- **`icon_size` is a single shared field (no separate mobile variant), but some themes apply a
  render-time multiplier to it in their own snippet/section code** (e.g. a `{{ icon_size | times:
  <factor> }}px`-style line) — so the raw config value doesn't always render at 1:1. **Desktop
  measurements are always safe to write as-is.** Only when the Figma measurement you're configuring
  FROM is itself a mobile-viewport measurement: find that render multiplier and write the INVERSE
  into `icon_size` — `config_value = figma_measured_px / multiplier` — so the actual rendered size
  matches the design instead of coming out smaller/larger. Don't hardcode any specific factor here;
  it's theme-specific and must be read from that theme's own code when this case applies.
- **Section top/bottom padding (desktop & mobile): don't compute or write this yourself at all —
  `shopify/apply-section.js` now auto-applies it directly.** `upsertTemplateSection`'s own
  `auditSectionAgainstFigma` step reads the real `padding.top`/`padding.bottom` off whichever Figma
  node(s) you pass as `figmaDataFile` (desktop frame vs. mobile frame auto-detected from that node's
  own `box.width`) and WRITES the matching schema field directly — unconditionally, since Figma's
  real auto-layout padding is exact ground truth with no legitimate reason to differ, unlike a color
  field that can legitimately inherit a token. This replaced an earlier version of this rule ("default
  to `60` desktop / `28` mobile unless flush") that real evidence proved wrong: comparing a real build
  against a developer's hand-correction found ~17 padding mismatches in ONE build, corrected values
  scattered across `0`/`40`/`80`/`90` — no consistent default describes real designs. Your only job
  now: make sure you're passing `figmaDataFile` to every `shopify/apply-section.js` call (you already are,
  per this step's own rules) — the write is auto-corrected for you, not something to get right on the
  first guess-and-hope. Look for `"Auto-applied from Figma: settings.padding_..."` in the call's
  printed notes to confirm it fired; if it DIDN'T (e.g. an unusual field-naming convention this
  pattern-match doesn't recognize on this theme), that's the one case still worth a manual check.
  **Single-viewport files:** when the frames in that ONE call are all desktop or all mobile, it also
  fills the other viewport — desktop = mobile × 2, mobile = desktop ÷ 2, snapped to the field's
  range/step (note: `"Auto-applied (single-viewport rule ..."`). So when a file has BOTH frames,
  pass both in the SAME call (one `figmaDataFile` JSON array from `figma/fetch-nodes.js`) — a mobile-only follow-up call would
  overwrite the real desktop padding with mobile × 2.
- **`main-product`-style PDP sections can render the product title twice.** Confirmed real bug:
  this section renders the title via a section-level checkbox (e.g. `show_product_name`, default
  `true`) completely UNCONDITIONALLY in the render code — independent of `block_order` — so if the
  Figma design's content column also needs a title block (a block type like `product_name`) added
  to `block_order`, the title renders once from that always-on section setting and once again from
  the block, stacked on top of each other. Whenever adding a title block to this section, set that
  section-level "show title" checkbox to `false` in the SAME write (verify the exact setting id via
  phase-1 schema — don't assume `show_product_name` is the universal id across every theme).
- **Custom SVG icon fields**: if the schema has a `"type": "html"` field literally labeled "Custom
  icon (SVG code)" and the design shows a specific icon, `figma/export-icon-svg.js` the real vector node
  and paste the real SVG in. Do not pick a built-in preset icon name as a substitute when this field
  exists — that was the second most common real mistake. This is MANDATORY, not a per-subagent
  judgment call or something to skip "because no URL was provided this time" — see the dispatch note
  above: getting the real SVG in front of whoever configures the block (yourself or a subagent) is
  the orchestrator's own responsibility, done BEFORE dispatch, every time a schema has this field.
- Product/collection/video references that don't exist in Figma (they never do — Figma has no
  concept of a real Shopify resource) get left blank/empty-array for the merchant, explicitly noted
  in the summary, never invented — UNLESS real collection data has been fetched for this store (see
  `shopify/fetch-collections.js` below) and a confident title match exists, in which case use the
  real handle instead of leaving it blank.
- **`image_picker`/`image` fields ARE pre-filled, unlike product/collection/video** — Shopify
  resolves an `image_picker` value (`shopify://shop_images/<filename>`, confirmed format — grep any
  real theme's `config/settings_data.json`/`templates/*.json` for `shopify://shop_images/` to see
  live examples) purely by filename match against whatever the merchant has uploaded to their Files
  library, whenever that happens — so a filename set NOW will start resolving correctly the moment a
  matching-named file is uploaded later, with no need to touch the section config again. So: never
  leave an `image_picker` field truly blank when Figma shows a real photo. Set it to
  `shopify://shop_images/<filename>` using **the Figma layer's own `name`, sanitized** (plus the real
  file extension — `.png` if unknown): replace every run of one-or-more characters that aren't
  letters/digits (spaces, `()`, `-`, `–`, `/`, emoji, punctuation, ...) with a single `_`, then trim
  any leading/trailing `_` — e.g. `"Image Ratio (1)"` → `Image_Ratio_1`, `"Logo_fragfuel_...copia 1"`
  → keep as-is where it's already `_`-joined, only collapsing genuinely non-alnum runs. Do NOT invent
  a nicer/descriptive name, and do NOT lowercase or otherwise reword it — only this
  space/punctuation-to-`_` normalization, nothing else. (Earlier versions of this rule said "verbatim,
  do not touch it at all" — that produced real filenames with literal spaces/parentheses, e.g.
  `shopify://shop_images/Social image 2.png`, which is fragile: many upload paths/URL contexts don't
  round-trip raw spaces reliably. Sanitizing is now mandatory, not optional.) The point of this field
  is to match whatever file the merchant ends up uploading — since Figma's own export names the
  downloaded file after the layer's name as-is, tell the dev (§7 list B, "Dev upload ảnh") to
  rename the exported file to the sanitized form before uploading (e.g. export gives
  `Image Ratio (1).png`, dev uploads it as `Image_Ratio_1.png`) — this is a small manual step but
  a far more reliable one than hoping a raw space survives untouched everywhere. A generic layer name
  (`"img"`, `"Rectangle 408"` → `Rectangle_408`) is fine functionally — the reference still resolves
  correctly on a plain sanitized-name match — just describe the image's real purpose in §7 list B
  next to that filename, so a human reviewing it knows what `img.png` is
  actually for even though the filename itself stays generic. This has not been verified end-to-end
  against a real store yet (confirm the resolve behavior once, on the first real use, rather than
  assuming it's flawless).
- **Collection reference confidently matched → any CTA/button link tied to that same block must
  also point at it.** When a block's `collection` field gets a real handle (matched via
  `shopify/fetch-collections.js`), also set that same block's own button/CTA link field (e.g.
  `button_link` on a `featured-collection` block) to `/collections/<handle>` — don't leave one set
  and the other blank. If no confident collection match exists for that block, set the link field
  to `#` (a safe placeholder) rather than leaving it truly empty. This does NOT apply to block types
  with no separate link field of their own (e.g. a `collection-list` block's card is auto-linked via
  its own `collection` setting in the section's Liquid, nothing extra to set).
- A section whose content doesn't map to any real field in its own schema: skip that piece, note it
  — never invent a field id.

### 6. Write sequentially, then validate

For each section, in page order:
```
node scripts/shopify/apply-section.js <store> <themeId> templates/<page>.json <sectionKey> <sectionFile.json> "" <figmaDataFile>
```
(pass `""` for positionAfter on a fresh template — appending in the correct call order already
produces the right final order). Read each call's printed `notes` — an "Auto-applied" note is
informational, **a "Flagged (ambiguous)" note is a HARD STOP, not a suggestion: resolve it explicitly
before moving on, never let it silently ride through to the final report.** Confirmed real cause this
guards against: a section with more than one background-shaped field (e.g. a generic
`background_color_light` PLUS a more specific `icon_highlight_background` on the same section) can't
be auto-applied even when Figma shows exactly one real fill, because the code can't safely guess
WHICH field that fill belongs to — it only flags the ambiguity, and a real build shipped with the
wrong (unset/transparent) background because that flag was buried among dozens of other notes and
never acted on. Read the Figma section yourself (image + JSON) to decide which specific field the
color belongs to, set it explicitly, and only then treat that section as done.

**Before writing to a template that already has section content**: don't stop to ask, don't weigh
demo-content vs. merchant-content signals — always replace. Reset the file and rebuild it from
scratch every time, no exceptions, no "does this look real" judgement call. State plainly in the
final report (step 7) which templates were reset — visible for review, not a gate on progress.

To reset a template to empty before a from-scratch rebuild:
```js
const fs = require('fs'), path = require('path');
const filePath = path.join('themes/<store>/<themeId>', 'templates/<page>.json');
const raw = fs.readFileSync(filePath, 'utf8');
const header = (raw.match(/^\/\*[\s\S]*?\*\//) || [''])[0];
fs.writeFileSync(filePath, (header ? header + '\n' : '') + JSON.stringify({ sections: {}, order: [] }, null, 2) + '\n');
```

**After every batch of writes to a template, run:**
```
node scripts/validate/template-types.js <store> <themeId> templates/<page>.json
```
Zero issues before you report anything as done. If it finds something, fix it with another
`shopify/apply-section.js` call (or a small direct patch + re-run the validator) — never leave a known type
mismatch for the user to discover via a Shopify-side error later.

**Padding and (on a theme with a verified `font-scale.json`) heading/text size are now auto-applied
directly by `shopify/apply-section.js` itself — there is no separate step to run for those, and no
"guess-then-fix" loop.** Look for `"Auto-applied from Figma: ..."` in that call's own printed notes
to confirm they fired; that IS the correctness mechanism, not a note to double check by hand.

**For anything the auto-apply doesn't cover** (a theme with no `font-scale.json` yet, or a computed
value you derived yourself outside it) **and for text-provenance**, run:
```
node scripts/validate/section-values.js <store> <themeId> <page> <sectionKey> <checksJsonFile>
node scripts/validate/text-provenance.js <writtenTextsJsonFile> <figmaTextsJsonFile>
```
A section is not "done" until both of these pass clean (a `validate/text-provenance.js` flag needs a
real by-hand look, not a blind re-run — see its own output) — same standing as a
`validate/template-types.js` failure: fix it and re-validate before moving on, never carry a
known-flagged value forward.

**Do not push here (agent override).** Keep the change in `jobs/<JOB>/work`. The dev task pushes once, after the
self-check, through `node .claude/skills/sda-core/scripts/dev-guard.mjs` → `bash scripts/push-guard.sh` → `bash scripts/theme-push.sh`
on the job's DEV theme (skill sda-figma-build). If a later check needs the change on the store first, that same
guarded push is the only way — never `push-theme.js`, never `--allow-live`.

## Known real mistakes from past sessions (why the rules above exist)

Full history/root-cause detail for each of these lives in `CHANGELOG.md` — read that on demand, not
by default. Terse rules only, here:

- Check `enabled_on`/`disabled_on` before picking a section file (§4.2) — a plausible-sounding file
  can be restricted to a completely different template.
- Never guess a built-in preset icon name when a `custom_icon` SVG field exists — always export the
  real vector (§5). This applies even (especially) when dispatching subagents: extract every icon
  node's real `node-id` from the Figma JSON YOU already fetched and either export it yourself before
  dispatch or hand the subagent the exact URL — "the subagent had no direct URL" is a dispatch bug on
  your part, never an acceptable excuse for a preset guess reaching the final section JSON.
- Compute alignment from box-gap math, never from a single TEXT node's own `font.align` (§5) — the
  single most common real mistake this project has produced.
- Never leave a color field blank ("inherit global token") without actually confirming the Figma
  node's own color matches that token (§5) — a hero/overlay/dark-background section routinely uses
  WHITE text/button colors that are nothing like the sitewide default, and leaving those blank
  silently renders the wrong (illegible) color. Read the real per-node hex from Figma every time,
  don't assume inheritance is safe just because other sections' colors happened to match.
- Read a CANDIDATE section file's actual block settings before committing to it (§4.3) — a
  plausible-sounding file's blocks may need real product/metafield references, not free text.
- Always use `shopify/read-section-schema.js`'s two-phase index-then-detail flow (§5) — never
  `shopify/read-theme-file.js` a `sections/*.liquid` file just to see its schema.
- `number`-type schema fields need explicit numeric handling — both `validate-section.js` and
  `validate/template-types.js` now check this; still spot-check a written `number` field's real
  value after writing, a clean validator run alone isn't proof.
- Never trust `decorative: true` in an old cached Figma JSON file — see the `figma/fetch-node.js`
  bullet above for the current, correct behavior.
- Mobile header/menu icon (hamburger) is not a real Figma-driven config target — it renders by
  default on mobile regardless of settings; any header-group "icon style" field only affects
  desktop.
- Adding a `product_name`-style title block to `main-product`'s `block_order` without also turning
  off that section's own always-on "show title" checkbox (§5) — rendered the product title twice on
  the live PDP.
- A `flexible-area`/`item-group` block's `container_type` choice (`"flex"` vs `"carousel"`) is a
  real, theme-specific gotcha — moved to that theme's own notes file (step 0) since the exact file
  paths/behavior are specific to one theme's code, not universal across every theme this project
  might configure.
