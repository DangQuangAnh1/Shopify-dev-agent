# Test scope — what to flag, what to ignore

**Shared by two playbooks, read on demand by both:** [`auto-test.md`](auto-test.md) (`Test:` — verify
+ log to sheet) and [`smoke-test.md`](smoke-test.md) (`Setup2:` — post-setup smoke test + one fix
pass). Kept in its own file so a `Setup2:` run doesn't have to load the whole Auto-test playbook
just for these rules. Any change to what counts as a finding goes HERE, so both stay in sync.

**Source: dev review (cột F `Review Test` + cột H `Dev note`) of 3 real round-1 tabs —
`[2stc4n-dx]`, `[bb-balance]`, `[drinkambi]` AI Testing, reviewed 2026-10-05.** Most `Reopen`s in
those rounds were technically accurate but useless: they got turned into `Skip`/`PASS`/`Note for
SA` because the Figma design is never pixel-exact to the theme, the difference had no setting to
change, or it was store data rather than a theme-build issue. Auto-test's job is to catch what a dev
can and should fix when setting up the theme, not to list every pixel diff.

**Focus on (these are what devs actually fixed):**
- **Layout**: column count, block order, alignment (e.g. tab row left vs centered, heading left vs
  centered on mobile), grid vs carousel *when a setting controls it* (`swiper_on_mobile`-style),
  an element shown/hidden when there is a toggle (quick-view/quick-add button on cards, popup
  enabled with default placeholder content, header icons on/off).
- **Font**: font family (serif vs sans — heading/body font picker or a per-block font option),
  `text-transform` (uppercase), `font-style` (italic vendor).
- **Color**: text, button, badge, pagination/indicator colors, in-stock color, breadcrumb color —
  especially anything that makes text unreadable on its background.
- **Background**: section/zone background colors, number of distinct background zones/bands.
- **Component type**: breadcrumb separator glyph, badge style, a structurally different component.

**Do NOT flag (each was reviewed as `Skip`/"design miss"/"design sai" or flipped to `PASS`):**
- **Font-size / font-weight differences** (heading 35 vs 25px, FAQ 16.6 vs 14px, button text 12 vs
  14px, product title 13.9 vs 16px) — the theme's own type scale wins; Figma is the inaccurate side.
- **Padding, margin, item gap, line spacing, content max-width, drawer width, image aspect/height,
  border radius** — no `Reopen`, and don't write them into the note "chỉ ghi nhận" either.
- **Theme-default icons and controls**: hamburger icon / round background, close `X` style, share
  icons, arrow style, progress bar width/track, tab dividers, divider thickness, accordion active
  border.
- **Button wrapping / button width** ("block button dài quá thì xuống dòng thôi", "không chỉnh được
  width"), price on 1 line vs 2 lines, badge size.
- **Block-count-dependent UI**: announcement arrows, slider pagination/counter, progress bar,
  carousel-vs-static that the theme switches automatically by number of blocks/cards. Figma's
  number of demo items (2 categories, 3 testimonials, 1 slide) is not a requirement — the merchant
  duplicates blocks. → `PASS`.
- **Mobile-only extras that the theme always adds** (e.g. a progress bar under a logo list).
- **Scroll/reveal animations** (text fading in on scroll) — not a defect.
- **Unsupported features**: overlay/backdrop behind popup when the theme has none, layouts only an
  app block can produce ("không thể setup như figma - dùng block của App").

**Store data, not a build issue → `Note for SA` (one short line) or omit:** missing/wrong
collections, products, product images, blog posts, menus, social links (demo `shopify` links),
payment icons / language selector (shown once the store has the data), reviews app, subscription
app, pickup, Search & Discovery filters / metafields / metaobjects (MTF/MTOBJ), B2B quick order,
feature icons tied to `applied_collections`, collapsible-tab demo content. If the store data is the
ONLY difference, the section is `Note for SA`, never `Reopen`. Don't speculate about data you can't
see ("có thể chưa gán ảnh") — either confirm it or leave it out.

**Theme-level bugs → report once, not per section.** If the same mismatch repeats across sections
and traces to the theme itself rather than this store's config (confirmed case: heading color
follows the text color, no separate heading color setting → "lỗi theme — báo theme check update"),
write ONE row/report line for it, and don't mark each affected section `Review`/`Reopen` for it.

**Figma frames that aren't in any template** (a loose component next to the pages, e.g. a "Flash
sale" countdown not placed on Home/Collection/Product) → don't create a row; mention it once in the
step 7 report as "Figma có frame X nằm ngoài template — cần xác nhận".

**Verdict mapping:** only ignored differences → `PASS`. Only store data → `Note for SA`. Needs a
human decision (design intent genuinely unclear) → `Review`, sparingly. A real difference in the
"Focus on" list → `Reopen`.
