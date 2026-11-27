---
description: Handle one PMS task (its latest [Request] comment) the way a team dev does
argument-hint: <PMS task link> [#comment]
---

Task: $ARGUMENTS

Read `config/agent.json` (missing → test mode). Follow CLAUDE.md. Work like a dev: read → Doing → fix → screenshot → reply → hand back.
No extra steps. Note the start time. Log every step to `jobs/<TASK>-<CMT>/timeline.md` and one summary line to
`state/runs.log` (CLAUDE.md "Logging") — including every PMS status/assignee change.

## 1. Take the task
- Open the task, set **Status → Doing** (`docs/pms-ui.md`).
- Read only the **description** (store access) and the **latest [Request] comment** (or the given `#cmt`); download its images.
  **The prompt names `jobs/<JOB>/pms-thread.md`** → `cat` it FIRST: the request + ALL its replies from the PMS JSON.
  The PMS page collapses replies, so never decide "no new reply" from the page.
  No file (interactive run) → read replies from the JSON (`docs/pms-ui.md` "Reading replies"), not the DOM.
  - Section "NEW since the agent's last reply" = what to do NOW: a follow-up from the author / PM / a dev (an extra
    ask, a correction to one point) is the current request — do it,
    together with the original request and the agent's earlier answer. Reply with the new/changed parts only.
  - If the agent asked a question before, the replies after it are the answer.
  - Only "Nothing new after the agent's last reply" and no edit → then ask what is still needed.
  Job dir already exists (re-run) → work in `jobs/<TASK>-<CMT>/r2` (r3, …) so each run has its own `work/`.
  Read other comments only if the latest one refers to them or info is missing (theme/page unknown).
- **Reopen after a code review** (status was Reopen and the agent posted a review comment ("— Review code to …") before): read the
  reviewer's replies after the review, change the code in the SAME work dir (the one with `review.json`), then go to
  CLAUDE.md "Live code review" steps 1–3 (new review). Don't push.
- Theme: CLAUDE.md "Which theme" (link → same-day earlier request's theme → live). When the request has no link,
  read the earlier [Request] comments of the same day + their replies: they give the theme AND the context.
- Still can't act (see CLAUDE.md "Questions via PMS") → ask via PMS, step 4. Never wait for the operator.
- Several points → split 1, 2, 3… No change needed (question/estimate) → go to step 4.
- **Project mode** (`project.local.json` at the agent root: the agent sits inside a theme project repo) → every request
  follows `.claude/commands/xu-ly-dev.md` (no theme push, no commit; skill sda-core "Project mode").
- **Dev task** (task key prefix in `dev.projects` — `node .claude/skills/sda-core/scripts/config.mjs dev.projects` — or the request is a Figma
  build / new section / metafield-metaobject feature / custom app, checkout, Functions) → don't continue here:
  follow `.claude/commands/xu-ly-dev.md` (skill sda-dev-task) from its step 1.
- **Theme update request** (update theme lên bản mới / version X, "Theme old / Theme new") → don't continue here:
  follow CLAUDE.md "Theme update from PMS" (skill theme-update), then come back to step 4 only for the PMS hand-back
  (reply, status Review code, assign `humanFallback`).

## 2. Pull and locate
- `bash scripts/theme-pull.sh <store> <theme_id> jobs/<JOB>`.
  CLI says "don't have access to this dev store" → in Chrome open the description's "Access: Stores · Dev Dashboard" link →
  search the domain → click the store name (collaborator_login) → wait for admin → close that tab → pull again. Login/2FA → Blocked.
- grep text/classes from the screenshot to find the section/snippet/template. Not found in the chosen theme → ask via
  PMS which page/section (don't switch to another theme on your own).
- Check existing custom css of that section + theme settings.

## 3. Fix, push, verify
- Priority per CLAUDE.md "Fix principles" (no comments in CSS; Liquid marker only).
- **Store content** (menus, pages, collections, files, metafields — CLAUDE.md hard rules): no pull/push needed.
  Files from the request are in `jobs/<JOB>/input/` (listed at the end of pms-thread.md); Drive links →
  `bash scripts/drive-download.sh <link> jobs/<JOB>/input`. Then follow `docs/shopify-admin-api.md`: helper → back up →
  mutation → check `userErrors` → storefront/admin screenshot. More than 5 existing objects → plan + ET only.
- Live theme: CLAUDE.md "Where to push" (`live-push.sh` for small css/settings; exit 4/6 → CLAUDE.md
  "Live code review": no push, review comment, status Review code, assign `humanFallback` — then skip step 4).
- Draft → in this order:
  1. `bash scripts/push-guard.sh <store> <theme> jobs/<JOB>/work` (live-push.sh runs it itself). Exit codes:
     - 5 wrong theme: this work dir was pulled from another theme → use the work dir of the right theme.
     - 6 too big for LIVE → code review instead (CLAUDE.md "Live code review"). On a draft a big change only
       prints WARN: first make sure it is not a reformatted file (`git diff --stat`), then push and add
       "- Lưu ý: thay đổi lớn (N file / M dòng)" to the reply.
     - 3 store changed since the pull (customer edit / another task): pull again into `jobs/<JOB>/r2`, re-apply, retry.
  2. `bash scripts/theme-push.sh <store> <theme> jobs/<JOB>/work`
  3. `git -C jobs/<JOB>/work commit -qam "pushed"` (so the next round's remote-check compares against what we pushed).
- `fix.diff` = `git -C jobs/<JOB>/work diff $(git -C jobs/<JOB>/work rev-list --max-parents=0 HEAD)` (all rounds vs the pull).
- Screenshot "after" on the device the request mentions (none → desktop, + mobile if layout-related).
  If data is needed to show the result (e.g. a metafield value), fill one sample product and say so in "Kết quả".
- Not right → fix again (max `maxFixRounds` = 1 round), then "Cần dev check". Tune CSS live in DevTools first
  (CLAUDE.md fix principle 7: design first, side-by-side at the design's width + measured diff table every try)
  so the one code round is already right.

## 4. Reply and hand back — in this order
1. Upload after image(s) with `bash scripts/drive-upload.sh` (CLAUDE.md "Result images"); put the printed link(s) in "Kết quả".
2. Reply on the [Request] comment with the CLAUDE.md template, header `[<Model>]: <N> min — <status you set> to <assignee>` (e.g. `[Opus 5.5]: 3 min — PM review to Trần Hữu Kiên`; N = minutes since Doing).
   No images/attachments in PMS. (CKEditor `redactor_reply`; `updateElement()`; click Send by coordinates.)
   **Click Send ONCE.** Confirm it with the JSON check in `docs/pms-ui.md` "Reply" step 4 — never with the page DOM
   (replies are collapsed there, so a sent reply can look missing → duplicate reply).
   Send again only if the JSON check, repeated after ~10 s, still has no reply of yours with this header.
3. **Log time** = the same N minutes as the header (`docs/pms-ui.md` "Log time"): "Log" → Time spent `<N>m`, Date now,
   Log Type "Làm task", **Description EMPTY** (otherwise PMS adds a comment) → "Log time" once. Timeline: `PMS log time Nm`.
   Every hand-back (done, question, review) logs time; a failed log (popup error) → note it in timeline, continue.
4. **Status → PM review** (agent must still be assignee); close the Log time popup that PMS opens again (X).
5. **Then Assignee → author of the [Request] comment** — also when the reply is a question or "Cần dev check".
   Only environment problems (CLI/rclone/Chrome/2FA) go to `humanFallback` (CLAUDE.md "Questions via PMS").
   `config/team.json` exists (shifts per project) → the assignee + status come from
   `node scripts/team.mjs route --job jobs/<JOB> --role pmReview|testing|reviewCode|devCheck` (one JSON line: assignee,
   status, why) — a person the request itself names still wins. No team.json → the rule above.
6. Save `git diff` to `fix.diff`, update `state/processed.json`, close tabs you opened.
7. **Learn from this task** (skill sda-learnings, sections 2a + 2): one row in `knowledge/projects/<prefix>/index.md`;
   a lesson only when something was non-obvious (a cause that took investigating, a fix that failed first, a theme /
   app quirk). Timeline `LEARN …`. Also for questions and Cần dev check hand-backs. Never blocks the hand-back.
   Then `node .claude/skills/sda-core/scripts/learnings-commit.mjs jobs/<JOB>` (commits `knowledge/`, never pushes);
   a failure goes to `state/alerts.md` — fix it before the next task.

## Blocked (login / 2FA / CAPTCHA / CLI auth / Chrome disconnected)
Never type a password or code. Change already pushed and only screenshots / editor checks left → NOT blocked:
storefront preview images, `- Cần dev check: … (Shopify admin yêu cầu 2FA)`, hand back normally, line in alerts.md.
Drive/rclone failing → PMS attachments (CLAUDE.md "Result images" 3). Otherwise follow CLAUDE.md "Questions via PMS" → environment problems:
write `state/blocked.json` + a line in `state/alerts.md`, leave the PMS task untouched (no reply, no status/assignee
change, no processed.json), and end the run. The watcher pauses until the operator logs in and deletes the file.
