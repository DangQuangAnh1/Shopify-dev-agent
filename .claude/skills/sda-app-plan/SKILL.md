---
name: sda-app-plan
description: Write the plan for a custom app / checkout extension / Shopify Functions task for the BA to review — exactly 6 sections (flows incl. edge cases, what changes, data and scopes, risks, how to test on the dev store, open questions + ET), no code. Use when sda-classify gives level can-ba, when a task asks for an app, checkout UI extension, Function, webhook or app proxy, or when the BA replied to an earlier plan.
---

# Plan for BA (custom app, checkout, Shopify Functions)

These tasks touch discounts, shipping and payments, so nothing is coded until the BA confirms the flow on PMS.
This skill writes `jobs/<JOB>/app-plan.md` only. It never creates or edits code, never runs
`shopify app deploy`, `shopify app release`, `shopify app config push` (the hook blocks them) and never touches a live store.

The 6 sections come from the approved report, Mục 3.4 "Nhóm custom app, checkout, Shopify Functions"
(the 6 sections are fully listed below; the report is not needed at runtime): flow, phần sẽ sửa, dữ liệu và quyền, rủi ro, cách test, câu hỏi và ET.

## 1. Read
- `jobs/<JOB>/task.md` (sda-dev-task step 1): description, latest assignment comment, ET, attachments, Figma.
- Figma (if any): the cached files in `jobs/<JOB>/figma/` (.claude/skills/sda-figma-build/figma-theme scripts; never re-fetch a node).
- The app code, read-only: local path or clone into `workspaces/app/<name>` (gitignored). Look at
  `shopify.app.toml` (scopes, webhooks, app proxy), `extensions/*/shopify.extension.toml` (targets, Function APIs),
  `app/` routes, existing metafield / metaobject definitions. No app repo → say so; plan from the task alone.
- Store profile: `stores/<store>/CUSTOMIZATIONS.md` (app blocks / snippets in the theme), lessons
  (`sda-learnings` search, `--loai custom-app`).
- A BA reply to an earlier plan (Reopen): read every BA answer first; change only what they answered or corrected.

## 2. Check Shopify facts — never from memory
Use skill `shopify` (Shopify AI Toolkit, `scripts/search_docs.mjs`) for: which Function API / extension target fits,
plan requirements (Shopify Plus for checkout UI on information / shipping / payment steps, Functions limits),
API version, scope names, rate limits. Queries contain only generic terms (e.g. "discount function cart lines
product metafield") — **never** store names, customer data, product names of the client or client code.
Each fact you rely on gets its doc URL in the plan.

## 3. Write `jobs/<JOB>/app-plan.md` (Vietnamese, for the BA)
Run skill `ce-plan` for structure and readiness, then force it into exactly these 6 numbered sections (headings must
keep the numbers and words; `.claude/skills/sda-core/scripts/eval-check.mjs` checks them):

```
# Plan <TASK>: <việc, 1 dòng>
Loại: custom app | checkout extension | Shopify Functions · Store dev: <handle> · App dev: <name> · Ngày: YYYY-MM-DD

## 1. Flow hiện tại và flow cần làm
Hiện tại: … (từng bước người mua / admin)
Cần làm: … (từng bước)
Trường hợp đặc biệt: giỏ trống, nhiều currency / market, B2B, khách chưa đăng nhập, sản phẩm hết hàng, Shop Pay /
express checkout, POS (nếu liên quan), app khác cùng sửa giá / ship.

## 2. Phần sẽ sửa
| Thành phần | File / extension / Function / webhook / API | Sửa gì |
Chỉ phần cần cho task; ghi rõ tạo mới hay sửa.

## 3. Dữ liệu đọc, ghi và quyền (scope)
Dữ liệu đọc / ghi (metafield, metaobject, cart attribute, order…), scope app cần thêm và lý do từng scope.

## 4. Rủi ro và ảnh hưởng
Tới theme (app block, snippet), app khác, checkout đang chạy, giới hạn plan Shopify / Function, hiệu năng; cách giảm.

## 5. Cách test trên store dev
Các ca test (bước + kết quả mong đợi). Phần store dev KHÔNG test được (VD: cần Shopify Plus, cổng thanh toán thật,
market thật) và đề xuất test ở đâu.

## 6. Câu hỏi còn mở và ET
1. <câu hỏi cho BA>?   (tối đa 5; mỗi câu 1 dòng, có phương án gợi ý nếu có)
- ET: <x>h (code + test trên app dev; tách theo phần ở mục 2 nếu > 8h)
```
Rules:
- At most 5 questions; each one changes what will be built. Facts the agent can look up are not questions.
- ET follows skill `estimate` (time with the agent + review + test); compare with similar lessons (`gio_thuc_te`).
- No customer data, no secrets; IDs of the dev store / dev app only.
- Do not write code snippets beyond names (function / file / query names). No file other than `app-plan.md`.

## 4. Review before handing over
1. Skill `bmad-review` on `app-plan.md` with the adversarial and edge-case lenses. Fix real findings
   (missing edge case, wrong scope, untestable step). Note what you rejected and why at the end of the run log.
2. Skill `humanizer` on the final text (Vietnamese, short sentences, no filler); keep the 6 headings unchanged.
3. Self-check: `node .claude/skills/sda-core/scripts/eval-check.mjs E6 jobs/<JOB>` sections and question count pass (other E6 criteria
   apply to eval runs only).
4. Timeline: `APP-PLAN <n> câu hỏi, ET <x>h`.

## 5. Hand back (sda-dev-task does the PMS part)
- The dev posts the plan on the PMS task for the BA (`dev.postToPms` false → sda-dev-task writes `pms-reply.md`:
  short header + "Plan cho BA: …" + the plan). BA answers by comment on the task so the agreed flow can be found later.
- BA still has open questions → re-run this skill on the answers, new version of `app-plan.md` (keep the old one as
  `app-plan-v<n>.md`).
- **Coding starts only after the BA writes that the flow is clear.** Then code exactly the plan, on the dev app and
  dev store only (sda-dev-task step 5); anything outside the plan → stop, the dev tells the BA on the task.
  The agent never deploys an app; a dev deploys after review.

## Done when
`app-plan.md` has the 6 numbered sections, ≤ 5 questions, an ET, doc links for every Shopify fact used, passed
bmad-review and humanizer, and no code file was created.
