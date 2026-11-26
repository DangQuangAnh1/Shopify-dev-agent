<!-- sda copy of agent-setup-theme docs/playbooks/auto-test.md (commit 7bfc5b3), trimmed for the Shopify Dev Agent.
REMOVED: Trigger / Prerequisites (Google Sheets service account), every report/* Sheet + gallery script, step 0
"Round history" (read from the Sheet), step 6 "Logging results" (Sheet), the Sheet-only gotchas, and every way of
passing a storefront password. KEPT verbatim: the no-push rule, scripts, test scope, steps 1-5, report, gotchas. -->

> **Agent overrides (win over anything below):**
> - Scripts live in `.claude/skills/sda-figma-build/figma-theme/scripts/…`; run them from the agent root (`node .claude/skills/sda-figma-build/figma-theme/scripts/<dir>/<file>.js …`).
>   Where the text says `scripts/x/y.js` or `x/y.js`, read `.claude/skills/sda-figma-build/figma-theme/scripts/x/y.js`.
> - The `[password]` slot is always `""`: the agent never passes or types a storefront password. A password-protected
>   store → use a Share-preview link's `previewParams`, or the theme-editor preview in Chrome (CLAUDE.md), or ask via PMS.
> - Results go to `jobs/<JOB>/` (`figma/`, `shots/`, `checks.json`, the handoff pack) — never to a Google Sheet.
> - Pushing a fix is allowed ONLY through the dev-task path: `node .claude/skills/sda-core/scripts/dev-guard.mjs` → `bash scripts/push-guard.sh`
>   → `bash scripts/theme-push.sh`, on the job's DEV theme (skill sda-figma-build). Never `--allow-live`, never a live theme.
> - Fix rounds: at most `maxFixRounds` (config, default 3) instead of the "2 attempts per section" below.

# AI Support Theme — Auto-test (FE verification) playbook

**This file is a SEPARATE, independent task from `setup.md`'s Auto-setup playbook.** Both are read on
demand from `CLAUDE.md` — the file Claude Code auto-loads into every session regardless of task,
kept minimal for exactly that reason (see `CLAUDE.md` itself). Auto-setup builds/reconfigures a
theme's pages from Figma; Auto-test verifies an ALREADY-EXISTING theme (built by this project, or by
anyone else — it makes no difference) against its Figma design and logs the results to the team's
tracking spreadsheet. Auto-test never writes section config and never calls `shopify/apply-section.js` — it
only screenshots, compares, and reports. Don't run `setup.md`'s build steps for a message that
triggers this file, and don't run this file's steps for a message that triggers `setup.md`.

**ABSOLUTE RULE, NO EXCEPTIONS: never run `shopify/push-theme.js` (or any other command that writes to the
live theme — `shopify/apply-section.js`, `shopify/update-settings.js`, a raw Admin API write, etc.) during
an Auto-test run.** Auto-test only ever PREVIEWS the theme (`storefront/screenshot-sections.js`,
`storefront/check-computed-style.js`, a plain `theme pull` for read-only comparison) — it never pushes,
regardless of the reason. This applies even when live content looks stale, wrong, or contradicts
what a prior Setup session configured: **that is a report finding, not something to fix yourself.**
Confirmed real incident (2026-08-12, luminexabeauty-2): a stale-looking live render during testing
was "fixed" by re-pushing already-configured files with no content changes — reasonable-sounding in
the moment, but done without asking, and push is a real write to a live/shared theme that this
playbook has no standing authorization to perform under any framing ("just re-syncing," "no content
actually changed," etc.). If the live site doesn't match what should be there, STOP, write it into
the report as a finding (e.g. "live render doesn't match expected config — possible stale
CDN/propagation, or a real regression — needs human check"), and ask the user before touching
anything that writes to the theme. This holds even in step 5's fix loop below: identify the fix,
report/propose it, and get explicit go-ahead for someone to push it — don't push it yourself.


## Scripts used (in `.claude/skills/sda-figma-build/figma-theme/scripts/`)

- `figma/fetch-node.js` / `figma/fetch-nodes.js` / `figma/render-images.js` — same tools `setup.md`
  uses for discovery/config; reused here to discover the Figma file's real page/section structure
  and render each section's design image. See `setup.md`'s own entries for full usage — not
  duplicated here.
- `storefront/screenshot-sections.js <store> <themeId> <path> <out-dir> [password] [sectionKeys] [viewport]`
  — renders a theme's LIVE/preview page in a real headless browser (Playwright) and screenshots it
  section-by-section (matched via Shopify's own `[id^="shopify-section-"]` wrapper), one PNG per
  section — the live-side counterpart to `figma/render-images.js`. Uses `?preview_theme_id=<themeId>`
  on the public storefront domain — confirmed working unauthenticated (no staff login needed).
  `store` accepts a bare handle, a full `.myshopify.com` domain, OR a custom domain
  (`elianaluxury.com`) — anything containing a `.` is used exactly as given, never suffixed.
  Password uses the same one-off-arg convention as `shopify/fetch-collections.js` (never stored).
  Optional `sectionKeys` (comma-separated, using the FULL printed key e.g.
  `template--xxx__hero`, not a partial name) screenshots only those specific sections — pass `""`
  to skip this and still reach `viewport`. Optional `viewport` (`"WIDTHxHEIGHT"`, e.g. `"390x844"`)
  — MUST match whatever viewport the Figma design actually is (mobile-only Figma files are a
  confirmed real case — check the Figma frame's own `box.width` before assuming desktop); defaults
  to `1440x900` when omitted. This script already handles, unconditionally, every real gotcha found
  building it (see "Known real gotchas" below) — don't re-solve these per project, they're baked in:
  hidden password toggle, non-standard submit button, IntersectionObserver-gated content, cookie
  banners, Shopify's own preview-bar/sticky-header bleeding into unrelated sections.
- `storefront/check-computed-style.js <store> <themeId> <path> <checksJsonFile> [password] [viewport]` — reads
  the LIVE page's real `getComputedStyle(...)` for a small, targeted list of `{sectionKey,
  selector, property, expected, tolerancePx}` checks — `color`, `background-color`, `font-size`,
  `font-weight`, `padding-top`/`padding-bottom` (compared by numeric/color value), or
  `font-style`/`text-transform`/`text-decoration-line` (compared as an exact keyword string, e.g.
  `italic` vs `normal` — never run through numeric comparison). Deterministic, no model call,
  effectively free. `selector: ""` targets the section wrapper itself (`[id*="sectionKey"]`) — for a
  section-level padding check, confirm THIS is actually the padded element on the theme under test
  before relying on it; on at least one real theme the true padding lives on an inner
  `.section-padding-<sectionKey>`-classed element instead, and the outer wrapper always reads 0/0
  regardless of real config (padding is no longer checked by default, see step 4 — if you do check it, pass that class explicitly as
  `selector` when this applies). **YOU compute every `expected` value ahead of time** — a hex color
  from the theme's real `settings_data.json`, a resolved px number, or (most often, since Auto-test
  usually has no local config to read) the real `font.family`/`font.weight`/italic flag read
  straight off the already-fetched Figma TEXT node — this script only compares, it never derives a
  `%` scale, a token name, or a font weight/style itself. Never guess an expected value from a
  screenshot; if you don't have real source data for a property, skip checking it rather than
  inventing an expected value.

## Test scope — READ `docs/playbooks/test-scope.md` BEFORE STEP 3

What to flag vs ignore (focus list, "Do NOT flag" list, store-data → `Note for SA`, theme-level
bugs, verdict mapping) lives in [`test-scope.md`](test-scope.md) — shared with `smoke-test.md`.
`Read` it in full before step 3; every later reference to "Test scope" in this file means that file.

## Step-by-step

### 1. Discover what to test

Identify the real page/section structure of the Figma file being tested against, the same
discovery discipline as `setup.md` step 1 (root canvas at shallow depth, find `Template`/pages,
confirm real names) — but lighter: you need each section's node id (to fetch its image) and rough
content, not full field-level schema detail (Auto-test never writes config, so schema reads are
usually unnecessary — only pull a section's schema if you need to know a real field id for a
computed-style check).

**Check the Figma frame's own `box.width` before doing anything else with viewports.** A
mobile-only file (frames ~320-480px wide, no separate desktop frame anywhere) is a confirmed real
case — if you assume desktop and screenshot the live site at 1440px, every layout comparison will
be comparing two different, non-corresponding renders. Whatever width Figma actually is, pass the
matching `viewport` to every `storefront/screenshot-sections.js`/`storefront/check-computed-style.js` call for this
round.

### 2. Render Figma section images + screenshot the live site

Batch-render every section's Figma image via `figma/render-images.js` (split into multiple smaller
batch calls — e.g. ~10 nodes per call — if a single large batch call 500s; this is a real,
observed transient Figma API failure, just retry that one batch).

Screenshot each real page (home, a real product page, a real collection page — use
`shopify/fetch-collections.js`/a real `/products.json` fetch to get real handles, the same
never-guess discipline as `setup.md`) via `storefront/screenshot-sections.js`, matching viewport. Header/
mega-menu needs the same special handling `setup.md` step 5's icon/header rules already describe
for static vs interactive state — storefront/screenshot-sections.js's automatic sticky-hide only solves
sections BLEEDING INTO each other, it doesn't reveal an interactive dropdown; still hover/click that
yourself when you specifically need the mega-menu's own content.

### 3. Layout check (vision, narrow-scoped)

Pair each live section screenshot with its Figma render and dispatch a lightweight reviewer
subagent asking about layout facts — column count, block order/sequence, alignment, carousel vs
static — AND about component-level structure: does the live render use the SAME kind of UI element
in the same places (same badge style/type, same breadcrumb separator glyph, same number of visually
distinct background zones/bands within the section), even where the exact colors/wording differ.
Cross-page duplicate sections (the same design reused on 2+ pages) only need one comparison pass,
same dedup discipline as `setup.md` step 3.

**"Ignore color and text" means ignore exact hex shades and exact word choice — it does NOT mean
ignore a different component entirely.** Confirmed real misses from this exact instruction being
read too broadly: a badge showing "NEW" (Figma, one style) vs "NEW ARRIVAL"/"SOLD OUT" (live, two
different styles depending on stock) is a real structural difference, not a color/text nuance — so
is a breadcrumb using `_` in Figma vs `>` on live, and a banner with two distinct background bands
in Figma rendering as one flat background live. All three were marked PASS once because the vision
check was told to ignore "color and text" and applied that too literally. When prompting the
reviewer subagent, be explicit: flag ANY case where a different-looking component, separator, badge
style, or number of distinct visual zones appears, even if the specific hex/wording is out of scope.

**Equally, hand the reviewer the "Do NOT flag" list from `test-scope.md`, verbatim, in its
prompt.** Without it the reviewer reports every size/spacing/icon/button-wrap diff it sees, and the
round ends up full of `Reopen`s a dev just marks `Skip`. Then filter its output yourself against
"Test scope" before anything reaches the sheet.

**Any section whose live screenshot looks suspiciously blank should be re-verified before being
logged as a failure.** Confirmed real cause, not a one-off: content gated behind
IntersectionObserver-driven reveal (Alpine.js `x-intersect`, common for a lazy map embed or a
fade-in heading) can still look blank even after `storefront/screenshot-sections.js`'s own scroll+wait if the
specific page needed a longer settle time — before writing "section missing/blank" into the report,
re-run the screenshot for just that section (`sectionKeys` arg) and actually look at the result.

### 4. Computed-style check (code-only, per section — color/font/background only)

**Confirmed real gap: leaving color entirely to the vision pass in step 3 let a real background
mismatch through undetected** (a section with two distinct background bands in Figma rendered as one
flat background live — vision was told to ignore "color" and skipped it entirely, no other check
ever looked at it). Color must be verified deterministically, not left to vision noticing it or not.

For EVERY section, run:
- `background-color` of the section's own wrapper, and of ANY visually distinct sub-zone within it
  (e.g. a breadcrumb strip sitting on a different background band than the heading above it) —
  expected value pulled from that Figma node's real `fills` array, not guessed.
- For heading/key text, buttons, badges: `color`, `font-family` (from the Figma TEXT node's
  `font.family` — compare the family name, serif vs sans is what matters), `text-transform`,
  `font-style` — same source data `setup.md`'s own config-time work already uses, already fetched
  during step 2.

**No longer checked (dev review 2026-10-05, see "Test scope"):** `font-size`, `font-weight`,
section `padding-top`/`padding-bottom`, item spacing/gap. Every one of these that previous rounds
reported was dismissed as design miss / no setting. Don't measure them by default and don't write
them into notes as info. (If you do measure a font-size for some reason, the selector-list scoping
gotcha below still applies.)

**Small color drift is not a finding.** Compare colors visually-meaningfully: a near-identical dark
(`#3a3a38` vs `#1b1a16`) on a heading is not worth a row on its own; a color that changes legibility
or the design's accent (white pagination on near-white background, olive vs blue in-stock dot, light
grey breadcrumb on beige) is. If the theme derives that color from another one (heading follows
text color), that's a theme-level bug, reported once per "Test scope".

Run these checks through `storefront/check-computed-style.js` against the live render — deterministic
PASS/FAIL, no guessing. A finding repeated across multiple unrelated sections is strong evidence of
a sitewide config value (or a theme bug) being off, not a per-section bug — say so explicitly rather
than reporting each occurrence as an unrelated one-off. If you don't have the theme's actual
`settings_data.json` to confirm which side is "right" (Figma vs the site's own intentional scale),
say that plainly instead of asserting a confirmed bug. **If a font-size (or any other selector-list
based) check reads back a suspiciously large deviation repeated identically across multiple
sections, treat that as a signal to double-check the check script's own selector construction before
reporting a sitewide bug** — see the `storefront/check-computed-style.js` selector-scoping gotcha below; that
exact failure mode (a `"h2, h3"`-style selector list only partially scoped) produced a false
"~15px vs Figma's 22px" finding in an earlier round that was purely a measurement bug.

### 5. Fix loop (bounded, only when the user has asked for fixes — not by default)

Auto-test's default job is to REPORT, not to fix — only enter this loop if asked to. For a real,
confirmed mismatch: check first whether it's actually a known merchant follow-up (missing product/
collection/image) rather than a bug. For a genuine fix, dispatch one subagent per section with the
flagged issue + Figma data + current section JSON, get back a `settings`/`blocks` patch (same
fenced-JSON contract as `setup.md`'s own subagents — never let it call `shopify/apply-section.js` itself).
**You may apply the patch to the LOCAL file and re-validate, so the user can see a concrete diff —
but per the absolute rule above, do NOT push it.** Present the validated local diff and ask the user
(or whoever owns push access) to review and push it themselves. Cap at 2 fix attempts per section
before logging it as an open item instead of looping forever — this cap is about how many patch
attempts you produce, not permission to push after N attempts either.


### 6. Report

Write the result into `jobs/<JOB>/checks.json` (`figmaCompare`, see `.claude/skills/sda-core/SKILL.md`) and the handoff pack:
per section and per viewport: PASS / FAIL + the exact difference (property, expected from Figma, actual computed
value) + the Figma PNG and site PNG paths. Mark every expected value as **Figma** (read from node JSON) or
**guess** (from an image / assumption). Do not log to a Google Sheet.

## Known real gotchas (why the rules above exist)

- **Custom domain handling**: a store argument containing a `.` (a real domain like
  `elianaluxury.com`, not just `*.myshopify.com`) must be used exactly as given — appending
  `.myshopify.com` onto an already-real domain produces a nonexistent host. Fixed in both
  `storefront/screenshot-sections.js` and `shopify/fetch-collections.js` by checking for ANY `.`, not
  specifically `.myshopify.com`.
- **Password form hidden behind a toggle**: some themes show a newsletter-signup field by default
  on `/password` and only reveal the real password input after clicking "Enter using password" —
  `storefront/screenshot-sections.js` checks visibility and clicks that toggle first when needed.
- **Password submit button lacks an explicit `type="submit"` attribute**: a bare `<button>` inside a
  form IS submit-type by HTML default, but that default is never reflected as a literal attribute —
  a `button[type="submit"]` CSS selector silently matches nothing on themes that just write
  `<button name="commit">`. Select any `button` inside the password form, not specifically
  `[type="submit"]`.
- **IntersectionObserver-gated content** (Alpine.js `x-intersect`, used to lazy-load a map iframe's
  `src` or fade in text): a single fast full-page pre-scroll can skip past the trigger threshold
  without ever crossing it on an actually-rendered frame, leaving a section that LOOKS completely
  blank even though it's genuinely configured correctly. Fix: scroll each section fully into view
  and pause briefly immediately before ITS OWN screenshot (not just one pass at the start).
- **An iframe's `src` being set (the IntersectionObserver firing) is NOT the same moment as the
  iframe's own remote content finishing its load** — confirmed real false-negative: a Google Maps
  embed's `src` was set correctly within the normal ~400ms wait, but the map TILES themselves took
  ~5 real seconds to render; a screenshot taken at 400ms shows a solid-color placeholder block that
  looks exactly like broken/missing content even though the embed is genuinely configured right. The
  user caught this by checking the live site directly and seeing the real map — always re-verify
  an "empty visual" finding by hand before writing it into a Reopen when the element in question is
  an iframe, and give any section containing an `<iframe>` several extra seconds before capturing
  (`storefront/screenshot-sections.js` now checks for `el.querySelector('iframe')` and adds a 5s wait).
- **A section's own visual comparison at the ONE viewport Figma provides (this project's designs are
  usually mobile-only, 390px) can miss a real bug that only manifests at a DIFFERENT, unchecked
  viewport.** Confirmed real case: two `image-with-text` PDP sections had `full_width: false` /
  `full_width_mobile: false` in their real config — invisible at 390px (page-width's 1440px max only
  ever constrains a viewport wider than that), but on an actual desktop monitor the image sat boxed
  inside a centered ~1440px column with ~240px of empty space on each side instead of running edge-
  to-edge, a real, user-visible "not full width" bug. The Figma mobile frame's own Video child box
  (`x`/`width` identical to the root page frame, zero inset) is what confirms the DESIGN intent was
  full-bleed even though Figma provides no desktop artwork to compare against — that structural
  Figma signal, not a desktop screenshot, is what makes this checkable even for a mobile-only design.
  When a section's schema has an explicit `full_width`/`full_width_mobile`-shaped boolean, checking
  its live value against this kind of Figma edge-to-edge signal is a cheap, deterministic, worthwhile
  addition — don't assume "we only have a mobile design" means desktop-only bugs are out of scope.
- **Cookie-consent banners obstruct section screenshots**: dismiss common accept/decline/dismiss
  buttons before capturing, or several sections' comparisons become unreliable (partially covered).
- **Shopify's own theme-preview chrome bleeds into section screenshots**: the "Draft" bar
  (`#PBarNextFrameWrapper`) and the platform privacy banner (`#shopify-pc__banner`) are fixed-
  position UI, never real theme content — hide them unconditionally, every capture.
- **A sticky header can visually overlap OTHER sections' screenshots**, and — separately — a sticky
  header wrapper can report a computed height of 0 while its actual visible content still paints
  outside that 0-height box (confirmed real case). `visibility: hidden` does NOT reliably hide such
  a case if inner content resets its own visibility; use `display: none` instead, which removes the
  whole subtree from rendering with no inheritance override possible. `storefront/screenshot-sections.js`
  detects every sticky/fixed section up front and hides all of them except the one currently being
  captured, using `display: none`.
- **JPEG-compressing a transparent Figma PNG defaults to a BLACK background**, not white — sharp
  (and most image libraries) fill removed alpha with black unless told otherwise. Always
  `.flatten({ background: '#ffffff' })` explicitly before `.jpeg()` when building an image gallery
  from Figma renders.
- **`storefront/check-computed-style.js`'s scoped-selector construction must handle comma-separated selector
  lists per-part, not as one string concatenation.** Confirmed real bug: building the scoped selector
  as `` `[id*="${sectionKey}"] ${selector}` `` when `selector` is itself a list like `"h2, h3"`
  produces `[id*="key"] h2, h3` — a CSS selector LIST where only the first part (`h2`) is actually
  scoped to the section; the second part (`h3`) is silently a page-wide, completely unscoped
  selector, and `page.$()` returns whichever matches first in document order — which can be a
  totally unrelated element on the page. This produced a real false alarm in an earlier round (a
  section's heading font-size read back as ~15px against an expected ~22px, "confirmed" across
  multiple sections) that was actually this bug, not a real site issue — a properly-scoped re-test
  (`sectionEl.querySelector('h2, h3')` via `page.evaluate`, or the now-fixed per-part-prefixed
  selector) showed ~21.6px, matching Figma. Fixed by splitting `selector` on `,` and prefixing EACH
  part individually before rejoining with `,`. Any font-size (or other selector-list-based) finding
  from before this fix should be treated as unverified and re-checked, not trusted at face value.
- **Accurate-but-useless `Reopen`s are the main failure mode, not missed bugs** (dev review of
  `[2stc4n-dx]`/`[bb-balance]`/`[drinkambi]` round 1, 2026-10-05). Of ~45 `Reopen`/`Review` rows,
  most came back `Skip` ("design miss", "design sai", "ko có seting", "theme không support"),
  `Note for SA` (store data) or `PASS` (block-count UI, Figma only showing 2 demo items). What
  survived as real fixes was color, font family, uppercase, alignment, separator glyph,
  grid-vs-carousel toggle, an element shown that should be hidden. That's why "Test scope" exists
  and why step 4 no longer measures size/padding/gap — keep it that way unless dev review says
  otherwise.
- **A generic "measure the visual gap between the first two same-row/same-column children" heuristic
  for checking itemSpacing/gap is only moderately reliable, not deterministic-grade.** It works well
  for a plain repeated-block grid/list (product/collection cards, logo rows) where the BFS correctly
  lands on the real item container, but gives false near-zero readings for sections built from
  images/carousels/marquees (a CSS-animated scrolling ticker, an `image-with-text` layout where the
  "first two children" are an image and its own wrapper touching by design, a video-carousel with
  its own internal slide margins) — the heuristic picks a structurally-adjacent-but-wrong pair in
  those cases. Treat a gap heuristic mismatch as trustworthy only when the detected container's own
  class name plausibly matches the real item-repeating wrapper (e.g. a `section-padding-` or
  collection/grid-list class) — a "found: true, gap: 0" on an image/text/carousel-shaped section is
  a strong signal the heuristic picked the wrong DOM node, not a real 0px gap, and should be reported
  as unverified rather than a confirmed finding.
