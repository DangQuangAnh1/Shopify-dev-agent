# Presale / project ET — luồng làm (from the support agent's CLAUDE.md "Presale tasks", adapted for SDA)

Used for: an idea / presale task (`Presale-…`) or a whole-project ET (store build, migration, B2B setup, audit, proposal).

No store work, no theme changes. Read the description, the comments and every linked file (sheet, doc, Figma, images).
Answer with one comment (PMS reply template in CLAUDE.md), numbered per requirement as the customer means it. For each one:
**can it be done and how** — existing theme setting / section first (Eurus or Maximize, check the docs
and `themes/<theme>/KNOWLEDGE.md`) → Shopify native feature → app (name it; chosen by features, not price) → custom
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
  1. Read every requirement source linked in the description / comments (sheet, doc, Drive files; Figma and other
     domains that can't be opened → say so). List the requirements in the file's order (keep its numbering / rows).
     The client's requirement file can't be read → `- Cần bổ sung` (share / copy it), give solutions + ET only for
     the requirements written in PMS, marked `sơ bộ`; never invent the file's rows.
  2. Think each requirement through yourself first (`solution-patterns.md` "Think each requirement through"):
     the need → check the live store and the theme code / schema → feasibility on Shopify → ≥ 2 candidates (native,
     app, custom) compared on cost, monthly fee, maintenance, speed → decide. Only then compare with the area tables
     and `.claude/skills/estimate/themes/eurus/FEATURES.md`. Migration from another platform → inventory every module / extension of the
     old store and map each to a Shopify path (section J).
  3. Per requirement, decide the solution on the theme the client uses or will buy (default Eurus): check the vendor
     code / schema (`themes/<theme>/KNOWLEDGE.md`, `workspaces/<theme>/repo` when present) and the theme docs
     (support.omnithemes.com) to see whether it is Supported (name the section / block / setting), else the next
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
  then `- Tổng ET dev: Xh (+20 % PM/QC/BA = Yh)`, `- Giả định: …`, `- Phase 2 / tuỳ chọn: …`,
  `- Câu hỏi cho KH: …` (presale.md section 2). Numbers from `presale.md`; no matching row → `(ước lượng)`.
  Total > 40h or unclear requirements → `- Lưu ý: ET sơ bộ ±30 %, cần dev review`.
- "Thêm cột AI ET (+ AI Note)" → write a COPY of the downloaded xlsx with `sheet-copy.mjs fill` (skill estimate; `dump`
  to read it): columns (`AI Solution` +) `AI ET (h)` + `AI Note` after the dev's ET / Dev Note columns, same rows as
  the original, total rows at the bottom; `drive-upload.sh` it and link it in "Kết quả". Never edit the original
  sheet. Don't copy credential cells (Access tabs) — flag them in `- Lưu ý`.
- The sheet already has a dev ET column, or "so sánh với ET dev" → per row `Dev Xh / AI Yh → Zh` + the reason, group
  the causes, give an optimised total (presale.md "1b"). Then append one line per row type that differed to
  `knowledge/et-calibration.md` (no client names).

