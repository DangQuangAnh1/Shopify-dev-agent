<!-- sda port of agent-setup-theme docs/playbooks/smoke-test.md (commit 4b5e622). Changed: scripts run from
.claude/skills/sda-figma-build/figma-theme, password slot always "", output to jobs/<JOB>/ + checks.json smokeTest instead of the Setup report,
push only through the guarded dev path. -->

> **Agent overrides (win over anything below):**
> - In the agent this pass is **mandatory for every figma-build job** (skill sda-figma-build step 3, after the build
>   and before the `Test:` compare), not only for `Setup2:`. "This Setup run" = the sections this job built or changed.
> - Run scripts from the agent root; add `--theme-dir=jobs/<JOB>/work` to every script that takes `<store> <themeId>`.
>   Theme = the job's DEV theme (`<dev_id>`); preview `https://<store>.myshopify.com<path>?preview_theme_id=<dev_id>`.
> - The `[password]` slot is always `""`. A password-protected store → `previewParams` of a Share-preview link, else
>   the theme-editor preview in Chrome (view only) for vision only, and computed-style checks are skipped.
> - No Google Sheet, no gallery. The ONE fix pass counts as one of the job's `maxFixRounds`.
> - Config only, as below: anything that needs CSS / Liquid goes back to sda-figma-build's fix rounds as a finding.

# AI Support Theme — Post-setup smoke test + one fix pass (`Setup2:`)

**Only for a `Setup2: ...` request.** `Setup2:` = the full [`setup.md`](setup.md) build, then THIS
file, automatically, in the same session, before setup.md's step 7 report. A plain `Setup: ...` does
NOT run this file. `Test: ...` is still the separate Auto-test task ([`auto-test.md`](auto-test.md)) —
this file borrows its comparison rules, not its logging.

**Why this exists:** a first-pass Setup (config only, no custom CSS) regularly ships config-level
mistakes — wrong text/background/pagination color, wrong font family, missing uppercase, wrong
alignment, a toggle left on/off (carousel vs grid on mobile, quick-add button on cards, popup enabled
with placeholder content, header icons). Those are exactly what testers kept reopening and devs then
fixed by hand. This pass catches and fixes them once, before the theme reaches a dev.

**Hard limits:**
- **No sheet, no gallery Artifact.** Results go only into `jobs/<JOB>/checks.json` → `smokeTest` and the handoff pack.
- **Config only.** Fix with the same tools Setup already uses (`shopify/apply-section.js`,
  `shopify/update-settings.js`, validators, the guarded dev push). Never write custom CSS / edit
  `.liquid` / `assets/` — anything that needs that goes to the report for the dev.
- **ONE fix pass, no loop.** Find → fix everything fixable → push → re-shoot only the fixed sections
  to confirm. Whatever is still wrong after that goes to the report; don't patch a second time.
- **Only within this run's scope:** the pages/sections THIS Setup run configured, nothing else.

## Step-by-step

### 0. Load the rules

`Read` [`docs/playbooks/test-scope.md`](test-scope.md) in full — what to flag, what never to flag. It is the same
rule set Auto-test uses, so a theme that passes this smoke test shouldn't come back from a tester
with findings this pass could have fixed. Prerequisite: Playwright browser installed
(`npx playwright install chromium`, one-time).

### 1. Capture

- **Reuse the Figma data/images Setup already fetched** (step 5's per-section PNGs and node JSON) —
  don't re-render or re-fetch anything Setup already has on disk.
- Screenshot every page this run configured (real product/collection handles, same never-guess rule
  as Setup), section by section:
  ```
  node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/screenshot-sections.js <store> <dev_id> <path> jobs/<JOB>/shots/smoke-<device> "" [sectionKeys] [viewport] ["<previewParams>"]
  ```
  `viewport` (`"WIDTHxHEIGHT"`) MUST match the Figma frame width (mobile-only Figma is common — check
  the frame's `box.width`; if Figma has both desktop and mobile frames, shoot both). Default is
  `1440x900`. Pass `""` for `sectionKeys` to shoot the whole page.
- Push propagation: shoot after the last push; if a section still shows pre-push content, wait and
  re-shoot that section before treating it as a finding.
- A section that looks blank (lazy/IntersectionObserver content, iframe/map still loading) → re-shoot
  just that section via `sectionKeys` and look again before calling it a finding.
- Header mega-menu / drawer / popup: only if Setup configured them; open the interactive state
  yourself if needed (the script only shoots the static state).

### 2. Compare

Per section (dedupe sections reused across pages — compare once):

- **Vision:** one lightweight reviewer subagent per batch of sections, given Figma PNG + live PNG,
  plus test-scope.md's "Focus on" AND "Do NOT flag" lists verbatim in its prompt. Ask for findings
  only, in the shape `<element> <property>: expect <Figma> - actual <live>`.
- **Computed style** (deterministic, expected values from the Figma node JSON, never from a
  screenshot): `background-color` of the section and each distinct background zone; `color`,
  `font-family`, `text-transform`, `font-style` for headings, key text, buttons, badges:
  ```
  node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/check-computed-style.js <store> <dev_id> <path> jobs/<JOB>/figma/smoke-checks-<device>.json "" [viewport] ["<previewParams>"]
  ```
  No font-size / font-weight / padding / gap checks (test-scope.md).

Drop everything test-scope.md says not to flag. Then sort each remaining finding into:

| Bucket | Example | Action |
|---|---|---|
| **A. Config-fixable** | wrong color value written, wrong font picker, uppercase toggle off, alignment select wrong, `swiper_on_mobile` on, quick-add on, popup left enabled, header icon toggled wrong, breadcrumb separator (if the theme has the option) | Fix in step 3 |
| **B. Needs custom CSS** | border on a group with no border setting, element color with no setting | Report for dev, don't touch |
| **C. Store data** | missing collections/products/menus/links/videos/apps, demo FAQ/quiz content | `storeData` in checks.json (Việc merchant cần làm) |
| **D. Theme bug** | heading color derived from text color | Report once |

For bucket A, confirm the real setting id from the section/block schema (`shopify/read-section-schema.js`)
or theme settings (`shopify/read-settings.js`) before writing — same discipline as setup.md step 5.

### 3. Fix once

- Section/block settings — merge a small patch into the existing section (never rebuild it here):
  ```
  node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/apply-section.js <store> <dev_id> templates/<page>.json <sectionKey> <patch.json> "" <figmaDataFile> merge --theme-dir=jobs/<JOB>/work
  ```
  then `validate/template-types.js` on that template.
- Theme settings (colors, typography, product card): `shopify/update-settings.js`, never a raw edit
  of `settings_data.json` (setup.md step 2 rules).
- Same HARD STOP as setup.md step 6 on any "Flagged (ambiguous)" note.
- Push every touched file once, through the guarded dev path only: `node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <dev_id> jobs/<JOB>`
  → `bash scripts/push-guard.sh <store> <dev_id> jobs/<JOB>/work` → `bash scripts/theme-push.sh <store> <dev_id> jobs/<JOB>/work`
  → `git -C jobs/<JOB>/work commit -qam "pushed smoke-fix"`. Never `push-theme.js`, never `--allow-live`.
- Re-shoot ONLY the fixed sections (`sectionKeys`) and re-run their computed-style checks. Fixed →
  done. Still wrong → move to the report as unresolved; no second patch.

### 4. Feed the handoff (`checks.json` → `smokeTest`)

Write a **"Smoke test"** block (`fixed`, `needsDev`, `themeBugs`, `storeData` arrays) — the handoff pack shows it:

1. **Đã tự sửa** — per section, one line per fix: `<element> <property>: <old> → <new>` (setting id).
2. **Cần dev (custom CSS / chưa sửa được)** — bucket B + anything still wrong after the fix pass,
   in the `expect - actual` format, nothing else.
3. **Lỗi theme** — bucket D, once each.
4. Bucket C (`storeData`) = "Việc merchant cần làm" in the handoff, not a code fix. An
   image that's still a placeholder because its file isn't uploaded yet is list B (dev), not a finding.

Nothing that matches Figma, and nothing from test-scope.md's "Do NOT flag" list, appears anywhere in
this block.
