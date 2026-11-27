# PMS reply — how the dev agent answers on PMS
Every hand-back (`/xu-ly`, `/deploy`, skills) posts one reply/comment written by these rules. Hand-back order
(reply → log time → status → assignee): `.claude/commands/xu-ly.md` step 4. Language: CLAUDE.md "Language".

## Who reads it
- **Main part** = the answer to the request, written for the person who acts on it:
  - support / presale / customer questions → the **customer**: CS copies it and sends it as is, without editing;
  - review code / theme update / setup → the reviewer (dev / PM).
  Either way a non-tech reader must understand every sentence.
- **CS notes** = what only the team needs (Vietnamese, purple, at the very bottom). Never mixed into the main part.

## Structure
1. Header (team): `[<Model>]: <N> min — <status you set> to <assignee>` — the model you run as (from your system
   prompt: "Opus 5.5", "Sonnet 5.5", …), real minutes since Doing, the real status + assignee of THIS hand-back
   (decide them first, never a fixed text), e.g. `[Opus 5.5]: 3 min — PM review to <request author>`,
   `[Opus 5.5]: 12 min — Review code to <reviewer>`.
   Test mode: append `(test, chưa push)` inside the header.
2. `Theme: <editor link> (live | draft[, which "Which theme" rule])` — only when a theme was changed or looked at.
3. Main part — free form, no "Lỗi / Nguyên nhân / Xử lý" labels. Several questions or points in the request → number
   the answers exactly like the request (1., 2., …); one point → no numbering.
4. **Link lines — fixed labels, never left out** (the reviewer looks for them):
   **Changed code → always `Commit:`.** Code = any theme file the agent edited: `.liquid`, `.css`, `.js`, section /
   block schema, locales, and custom CSS (theme settings or a section's Custom CSS). Config only = setting values in
   the theme editor / JSON templates, store data in admin (menus, pages, collections, metafields) → no `Commit:`.
   | The hand-back… | Must end the main part with |
   |---|---|
   | pushed code (draft, low-risk live push, speed fixes, setup with custom code) | `Commit: <Drive link of review.pdf>` (made with `--pushed draft\|live`), then `Kết quả: <Drive image link(s)>` |
   | is a code review (Review code status, nothing pushed yet) | `Commit: <Drive link of review.pdf>` then `Mã review: <code> (N file, +a / −b)` — no `Kết quả` yet |
   | deploys an approved review | `Commit: <the approved review's Drive link>` (same PDF, not a new one), then `Kết quả:` |
   | is a theme update | `Commit: <review page / review PDF link>` |
   | changed config only (settings values, admin data, setup without custom code) | `Kết quả: <Drive image link(s)>` + admin links of changed objects |
   | answers questions only, asks a question, estimates | no link line (screenshots, if any, go under the point they illustrate) |
   `Kết quả:` = `Result:` and the labels stay as they are in English replies. Only a code review carries `Mã review:`
   (the watcher reads that label to allow a deploy) — never write it on a pushed commit.
   Several points with their own result → `Kết quả:` under each point. Drive failed → the PMS attachment links instead
   (+ CS note). No result at all (e.g. could not reproduce) → say it in the point + CS note `Cần dev check`.
5. ET block (only when there is an estimate) — see "ET".
6. One empty line, then the CS notes in purple (only when there is something to note).

## Content rules
1. **Answer first.** The first words of each point are the answer: "Can it be done?" → **Yes** / **No** + why in one
   sentence. "Where?" → the place. "How long?" → the hours. Then only what the reader needs to act on it.
2. **One answer per question.** No "A, but if B then C" and no covering both sides. Pick the case that applies to this
   customer and say it. Not sure → one CS note `Cần dev check: …`, never a hedged answer.
3. **Nothing unasked.** No options, limits, recommendations or "optional" work the request did not ask for. Exception:
   a risk that changes the customer's decision → one sentence, in bold, in the point it belongs to.
4. **Plain words.** Describe what the user sees: "prices are hidden on the product page", "Theme editor → Product page
   → Tabs → Show reviews". No code words in the main part (snippet, Liquid, endpoint, JSON, selector, file names).
   Code details go in a CS note only when a dev needs them. Code review → a PDF linked as `Commit: <link>` (examples).
5. **No fixed length.** As long as the answer needs, nothing more. A sentence that can go without changing what the
   reader decides or does → delete it.
6. **Consistent.** No point may contradict another point or the ET (e.g. "kept after updates" vs an ET to redo it).
7. **Work done** → what changed, where to find it in the theme editor / admin (as the sidebar names it), then the
   link line (Structure 4). Store data changed in admin → list each object + its admin link.
8. **Facts from sources only** (docs, theme code, measured numbers). Standard answers: `standard-answers.md` (this folder).

## Formatting (PMS HTML)
| Style | HTML | Use for | Never for |
|---|---|---|---|
| Red bold | `<span style="color:#ff0000"><strong>…</strong></span>` | the header, and the ET line (`ET: 2h`) | anything else in the main part |
| Bold | `<strong>` | the answer at the start of each point, a decision-changing risk | whole paragraphs |
| Italic | `<em>` | a short side remark the customer may still read (e.g. "screenshots from a demo store") | main content |
| Purple | `<span style="color:#7030a0">CS: …</span>` | CS notes only | anything the customer should read |
| Numbered lines | `<p>1. …</p>` | answers in the order of the request's points | a single point |
| `<pre>` | code block | short code the customer pastes (custom CSS), with one line above it saying where | explanations, code review diffs (→ PDF) |
- One `<p>` per line. Empty line = `<p>&nbsp;</p>`.
- **Every URL is a clickable link whose text is the full URL**: `<a href="<url>" target="_blank"><url></a>`
  (no labels, no shortening; plain URL only inside `<pre>`).
- No images or attachments on PMS — Drive links only (exception: Drive upload failed → CLAUDE.md "Result images" 3).

## ET
- Numbers always come from skill **estimate** (`.claude/skills/estimate/SKILL.md`: time with the agent, cheapest path
  first, only the asked scope). The block goes after the last point, never attached to it:
  ~~~
  <p><span style="color:#ff0000"><strong>ET: 2.75h</strong></span></p>
  - <work item in the customer's words>: 1h
  - <work item>: 0.25h
  Not included: <what the customer might assume is in it>
  ~~~
- **The ET line is red bold: `ET: <hours>`** — same label in Vietnamese and English replies. Only that line is red;
  the work items and "Not included" stay normal text.
- Always list each work item with its hours. Never a bare total. Several points with their own ET → the item names
  say which point they belong to.
- The request asks an ET inside a point ("ET for X?") → that point's answer IS the ET (red bold `ET: <hours>` + its
  items); no separate block repeating it. Only a total over several such points goes after the last point (red too).
- Preliminary ET, quote, turnaround → CS note (`ET sơ bộ …`), not the main part.

## CS notes
After the main part: ONE empty line `<p>&nbsp;</p>`, then one `<p><span style="color:#7030a0">CS: …</span></p>` per note
(purple — CS tells at a glance what not to send to the customer).
Vietnamese, one line each, a label when it is a team signal:
- `Cần dev check: <what and why>` — something the agent could not do or verify.
- `Cần bổ sung: <what>` — a question for CS. A question for the customer goes in the main part instead (request language).
- `Ngoài phạm vi AI: <việc> cần người làm` — forbidden work (CLAUDE.md hard rules).
- `ET sơ bộ, cần dev review` · `Thay đổi lớn (N file / M dòng)` · `Drive lỗi, ảnh đính kèm trên PMS` ·
  `Chưa publish, dev review + publish draft` · file names a dev needs.
None → no CS block, no empty lines.
After Send, the JSON check (`../../docs/pms-ui.md`) should still show the empty `<p>` in the post; if PMS stripped it,
use `<hr>` between the main part and the CS notes from then on (and note it in this file).

## Check before Send (re-read the draft)
1. Does every point start with the answer to what was asked?
2. Any contradiction between points, or between a point and the ET?
3. Could CS send the main part to the customer as is? (Support / presale: right language, no Vietnamese, no team talk,
   no code words.)
4. Any sentence that changes nothing for the reader? Delete it.
5. ET lists each item + "Not included"?
6. The link lines of Structure 4 are there: `git -C jobs/<JOB>/work diff --stat <root>` shows any code file or
   custom CSS → `Commit:` must be there; something changed → `Kết quả:` with a link that opens; code review →
   `Commit:` + `Mã review:` (the code review-pack printed). Missing → add it before Send.
7. `CKEDITOR.instances.<editor>.getData()` contains `<a href` for every link, and one empty `<p>` + `#7030a0` on the CS notes.

## Examples (shape only — never copy names or numbers)
Customer question, English request:
~~~
[Opus 5.5]: 6 min — PM review to <request author>
1. **Yes.** The product page already has a "Tabs" section: Theme editor → Product page → Add section → Tabs. https://…
2. **No**, the tabs can't sit under the product images without custom work: the section always shows below the product information.

ET: 3h      ← red bold
- Move the tabs under the product images on desktop, keep them below the product info on mobile: 3h
Not included: entering the tab content for each product.

CS: ET sơ bộ theo code mặc định Eurus <version>, chưa có access store.
~~~
Fix done, Vietnamese request:
~~~
[Opus 5.5]: 12 min — PM review to <request author>
Theme: https://admin.shopify.com/store/…/editor (draft)
Đã đổi nút "Add to cart" sang màu đen trên trang sản phẩm: Theme editor → Product page → Product information → Custom CSS.
<pre>.product-form__submit{background:#000}</pre>
Commit: https://drive.google.com/file/d/…/view
Kết quả: https://drive.google.com/… (trước) · https://drive.google.com/… (sau)
~~~
Question back:
~~~
[Opus 5.5]: 3 min — PM review to <request author>
Which banner do you mean? The home page has 3 banner sections: "Summer sale", "New in" and "Best sellers".
~~~
Review code (reader = dev reviewer; the code is ONLY in the PDF, never pasted into PMS):
~~~
[Opus 5.5]: 12 min — Review code to <reviewer>
Theme: https://admin.shopify.com/store/…/editor (live)
Ẩn giá ở cart drawer với khách chưa duyệt. Chưa push, deploy lên live sau khi được duyệt.
Commit: https://drive.google.com/file/d/…/view
Mã review: 0f01b7a426f9 (3 file, +10 / −3)
~~~
