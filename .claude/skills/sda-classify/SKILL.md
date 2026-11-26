---
name: sda-classify
description: Classify a Shopify dev task (type + level Nhỏ/Vừa/Lớn/Cần BA/Chưa rõ) before any code, with .claude/skills/sda-core/scripts/classify.mjs enforcing the mechanical floors and "only raise". Use in /xu-ly-dev step 3, and again whenever the planned files grow or a new risk appears.
---

# Classify a dev task

The model decides what the task IS and proposes a level; `.claude/skills/sda-core/scripts/classify.mjs` applies the team's floors
(customizations, shared files, size, store profile, known lessons) and refuses to lower an earlier level.
Vocabulary: `.claude/skills/sda-core/SKILL.md` (Levels, Types).

## 1. Type
| Type | When |
|---|---|
| `figma-build` | Build or change a section / page to match a Figma frame |
| `custom-feature` | New section / block, metafield or metaobject feature on the theme, no Figma (or Figma only as reference) |
| `custom-app` | Custom app, checkout UI extension, Shopify Functions, app proxy, webhooks — anything outside the theme |
| `support` | A normal support request (CSS, settings, small Liquid, content) → hand over to `/xu-ly`, do not classify further |

## 2. Proposed level — the model's judgment
Start from the work itself, before the floors:
| Level | Typical work |
|---|---|
| `nho` | One section, existing schema, CSS / small Liquid; ET ≤ 2h (skill estimate) |
| `vua` | New block or section with its own schema, one data source, or 2–3 sections touched; ET ≤ 6h |
| `lon` | Several sections + JS + data, new template, changes to shared files, anything ET > 6h, or unknown old code in the way |
| `can-ba` | Type `custom-app` (always) |
| `chua-ro` | Cannot act without guessing: Figma link missing / no access / frame unreadable, expected behaviour ambiguous with different results, store or theme unknown after reading the thread |

`chua-ro` must name what is missing in `--missing` — that text becomes `questions.md`.

## 3. Files you expect to touch
List them from the work dir (`work/`) or the vendor theme code BEFORE editing: grep the section / snippet / asset names
of the page. Include `templates/*.json` and `config/settings_data.json` when the section is added to a page.
Unknown yet (no pull) → list the best guess and re-run after the pull with `--work`.

## 4. Lessons at the same place
Run the sda-learnings search for the sections / files you listed. Each APPROVED lesson about the same place →
`--known <path>` (raises one level). Pending lessons are not floors; list them in `learnings-used.md`.

## 5. Run
```
node .claude/skills/sda-core/scripts/classify.mjs jobs/<JOB> --store <store> --type <type> --level <proposed> \
  --files "<f1,f2,…>" [--lines <estimated lines>] [--work jobs/<JOB>/work] [--known <lesson>]… \
  [--missing "<what>"] --reason "<one sentence: why this level>"
```
- Exit 3 = you tried to lower the level of this job. Do not argue with it: re-run with the level it names.
- Re-run after the pull (`--work`) and after each fix round that adds files; the final `classify.json` is what the
  handoff shows.
- Log: `echo "$(date +%H:%M) CLASSIFY <type> <level> (<1-line reason>)" >> jobs/<JOB>/timeline.md`.

## 6. What the level decides (orchestrator: sda-dev-task)
| Level | Next |
|---|---|
| `chua-ro` | questions.md + PMS reply draft, STOP |
| `lon` | plan.md + ET, STOP until the operator approves (`state/approvals/dev-<JOB>.json`, written by a human) |
| `can-ba` | sda-app-plan, STOP |
| `nho`, `vua` | continue: sync → build → self-check → verify → review → handoff |
