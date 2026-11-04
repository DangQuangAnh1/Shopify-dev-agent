---
name: theme-update
description: Update a client store's Shopify theme (Eurus, Maximize) to a newer version while keeping all its customizations. Pulls the store theme, diffs it against the original version, merges into the new version, resolves conflicts, and outputs a ready-to-push theme folder. Use when asked to update/upgrade a store theme, e.g. "/theme-update --store=kizchann --pull=189679993196 --push=189679993200".
argument-hint: --store=<shop> --pull=<theme id> [--push=<theme id>] [--version=<new version>]
---

# Theme update

Input: `$ARGUMENTS` = `--store=<shop> --pull=<theme id> [--push=<theme id>] [--version=<target>]`
- `--pull`: theme to read the store's code and data from. It may be the live theme, since it is only pulled. `--theme` is an old alias.
- `--push`: the unpublished theme to put the result into — usually the "Updated copy of …" Shopify created when the dev clicked Update, or any unpublished copy of the same theme the dev named in the task (e.g. a "Copy of …" still on the old version: the push replaces its code and version). update.mjs checks it first (unpublished, not the pull theme, same theme family) and saves it in `store.json`; push.mjs pushes into it. Optional: without it, push.mjs looks for an "Updated copy of <pull or live theme name>", else creates a new unpublished theme.
- `--version`: optional. Default: the `--push` theme's version when it is newer than the store's (an "Updated copy"), else the latest vendor tag.
- From a PMS task: "Theme old/cũ" = `--pull`, "Theme new/mới" = `--push`, "bản mới nhất" = no `--version`.
Output: folder `output/<store>-<version>/` = new vendor version + the store's customizations (conflicts resolved) + the store's settings and templates, ready for `shopify theme push`.

Do the whole job in one go. Do not ask the user for confirmation between steps. Ask only when something is genuinely undecidable (see the end).

## 0. Pick the themes (when started from a task)

Shopify shows the admin "Update" button from the version it **recorded** for a theme (set once, when the theme was
created by Update or installed from the Theme Store). Pushing code never changes that record: code pushed into an old
"Updated copy" stays recorded at the old version, keeps showing "Update", and a click there rebuilds it from plain
vendor code without the store's customizations. So the push target must be a copy Shopify made for the target version.

- **Both themes named in the task** (old and new: `/themes/<id>` links or ids) → use exactly those two, don't click Update.
- **Otherwise**:
  - **Old theme (`--pull`)**: the theme named in the task; none named → the **live** theme
    (`bash scripts/theme-info.sh <store> --list`, role `live`). It is only pulled.
  - **New theme (`--push`)**: always a fresh copy. Note the theme ids first (`theme-info.sh <store> --list`), then click
    **Update** on the old theme in Shopify admin (Chrome): `admin.shopify.com/store/<store>/themes` → the old theme's
    "Update" button / "Update to <theme> <version>" notice → confirm the dialog that adds the updated copy to the theme
    library. Click nothing else on that page (no Publish, Delete, Rename, Duplicate). Wait until it shows up, list again:
    the **new id** (not in the first list) = `--push`. Never pick by name — old copies have the same name.
  - **Never reuse an "Updated copy of …" that was already on the store** (from an earlier update, possibly an older
    version). List those in the reply for a dev to delete; the agent never deletes themes.
- Do NOT click Update — go without `--push` (push.mjs creates a new unpublished theme, say so in the reply) — when:
  the old theme has no Update button (zip upload, not linked to the Theme Store, already latest), or the task asks for a
  specific version that is not the one the button offers (pass `--version`).
- The store already has 20 themes (Shopify refuses the copy) → the agent never deletes a theme: reply
  `- Cần dev check: store đủ 20 theme, cần xoá bớt 1 theme` and hand back.
- Admin asks to log in / for 2FA before the copy exists → environment pause (CLAUDE.md "Questions via PMS").

## 1. Prepare

```bash
node scripts/update/update.mjs $ARGUMENTS
```

The script does this on its own:
- pulls the theme with Shopify CLI;
- detects the theme (Eurus/Maximize) and the store's version from `theme_info`, and confirms it by code distance to the vendor tags;
- builds `store/<store>` (vendor tag + pulled code), so that `git diff <base> store/<store>` = the customizations;
- merges the target tag into `update/<store>/<version>`;
- writes `stores/<store>/updates/<version>/ANALYSIS.md`, applies the known data rename rules, and runs validation.

If it fails:
- **Push target refused** (not unpublished, same as `--pull`, or a different theme family): tell the user why and stop (from PMS: ask via PMS). Its version is NOT a reason to refuse.
- **Pull failed (not logged in or no access):** tell the user to run `shopify theme list --store <store>` once in a terminal to log in, or to download the theme zip from Shopify admin and give you the unzipped folder. Then re-run with `--pulled <folder>`.
- **"already exists":** an update for this store and version was started before. Continue it (go to step 2) unless the user asked to start over; in that case re-run with `--fresh`.

Working folder: `workspaces/<theme>/stores/<store>/src`. All edits happen there.

## 2. Resolve

Read `ANALYSIS.md` and follow the **theme-resolve** skill for each item, in this order:

1. `conflict`: start from the vendor's new code, re-apply the store's intent, remove all markers, `git add <file>`.
2. `vendor-deleted` / `vendor-renamed`: re-apply the customization where the vendor moved the code.
3. `merged-review`: check that the cleanly merged result still works. Treat **BUILD OUTPUT** files (Eurus `theme.css.liquid` and friends) as follows: take the vendor file and move the store CSS to `assets/bss-custom.css`.
4. `store-added`: check the things it uses (snippets, classes, settings, JS) still exist.

If there are more than 5 conflict files, run `conflict-resolver` subagents in parallel, grouping files that belong to the same feature, and check their results.

To understand a customization: `git diff <base> store/<store> -- <file>` (store change), `git diff <base> <version> -- <file>` (vendor change), `git log --oneline <base>..<version> -- <file>` (vendor reasons). The theme notes are in `themes/<theme>/KNOWLEDGE.md`.

Fix everything `node scripts/update/validate.mjs --store=<store>` reports:
- `ORPHAN_*` / `MISSING_SECTION_TYPE` / `UNKNOWN_BLOCK_TYPE` in templates or settings: follow the **theme-data-migrate** skill.
- `CSS_CLASS_PURGED`: add the rule to `bss-custom.css`.

## 3. Finalize

```bash
node scripts/update/finalize.mjs --store=<store>
```

The script refuses while there are unresolved conflicts, validation errors, or lost customizations (`DROPPED` in the carry-over check). Fix them and run it again until it prints **Done**.
A build output reset to the vendor file is accepted automatically (`MOVED_CSS`) once its store CSS is present in another stylesheet. An `UNEXPECTED` warning on the file where you added the `bss-custom.css` include is expected.

## 4. Push and let Shopify validate (required on every update, no need to ask)

`validate.mjs` only approximates Shopify's checks. Shopify itself is the final check, so every update is pushed right after finalize:

```bash
node scripts/update/push.mjs --store=<store>
```

- **Target = Shopify's updated copy when it exists.** Someone (the dev, or the agent in step 0) clicks "Update to <theme> <version>" in admin on the source (or live) theme. Shopify then creates an unpublished `Updated copy of <name>` with the vendor code. It keeps the Theme Store link and Shopify records the new version on it. push.mjs takes it from `store.json` (`--push` of the command), else `--into=<id>`, else finds it by name — from a task always pass the id from step 0 (finding by name can hit an old copy recorded at an older version). It pulls the copy's `theme_info` and overwrites the copy only if it is unpublished and the same theme family (any version — a 9.1.0 copy becomes the target version). An "Updated copy" stays updatable from admin; a plain "Copy of …" gets the new code but its Theme Store link may not follow — mention it in the reply. If several updated copies match, it stops and asks for `--into`.
- **No updated copy:** the first run creates the theme `Eurus <version> - <store> (<commit>)` (review only: uploaded themes show "Updates not supported" in admin) and prints how to get the updated copy. Mention this in the reply. Once the dev has clicked Update, re-run push.mjs (no finalize needed) to push into the copy.
- push.mjs records the id, `mode` (`into` / `new`), preview and editor links in `stores/<store>/updates/<version>/push.json` (full CLI output in `push.log`).
- If Shopify rejects files, the script lists them and exits 1. Fix each one in the worktree: data errors with **theme-data-migrate** (add a shared rule when it is a vendor change), code errors with **theme-resolve**. When the error is something `validate.mjs` did not catch, note it under "Validator gaps" in REPORT.md (scripts/ is operator-only, so the operator extends `scripts/update/lib/validate.mjs`). Then re-run `finalize.mjs` and `push.mjs`; the second push goes to the same theme. Repeat until it prints "Shopify accepted every file".
- The script refuses to push to the live theme or the store's source theme. It refuses to overwrite any theme it did not create unless that theme passes the updated-copy check. Never push any other way, and never publish.
- If the push cannot authenticate, tell the user to run `shopify theme list --store <shop>` once in a terminal and re-run.

## 5. Hand over

Write a short `stores/<store>/updates/<version>/REPORT.md` and update `stores/<store>/CUSTOMIZATIONS.md` with one line per customization saying what it does and where it lives now; it speeds up the next update.

### Review page for the dev (required on every update)

Every update ends with a review page that a dev uses to approve the result (on the pushed unpublished theme) before anyone publishes it. It shows two diffs side by side: **before** (vendor `<from>` → live store = the old customizations) and **after** (vendor `<to>` → update result = what will be pushed), with a note on each file.

1. Write `stores/<store>/updates/<version>/review-notes.json`. Write it in Vietnamese, since the devs who review it read Vietnamese. Give every file in both diffs a note. Paths are relative to the theme root:
   ```json
   {
     "summary": "2–3 sentences: number of conflicts, what was kept, what changed in how it is kept",
     "before": { "layout/theme.liquid": { "cus": "CUS-001", "text": "what the store changed and why", "why": "noise or context the reviewer needs" } },
     "after":  { "layout/theme.liquid": { "cus": "CUS-001", "text": "how it is carried in the new version", "why": "vendor change it had to adapt to; explain every carry-over warning on this file" } }
   }
   ```
   A file that no longer differs from the new vendor (absorbed, accepted, build output reset) appears in "after" automatically. Give it an "after" note saying why.
2. `node scripts/update/review.mjs --store=<store>` builds `stores/<store>/updates/<version>/review.html` from `scripts/update/lib/review-template.html` (finalize already ran it once without notes; re-run it after writing the notes).
3. Share it with the dev:
   - **Artifact tool available** (interactive session): publish the review.html (`file_path` = the review.html, `icon: "code"`). On a re-run for the same store and version, publish the same path again so the link stays the same.
   - **No Artifact tool** (watcher / `claude -p` runs never have it — don't search for it): print it to a short PDF and upload it.
     The PDF holds only what needs review: the "after" diff of customized vendor files and of store files the update changed
     (long lines cut, long files capped); unchanged store/app files, files no longer different and the old notes are tables only.
     `node scripts/update/review-pdf.mjs stores/<store>/updates/<version>/review.html` (prints the PDF path on the last line), then
     `bash scripts/drive-upload.sh stores/<store>/updates/<version>/review.pdf <TASK>-<CMT>-review.pdf` → the Drive link is the review page link.
     Never upload review.html itself (Drive does not render HTML).
   Do not edit review.html by hand: change the notes or the template and re-run the script.

Then reply to the user with exactly:
- the review page link (the dev approves the update there before anyone publishes),
- the pushed unpublished theme: id, name, preview link and editor link from `push.json`, whether it is Shopify's updated copy (`mode: into`, stays updatable) or a new uploaded theme (`mode: new`, plus how to switch: click Update in admin, re-run push.mjs), and what Shopify rejected on earlier pushes and how it was fixed,
- the output folder path,
- a reminder: the admin "Update" button only creates a copy with the plain vendor code. Never publish that copy before push.mjs has pushed the customized code into it. On the next version, click Update again and run `/theme-update` from the updated theme.
- 3–8 bullets: customizations kept, how each conflict was resolved, and what to check on the preview.

## Ask the user only when

- the detected base version looks wrong (update.mjs warns, or the diff is thousands of lines),
- a customization is now provided natively by the new version (keep it and ask whether to remove it),
- a merchant setting has no equivalent in the new version and its loss changes the storefront.

## Never

- Never publish or delete a theme on Shopify, and never overwrite one except through `scripts/update/push.mjs` (Shopify's verified updated copy, or a new unpublished theme). The guard hook blocks direct CLI pushes elsewhere.
- On the admin Themes page the only allowed click is **Update** (step 0) — never Publish, Delete, Rename or Duplicate.
- Never `git checkout --ours` a code file. That reverts vendor fixes.
- Never drop a customization silently.
