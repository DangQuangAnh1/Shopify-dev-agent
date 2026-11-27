# ET lessons (operator corrections → rules)

One entry per correction an operator made to an AI ET, written as a rule for next time. General only: no client
names, stores or task titles (no task ids either: rule files stay general, CLAUDE.md). Newest first. Read it before every presale / WBS ET.
Numbers that differed go to `calibration.md`; app facts go to `apps.md`; theme facts to `themes/<theme>/`.

Format: `- YYYY-MM-DD — <rule>. Why: <what went wrong or what the operator wanted>.`

## Sources and evidence
- 2026-11-27 — Read every tab before the first row, including research tabs and the old WBS; a row that
  says "see tab X" is answered from tab X. Why: the first pass read only the WBS tab and contradicted research the
  BA had already done (app price, scanner support).
- 2026-11-27 — A reader / subagent "not found" is not "the app can't". Open the exact doc page (scanner page,
  label page, editor block list) before writing "không có". Why: three wrong "not supported" notes had to be undone.
- 2026-11-27 — Prices: compute with the volume (base + overage) and the currency of the page before calling a
  sheet's price wrong. Why: "~$79" was right ($49 + overage at ~2,000 orders); "$89" was the USD page, SG is SGD.
- 2026-11-27 — A Theme Store trial can't be pulled (CLI doesn't list it). Read the editor from screenshots
  (Add section / Add block lists, settings panels); `verified_in: editor`. Why: no code before purchase.

## Verdicts and wording
- 2026-11-27 — "Sai giải pháp" only when the main path of the dev's solution fails. "A or B" where A works →
  "Điều chỉnh (bỏ vế B)". Why: a bundle row was marked wrong although its first option was right.
- 2026-11-27 — Re-read the row's own cells before writing its note; let `sheet-copy.mjs` check verdict words
  against the numbers. Why: three verdicts said the opposite of their hours.
- 2026-11-27 — Notes in the AI copy: 1–4 short sentences in plain Vietnamese (humanizer skill: no long
  dashes, arrows or bold), evidence codes `[ED]`, `[H-…]`, `[A-…]` explained once under the table. Why: operator
  found long notes unreadable. Now a SKILL.md section 0 rule ("Note style") checked by `sheet-copy.mjs` (`noteStyle`).

## Layout the operator asked for (default for WBS copies unless told otherwise)
- 2026-11-27 — Write as the dev who is estimating, not as an AI reviewing: notes say the path and the hours
  ("Dùng section X có sẵn, CSS 1h"), never "AI thấy", "dev ghi", "như dev", "team rule", "(ước lượng)", "ET thử",
  "Low". Total rows get dev-style labels via `totals.labels`. Why: the copy is the dev ET file handed to PM / PA.
- 2026-11-27 — App rows take the team-rule ET as the ET (install + default 1h, + styling 2h, review app with
  import 4h, GA4 + Meta 1.5h split across their rows, feed 1h), no hedging. Why: operator wants standard app ETs.
- 2026-11-27 — A dev ET file carries no "dev hours only / not incl. test, UAT, PM" notes: PM / PA add testing
  in their own file. Why: operator.
- 2026-11-27 — Final layout the operator kept in the shared sheet: 4 columns right after the dev's
  `New ET (h)` · `Hạ tầng (cột riêng cho custom app)` · `Note` · `Cần hỏi KH`. No Verdict column in the file
  handed over (keep verdicts for the review only). `Hạ tầng` only on rows whose Delivery Method is New Build; for
  the custom app the operator writes "Server của BSS" (BSS hosts it). `Cần hỏi KH` = the question per row, with the
  hours an answer would save; internal questions marked "(Nội bộ: …)".
- 2026-11-27 — Dev hours only when the operator says so (`"pmPct": 0`).
- 2026-11-27 — When the operator says the open points will be done, put the expected hours into `AI ET`
  (no separate expected column) and keep the question with the hours it would save.
- 2026-11-27 — On-site client tasks (POS locations, staff / PIN, POS settings, payments at the till,
  returns, hardware, POS data) stay with the client at 0h: BSS has no one on site and only sends guides (Shopify POS
  help). Mapping these to the ERP stays in the integration rows. Why: operator reverted an attempt to move them to BSS.

## Sizing
- 2026-11-27 — Operator's final hours where they differed from the AI copy (no reason given, take them as
  the team's view): custom app hosting 4h (AI 2), custom app base code 10h (AI 12), cookie banner + age popup 1.5h
  (AI 1), SEO basic 3h and 301 map 3h for ~7k SKUs (AI 4 / 4), extra JSON-LD 4h (AI 5), migration via service 4h
  (AI 3), collection bottom-content metafield 0h (AI 0.5). Prefer these for the same row types next time.
- 2026-11-27 — Devs work with a coding agent: cut only the code / CSS / script part of a row; app setup in
  the app's admin, data import, redirects import, POS / store settings and manual tests stay (the agent may not do
  them). Write the assumption once under the table.
- 2026-11-27 — Integration / custom app rows: the operator wanted a code-only trial ET (Low) inside `AI ET`,
  broken down per part, with what is NOT included written once (discovery with the other system's team, tests on
  their environment, UAT / cutover, server / IP, review). Check the App Store for a ready connector first and write
  the result in the row.
- 2026-11-27 — Migration from another platform: follow the team's usual row — migration service (paid by
  the client) + 3h coordination / check for orders, customers, products and blog; quote the service price from its
  calculator; note that passwords can't move (email + banner + flow); reviews are their own app row. If the
  requirement says products are prepared by CSV, say the conflict and the extra hours.
