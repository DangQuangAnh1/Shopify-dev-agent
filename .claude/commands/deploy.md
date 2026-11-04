---
description: Deploy a reviewed + approved code change to the LIVE theme (started by the watcher when a reviewer sets "Deploy")
argument-hint: <PMS task link> #<comment>
---

Deploy: $ARGUMENTS

Read CLAUDE.md "Live code review". The watcher already wrote `state/approvals/<TASK>_<CMT>.json` because a human set the
task to **Deploy** after the agent's review comment. Never ask the operator. Note the start time.
Log to the same `jobs/<TASK>-<CMT>/timeline.md` (`RERUN deploy (approved <code> by <reviewer>)`, `DEPLOY`, `PMS`, `END`)
and one line to `state/runs.log` (CLAUDE.md "Logging").

## 1. Find the reviewed work dir
- Open the task (`docs/pms-ui.md`), read the agent's latest review comment on this [Request] (its "Mã review" and theme
  link) and the reviewer's reply after it (it may contain notes for the deploy — follow them only if they don't need code
  changes; if they do, treat it as Reopen: reply that a new review is needed, status Review code, assign `humanFallback`).
- The work dir is the one whose `review.json` has that code: `jobs/<TASK>-<CMT>/review.json` (or `…/r2`, `…/r3`).
- Store and live theme id: from the job's `theme.json` / the review comment.

Login / 2FA / CAPTCHA / CLI auth at any step → CLAUDE.md environment problems: write `state/blocked.json`, leave the
task untouched, end the run (the approval stays and is used after the operator logs in again).

## 2. Deploy
`bash scripts/deploy-approved.sh <store> <live_id> jobs/<JOB>/work <TASK> <CMT>`
- exit 0 → deployed. Continue.
- exit 3 (store changed since the pull) → pull fresh into the next `jobs/<TASK>-<CMT>/rN`, re-apply the same change
  (`git -C <old work> diff <root>` → `git -C <new work> apply`), `node scripts/review-pack.mjs` again and post a NEW
  review ("store đã thay đổi từ lúc review, cần duyệt lại"), status Review code, assign `humanFallback`. Stop.
- "code changed after review" / no approval / other error → don't retry; reply "- Cần dev check: <lỗi>", status
  PM review, assign `humanFallback`, write `state/alerts.md`. Stop.

## 3. Verify and report
- Screenshot the result on the live storefront (`shot.mjs`, or theme editor preview if password) and upload it with
  `drive-upload.sh` (CLAUDE.md "Result images").
- Reply on the [Request]:
  ~~~
  [<Model>]: <N> min — PM review to <request author>
  Theme: <editor link> (live)
  - Xử lý: deploy code đã duyệt (Mã review <code>, duyệt bởi <reviewer>)
  - Kết quả: <Drive link>
  ~~~
- Log time (N min, Description empty — `docs/pms-ui.md` "Log time"), then status → PM review, then assign → author of the [Request]. processed.json `"<TASK>#<CMT>": {status: "deployed", …}`.
- Something looks broken after the deploy → say so in the reply ("- Lưu ý: …") and assign `humanFallback` instead;
  the original files are in the work dir's first commit for a rollback by a dev.
