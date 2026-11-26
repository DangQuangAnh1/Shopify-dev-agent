# Source of .claude/skills/sda-figma-build/figma-theme

- Source repo: `agent-setup-theme` ("AI Support Theme", team Shopify, x-gitlab: `https://x-gitlab.bsscommerce.com/shopify-development-x-team/agent-setup-theme`). No local copy is kept; clone it into a temp folder when updating.
- Commit copied: `4b5e622` ("update color skin MXM", origin/master), 26/11/2026. First copy was `7bfc5b3`; see "Update to 4b5e622" below.
- License: internal team code, the repo has no LICENSE file. Copying into this agent still needs the repo owner's OK
  (plan `docs/shopify-dev-agent-plan.md` Mục 8.8).
- Self-contained: the agent calls only this copy at runtime, never the source repo.

## Copied
| Path | Change |
|---|---|
| `scripts/figma/*` (7 Node files incl. `resolve-color-tones.js`) | `require('dotenv')` → `lib/env`; usage paths → `.claude/skills/sda-figma-build/figma-theme/…` |
| `scripts/figma/plugin/read-maximize-tokens.figma.js` | unchanged, **reference only**: Figma Plugin API code a PERSON runs inside Figma (Figma MCP `use_figma`); the agent has no Figma MCP and never runs it, it only reads the JSON dump attached to the task with `resolve-color-tones.js` |
| `scripts/storefront/*` (3 files) | same + `lib/no-password` refuses a non-empty `[password]` argument |
| `scripts/shopify/` apply-section, update-settings, read-section-schema, read-settings, read-theme-file, check-font-name, migrate-block-keys | same; all write only inside the theme dir (`--theme-dir`) |
| `scripts/validate/*` (3 files) | same |
| `src/figma/fetch-figma.js`, `src/storefront/primary-domain.js`, `src/shopify/{audit-section,fonts,locale-resolve,section-catalog,template-section,validate-section}.js`, `shopify-fonts.json` | unchanged |
| `src/shopify/cli.js` | rewritten as a read-only subset (see below) |
| `docs/playbooks/test-scope.md` | unchanged |
| `docs/playbooks/smoke-test.md` | ported: agent overrides on top (mandatory after every figma-build, guarded dev push, `""` password slot, results to `checks.json` `smokeTest`) |
| `docs/playbooks/auto-test.md`, `setup.md` | trimmed, with an "Agent overrides" block at the top (each file's header comment lists the cuts) |
| `theme-profiles/` (eurus, maximize) | unchanged |
| `CHANGELOG.md` → `CHANGELOG.source.md` | unchanged; lesson source for the experience store (B16) |

## Added
- `lib/env.js`: loads `.env` from the agent root (not the cwd); turns the global flag `--theme-dir=<path>` into
  `SDA_THEME_DIR` so every theme read/write goes to `jobs/<JOB>/work` instead of `themes/<store>/<id>/`.
- `lib/no-password.js`: the agent never passes a storefront password (CLAUDE.md hard rule).
- `package.json` with `"type": "commonjs"` (the agent root is `"type": "module"`). Dependencies `axios`, `dotenv`
  are in the agent root `package.json`; `playwright` was already there. `sharp` and `googleapis` are not needed.

## Not copied, and why
| Source | Reason |
|---|---|
| `src/shopify/cli.js` `pushFiles`, `verifyPushed`, `runCLI`, `pullTheme`, `getPassword` | push always added `--allow-live` without checking the theme role; passwords from `stores.config.json`. The agent pulls with `scripts/theme-pull.sh` and pushes only via `.claude/skills/sda-core/scripts/dev-guard.mjs` → `scripts/push-guard.sh` → `scripts/theme-push.sh` |
| `scripts/shopify/push-theme.js`, `pull-theme.js` | same reason |
| `scripts/shopify/fetch-collections.js` | takes the storefront password from the chat |
| `scripts/shopify/refresh-fonts.js` | rewrites the bundled font list from the network; not needed at runtime |
| `scripts/report/*` (Google Sheets, gallery) | results go to the job folder and the handoff pack on PMS |
| `CLAUDE.md`, `ONBOARDING.md`, `README.md` | the source agent's own flow; replaced by skill `sda-figma-build` |

## Updating the copy
Pull the source repo, diff the files above against the commit here, re-apply the changes in the first table, update
the commit id, run the smoke test (`node <script>` with no args → usage line; `fetch-node.js` without a token →
`ERROR: FIGMA_TOKEN_REQUIRED`, exit 1).

## Update to 4b5e622 (26/11/2026, from 7bfc5b3)
Read with `git show origin/master:<path>`; the source repo was not checked out or merged.
- `scripts/figma/resolve-color-schemes.js` **removed** (gone upstream) → replaced by `resolve-color-tones.js` + the plugin
  snippet `scripts/figma/plugin/read-maximize-tokens.figma.js` (Maximize keeps Store colors / color tones / type scale in
  Figma variable collections; REST can't name modes without the Enterprise variables API).
- `scripts/figma/match-section-names.js`: more non-page frame names skipped (color tones, backups, moodboards…); the part
  before " · " of a Maximize layer name is tried as its own query.
- `scripts/shopify/update-settings.js`: comment only (`_dark` keys may be written when Figma variables carry them).
- `src/figma/fetch-figma.js`: comment only.
- `src/shopify/cli.js`: `parseThemeEditorUrl` also accepts `<handle>.myshopify.com/admin/themes/<id>/editor` — applied to
  the read-only copy.
- `docs/playbooks/setup.md`: 5 of 6 hunks applied (the 6th is in the removed Trigger section); agent override added for
  the Maximize plugin dump. `smoke-test.md` newly ported. `auto-test.md`, `test-scope.md`: unchanged upstream.
- `theme-profiles/`: replaced with origin/master (maximize `figma-color-map.json`, `notes.md`, listing-variants).
- `CHANGELOG.source.md`: replaced with origin/master.
