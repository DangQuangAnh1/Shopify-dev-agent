---
description: Handle one Shopify DEV task (Figma build, custom feature, custom app plan) from PMS — classify, build on the dev theme, self-check, verify, review, handoff
argument-hint: <PMS task link> [#comment]
---

Task: $ARGUMENTS

Read `config/agent.json` (missing → test mode) and `.claude/skills/sda-core/SKILL.md`. Follow CLAUDE.md hard rules and the skill
**sda-dev-task** step by step (`.claude/skills/sda-dev-task/SKILL.md`). Job dir `jobs/<TASK>-<CMT>/` (re-run → `r2`, `r3`…
for `work/`, the job's `classify.json` stays at the top). Note the start time; minutes go into the drafted reply header.

The request turns out to be support work (CSS, settings, small Liquid, content, Q&A, theme update) → follow
`.claude/commands/xu-ly.md` instead.
