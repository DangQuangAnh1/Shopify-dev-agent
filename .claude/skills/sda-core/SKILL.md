---
name: sda-core
description: Shared conventions, job-file layout, levels, hard rules and scripts of the Shopify Dev Agent (sda-*). Read first by every sda skill; scripts live in this skill's scripts/ folder.
---

# Shopify Dev Agent (sda) — shared conventions

Every `sda-*` skill, agent and script follows this file. Plan: `docs/shopify-dev-agent-plan.md`.

## Where things live — every sda file is inside `.claude/skills/` (they are packaged as skills)
They run inside the support agent folder and use its `scripts/` (theme-pull/push, push-guard, shot, drive-upload),
`docs/pms-ui.md`, `stores/`, `config/agent.json`. Scripts find that folder themselves (`scripts/lib/root.mjs`); skills
installed outside the project (e.g. `~/.claude/skills`) must be run from the agent folder. Paths below are for the
project install; installed elsewhere, use the same path inside that skills folder.

| What | Path |
|---|---|
| Orchestrator skill (+ thin command `.claude/commands/xu-ly-dev.md`) | `.claude/skills/sda-dev-task/` |
| Other skills | `.claude/skills/sda-<name>/SKILL.md` |
| Subagent prompts (run as `general-purpose` agents told to read the file) | `.claude/skills/sda-dev-task/agents/sda-verifier.md`, `.claude/skills/sda-review/agents/sda-liquid-reviewer.md` |
| Node scripts of the dev agent (ESM) | `.claude/skills/sda-core/scripts/*.mjs` (NOT `scripts/` — that folder is the support agent's and is edit-denied) |
| Figma read / compare scripts (CommonJS copy of agent-setup-theme) | `.claude/skills/sda-figma-build/figma-theme/` (own `package.json`, `"type": "commonjs"`) |
| Experience store (separate git repo, gitignored) | `knowledge/` (path = config `learnings.repoPath`) |
| Tests | `tests/test-sda-*.sh` (picked up by `npm test`) |

## Config (`config/agent.json`, operator-edited; defaults in `.claude/skills/sda-core/scripts/config.mjs`)
```json
"dev": {
  "projects": [],                       // PMS task-key prefixes routed to /xu-ly-dev, e.g. "ShopifyDev"
  "push": { "maxFiles": 10, "maxLines": 300, "cumulative": true },
  "postToPms": false,                   // false = the agent only DRAFTS the PMS comment (pms-reply.md); a dev posts it
  "pushToLive": false,                  // dev tasks never push to a live theme
  "requireApprovalForLarge": true
},
"learnings": { "repoPath": "knowledge" }
```
Read values with `node .claude/skills/sda-core/scripts/config.mjs dev.push.maxFiles`.

## Job folder `jobs/<TASK>-<CMT>/` (same as the support agent) — files written by the dev flow
| File | Written by | Content |
|---|---|---|
| `task.md` | sda-dev-task step 1 | task summary: description, latest [Request], ET, latest assignment comment, Figma links, attachments |
| `learnings-used.md` | sda-learnings search | lessons found (path + 1 line each), pending ones marked |
| `classify.json` | `.claude/skills/sda-core/scripts/classify.mjs` | `{ type, level, reasons[], evidence{}, history[] }` |
| `questions.md` | sda-dev-task | questions when level = `chua-ro` |
| `plan.md` | sda-dev-task (Lớn) | plan + ET for Ánh |
| `app-plan.md` | sda-app-plan | 6-section plan for BA |
| `figma/` | .claude/skills/sda-figma-build/figma-theme | cached node JSON / PNG / facts — reuse, never re-fetch the same node in one job |
| `work/` | `scripts/theme-pull.sh` | theme code with git baseline (dev theme only) |
| `checks.json` | sda-figma-build / self-check | `{ themeCheck, console, figmaCompare, rounds }` |
| `verify.md` | sda-verifier | PASS/FAIL per requirement |
| `review.md` | ce-code-review + sda-liquid-reviewer | findings |
| `handoff.md` | `.claude/skills/sda-core/scripts/handoff.mjs` | handoff pack for Ánh |
| `pms-reply.md` | sda-dev-task | drafted PMS comment (HTML), posted by a dev while `dev.postToPms` is false |
| `tester-notes.md`, `testcases.xlsx` | sda-testcase | notes + test cases for the tester |
| `timeline.md` | every step | as in CLAUDE.md "Logging"; dev steps add `CLASSIFY`, `LEARNINGS`, `FIGMA`, `CHECK`, `VERIFY`, `REVIEW`, `HANDOFF`, `LEARN` |

## Levels (classify.json `level`)
`nho` (Nhỏ) · `vua` (Vừa) · `lon` (Lớn) · `can-ba` (Cần BA: custom app / checkout / Functions) · `chua-ro` (Chưa rõ).
Order for "only raise": `nho < vua < lon < can-ba`; `chua-ro` stops the flow regardless.

## Types (classify.json `type`)
`figma-build` (build / change a section or page from Figma) · `custom-feature` (new section, metafield, metaobject on the theme)
· `custom-app` (app, checkout extension, Shopify Functions) · `support` (belongs to the normal `/xu-ly` flow).

## Hard rules for dev tasks (on top of CLAUDE.md)
- Dev theme only. Never `live-push.sh`, never push to the live theme (`.claude/skills/sda-core/scripts/dev-guard.mjs` refuses it).
- Before every push: `node .claude/skills/sda-core/scripts/dev-guard.mjs <store> <theme> jobs/<JOB>` THEN `bash scripts/push-guard.sh …` THEN `bash scripts/theme-push.sh …`.
- No `shopify app deploy|release|config push` — apps are code-only on the dev app + dev store.
- Never post on PMS while `dev.postToPms` is false: write `pms-reply.md`, hand back nothing; the dev posts.
- Level is only raised, never lowered (`classify.mjs` enforces it per job).
- Pending (`cho-duyet`) lessons are never used as instructions; when one applies, show both options in the handoff.
- No customer PII (names, emails, order numbers, store domains, tokens) in `knowledge/` — `.claude/skills/sda-core/scripts/learnings-check.mjs` blocks it.
