---
name: estimate
description: How to write the ET (time estimate) in a PMS reply for Eurus / Maximize theme work — per point, cheapest path first, only the asked scope, from a standard table of work types. Use whenever a reply contains "- ET:" — feasibility checks ("check khả thi", "làm được không"), "ET", custom-code answers in Q&A, bulk data plans, bug reports without access — and for a project / presale high-level ET (store build, migration, B2B setup, audit, proposal / WBS) via presale-flow.md.
---

# ET (time estimate)

ET = the time to deliver the change **with the agent**: agent run + human review of the result + steps the agent
cannot do (a person sets them by hand). Never the time a dev would need coding by hand.
Not counted: what the merchant does (install apps, enter product / metaobject data, translate content, create discounts).

**Project / presale ET** (whole store build, theme or platform migration, B2B setup, store setup, audit, proposal /
WBS) is team dev hours, not agent time → follow `presale-flow.md` (steps + reply), `solution-patterns.md` (solution per
wish, BEFORE the ET), `proposal-framework.md` (structure, catalogue, xlsx via `proposal-xlsx.mjs`) and `presale.md`
(numbers) in this folder instead of the table below. Eurus native features: `themes/eurus/FEATURES.md`.
A client / BA sheet that needs AI ET columns → a COPY via `sheet-copy.mjs` (never the original).

## 1. Process
1. **Split like the request.** One line per point the request numbers, and one line per part it asks to be estimated
   separately (e.g. "ET per section and ET for the position").
2. **Cheapest path per point.** Check the theme code / schema of the right version (`work/` or `workspaces/<theme>/repo`)
   and take the first path that works:
   1. existing setting (no ET, just the steps)
   2. move / reconfigure an existing section or block
   3. change setting types so they accept metafields / metaobjects / dynamic sources
   4. extend an existing section
   5. new section or block — only when 1–4 cannot do it
   Name the chosen path in the line.
3. **Only the asked scope.**
   - Needs something outside (an app not installed, data that does not exist yet) → `- Lưu ý:`, not in the ET.
   - Nice-to-have extras → a separate "tuỳ chọn" line, not in the total.
4. **Table + add-ons** (sections 2 and 3), then **check** (section 5).

## 2. Standard table (agent time, review included)
Ranges: take the LOW end unless there is a concrete reason, and write the reason in brackets.

**No code**
| Work | ET |
|---|---|
| Answer / guide to an existing setting | no ET |
| Agent changes setting values / theme content | 0.25h |
| Metafield / metaobject definition + values on ≤5 items | 0.25–0.5h |
| Data on >5 items, done by a team member (Bulk editor / CSV import: prepare, import, check) — the agent never does it | 0.5–1h, +0.5h per extra 200 items |
| Create / edit a page (text + images from the request) | 0.25–0.5h |
| Create / edit a menu (any depth, ≤ 30 items) | 0.25–0.5h |
| Create a manual collection with image + products, or set images on ≤ 5 collections | 0.25–0.5h |
| Upload files from the request (≤ 20) | 0.25h |

**CSS**
| Work | ET |
|---|---|
| One element / one section (colour, size, spacing, hide/show) | 0.25h |
| Several sections, or different mobile / desktop changes | 0.5h |
| Layout by CSS (grid / flex, order, sticky) | 0.5–1h |

**Small Liquid**
| Work | ET |
|---|---|
| Add / change text, translation key, icon, link | 0.25–0.5h |
| Show existing data (SKU, vendor, metafield) in an existing section | 0.5–1h |
| Display condition (tag, collection, market, customer) | 0.5–1h |

**Existing section / block** (always consider before a new build)
| Work | ET |
|---|---|
| Add a setting to a section / block (toggle, colour, text) | 0.5h |
| Duplicate a section / template / market override file | 0.5–1h |
| Move a section / block to another position (under product media, into the header…) | 1h |
| Change setting types to accept metafields / metaobjects / dynamic sources | 1–1.5h |
| Customize an existing section (layout, new block type, merge into tabs) | 1.5–2h |

**New section / block** (only when the previous group cannot do it)
| Work | ET |
|---|---|
| New block in an existing section | 1–1.5h |
| Static section (image / text / links, based on an existing layout) | 1.5–2h |
| Section reading data (collection, blog, metaobject list), no filtering | 2–3h |
| Section with one logic (filter, sort, pagination or countdown) | 3–4h |
| Section with combined logic (filter + sort + AJAX, several data sources) | 4–8h |
| Large feature (several sections + JS + data) | no cap: split into parts, estimate each from this table, add up |

**JS / interaction**
| Work | ET |
|---|---|
| Small interaction (accordion, toggle, scroll, open / close) | 0.5–1h |
| Stateful logic (per variant, conditional popup, quick add) | 2–3h |
| Shopify API calls (cart AJAX, recommendations, search) | 2–4h |

**Apps**
| Work | ET |
|---|---|
| Place an app block / widget where the theme supports it | 0.25–0.5h |
| Restyle an app widget with CSS | 0.5h |
| App without an app block (manual snippet embed) | 1–2h |
| Change the app's own code | not done — tell the merchant to contact the app |

**Bugs**
| Work | ET |
|---|---|
| Display bug, cause known | 0.5h |
| Conflict with an app or old custom code | 1–2h |
| Cause unknown, store access available | find the cause in this run, then ET the fix from this table (no separate investigation ET) |
| Cause unknown, no access, one page, reproducible on the storefront | 0.5h investigation |
| Cause unknown, several pages / app involved / intermittent | 1h investigation |
| Cannot reproduce | no ET — ask for device, browser, steps |

**Dev tasks** (`/xu-ly-dev`; agent time incl. self-check, verify, review, handoff)
| Work | ET |
|---|---|
| Section from Figma, layout matches an existing section (settings + CSS) | 1–1.5h |
| New section from Figma, static content (desktop + mobile) | 2–3h |
| New section from Figma reading data (collection, metaobject list) | 3–4h |
| Whole page from Figma | split per section from the rows above, + 0.5h for the template |
| Metaobject definition + section showing it (≤ 5 entries by the agent) | 2–3h |
| Custom app / checkout extension / Function | no ET row — plan for BA (sda-app-plan) estimates per part |
Add-on: Figma frame with no mobile design → +0.25h (mobile layout proposed, marked in the reply).

**Theme update** (skill theme-update): 1h + 0.25h per customization kept + 0.25h per conflict.

**Out of scope** (checkout, prices, orders, discounts, app backends…): no ET — `- Ngoài phạm vi AI: …`.

## 3. Add-ons
| Condition | Add |
|---|---|
| Mobile and desktop built differently (not only CSS) | +0.25–0.5h |
| Same change on several sections / templates / markets | +0.25h per extra place |
| Live theme (code review + deploy) | +0.25h |
| Several languages (keys in each locale) | +0.25h |
| Old / overlapping custom code at the place to change | +0.5h |
| Part a person must do by hand (market settings, editor content the CLI cannot push) | +0.25h per group |
| No access / unclear request | +0 — add `- Lưu ý: ET sơ bộ` |

## 4. Adding up
- Point ET = table value + add-ons. Total = sum of the points, rounded up to 0.25h.
- No matching row → compare with the closest row and write `(ước lượng, không có mức chuẩn)`.
- No cap: split big work into parts instead of squeezing it into the table's highest row.

## 5. Check before sending
- Total > 3h for one request → re-check that existing sections / settings were tried and no scope was added.
- A "new section" line → one sentence why an existing section cannot be reused.
- Total > 8h → add `cần dev review ET`.
- Not sure (no access, unclear request) → `- Lưu ý: ET sơ bộ, cần dev review`.

## 6. Reply format
~~~
- ET: 2.5h
  1. <Section A> xuống dưới ảnh: 1h (chuyển section có sẵn)
  2. <Section B> dưới ảnh: 1.5h (custom section có sẵn + chuyển vị trí)
- Lưu ý: <phần C> cần khách cài app trước, ET riêng sau khi có app
~~~
Single point → one line: `- ET: 1h (<path>)`. The reply's language follows the request (CLAUDE.md "Language").

## 7. Calibration
When a dev replies with a different ET, append one line to `state/et-calibration.md`:
`YYYY-MM-DD | <TASK>#<CMT> | <work type row> | agent <X>h | dev <Y>h | <why>`.
When the same row is off several times, propose a new value to the operator. Never put task examples into this skill.
