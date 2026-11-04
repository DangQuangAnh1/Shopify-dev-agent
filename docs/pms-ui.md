# PMS (pms.bssgroup.vn) via Claude in Chrome
Agent account: "BOT X.XS - Theme Support" (separate Chrome profile).

## Reading
- `get_page_text` does not work on task pages → use `javascript_tool`.
- The extension blocks output containing URLs with query strings → sanitize before returning:
  `s.replace(/\S*(https?:\/\/|www\.)\S*/gi,'<url>').replace(/\S*[=?&]\S*/g,'<qs>')`; return links as `host + pathname`.
  When a URL with query is needed (attachments), use it inside the page script, don't return it.
- Dashboard `/default/mydashboard`: task links = `a[href*="viewtaskdetail"]`.
- Task title: `<TASK> - <name>` (support tasks: `… - <email> - <store>.myshopify.com`).
- Description: "Access:" link (admin store link or Dev Dashboard `dev.shopify.com/dashboard/<org>/stores`).
- Only the 10 newest comments are shown ("N older comments" to expand).

| Part | Selector |
|---|---|
| Comments | `.wrap_comment > .comment_item` |
| Comment id | class `bc-usercm<ID>` on `span.bc-usercm` (text = author) |
| Created at | `comment_item.children[1]` ("created on dd-mm-yyyy hh:mm") |
| Number | `a.link_comment` ("#13") |
| Body | `.comment_item<ID>` (images: `<img>`, PMS-hosted `download/view?...` or crisp) |
| Replies | `.reply_wrap_show` (authors `.bc-usercm`, code `<pre>`) — COLLAPSED: may show only the first reply; use the JSON below |
| Reply link | `a.link_reply` |
| Status | `select#update_status_task` (Todo=25, Doing=2, Review code=24, Reopen=34, Deploy=38, PM review=50) — `form_input` saves it; selected option has `selected` in the raw HTML |
| Logged time | row "Logged time:" |

Comments can be deleted/re-created → always re-read the comment id right before replying.

## Reading replies (reliable) — the JSON embedded in the page
The page is rendered by Vue from `comments: [...]` (newest first) and `replies: [...]` (`id, user, comment_id,
date_create, content`) inside the HTML. Read them from a fresh fetch, not the DOM:
```js
const h = await (await fetch(location.pathname + location.search, { credentials: 'include' })).text();
const arr = (k) => { const i = h.search(new RegExp(k + '\\s*:\\s*\\[')), s = h.indexOf('[', i); let d = 0, q = false, e = false, j = s;
  for (; j < h.length; j++) { const c = h[j]; if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; }
    if (c === '"') q = true; else if (c === '[') d++; else if (c === ']' && !--d) break; } return JSON.parse(h.slice(s, j + 1)); };
const txt = (x) => x.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
arr('replies').filter((r) => r.comment_id == '<COMMENT_ID>')
  .map((r) => `${r.id} | ${r.user} | ${r.date_create} | ${txt(r.content).slice(0, 300)}`).join('\n')
```
(Sanitize URLs in the output as above.) Watcher runs already get all of this in `jobs/<JOB>/pms-thread.md`.

## Image of a request
PMS attachment URLs need the session: open it in the tab (`location.href = img.src`) and screenshot.

## Reply
1. Click `a.link_reply` of the comment (via JS `.click()`), wait ~1.5 s.
2. `CKEDITOR.instances.redactor_reply.setData(html)` then `.updateElement()`; check the editor is inside the right `.comment_item`.
3. Get the Send button's rect via JS, `scrollIntoView`, then **click by coordinates** (clicking by `ref` did not submit).
4. Click Send ONCE, wait ~3 s, then check with the JSON snippet above (fresh fetch) that a reply by the agent account
   with your header exists on that comment. Not there → wait ~10 s and check again; only then send again.
   Never judge by `.reply_wrap_show` — it is collapsed and can hide your reply → duplicate reply.

## Attach an image (only as fallback when Drive upload fails — CLAUDE.md "Result images" step 3)
Local file: `find` the Attachments file input (`input[type=file]` near "Drop files here to upload") → `file_upload`
(absolute long path, e.g. `C:/Users/Admintrators/Downloads/Omni Agent/jobs/<JOB>/after-desktop.png`).
Path rejected → take a fresh `computer` `screenshot` of the view and right away
`find` "Drop files here to upload" in Attachments → `upload_image` (screenshot id, ref of the dropzone, filename
`<TASK>-<CMT>-after-<device>.png`).
After reload, the attachment is an `a[href*="download"]` outside comments whose text contains the filename → use its href
in the reply (`<a>` + `<img>`), built inside the page script.

## Log time (every hand-back)
1. `find` the "Log" button (top right, next to Follow/Unfollow) → click → modal `form#submit_form_logtime`.
2. Fill it with one `javascript_tool` call (Description MUST stay empty — a description creates a comment):
   ```js
   const p = (n) => String(n).padStart(2, '0'), d = new Date();
   const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
   set('time_spent', '<N>m');                                   // real minutes, e.g. 3m · 1h 5m
   set('bc_date_start', `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`);
   CKEDITOR.instances.description.setData(''); CKEDITOR.instances.description.updateElement();
   ```
   Log Type stays "Làm task" (default).
3. Screenshot, click the blue "Log time" button by coordinates ONCE → green "You have successfully logged time" and
   "Logged time:" grows by N. Check `total_comment` / replies count is unchanged (JSON, see "Reading replies").
The "Work log" tab is only a list.

## Status and assignee — order matters
0. Log time first ("Log time" above).
1. Status → PM review / Review code (while the agent is the assignee). PMS then opens a "Log time" popup again — close
   it (X), time is already logged; the status is saved anyway.
2. Then Assignee: pencil icon → text field with autocomplete → type the name (e.g. "Trần Hữu Kiên") → click the suggestion
   ("X.XD - Trần Hữu Kiên"). Saves immediately; afterwards the agent can no longer change status (PM review change was reverted).
- Do not change Reporter, priority, ET fields.
