---
name: theme-customize
description: Conventions for writing store customizations on Eurus / Maximize themes so they survive future theme updates (markers, bss- prefixed files, minimal hooks into vendor files, registry entries). Use whenever implementing, reviewing or re-applying a customization for a client store.
---

# Update-friendly customizations

Every line changed inside a vendor file is a future merge conflict. A new file never conflicts. Design customizations so that most code lives in **store-owned files**, with only small, marked **hooks** in vendor files.

## Rules

1. **Store-owned files use the `bss-` prefix**: `snippets/bss-*.liquid`, `sections/bss-*.liquid`, `blocks/bss-*.liquid`, `assets/bss-*.css|js`. The vendor will never ship these names, so they never conflict.
2. **Hooks into vendor files are one line wherever possible**, for example `{% render 'bss-sticky-atc', product: product %}`.
3. **Mark every change in a vendor file:**
   - Liquid: `{%- comment -%}BSS-CUSTOM START: CUS-012 sticky ATC{%- endcomment -%}` … `{%- comment -%}BSS-CUSTOM END: CUS-012{%- endcomment -%}`
   - CSS / JS: `/* BSS-CUSTOM START: CUS-012 */` … `/* BSS-CUSTOM END: CUS-012 */`
   - Single line: a trailing `{%- comment -%}BSS-CUSTOM: CUS-012{%- endcomment -%}`

   The analyzer reads these markers and links the code to the registry.
4. **CSS overrides** go in `assets/bss-custom.css`, loaded once from `layout/theme.liquid` (one marked line). Do not edit vendor CSS unless an override is impossible.
5. **JS** goes in `assets/bss-custom.js`. Hook into the theme through public events and custom elements, not by editing vendor JS. **Never edit minified files.**
6. **Schema additions**: prefer adding a `bss_`-prefixed setting or block to a vendor section over changing vendor settings. Never rename or remove vendor setting ids; that breaks merchant data on update.
7. **Translations**: put new strings under a `bss` key in locales (`"bss": { ... }`).
8. **Do not copy a whole vendor section to modify it** unless the change is very large. A copy stops receiving vendor fixes. If you do copy, name it `sections/bss-<name>.liquid` and record which vendor version it was copied from.
9. **Register every customization** in `stores/<handle>/CUSTOMIZATIONS.md`: intent, files, the vendor internals it depends on, and how to verify it.
10. Nothing else is needed: the next `/theme-update` pulls the live theme and finds the customization by diffing against the vendor tag.

## When re-applying a customization during an update

Take the chance to move it toward these rules (for example, move inline CSS from a vendor file into `bss-custom.css`), but only when the move is small and safe. Note the move in the report and update the CUS **Files** list.
