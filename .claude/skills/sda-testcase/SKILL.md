---
name: sda-testcase
description: Write tester notes and test cases (Excel, team format) for a finished Shopify dev task, and learn from the tester's edited file. Use at step 8 of /xu-ly-dev after sda-verifier passed, or when asked "tạo test case cho task", "task này cần test gì", "tester sửa test case xong rồi, học giúp". Not for support /xu-ly tasks.
---

# sda-testcase

Adapted from the team skills `magento-testcase-standard` + `magento-testcase-generate` (+ `-learn`), rewritten for
Shopify themes. Same 10-field schema, same Excel columns and sheets (`TestCases` / `AI_Original` / `Meta`) testers know.
Self-contained: everything needed is in this folder and `.claude/skills/sda-core/scripts/testcase-xlsx.mjs` (no Python, no npm package).

Why: a generic case ("check the banner looks fine") does not catch the bugs testers really send back — mobile only,
a second copy of the same section, an empty setting, an app block, a second language. A case must name the exact
condition, and keep the tester's words apart from the dev's evidence.

## Inputs
`jobs/<JOB>/task.md` (requirements), `classify.json`, `fix.diff`, `checks.json`, `verify.md`, the store's
`stores/<store>/CUSTOMIZATIONS.md`, and `lessons.md` in this folder.

## 1. Schema — every entry has these fields (JSON keys in brackets)
| # | Field | Required | Reader | Content |
|---|---|---|---|---|
| 1 | ID [`id`] | yes | both | `<TASK>-<CMT>-01`, `-02`… unique |
| 2 | Area / feature [`area`] | yes | tester | business name: "Trang chủ — banner khuyến mãi", never a file name |
| 3 | Preconditions [`preconditions`] | yes | both | concrete: theme (dev theme name, preview link), device + width, logged in/out, market/language, the data needed (product with 0 / 1 / many variants, long title…), editor setting values |
| 4 | Steps [`steps`] | yes | tester | numbered actions a tester who never saw the task can follow |
| 5 | Expected [`expected`] | yes | tester | what is visible on screen, matching Figma; no file/class names |
| 6 | Technical evidence [`evidence`] | yes when code changed | dev | `theme check` result, console clean, `getComputedStyle` values, Figma node id, screenshot path |
| 7 | Known noise [`noise`] | if any | dev | warnings that existed before (app scripts, third-party console errors) |
| 8 | Repeat [`repeat`] | only for state/race bugs | tester | e.g. "mở/đóng cart drawer 5 lần" |
| 9 | Status [`status`] | yes | both | `Pass` (verified in a real browser by the agent) · `Fail` (with evidence) · `Skip` (reason confirmed) · `Review` · `Pending` (default) |
| 10 | Notes [`notes`] | should | dev | task link, CUS-xxx id, lesson ids applied `[theo bài học S-xx]` |

## 2. Coverage checklist — go through every line before calling the set complete
- [ ] **Happy path** on the page / template the task names.
- [ ] **Devices**: desktop (1440) AND mobile (390); tablet (768) when the layout has a breakpoint there. Figma usually
      has desktop + mobile frames → one case each.
- [ ] **Logged in / out** when the section shows customer data, prices for B2B, or account links.
- [ ] **Theme editor setting variants**: each new or changed setting — default value, other values, empty
      (no image, no text, no link), toggles off. A merchant will try them.
- [ ] **Data edge cases**: empty (collection with 0 products, product without image / compare-at / variants),
      long (long title, 3-line text, many blocks), sold out, many variants.
- [ ] **Same section several times**: the section added twice on one page (IDs, JS init, CSS scoped by section id).
- [ ] **Siblings**: other templates using the same snippet / section (product vs quick view vs featured product;
      `main-product` vs `featured-product`); other customizations in the same file (`CUSTOMIZATIONS.md`) → one case each.
- [ ] **App embeds / app blocks** on that page (reviews, wishlist, upsell): still render and still work.
- [ ] **Locales / markets**: second language (translation keys, no hard-coded text), other currency format, RTL if the store has it.
- [ ] **Cache / CDN of theme assets**: test on the preview link after the push, hard reload; CSS/JS changes may need
      a new asset version — say so in preconditions.
- [ ] **Console / performance**: no new console errors; images lazy-loaded below the fold (dev block).
- [ ] **Accessibility basics** when the task adds interactive parts: keyboard focus, alt text, button labels.

## 3. Two blocks, never mixed
Tester block (fields 2–5, 8): plain Vietnamese business words. Dev block (6, 7, 10): technical evidence.
Wrong: "Kiểm tra `.banner__content` padding 48px theo node 12:34". Right: tester → "Khoảng cách giữa chữ và mép
banner giống thiết kế"; dev → "`getComputedStyle(.banner__content).paddingTop = 48px`, Figma node 12:34".

## 4. Generate (after sda-verifier PASS)
1. Read `lessons.md`; apply `Đã xác nhận` lessons (mark `[theo bài học S-xx]` in notes); `Đề xuất` ones only as hints.
2. Write `jobs/<JOB>/testcases.json` (list of entries, keys above). Status `Pending`, except `Pass` for what
   the agent itself verified in a real browser (screenshot / computed style in `checks.json`).
   One main entry per requirement in `task.md` + one per sibling / regression found in step 2.
3. Never overwrite a file already handed to the tester: if `jobs/<JOB>/testcases.xlsx` exists, write
   `testcases-v2.json` / `testcases-v2.xlsx` with ids `<TASK>-<CMT>-v2-01…`.
4. `node .claude/skills/sda-core/scripts/testcase-xlsx.mjs build jobs/<JOB>/testcases.json jobs/<JOB>/testcases.xlsx --ticket <TASK>-<CMT>`
5. Write `jobs/<JOB>/tester-notes.md` (Vietnamese, short; the tester reads it before the Excel):
   ~~~
   # Ghi chú cho tester — <TASK>#<CMT>
   - Theme: <dev theme preview link> (draft)
   - Đã sửa: <page → section, 1 line each, business words>
   - Cần chuẩn bị: <data / settings / account>
   - Test case: testcases.xlsx (<N> case; sửa ngay ở sheet TestCases, ghi lý do ở cột "Ghi chu tester")
   - Ngoài phạm vi: <what was not changed and must not be tested as part of this task>
   ~~~
6. Timeline: `echo "$(date +%H:%M) TESTCASE <N> cases, testcases.xlsx" >> jobs/<JOB>/timeline.md`.

## 5. Learn from the tester's file
When the tester returns the edited `.xlsx` (path given, or a newer file in `jobs/<JOB>/input/`):
1. Copy it to `jobs/<JOB>/testcases-final-<yyyymmdd-hhmm>.xlsx` (never edit the tester's file).
2. `node .claude/skills/sda-core/scripts/testcase-xlsx.mjs diff <final.xlsx> --ai jobs/<JOB>/testcases.json > jobs/<JOB>/testcase-delta.json`
   (`integrity` not ok → trust `--ai`, say so).
3. Classify each change: `ADD-DIM` (missed a checklist dimension) · `ADD-BIZ` (business rule not visible in code) ·
   `FIX-PRECOND` · `FIX-WORDING` · `REMOVE` · `STATUS-DISAGREE` · `ENV`. Quote the AI text and the tester text.
4. The reason comes from the column "Ghi chu tester". None and not inferable → a question for the tester, no lesson yet.
5. Add lessons to `lessons.md` only as new rows, form "Khi … → luôn …": `Đề xuất` from one task; `Đã xác nhận` when the
   tester explained it or it repeats on a 2nd task. A lesson about the store's business, not test design, goes to the
   experience store via skill `sda-learnings` instead. No customer names, emails, store domains, accounts.
6. Write `jobs/<JOB>/testcase-learn.md`: delta table, `delta_rate_percent`, `added_by_tester`, questions, new lessons.

## Never
Never mark `Pass` from reading code only. Never put passwords / staff accounts / customer data in a test case.
Never post the test cases on PMS while `dev.postToPms` is false — they go in the handoff pack.
