// Read-only PMS reader for sda-learnings-ingest. Paste into ONE javascript_tool call on a pms.bssgroup.vn tab
// (already logged in), after setting KEYS (≤ 15 task keys per call) and MODE.
//   MODE = 'summary' → compact facts per task (for the project index)
//   MODE = 'full'    → also the whole thread as text (for tasks that will become lessons)
// It only GETs task pages with the browser session: no click, no form, no POST.
// Output is sanitized: URLs with query strings, emails and *.myshopify.com domains are masked (the extension blocks
// URLs with queries; customer data must not leave the page). Comment text is cut to keep tokens low.
const KEYS = ['<TASK-KEY-1>', '<TASK-KEY-2>'];
const MODE = 'summary';

(async () => {
  const arr = (h, k) => {
    const i = h.search(new RegExp('\\b' + k + '\\s*:\\s*\\[')); if (i < 0) return [];
    const s = h.indexOf('[', i); let d = 0, q = false, e = false, j = s;
    for (; j < h.length; j++) { const c = h[j]; if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; }
      if (c === '"') q = true; else if (c === '[') d++; else if (c === ']' && !--d) break; }
    try { return JSON.parse(h.slice(s, j + 1)); } catch { return []; }
  };
  const mask = (s) => String(s || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/\b[a-z0-9][a-z0-9-]*\.myshopify\.com\b/gi, '<store>')
    .replace(/\S*(https?:\/\/|www\.)\S*/gi, (u) => { try { const x = new URL(u.startsWith('http') ? u : 'https://' + u); return x.search ? '<url>' : x.host + x.pathname; } catch { return '<url>'; } })
    .replace(/\S*[=?&]\S*/g, '<qs>');
  const txt = (h) => String(h || '').replace(/<br\s*\/?>|<\/(p|div|li|pre)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + ' …' : s);
  const ts = (s) => { const m = (s || '').match(/(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4]}:${m[5]}` : ''; };
  // ET: number + hour/day unit near ET/~/fix/estimate; seconds/minutes are not ET. 1 MD / ngày / day = 8h.
  const ET_RE = /(?:\bET\b|~|\bfix\b|estimate)[^0-9\n]{0,15}(\d+(?:[.,]\d+)?)\s*(h|giờ|md|ngày|days?)\b/gi;
  const ets = (s) => [...s.matchAll(ET_RE)].map((m) => { const v = parseFloat(m[1].replace(',', '.')); return /md|ngày|day/i.test(m[2]) ? v * 8 : v; });
  const ASSIGN = /dev thực hiện|dev check|->\s*dev|giao (cho|việc)|assign|phạm vi|yêu cầu/i;
  const FAIL = /\bfail(ed)?\b|reopen|chưa đạt|not ok|vẫn (lỗi|bị)|lỗi lại|test lại/i;

  const out = [];
  for (const key of KEYS) {
    try {
      const r = await fetch(`/default/viewtaskdetail/${encodeURIComponent(key)}`, { credentials: 'include' });
      const h = await r.text();
      if (/type=["']password["']/.test(h)) { out.push({ key, error: 'LOGIN' }); break; }
      const doc = new DOMParser().parseFromString(h, 'text/html');
      const body = (doc.body && doc.body.innerText) || txt(h);
      const title = mask((doc.querySelector('title') || {}).textContent || '');
      const sel = doc.querySelector('#update_status_task option[selected]');
      const status = sel ? sel.textContent.trim() : '';
      const logged = ((body.match(/Logged time:\s*([^\n]{0,30})/i) || [])[1] || '').trim();
      const desc = cut(mask(((body.split(/\bDescription\b/i)[1] || '').split(/\bAttachments?\b|\bComments?\b/i)[0] || '').trim()), 1200);
      const comments = arr(h, 'comments').map((c) => ({ kind: 'comment', id: c.id, who: (c.comment_user && c.comment_user.name) || c.comment_user || '', at: ts(c.date_create), text: txt(c.comment) }));
      const replies = arr(h, 'replies').map((x) => ({ kind: 'reply', id: x.id, parent: x.comment_id, who: x.user || '', at: ts(x.date_create), text: txt(x.content) }));
      const all = [...comments, ...replies].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)); // oldest first
      const withEt = all.filter((c) => ets(c.text).length);
      const lastEt = withEt[withEt.length - 1];
      const assign = [...all].reverse().find((c) => ASSIGN.test(c.text));
      const fails = all.filter((c) => FAIL.test(c.text));
      const item = {
        key, title, status, logged, comments: comments.length, replies: replies.length,
        et: lastEt ? { hours: ets(lastEt.text).reduce((a, b) => a + b, 0), at: lastEt.at, who: lastEt.who } : null,
        etOlder: withEt.slice(0, -1).map((c) => `${c.at} ${ets(c.text).join('+')}h`),
        assignment: assign ? { at: assign.at, who: assign.who, text: cut(mask(assign.text), 500) } : null,
        testRounds: fails.length,
        description: desc,
      };
      if (MODE === 'full') item.thread = all.map((c) => `### ${c.kind} ${c.who} ${c.at}\n${cut(mask(c.text), 1500)}`).join('\n');
      out.push(item);
    } catch (e) { out.push({ key, error: String(e.message || e).slice(0, 120) }); }
  }
  return JSON.stringify(out);
})();
