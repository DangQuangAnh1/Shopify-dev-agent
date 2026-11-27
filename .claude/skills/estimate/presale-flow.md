# Presale / project ET — luồng làm (from the support agent's CLAUDE.md "Presale tasks", adapted for SDA)

Used for: an idea / presale task (`Presale-…`) or a whole-project ET (store build, migration, B2B setup, audit, proposal).
**Top rule (`SKILL.md` section 0)**: an ET means it can be done — no guessing, every claim with its evidence, every
row names its path (có sẵn / app / custom). It wins over every step below.

No store work, no theme changes. Read the description, the comments and every linked file (sheet, doc, Figma, images).
Answer with one comment (PMS reply template in CLAUDE.md), numbered per requirement as the customer means it. For each one:
**can it be done and how** — existing theme setting / section first (the client's theme + version per
`proposal-framework.md` 1.3; check the docs, `themes/<theme>/KNOWLEDGE.md` and the estimate skill's `themes/<theme>/FEATURES.md`) → Shopify native feature → app (name it; chosen by features, not price) → custom
code. Shopify plan: by the client's needs. Then the ET block
(skill **estimate**, each work item + hours). Unclear points → a question in the main part, or a CS note.
- The request asks for a column / note in a file → write it into a COPY of the file and link the copy; never change the
  original. Hand back to the person who assigned the task.
- The ask = the task description + all comments (BA / BC notes, client answers). "NEW since the agent's last post"
  is what to answer now (e.g. "chuyển dev ET", a client reply, a changed scope).
- Output = analysis + ET only: never change a store or theme, never push, never create admin objects for a presale.
  Reading the client's storefront (`shot.mjs`, allowed domains) to check the current theme / apps is fine.
- Requirement / questionnaire sheets: `bash scripts/drive-download.sh <docs.google.com or drive link> jobs/<JOB>/input`
  (works only if shared with the rclone account). Can't read it → estimate from the PMS text and add
  `- Cần bổ sung: share sheet <link> cho tài khoản Drive của agent hoặc copy requirement vào task`.
  Never write into the client's / BA's sheet — the ET goes in the PMS comment.
- **Frame**: skill estimate `proposal-framework.md` section 0 = the 9 steps every presale / project ET follows (read all →
  context → live store → requirements → solution → level + ET → totals → deliverable → reply); every deliverable uses
  the common template (`proposal-template.json`, same tabs and columns). Walk its requirement catalogue (areas A–N),
  one row per wish + the rows the build needs, solution type + phase + question / default per row, then build the
  proposal xlsx with `proposal-xlsx.mjs` (3 tabs: Overview with the totals · Requirements & ET · Apps) and use its
  printed totals.
- **Solution first, ET second** — the requirement file often has only the client's wish, no solution. Never put an ET
  on a requirement before its solution is written; every ET line / xlsx row shows the solution it prices.
  1. Read every requirement source linked in the description / comments (sheet, doc, Drive files; Figma through
     the agent's Figma API token scripts — design inventory per presale.md 1e; other domains that can't be opened → say so).
     Fix the theme + version first (`proposal-framework.md` 1.3) — a conflict between sources is a question, not a guess. List the requirements in the file's order (keep its numbering / rows).
     The client's requirement file can't be read → `- Cần bổ sung` (share / copy it), give solutions + ET only for
     the requirements written in PMS, marked `sơ bộ`; never invent the file's rows.
  2. Think each requirement through yourself first (`solution-patterns.md` "Think each requirement through"):
     the need → check the live store and the theme code / schema → feasibility on Shopify → ≥ 2 candidates (native,
     app, custom) compared on cost, monthly fee, maintenance, speed → decide. Only then compare with the area tables
     and `.claude/skills/estimate/themes/<theme>/FEATURES.md` (theme + version fixed first: `proposal-framework.md` 1.3). Migration from another platform → inventory every module / extension of the
     old store and map each to a Shopify path (section J).
  3. Per requirement, decide the solution on the theme the client uses or will buy (fixed in step 1; Eurus only
     when no source names a theme and the operator confirms it): check the vendor code / schema
     (`workspaces/<theme>/repo` when present), `themes/<theme>/KNOWLEDGE.md` and that theme's docs (the sources
     listed in its KNOWLEDGE.md / FEATURES.md — e.g. support.omnithemes.com is Eurus only) to see whether it is Supported (name the section / block / setting), else the next
     path (presale.md section 1: native → app chosen by features → extend an existing section → new section / custom).
  4. Several reasonable ways with different cost → give options `PA1 / PA2` (e.g. app = monthly fee vs custom =
     one-time), mark the recommended one, ET each; only the recommended one goes into the total.
  5. Can't decide without the client → `cần làm rõ`, **ET 0** (reply line `— ET 0 (chờ KH trả lời)`), the expected
     solution + hours in the internal note, and the question in `- Câu hỏi cho KH`. A row with a clear default keeps
     the ET of that default.
  6. ET with presale.md (sections 1, 1b, 3 — its "Team rules" table wins; custom rows → level L0–L3, section 1d; only
     a requirement questionnaire, no WBS → section 1c: reuse an existing store first, team layout A–I, default per
     question, fallbacks Optional, country checklist).
- Reply (new comment, request language of the task, usually Vietnamese), per requirement in the task's order:
  `<n>. <requirement> — <Supported / Customize / App / Merchant / Ngoài phạm vi>: <solution 1 line> — ET <h>`,
  then `- Tổng ET dev: Xh (+20 % PM/QC/BA = Yh)`, `- Nếu các dòng Open chốt theo dự kiến: +Zh`,
  `- Integration: chưa ET (N dòng, chờ dev backend)` when it applies, `- Độ tin cậy: High a / Medium b / Low c`
  (Low rows by ID), `- Giả định: …`, `- Phase 2 / tuỳ chọn: …`,
  `- Câu hỏi cho KH: …` (presale.md section 2). Numbers from `presale.md`; no matching row → `(ước lượng)`.
  Total > 40h or unclear requirements → `- Lưu ý: ET sơ bộ ±30 %, cần dev review`.
- "Thêm cột ET (+ Note)" → `dump` the whole workbook and read EVERY tab first (SKILL.md section 0 "Read every
  source"; declare them in `"tabsRead"`), use the operator's layout in `lessons.md` (default: `New ET (h)` · `Hạ tầng (cột riêng cho custom app)` · `Note` · `Cần hỏi KH`; a `Verdict` column only when asked)
  (verdict words and note style: SKILL.md section 0; notes 1–4 short human sentences, humanizer skill), evidence codes explained once in `notes` under the table. Run
  `sheet-copy.mjs check` first (text numbers like `0,5`, merged cells, totals ≠
  row sum → list them under `- Lưu ý` and count them right in the AI total), then write a COPY of the downloaded xlsx with `sheet-copy.mjs fill` (skill estimate; `dump`
  to read it): those columns right after the dev's ET / Dev Note columns, same rows as
  the original, total rows at the bottom — let the script write them: `"totals": {"devCol": "<dev ET column>",
  "expectedColumn": "<expected column>"}` only when Open rows keep their hours apart (operator default: Open rows are done, hours in the ET column) → AI dev SUM, +20 % PM,
  total, Open expected, rows without an AI ET (integration: leave the cell empty, never 0), the dev total with text
  numbers counted, and the AI / dev ratio flagged outside 0.7–1.3 (operator asks for dev hours only → `"pmPct": 0`:
  no PM row, and the reply says `Tổng ET dev: Xh` without the `+20 %` part); use the printed `totals` in the reply, never
  re-add by hand; every Note follows `proposal-framework.md` section 4 items 6–7 (which
  theme section / app feature / native setting, each with its link; what needs Custom Liquid; what can't be done +
  suggestion; no hours without evidence); `drive-upload.sh` it and link it in "Kết quả". Never edit the original
  sheet, unless the operator explicitly asks — then `"inPlace": true` (automatic backup, path in the reply). Don't copy credential cells (Access tabs) — flag them in `- Lưu ý`.
- The sheet already has a dev ET column, or "so sánh với ET dev" → per row `Dev Xh / AI Yh → Zh` + the reason, group
  the causes, give an optimised total (presale.md "1b"). Then append one line per row type that differed to
  `.claude/skills/estimate/calibration.md` (no client names).

