// Read-only: list the tasks on the PMS page open in the current tab (a project's task list, or a search result).
// Paste into ONE javascript_tool call. Returns task keys + masked titles, and the path of the next page if any.
// PREFIX = the project's task-key prefix (e.g. 'ShopifyDev'); '' = every key on the page.
const PREFIX = '';

(() => {
  const KEY = /^[A-Z][A-Za-z0-9]+-\d+$/;
  const mask = (s) => String(s || '').replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/\b[a-z0-9][a-z0-9-]*\.myshopify\.com\b/gi, '<store>').replace(/\s+/g, ' ').trim();
  const seen = new Map();
  for (const a of document.querySelectorAll('a[href*="viewtaskdetail"]')) {
    const key = decodeURIComponent(a.getAttribute('href') || '').split(/[/?&#]/).find((p) => KEY.test(p));
    if (!key || (PREFIX && !key.startsWith(PREFIX + '-'))) continue;
    const row = a.closest('tr, li, .item, .task-item') || a.parentElement;
    const t = mask((row && row.innerText) || a.textContent).replace(key, '').slice(0, 160);
    if (!seen.has(key) || t.length > seen.get(key).length) seen.set(key, t);
  }
  const next = [...document.querySelectorAll('a')].find((a) => /^(next|›|»|sau)$/i.test(a.textContent.trim()) && a.getAttribute('href'));
  const nextPath = next ? (() => { const u = new URL(next.href, location.href); return u.pathname + (u.search ? ' (+query, open it by clicking Next)' : ''); })() : null;
  const tasks = [...seen].map(([key, title]) => ({ key, title })).sort((a, b) => Number(b.key.split('-').pop()) - Number(a.key.split('-').pop()));
  return JSON.stringify({ count: tasks.length, nextPath, tasks });
})();
