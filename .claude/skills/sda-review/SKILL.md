---
name: sda-review
description: Multi-angle code review of a Shopify dev task's theme diff before the handoff — runs ce-code-review (report-only, no cross-model) and the sda-liquid-reviewer subagent in parallel, merges findings into jobs/<JOB>/review.md, and requires P0/P1 fixed. Use at step 7 of /xu-ly-dev, after sda-verifier.
---

# sda-review

Input: a job folder `jobs/<JOB>/` with `work/` (git baseline = first commit = the pull) and `classify.json`.

## 1. Prepare
- `root=$(git -C jobs/<JOB>/work rev-list --max-parents=0 HEAD | tail -1)`
- `git -C jobs/<JOB>/work diff $root > jobs/<JOB>/fix.diff` (include new files: `git -C jobs/<JOB>/work add -N .` first).
- Empty diff (task changed only admin data / settings via API) → write `review.md` "Không có diff code" and stop.

## 2. Run both reviewers in parallel (one message, two calls)
1. **ce-code-review**, report-only, on the work repo:
   `Skill ce-code-review` with args `mode:agent base:<root>` — run from `jobs/<JOB>/work` (it reviews the current
   checkout against `base:`). `.compound-engineering/config.yaml` sets `cross_model_review_mode: off`: never enable
   another model/vendor peer, never `apply:local`, never push. Its artifacts go to its own `/tmp` run dir — nothing
   may be written inside `work/` (an extra file there would be pushed to the theme).
2. **sda-liquid-reviewer** (its prompt ships with this skill: `agents/sda-liquid-reviewer.md`). `Agent` with
   `subagent_type: general-purpose`, prompt:
   "Read .claude/skills/sda-review/agents/sda-liquid-reviewer.md and follow it exactly as your instructions — read-only,
   never edit or push. Review jobs/<JOB>/fix.diff. Full files in jobs/<JOB>/work/. Store customizations:
   stores/<store>/CUSTOMIZATIONS.md." (Skill installed elsewhere → use that folder's path to the file.)

## 3. Merge → `jobs/<JOB>/review.md`
~~~
# Review <TASK>#<CMT>
| Sev | Nguồn | File:line | Vấn đề | Cách sửa | Trạng thái |
|---|---|---|---|---|---|
| P1 | liquid | sections/x.liquid:42 | … | … | đã sửa / bỏ qua: <lý do> / còn mở |
~~~
- Map ce-code-review severities to P0–P3 as it reports them; same file:line + same problem from both → one row,
  source `ce+liquid`.
- Drop findings on lines the change did not touch unless the change causes them.

## 4. Act on findings
- **P0 / P1**: fix before the handoff, in the same `work/`, then re-run the affected self-checks (Theme Check,
  screenshot of that part) and set the row to "đã sửa". A fix that changes visible output → run `sda-verifier` again
  on that requirement. Counts toward `maxFixRounds` (3); still open after that → level stays, handoff says
  "còn mở" with the finding, and the PMS draft gets `- Cần dev check: …`.
- **P2 / P3**: fix if cheap and inside the task scope; otherwise "bỏ qua: <lý do>" — listed in the handoff.
- A finding that is really a design question for the reviewer (Ánh) → "còn mở", in the handoff "Cần Ánh quyết".
- Timeline: `echo "$(date +%H:%M) REVIEW P0=<n> P1=<n> P2=<n> open=<n>" >> jobs/<JOB>/timeline.md`.
