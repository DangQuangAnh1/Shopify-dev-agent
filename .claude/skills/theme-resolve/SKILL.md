---
name: theme-resolve
description: Playbook for resolving a Shopify theme update merge, covering git conflicts, files the vendor deleted or renamed, and clean merges that may still be semantically broken. Re-applies each store customization's intent onto the new vendor code. Used by theme-update and by conflict-resolver subagents.
---

# Resolving a theme update merge

Core principle: **start from the vendor's new code and re-apply the store's intent.** Do not start from the store's version: it contains the old vendor code, and keeping it reverts vendor fixes and features.

Work in the store worktree `workspaces/<theme>/stores/<store>` (code under `src/`). `<from>` = `store.json.version`, `<to>` = target tag.

## Inputs for every file

```bash
git diff <from> store/<store> -- <path>      # WHAT the store changed (the customization)
git diff <from> <to> -- <path>               # WHAT the vendor changed
git log --oneline <from>..<to> -- <path>     # WHY the vendor changed it (commit messages)
git show :1:<path>  > base   # conflicted files only: base
git show :2:<path>  > ours   #   store
git show :3:<path>  > theirs #   new vendor
```

Also read the `CUS-xxx` entry linked to the file (`BSS-CUSTOM` markers, or the Files lists in `CUSTOMIZATIONS.md`) and `themes/<theme>/KNOWLEDGE.md`.

The vendor repo history is the best documentation available. When a vendor change is unclear, read the commit with `git show <sha>`.

## Procedure per conflicted file

1. Write down the intent in one sentence. Example: "add a sticky ATC bar under the product form" or "logo gets an extra class for custom CSS".
2. Write down what the vendor changed in the same region: refactor, rename, new feature, or bug fix.
3. Take the `theirs` version as the starting point and re-apply the intent so it fits the new code: same behavior, new structure.
4. Remove every conflict marker and keep or add `BSS-CUSTOM` markers around the re-applied code.
5. Self-check: `git diff <to> -- <path>` must read like the customization and nothing else. Compare it with `git diff <from> store/<store> -- <path>`. The two should express the same intent.
6. `git add <path>`

## Patterns

| Situation | Resolution |
|---|---|
| Store inserted markup or render; vendor restructured around it | Insert at the equivalent spot in the new structure (same element, same position relative to its neighbors). |
| Store edited a vendor line (class, attribute, condition, filter) that the vendor also changed | Apply the same edit to the vendor's new line. |
| Vendor moved the code into a snippet or block (`render 'x'`, `blocks/*.liquid`) | Apply the customization inside the new snippet or block. If that snippet is shared and the change must stay local, add a parameter (`render 'x', bss_variant: true`) instead of duplicating. |
| `{% schema %}` conflict | JSON union: vendor's new settings and blocks + store-added settings and blocks. Keep store-changed defaults and labels only if they were deliberate. Ids must stay unique. The result must be valid JSON. Then check `templates/*.json` for values of renamed ids (theme-data-migrate). |
| CSS conflict | Re-apply the store rules against the new selectors. If the vendor renamed a class, update the store selector and note it. |
| JS conflict | Find the new equivalent with Grep: function, custom element, event name. If the store patched vendor internals that no longer exist, re-implement via the new public hooks (events, custom elements) and flag it for QA. |
| Minified vendor asset (`*.min.js`, one-line files) | Never line-merge. Take the vendor file and re-apply the store patch. Better: move the patch into `assets/bss-custom.js`/`.css` and record that in the CUS entry. |
| **Build output** (flagged ⚠️ BUILD OUTPUT in ANALYSIS.md, e.g. Eurus `theme.css.liquid` from Tailwind), even when git merged it cleanly | The vendor regenerates these files every release. Take the vendor file (`git checkout <to> -- <path>`). Move the store's CSS from `git diff <from> store/<store> -- <path>` into `assets/bss-custom.css` (create it and load it once from `layout/theme.liquid` with a marked line if it does not exist yet). Update the CUS entry's Files list. `check-carryover` then reports the build file as DROPPED; that is expected, so explain it in the report. |
| `CSS_CLASS_PURGED` from validate | A utility class the store markup uses was dropped by the new CSS build. Copy its rule from the old build into `assets/bss-custom.css`. |
| Locale JSON | Keep the vendor's new keys and the store's changed values. Valid JSON, no duplicate keys. |
| `UD` store modified, vendor deleted | Find where the logic went: the vendor renames list in ANALYSIS.md, `git log --diff-filter=D --oneline <from>..<to> -- <path>`, Grep for distinctive identifiers. Re-apply there, then `git rm <path>`. If the feature is gone entirely, keep the store file only when it works standalone and is referenced, and note it. Otherwise mark the CUS `blocked` and ask. |
| `DU` store deleted, vendor modified | Usually keep the vendor file (`git checkout --theirs <path>`). Keep it deleted only if the CUS entry says the deletion is intended and nothing in the new version references it. |
| `AA` both added the same path | Merge contents by intent. If the vendor now ships a file with the same name as a store file, rename the store file to `bss-*` and update its references. |
| Vendor now provides the feature natively | Keep the customization working, mark it **obsolete-candidate** in the report, and ask the user. Never remove it on your own. |

## Clean merges still need review (`merged-review`, `vendor-renamed`, `store-added`, `carried`)

Git only checks for overlapping lines. Look for semantic breakage:

- The store code references something the vendor renamed or removed: snippet, section, CSS class, JS function or event, setting id, translation key, metafield. `validate.mjs` catches renders, settings, and translations. Use Grep for classes and JS.
- Duplicated behavior: the vendor added the same thing (two sticky bars, two badges).
- Placement drift: the insertion is now in a different visual position.
- Review with `git diff <to> -- <path>` and confirm it matches the customization.

## Never

- `git checkout --ours <code file>`, or resolving by deleting the vendor's side wholesale.
- Leaving any `<<<<<<<` / `>>>>>>>` markers (validate fails on them).
- Refactoring vendor code beyond what the customization needs.
- Editing files unrelated to the item you are resolving.

## Output (per file, for the report)

```
- `<path>` (CUS-xxx)
  - Store intent: ...
  - Vendor change: ...
  - Resolution: ...
  - Confidence: high | medium | low (+ why)   · QA: <what to test>
```
