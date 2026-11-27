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
| Experience store (tracked in THIS repo — travels with every clone; commit with `learnings-commit.mjs`, Ánh pushes) | `knowledge/` (path = config `learnings.repoPath`) |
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

## Project mode — the agent inside a theme project repo (`project.local.json` at the agent root)
Layout: `<project>/` = the client's theme repo (own git, e.g. `delivery/p62-mybaskets`); the agent is a clone of the main
agent repo at `<project>/.shopify-dev-agent/`. Claude Code may be opened at the PROJECT ROOT (usual) or in the agent folder:
setup writes local launcher files at the project root (`.claude/settings.local.json` with the agent's permissions and
hooks, skill / command / agent wrappers that point to the real files, `CLAUDE.local.md` importing the agent's CLAUDE.md),
all git-excluded. Opened at the root → the FIRST Bash call is `cd .shopify-dev-agent`; agent-relative paths (`jobs/`,
`scripts/`, skill scripts) from anywhere else are blocked by the hook. Re-run setup after updating the agent (wrappers).

First run in a project (the agent folder sits inside a theme repo and there is no `project.local.json` yet) — before
any task: `git clone <main agent repo> <project>/.shopify-dev-agent` → `cd` there → `npm install` →
`node .claude/skills/sda-core/scripts/project.mjs setup --store <store> --dev-theme <id>`.
- The dev theme is the one Ánh names. Not named → run setup without `--dev-theme`: exit 10 prints the live theme and the
  other themes → ASK Ánh which one is the dev theme (never pick one; never the live theme — setup refuses it, exit 7).
- Setup writes `<project>/theme-guide.md`: store, dev theme (name, ID, role) and live theme (name, ID, "KHÔNG push"),
  with the pull / push / `theme dev` commands for the dev theme and a pull-only command for live. Rewritten when the dev
  or live theme changes. Show it to Ánh after the first setup.
- It also adds `/.shopify-dev-agent/` and `/theme-guide.md` to `<project>/.git/info/exclude` (local only), lets Claude
  edit `<project>`, points lessons to the main repo's `knowledge/` and writes the launcher. Then `claude` in `<project>`.

Rules (hook-enforced; `dev-guard.mjs` exits 9):
- Edit the project's files IN PLACE (`<project>/sections/…`), not a pulled `work/`. No `theme-pull` of the code.
- Never `git commit / push / reset / stash / checkout / switch / merge` in the project — Ánh reviews `git diff` and commits.
- Never push any theme (no theme-push / live-push / theme-copy / ref-theme). Checking = `shopify theme dev` only.
- Done = works with the content of BOTH themes:
  `project.mjs preview jobs/<JOB> --content dev` and `--content live` → run the printed `shopify theme dev … --port 9292|9293`
  in the background → screenshots, console-check, Figma `Test:` on `http://127.0.0.1:<port>` → stop the server.
  The preview folders are throw-away copies (project code + that theme's templates/settings JSON, with the task's own
  JSON edits merged in); nothing is written back to the project or to either theme.
- Storefront password on `theme dev` → the agent never types it: `Cần dev check: preview cần mật khẩu storefront`.
- Changes to the agent itself made in this copy (skills, scripts) → `agent-sync.mjs status` / `to-main` puts them in the
  main repo's working tree (not committed); after Ánh commits there, `agent-sync.mjs from-main` here.

Task flow differences (sda-dev-task): step 4 = `project.mjs start jobs/<JOB>` (baseline: Ánh's uncommitted edits made
before the task are not counted); step 5 = edit in place, `project.mjs guard` instead of dev-guard/push, `project.mjs diff`
for `fix.diff`; self-check runs on BOTH previews; handoff requires `preview-dev.json` + `preview-live.json`.
Support-type requests in project mode also follow `/xu-ly-dev` (the support flow pushes themes, which is not allowed here).
**Requests made directly in chat** (no PMS task) are still tasks and go through skill **sda-pm** (it creates the job
below with `pm.mjs start` and enforces the checklist). Before the first edit create a minimal job
`jobs/<project>-<yyyymmdd>-<slug>/` with `task.md` (the request in the operator's words, design links, preview URL,
files expected to change). Before saying "xong" / "khớp design" run **sda-verifier** on it (sda-dev-task step 6:
fresh subagent, only task.md + diff + screenshots + figma/) → `verify.md` must be ĐẠT. No verify.md ĐẠT → report
"chưa verify" instead of "done". Then the task record + lessons (sda-learnings 2a / 2) like any other task.
