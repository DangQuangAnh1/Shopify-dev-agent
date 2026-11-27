---
name: sda-pm
description: PM (điều phối) of the Shopify Dev Agent — EVERY chat message goes through it first, before any other skill or any file edit. Classifies the request, opens a PM job with a checklist (pm.mjs), routes to the right playbook (sda-dev-task, xu-ly, theme-update, sda-app-plan, Q&A), dispatches the subagents (sda-verifier, sda-review reviewers, conflict-resolver…), and refuses to report "done" until every required step has evidence. Use on every user message in this project, even short ones ("sửa lại", "check xem", "ok làm đi").
---

# sda-pm — every request goes through the PM

Why: requests made in chat skipped the skills (no job, no verifier, no lessons) and were reported "done / khớp design"
when they were not. The PM is the main session itself (subagents cannot start other subagents, so only the main
session can orchestrate). Two hooks keep it honest: `UserPromptSubmit` reminds it on every message, `Stop` blocks
ending a turn while a job with edits misses required steps (`pm.mjs hook-intake` / `hook-stop`).

Script: `node .claude/skills/sda-pm/scripts/pm.mjs <cmd>` (run from the agent folder). Job files live in
`jobs/<JOB>/` like every sda job (`task.md`, `pm.json`, `learnings-used.md`, `figma/`, `compare.md`, `verify.md`…).

## 1. Triage — first thing on every message
1. `pm.mjs status`. A job is open and this message answers / continues it → `pm.mjs resume`, go to §3 at the first
   missing step. A NEW request while a job is open → finish it, or `pm.mjs wait --question "…"` if it is blocked on
   the operator, then start the new one.
2. Classify (one line in the reply, e.g. `PM: ui — sửa style form services theo Figma`):
   | type | when | playbook |
   |---|---|---|
   | `question` | only asks / explains / checks, nothing will be edited | answer from docs / code / tools; cite sources |
   | `ui` | anything visible: CSS, layout, section look, "giống design", "style lại" | sda-dev-task (+ sda-figma-build when Figma) |
   | `change` | logic / Liquid / settings / JSON / metafield, not mainly visual | sda-dev-task |
   | `support` | PMS `[Request]` support task | `/xu-ly` (project mode: `/xu-ly-dev`) |
   | `theme-update` | update theme version | skill theme-update |
   | `app-plan` | custom app / checkout / Functions | sda-app-plan (plan only) |
   | `ui` | speed: "tối ưu tốc độ", PageSpeed / CWV, a pagespeed.web.dev link | skill speed-optimize (project mode: its "Project mode" part) |
   | `question` | project / presale ET: whole build, migration, B2B setup, audit, proposal / WBS, "ET project" (analysis + ET + proposal xlsx in `jobs/<JOB>/`, no store / theme edit) | skill estimate → `presale-flow.md` |
   | (agent itself) | change the agent's skills / scripts / rules | type `change`, files under the agent folder |
   Unclear between two → pick the stricter one (`ui` > `change` > `question`). A "question" that turns into an edit →
   stop, `pm.mjs start` a real job first.
3. `pm.mjs start --type <type> --slug "<3-6 words, no customer names>" --request "<operator's words>"`
   → fill `jobs/<JOB>/task.md` (request verbatim, design links, preview URL, files to change) → `pm.mjs done intake`.
   Questions also get a job (cheap: intake → implement → report) so nothing is answered from memory unchecked.

## 2. Hard rules for the PM
- No file edit before `pm.mjs start` (the Stop hook blocks a turn that edited files without a job).
- Never write "xong", "done", "khớp design", "đã fix" while `pm.mjs status` shows a missing required step.
- A step is marked done ONLY with `pm.mjs done <step> --evidence <file or command output>`; the script checks
  intake (task.md filled), learnings (learnings-used.md), compare (compare.md with a table + side-by-side .png),
  verify (verify.md ĐẠT, `--by sda-verifier`), learn (task row + learnings-check OK). Refused → do the work, never edit
  pm.json by hand.
- Need the operator (approval, missing ET, design, a choice) → ask, then `pm.mjs wait --question "<the question>"`.
- Rules of CLAUDE.md, sda-core (project mode: edit in place, no commit / push / theme push) still apply; the PM adds
  order and evidence, it does not relax anything.

## 3. Run the checklist (order matters)
| step | who | how |
|---|---|---|
| `learnings` | PM | sda-learnings §1 search (symptom, file, feature) → `learnings-used.md` |
| `design` (ui) | PM | Figma MCP `get_design_context` / `get_screenshot` of the exact node (or the given image) BEFORE any CSS; save PNG + key values to `jobs/<JOB>/figma/` |
| `implement` | PM (main session) | the playbook of the type. UI: CLAUDE.md fix principle 7 — tune in DevTools first, code once |
| `compare` (ui) | PM | side-by-side at the design's frame width + measured table → `compare.md` (± 1px or a stated reason per row), desktop + mobile |
| `selfcheck` | PM | theme check on changed files, console check, preview on dev + live content (sda-dev-task step 5); write results into `checks.json` |
| `verify` | **subagent `sda-verifier`** | `Agent` general-purpose, fresh context: "Read .claude/skills/sda-dev-task/agents/sda-verifier.md and follow it exactly… Job: jobs/<JOB>." Give ONLY task.md, the diff, checks.json, screenshots, figma/. Never your reasoning. FAIL → back to implement (counts as the 1 code round), then verify again with a NEW subagent |
| `review` (code) | subagents of sda-review | Liquid / JS / schema changes → sda-review; CSS-only may be skipped with a reason |
| `learn` | PM | sda-learnings §2a task row (+ §2 lesson in `pending/` when the next person would repeat the mistake — also the agent's own mistakes) |
| `report` | PM | short reply: what changed (files), evidence (verify.md result, side-by-side image, table), what the operator must do (push command, text in apps, approvals), lessons saved. Then `pm.mjs done report` and `pm.mjs close` |

Parallel when independent: e.g. `review` subagents and `learn` after `verify` passed. Never start `verify` before
`implement` + `selfcheck` are done (it would check stale work).

## 4. Report format (Vietnamese, like CLAUDE.md)
```
PM: <type> — <job> — ĐÓNG
- Đã làm: <files / where>
- Bằng chứng: verify.md ĐẠT (<n> yêu cầu), ảnh cạnh nhau <path>, bảng đo <path>
- Bạn cần làm: <push command / app text / approval>
- Bài học: <paths or "không">
```
If a required step could not be done (no access, operator blocked) → say exactly which, keep the job `wait`, never "ĐÓNG".

## Limits (say them when relevant)
- `--by sda-verifier` is declared by the PM; the script cannot prove a subagent ran. The operator can check the
  subagent call in the transcript. Never declare it without running the subagent.
- Hooks are active only when the operator applied `docs/sda-pm-protected.patch` and re-ran `project.mjs setup`
  (the launcher copies the agent's hooks to the project root).
