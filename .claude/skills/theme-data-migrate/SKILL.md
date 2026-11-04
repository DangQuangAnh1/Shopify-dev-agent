---
name: theme-data-migrate
description: Migrate merchant data (settings_data.json, JSON templates, section groups) when a Shopify theme update renames or removes settings, sections or blocks, so the merchant's configuration is not silently lost. Use during a theme update after code is resolved, or when validate reports ORPHAN_* / MISSING_SECTION_TYPE / UNKNOWN_BLOCK_TYPE.
---

# Merchant data migration

During the merge, data files keep the store's version (`merge=ours`). They still reference the **old** setting ids, section types, and block types. When the new version renamed any of these, Shopify ignores the old values: the merchant's configuration is lost without any error. Some cases, such as an unknown section or block type, make Shopify reject the template.

## 1. Find what broke

```bash
node scripts/update/validate.mjs --store <store>
```

| Code | Meaning |
|---|---|
| `ORPHAN_SECTION_SETTING` / `ORPHAN_BLOCK_SETTING` | a value for a setting id the schema no longer has |
| `ORPHAN_GLOBAL_SETTING` | `settings_data.current` key missing from `settings_schema.json` |
| `MISSING_SECTION_TYPE` / `UNKNOWN_BLOCK_TYPE` | template uses a section or block type that no longer exists (**error**) |
| `INVALID_SETTING_VALUE` | value no longer fits the setting's new type (text → richtext, select option removed, range bounds); Shopify rejects the whole file on push (**error**). Fix with `values` or `"transform": "richtext"` |

## 2. Work out the mapping for each issue

1. Check `themes/<theme>/migrations/<a>_to_<b>.json` and the KNOWLEDGE.md rename table. The mapping may already be known.
2. Otherwise read the vendor change: `version-notes/<from>_to_<to>.md` (settings removed/added per file), `git diff <from> <to> -- src/sections/<x>.liquid`, and the vendor commit messages (`git log -p <from>..<to> -- <file>`).
3. Classify:
   - **Rename** (same meaning, new id): map the key.
   - **Rename with value change**: for example checkbox → select, px → rem, color → color scheme. Map the key and add `values`.
   - **Removed** (no equivalent): the value is lost. List it for the report and ask the user if it matters visually.
   - **Store-added setting lost during resolution**: this is a code bug, not data. Fix the schema (theme-resolve).

## 3. Write the rules and apply them

Rules every store will need (vendor renames) go to the **shared** file `themes/<theme>/migrations/<from>_to_<to>.json`. Use one file per vendor hop, so later stores reuse it.
Rules only this store needs go to `stores/<store>/updates/<to>/data-migrations.json`.

```json
{
  "sectionTypes":    [{ "from": "old-section", "to": "new-section" }],
  "blockTypes":      [{ "sectionType": "main-product", "from": "vendor_name", "to": "vendor" }],
  "sectionSettings": [{ "sectionType": "main-product", "from": "show_vendor", "to": "show_brand" }],
  "blockSettings":   [{ "blockType": "price", "from": "show_badge", "to": "badge_style", "values": { "true": "sale", "false": "none" } }],
  "globalSettings":  [{ "from": "color_primary", "to": "color_accent" }]
}
```

`"sectionType": "*"` matches any. `"to": null` removes the key.

```bash
node scripts/update/migrate-data.mjs --store <store> --dry-run   # review
node scripts/update/migrate-data.mjs --store <store>
node scripts/update/validate.mjs --store <store>
```

The script is idempotent. `update.mjs` already runs it with the shared rules, so after adding rules just run it again.

## Special cases

- **Color schemes** (`color_schemes` in settings_data, `color_scheme` settings): when the new version changes scheme structure, map scheme ids explicitly and verify the colors visually on the preview.
- **Section groups** (`sections/header-group.json`, `footer-group.json`): same rules as templates. Also check for sections the vendor moved between groups.
- **Removed section type with merchant content**: options are (a) replace with the closest new section and map its settings, or (b) keep a store-owned copy of the old section as `sections/bss-<name>.liquid`. Ask the user and record the choice in CUSTOMIZATIONS.md.
- **App blocks** (`shopify://apps/...`) and `@app` are never migrated or flagged.
- `settings_data.json` **presets** are migrated together with `current`.

## Record

- Add every new rename to the KNOWLEDGE.md table "Setting / section renames".
- List migrations and lost values in the update REPORT.md.
