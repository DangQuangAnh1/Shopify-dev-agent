---
name: sda-figma-build
description: Build or change a Shopify theme section / page from a Figma design on the job's DEV theme, then self-check it against Figma (desktop + mobile screenshots, computed styles, gaps), Theme Check and console errors, in at most maxFixRounds rounds. Use from sda-dev-task step 5 when classify.json type is figma-build. Never for a live theme.
---

# Figma → dev theme (B2, B7–B10)

Called by **sda-dev-task** step 5 with `jobs/<JOB>/` ready: `task.md`, `classify.json` (level `nho`/`vua`, or `lon`
with operator approval), the DEV theme pulled into `work/`. Conventions: `.claude/skills/sda-core/SKILL.md`.
Scripts: `.claude/skills/sda-figma-build/figma-theme/` (read-only copy of agent-setup-theme, `SOURCE.md`). Reference playbooks there:
`docs/playbooks/setup.md` (reading Figma, matching + configuring sections), `auto-test.md` (the `Test:` flow),
`test-scope.md` (what to flag / ignore). Their "Agent overrides" block wins over their body.

Run everything from the agent root, one command per Bash call. Every script that takes `<store> <themeId>` also gets
`--theme-dir=jobs/<JOB>/work`. The `[password]` argument of storefront scripts is always `""`.

## 1. Read Figma once, cache it (B2)
- Figma links come from `task.md`. List the nodes you need in `jobs/<JOB>/figma/nodes.txt` (`<key>|<figma url with node-id>`,
  one section per line; key = short slug).
- **Cache first**: before any Figma call, check `jobs/<JOB>/figma/json/<key>.json` / `png/<key>.png`. Never fetch a node
  that is already cached in this job (re-runs `r2`, `r3` reuse the parent job's `figma/`).
- Fetch all sections of one file in ONE call: `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/fetch-nodes.js jobs/<JOB>/figma/nodes.txt jobs/<JOB>/figma/json`
  and render: `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/render-images.js jobs/<JOB>/figma/nodes.txt jobs/<JOB>/figma/png [0.5 for tall frames]`.
  Whole page / unknown structure → `fetch-node.js "<url>" 3` first (shallow) to find section node ids.
- Facts by code, not by reading the whole tree: `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/extract-section-facts.js jobs/<JOB>/figma/json/<key>.json`
  → save to `figma/facts/<key>.json`. `confidence: confirmed` = **Figma**; `ambiguous` = read the raw JSON / PNG for that fact.
- Icons with a "Custom icon (SVG)" field → `export-icon-svg.js "<url of the outer icon node>" <w> <h>` → `figma/icons/<name>.svg`.
- `ERROR: FIGMA_TOKEN_REQUIRED`, 403, or **429** (rate limit; the team once waited ~94 h) → stop calling Figma for this
  job, do not retry in a loop, write `"figma": {"source": "fallback", "reason": "<error>"}` in `checks.json`, and use the
  **fallback**: design images attached to the task (`jobs/<JOB>/input/`). Say so in the handoff:
  "So theo ảnh export, không đọc được Figma (<lý do>)". Without Figma JSON every value is a **guess**: no computed-style
  checks with guessed expected values (they would prove nothing), vision compare only. No image either → back to
  sda-dev-task as `chua-ro` (ask for the Figma access / export).

## 2. Build on the dev theme (B7)
- Theme notes first: `.claude/skills/sda-figma-build/figma-theme/theme-profiles/<eurus|maximize>/notes.md` (+ `section-hints.json`, `font-scale.json`,
  `padding.json` when present). Other themes → no profile; read the theme's own schemas.
- Which real section: `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/match-section-names.js <store> <dev_id> "<figma url>" --table --theme-dir=jobs/<JOB>/work`
  then setup.md §4 (content + blockTypes decide, a name match is only a candidate);
  `read-section-schema.js <store> <dev_id> <type> --theme-dir=…` for the real setting ids.
- **Existing section fits** → configure it (setup.md §5–6): `apply-section.js` (template JSON, local write into `work/`),
  `update-settings.js` (settings_data), fonts via `check-font-name.js`. Validate: `validate/template-types.js`,
  `validate/section-values.js`, `validate/text-provenance.js` (texts must come from Figma, not invented).
- **Maximize colors / color tones / type scale** live in Figma variable collections (theme-profiles/maximize/notes.md §2a):
  REST cannot read them. A person runs `.claude/skills/sda-figma-build/figma-theme/scripts/figma/plugin/read-maximize-tokens.figma.js` inside Figma
  (Figma MCP `use_figma`, not available to the agent) and attaches the JSON dump to the task; the agent then runs
  `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/resolve-color-tones.js jobs/<JOB>/input/<dump>.json --schema jobs/<JOB>/work/config/settings_schema.json`
  → `settingsPatch` for `update-settings.js` + per-section tones; read its `warnings` / `unknownIds` / `unmapped` first.
  No dump → don't touch Store colors / tones, list them as guesses and ask for the dump in the handoff.
- **Needs code** (new section, new block, markup no setting gives) → skill **shopify** (Liquid / schema reference;
  `search_docs` queries without store names, customer data or customer code) + skill **theme-customize**
  (`bss-` files, small marked hooks). Mark Liquid edits `{% comment %} AI <TASK>#<CMT> {% endcomment %}`. No CSS comments.
- Text, images, links: real content from Figma; images from the store's files only. A value you could not read from
  Figma → leave the default and list it as a guess, never invent copy.

## 3. Push to the dev theme (only path)
**Project mode** (sda-core "Project mode"): no push at all — edit `<project>/…` in place, then
`project.mjs preview jobs/<JOB> --content dev|live` + `shopify theme dev` and check on `http://127.0.0.1:<port>` in step 4.

`node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <dev_id> jobs/<JOB>` → `bash scripts/push-guard.sh <store> <dev_id> jobs/<JOB>/work`
→ `bash scripts/theme-push.sh <store> <dev_id> jobs/<JOB>/work` → `git -C jobs/<JOB>/work commit -qam "pushed rN"`.
dev-guard exit 7 / 8 / 6 → stop and follow its message (sda-dev-task). Never `live-push.sh`, never `--allow-live`.
After the push, grep the output for "error" (Shopify can reject a whole JSON file while the CLI still exits 0).

## 3b. Smoke test + one config fix pass — MANDATORY after the build, before the `Test:` compare
Follow `.claude/skills/sda-figma-build/figma-theme/docs/playbooks/smoke-test.md` (agent overrides at its top) on every section this job built or
changed: reuse the cached Figma PNG / JSON, screenshot the dev preview at the Figma frame widths, compare (vision +
computed style from Figma values), sort findings A (config) / B (needs CSS / Liquid) / C (store data) / D (theme bug),
fix bucket A ONCE (apply-section / update-settings, push via step 3), re-shoot only the fixed sections.
Write `checks.json` → `smokeTest` (`fixed`, `needsDev`, `themeBugs`, `storeData`). The fix pass counts as one of the
`maxFixRounds`. Bucket B findings go into the fix rounds below; C goes to the handoff as "Việc merchant cần làm".

## 4. Self-check every round (`Test:` flow, B8–B9)
Preview: `https://<store>.myshopify.com<path>?preview_theme_id=<dev_id>` (+ `previewParams` of a Share-preview link when
the store has a password). Viewports: desktop `1440x900`, mobile `390x844` (or the Figma frame widths).
1. Site screenshots per section:
   `node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/screenshot-sections.js <store> <dev_id> <path> jobs/<JOB>/shots/<device> "" "<sectionKeys>" <viewport> "<previewParams>"`.
   "no shopify-section elements" / password page → theme-editor preview in Chrome (view only, CLAUDE.md) for images, and
   no computed-style / gap checks this round (`"figmaCompare": {"status": "skipped", "reason": "password"}`).
2. Layout by vision: Figma PNG vs site PNG per section and device, scoped by `test-scope.md` (ignore real-data
   differences, font antialiasing, mock content). Flag only what a tester would reopen.
   Compare sheet (proof for verifier / review / handoff): `jobs/<JOB>/figma/compare-<device>.json` =
   `[{"label": "<section>", "figma": "<Figma png>", "live": "<site png>"}]` in page order →
   `node .claude/skills/sda-figma-build/figma-theme/scripts/setup/compare.js --list jobs/<JOB>/figma/compare-<device>.json --out jobs/<JOB>/compare-<device>`
   → Read every sheet (a missing shot shows as a red box). Viewport shots only (password store, Chrome preview) →
   `node .claude/skills/sda-figma-build/figma-theme/scripts/setup/stitch.js jobs/<JOB>/<page>-<device>.png <shot1> <shot2> … [--last-offset <px>]`.
3. Computed styles: write `jobs/<JOB>/figma/checks-<device>.json` from **Figma** values only (color, background,
   font-size/weight/style, text-transform), run `check-computed-style.js <store> <dev_id> <path> jobs/<JOB>/figma/checks-<device>.json "" <viewport> "<previewParams>"`.
4. Gaps of repeated items (cards, logos): `measure-gap.js <store> <dev_id> <path> <sectionKey> "" <viewport>`; trust it only
   when `containerClass` is a real item wrapper (auto-test.md gotcha).
5. Theme Check: `shopify theme check --path jobs/<JOB>/work --output json` → count errors on the changed files only.
6. Console: `node .claude/skills/sda-core/scripts/console-check.mjs --url "<preview url>" --device <desktop|mobile> --out jobs/<JOB>/console-<device>.json`
   (exit 1 = errors, 3 = page not loaded / password). Compare with the live page when an error may be pre-existing
   (`--url` on the live storefront) and report only NEW errors as ours.

## 5. Fix rounds (B10)
Anything failing → fix in `work/`, push (step 3), re-run step 4. At most `maxFixRounds` (`node scripts/config.mjs maxFixRounds`,
default 1) round in total. Tune CSS live in DevTools first (CLAUDE.md fix principle 7): design read first, then
side-by-side crop at the Figma frame width + measured diff table on every try; the code round only writes what
already matched, and is checked with the same compare. Never report "khớp design" without that table + image. Stuck on the same failure twice → skill **ce-debug** (reproduce, find the cause first).
After the last round → stop, keep what passes, list the rest as "Cần dev check: <what still differs>".

## 6. Write `jobs/<JOB>/checks.json` (read by sda-verifier and .claude/skills/sda-core/scripts/handoff.mjs)
```json
{
  "figma": { "source": "rest | fallback", "reason": "", "nodes": ["hero", "usp-bar"] },
  "rounds": 2,
  "themeCheck": { "errors": 0, "warnings": 3, "files": ["sections/bss-hero.liquid"] },
  "console": { "desktop": { "errors": 0, "new": 0 }, "mobile": { "errors": 0, "new": 0 } },
  "figmaCompare": {
    "status": "pass | fail | partial | skipped",
    "sections": [
      { "key": "hero", "device": "desktop", "result": "pass | fail",
        "figmaPng": "figma/png/hero.png", "sitePng": "shots/desktop/<sectionKey>.png",
        "diffs": [ { "what": "title font-size", "expected": "48px", "actual": "40px", "source": "Figma | guess" } ] }
    ]
  },
  "smokeTest": { "fixed": ["hero heading color: #111 → #0d1b2a (heading_color)"], "needsDev": [], "themeBugs": [], "storeData": [] },
  "guesses": ["button link: Figma has no URL, left #"]
}
```
Every expected value carries `source`: **Figma** (read from node JSON / facts `confirmed`) or **guess** (image, ambiguous
fact, assumption). The handoff lists all guesses so the reviewer checks them first. Log `FIGMA`, `CHECK rN` lines to
`timeline.md`; return to sda-dev-task step 5 (fix.diff) → step 6 (sda-verifier).
