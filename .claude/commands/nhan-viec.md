---
description: List PMS tasks assigned to the agent account and process them one by one
---

Scheduled-task / loop prompt. Follow CLAUDE.md. Only stop to ask in test mode.

## 1. List tasks
- Open `https://pms.bssgroup.vn/mytask/index` ("Assigned To Me", agent account). Login/CAPTCHA → Blocked, end run.
  The list is in the left column (`a[href*="viewtaskdetail"]` inside the list, not the nav menu); check every page.
- For each task: open it, find the latest `[Request]` comment. Queue it unless it already has a reply from the agent account
  that is a final agent reply (header `[<Model>]: N min — <status> to <assignee>`) (test replies "(test, chưa push)" or replies by other people don't count).
  Also skip tasks in `state/processed.json` with a final status for that comment.
- Order by task status first: **Doing** (unfinished) → **Reopen** (reviewer asked for changes) → **Deploy** (approved)
  → **Todo** (new) → other statuses; skip **Review code** (waiting for the reviewer). Inside the same status: highest
  **Priority BS** first (0–10, 10 = most urgent), then the oldest request.
- Process ALL queued tasks (up to `maxJobsPerRun`, default 10) in that order. Lock with `state/run.lock` (skip run if lock < 90 min).

## 2. Process sequentially
For each task run `.claude/commands/xu-ly.md`, record `state/processed.json` (`"<TASK>#<CMT>": {status, at, minutes}`) and one
line in `state/runs.log`, then continue with the next task. Never stop after one task while the queue is not empty.
Never stop to ask the operator: missing info → question on PMS, PM review, assign request author (CLAUDE.md
"Questions via PMS"). Environment failure (login/2FA/CAPTCHA/auth) → write `state/blocked.json` and STOP the whole run (CLAUDE.md).

## 3. Finish
Remove `state/run.lock`. Summarize: done / needs human and why.

## Blocked
PMS/Shopify/CLI session expired, 2FA, CAPTCHA, Chrome disconnected: don't guess. Write `state/blocked.json` + `state/alerts.md`, leave the task untouched, end the run.
Global failure → stop the run; single-store failure → skip that task only.
