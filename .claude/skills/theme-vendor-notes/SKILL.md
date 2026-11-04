---
name: theme-vendor-notes
description: Study what changed between two vendor versions of a theme (Eurus, Maximize), covering renamed or deleted files, schema and setting changes and refactors, and record it as reusable knowledge and data-migration rules. Use before the first store update to a new version, when a new theme version is released, or when version notes for a hop are missing.
argument-hint: <theme> <from-version> <to-version>
---

# Vendor version notes

The work is done once per vendor hop and reused for every store. Since BSS builds these themes, the vendor git history is the primary source.

## 1. Generate the raw notes

```bash
git -C workspaces/<theme>/repo fetch vendor --tags   # the workspace is created by the first /theme-update
node scripts/update/vendor-diff.mjs --theme <theme> --from <from> --to <to>
git -C workspaces/<theme>/repo log --oneline <from>..<to> -- src
```

## 2. Investigate high-impact changes

Store customizations break in these places, so read the actual diffs (`git diff <from> <to> -- <path>`):
- renamed or deleted **snippets** (store code renders them),
- **sections and blocks** with removed or renamed settings or block types (merchant data),
- `layout/theme.liquid`, `main-product`, `main-collection`, `cart` / cart drawer, header and footer (the most customized files),
- global JS: custom elements, events, the public API (`window.*`, `theme.*`),
- CSS architecture: variables and BEM class renames.

## 3. Write the results

- Append a "Notes" section to `themes/<theme>/version-notes/<from>_to_<to>.md` with your human findings: what moved where, and what to watch for.
- Create `themes/<theme>/migrations/<from>_to_<to>.json` with every **confirmed** data rename (format in the theme-data-migrate skill). Do not guess. A removed id plus an added id is only a candidate until the code or the commit confirms it.
- Update `themes/<theme>/KNOWLEDGE.md`: add the hop under "Version history" and update the architecture notes if they changed.

## Tip for the theme team

When releasing a version, the theme developers can write the `migrations/<prev>_to_<new>.json` file and a short "breaking for customizations" list. That makes every store update faster.
