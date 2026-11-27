#!/usr/bin/env node
// PMS watcher — no AI, no tokens. Polls "Assigned To Me" of the agent account and starts a
// Claude Code session only when there is work:
//   - new / reopened [Request]            → claude -p "/xu-ly <task> #<n>"  (task of a dev.projects prefix → /xu-ly-dev)
//   - status Deploy + a human replied after the agent's review comment ("Mã review: <code>")
//                                          → writes state/approvals/<TASK>_<n>.json, then claude -p "/deploy <task> #<n>"
//   - status Review code                   → waiting for the reviewer, skipped
//
//   node scripts/pms-watch.mjs --login     first time: opens a browser window, log in to PMS as the BOT, then close it
//   node scripts/pms-watch.mjs             run forever (Ctrl+C to stop)
//   node scripts/pms-watch.mjs --once      one scan, print the queue, start nothing (dry run)
//
// Limits: config/agent.json (see scripts/config.mjs). Stop dispatching without killing the watcher: create state/STOP.
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { config } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATE = join(ROOT, 'state');
const APPROVALS = join(STATE, 'approvals'); // written ONLY here; the agent is denied (settings + hook)
const PROFILE = join(STATE, 'pms-browser'); // watcher's own browser profile (PMS session lives here)
const PMS = config.pms.baseUrl;
// PMS status ids (select#update_status_task)
const STATUS = { DOING: '2', TODO: '25', REVIEW_CODE: '24', REOPEN: '34', DEPLOY: '38', PM_REVIEW: '50' };
// Work order: unfinished first, then fixes asked by a reviewer, then approved deploys, then new work, then the rest.
// Inside the same status: highest Priority BS first, then the oldest request.
const STATUS_RANK = { [STATUS.DOING]: 0, [STATUS.REOPEN]: 1, [STATUS.DEPLOY]: 2, [STATUS.TODO]: 3 };
const STATUS_NAME = { 2: 'Doing', 34: 'Reopen', 38: 'Deploy', 25: 'Todo' };
const rankOf = (status) => STATUS_RANK[status] ?? 4;
mkdirSync(STATE, { recursive: true });

const args = new Set(process.argv.slice(2));
const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
const cfg = {
  ...config.watch,
  claudeArgs: [
    '--chrome', '--model', config.watch.model, '--permission-mode', 'acceptEdits',
    // Stream every step as JSON → jobs/<JOB>/trace.jsonl (raw) + readable claude.log (debug).
    '--output-format', 'stream-json', '--verbose',
    // Headless runs cannot answer permission prompts: list what the agent may run (hook + deny rules still apply).
    '--allowedTools',
    'Read', 'Edit', 'Write', 'Grep', 'Glob', 'mcp__claude-in-chrome',
    '"Bash(bash scripts/theme-info.sh:*)"', '"Bash(bash scripts/theme-pull.sh:*)"', '"Bash(bash scripts/theme-push.sh:*)"',
    '"Bash(bash scripts/theme-copy.sh:*)"', '"Bash(bash scripts/remote-check.sh:*)"', '"Bash(bash scripts/drive-upload.sh:*)"', '"Bash(bash scripts/drive-download.sh:*)"',
    '"Bash(bash scripts/live-push.sh:*)"', '"Bash(node scripts/lowrisk-check.mjs:*)"', '"Bash(bash scripts/push-guard.sh:*)"',
    '"Bash(node scripts/review-pack.mjs:*)"', '"Bash(bash scripts/deploy-approved.sh:*)"',
    '"Bash(node scripts/shot.mjs:*)"', '"Bash(node scripts/inventory.mjs:*)"', '"Bash(node scripts/tojpg.mjs:*)"', '"Bash(node -e:*)"',
    '"Bash(shopify theme list:*)"', '"Bash(shopify theme pull:*)"', '"Bash(git:*)"', '"Bash(grep:*)"', '"Bash(cp:*)"',
    '"Bash(mkdir:*)"', '"Bash(ls:*)"', '"Bash(cat:*)"', '"Bash(head:*)"', '"Bash(tail:*)"', '"Bash(wc:*)"', '"Bash(date:*)"', '"Bash(echo:*)"',
    '"Bash(node scripts/config.mjs:*)"', '"Bash(node scripts/ref-theme.mjs:*)"',
    // theme update pipeline (skill theme-update) + its subagents and review page
    '"Bash(node scripts/update/update.mjs:*)"', '"Bash(node scripts/update/finalize.mjs:*)"', '"Bash(node scripts/update/push.mjs:*)"',
    '"Bash(node scripts/update/review.mjs:*)"', '"Bash(node scripts/update/review-pdf.mjs:*)"', '"Bash(node scripts/update/validate.mjs:*)"', '"Bash(node scripts/update/check-carryover.mjs:*)"',
    '"Bash(node scripts/update/migrate-data.mjs:*)"', '"Bash(node scripts/update/vendor-diff.mjs:*)"', '"Bash(shopify theme check:*)"',
    // dev agent (/xu-ly-dev, docs/sda-conventions.md)
    '"Bash(node .claude/skills/sda-core/scripts/config.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/classify.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/dev-guard.mjs:*)"',
    '"Bash(node .claude/skills/sda-core/scripts/sync-live.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/handoff.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/console-check.mjs:*)"',
    '"Bash(node .claude/skills/sda-core/scripts/testcase-xlsx.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/learnings-check.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/learnings-search.mjs:*)"',
    '"Bash(node .claude/skills/sda-core/scripts/learnings-init.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/eval-check.mjs:*)"', '"Bash(node .claude/skills/sda-core/scripts/project.mjs:*)"',
    '"Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/figma/*:*)"', '"Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/*:*)"',
    '"Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/shopify/*:*)"', '"Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/validate/*:*)"',
    '"Bash(node .claude/skills/sda-figma-build/figma-theme/scripts/setup/*:*)"',
    // from the support agent 27/11: shift routing, speed-optimize
    '"Bash(node scripts/team.mjs:*)"', '"Bash(node .claude/skills/speed-optimize/tools/perf.mjs:*)"',
    'Skill', 'Agent', 'Artifact',
    // official theme docs for customer questions (CLAUDE.md "Customer questions")
    'WebFetch(domain:support.omnithemes.com)', 'WebFetch(domain:help.shopify.com)',
  ],
};
const AGENT = config.pms.agentAccountName;
// Current agent account name + old names (config pms.agentAliases), so posts made before a rename still count as the agent's.
const AGENTS = [AGENT, ...(config.pms.agentAliases || [])].filter(Boolean);
// --only=<TASK> (e.g. P62-31): watch that one task only — for a manual test run.
const ONLY = [...args].find((a) => a.startsWith('--only='))?.slice(7) || null;
// Dev tasks (Shopify Dev Agent): task-key prefixes listed in config dev.projects → /xu-ly-dev.
const DEV_PREFIXES = config.dev?.projects || [];
const isDevTask = (task) => DEV_PREFIXES.some((p) => task.toLowerCase().startsWith(`${p.toLowerCase()}-`));

const log = (msg) => {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(`\r\x1b[K${line}`); // clear the heartbeat line first
  appendFileSync(join(STATE, 'watch.log'), line + '\n');
};
const alert = (msg) => { log('ALERT ' + msg); appendFileSync(join(STATE, 'alerts.md'), `- ${new Date().toISOString()} watcher: ${msg}\n`); };
const warned = new Set();
const alertOnce = (key, msg) => { if (!warned.has(key)) { warned.add(key); alert(msg); } };

// Windows toast (best effort) so the operator notices a pause without watching the console.
function notify(title, msg) {
  if (process.platform !== 'win32') return;
  const esc = (s) => String(s).replace(/'/g, "''").slice(0, 200);
  const ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null;`
    + `$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);`
    + `$x = $t.GetElementsByTagName('text'); $x.Item(0).AppendChild($t.CreateTextNode('${esc(title)}')) > $null;`
    + `$x.Item(1).AppendChild($t.CreateTextNode('${esc(msg)}')) > $null;`
    + `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($t))`;
  try { spawn('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore', detached: true }).unref(); } catch { /* ignore */ }
}

// ---------- pause on login / 2FA ----------
// The agent writes state/blocked.json when Shopify/PMS/CLI asks for a login or 2FA (it never types codes).
// While it exists nothing is dispatched; the operator logs in again and deletes the file to resume.
const BLOCKED = join(STATE, 'blocked.json');
let lastPauseNotice = 0;
function pausedReason() {
  if (Date.now() < limitUntil) return `Claude usage limit — chạy lại lúc ${new Date(limitUntil).toLocaleTimeString()}`;
  if (!existsSync(BLOCKED)) return null;
  const b = readJson(BLOCKED, {});
  return `${b.reason || 'login / 2FA needed'}${b.task ? ` (${b.task})` : ''}`;
}
function noticePause(reason) {
  if (Date.now() - lastPauseNotice < 30 * 60_000) return;
  lastPauseNotice = Date.now();
  if (Date.now() < limitUntil) { alert(`PAUSED: ${reason} (resumes by itself)`); return; }
  alert(`PAUSED: ${reason} — log in again, then delete state/blocked.json`);
  notify('PMS Agent đang tạm dừng', `${reason}. Đăng nhập lại rồi xoá state/blocked.json`);
}

// ---------- pause on the Claude usage limit (resumes by itself) ----------
// A run that hits the session / weekly limit ends at once with "You've hit your … limit · resets 1:50pm". That is not
// a failure of the task: no attempt is counted, nothing is dispatched until the reset time (+1 min), then it goes on.
let limitUntil = 0;
const LIMIT_RE = /hit your [a-z ]*limit/i;
function limitResetAt(text) {
  const m = String(text || '').match(/resets\s+(?:[A-Za-z]{3,9}\s+\d{1,2},?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return Date.now() + 30 * 60_000; // unknown format: look again in 30 min
  let h = Number(m[1]) % 12;
  if ((m[3] || '').toLowerCase() === 'pm') h += 12;
  if (!m[3] && Number(m[1]) === 12) h = 12;
  const t = new Date(); t.setHours(h, Number(m[2] || 0), 0, 0);
  if (t.getTime() <= Date.now()) t.setDate(t.getDate() + 1);
  return t.getTime() + 60_000;
}

// Cheap pre-check (no tokens): does the Shopify CLI still have a session for this store?
function cliNeedsLogin(store) {
  if (!store || store === '?') return null;
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(store)) return null; // store handle only (it goes into a shell command)
  const r = spawnSync(`shopify theme list --store ${store} --json --no-color`, {
    cwd: ROOT, shell: true, encoding: 'utf8', timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  if (r.status === 0) return null;
  if (/don't have access to this dev store/i.test(out)) return null; // agent fixes this itself via Dev Dashboard
  if (r.error?.code === 'ETIMEDOUT' || /log ?in|logged out|authenticat|session|token|press any key/i.test(out)) {
    return `Shopify CLI cần đăng nhập lại (store ${store})`;
  }
  return null; // other errors: let the agent run and report them
}

// ---------- browser ----------
async function openContext(headless) {
  return chromium.launchPersistentContext(PROFILE, {
    headless, viewport: { width: 1400, height: 900 },
    args: ['--disable-gpu', '--disable-dev-shm-usage'],
  });
}

// Headless tabs sometimes crash ("Page crashed" / "Target closed"): get a fresh tab, or a fresh browser.
let ctx = null;
let page = null;
async function ensurePage(fresh = false) {
  if (fresh && page) await page.close().catch(() => {});
  if (fresh || !page || page.isClosed()) {
    try {
      page = await ctx.newPage();
    } catch {
      await ctx?.close().catch(() => {});
      ctx = await openContext(true);
      page = ctx.pages()[0] || await ctx.newPage();
      log('browser restarted');
    }
    // Skip images/media/fonts — the watcher only reads text.
    await page.route('**/*', (r) => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
  }
  return page;
}

async function loginFlow() {
  const ctx = await openContext(false);
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(`${PMS}/mytask/index`);
  console.log('Log in to PMS with the BOT account in the opened window, then close the window.');
  await new Promise((r) => ctx.on('close', r));
}

const isLoginPage = (page) => page.evaluate(() => !!document.querySelector('input[type=password]') || /login/i.test(location.pathname));

async function listTasks(page) {
  // "Assigned To Me" is paginated (/mytask/index/page/<n>): read every page, not only the first one.
  const keys = new Set();
  for (let n = 1; n <= 20; n++) {
    await page.goto(`${PMS}/mytask/index${n > 1 ? `/page/${n}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    if (await isLoginPage(page)) throw new Error('LOGIN');
    const { found, hasNext } = await page.evaluate((n) => {
      // Task keys from the task links only (titles can contain id-like text such as "OsF0l3f6av7tf9B8-0").
      const box = document.querySelector('.wrap-list-task') || document;
      // Every assigned task, whatever its key looks like (CSShopifyThemes-3331, P62-31…): the path part after "viewtaskdetail/".
      const found = [...box.querySelectorAll('a[href*="viewtaskdetail"]')]
        .map((a) => { const p = decodeURIComponent(a.getAttribute('href') || '').split(/[/?&#]/); return p[p.indexOf('viewtaskdetail') + 1]; })
        .filter((k) => k && /^[\w.-]+$/.test(k));
      const hasNext = [...document.querySelectorAll('.pagination a')]
        .some((a) => new RegExp(`/mytask/index/page/${n + 1}$`).test(a.getAttribute('href') || ''));
      return { found, hasNext };
    }, n);
    const before = keys.size;
    found.forEach((k) => keys.add(k));
    if (!hasNext || keys.size === before) break;
  }
  const all = [...keys];
  return ONLY ? all.filter((k) => k === ONLY) : all;
}

// The task page renders comments with Vue from JSON embedded in the HTML (`comments: [...]`, `replies: [...]`,
// `total_comment: N`). Fetch the raw HTML with the browser's session and parse that JSON — no rendering, no
// CKEditor, so no headless tab crashes and far less CPU.
function jsonArrayAfter(html, name) {
  const at = html.search(new RegExp(`\\b${name}\\s*:\\s*\\[`));
  if (at < 0) return null;
  const s = html.indexOf('[', at);
  let depth = 0, inStr = false, esc = false, i = s;
  for (; i < html.length; i++) {
    const c = html[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '[') depth++; else if (c === ']' && --depth === 0) break;
  }
  return JSON.parse(html.slice(s, i + 1));
}
const ts = (s) => { const m = (s || '').match(/(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})/); return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime() : 0; };
const text = (h) => (h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// HTML → readable text with line breaks and links kept (for the thread file the agent reads).
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', mdash: '—', ndash: '–', rarr: '→', euro: '€', hellip: '…' };
const plain = (h) => (h || '').replace(/\r/g, '')
  .replace(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gis, (m, href, t) => (t.includes(href) ? t : `${t} (${href})`))
  .replace(/<img\b[^>]*src="([^"]*)"[^>]*>/gi, ' [image $1] ')
  .replace(/<br\s*\/?>|<\/(p|div|li|pre|h\d)>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')
  .replace(/&(#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCharCode(+e.slice(1)) : ENT[e.toLowerCase()] ?? m))
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const hhmm = (t) => (t ? new Date(t).toLocaleString('en-GB', { hour12: false }).slice(0, 17) : '?');

function statusOf(html) {
  const s = html.search(/id\s*=\s*"update_status_task"/);
  if (s < 0) return null;
  const sel = html.slice(s, html.indexOf('</select>', s));
  const opt = [...sel.matchAll(/<option([^>]*)>/g)].find((m) => /\bselected\b/.test(m[1]));
  return opt ? (opt[1].match(/value\s*=\s*"(\d+)"/) || [])[1] || null : null;
}

// Latest [Request] of a task + whether the agent already gave a final reply + review/deploy state.
async function readTask(page, key, agent) {
  const res = await page.request.get(`${PMS}/default/viewtaskdetail/${key}`, { timeout: 60_000 });
  const html = await res.text();
  if (/login/i.test(new URL(res.url()).pathname) || /type=["']password["']/.test(html)) throw new Error('LOGIN');
  const comments = jsonArrayAfter(html, 'comments');
  if (!comments) throw new Error(`no comments JSON on ${key} (PMS page changed?)`);
  const replies = jsonArrayAfter(html, 'replies') || [];
  const total = Number((html.match(/total_comment\s*:\s*(\d+)/) || [])[1]) || comments.length;

  const idx = comments.findIndex((c) => /^\s*\[request\]/i.test(text(c.comment))); // newest first
  if (idx < 0) return null;
  const req = comments[idx];
  const num = String(total - idx);
  const updated = ts(req.updated_at) || ts(req.date_create);
  const thread = replies.filter((r) => String(r.comment_id) === String(req.id))
    .map((r) => ({ who: r.user || '', text: text(r.content), html: r.content || '', at: ts(r.date_create) }))
    .sort((a, b) => a.at - b.at);
  const isAgent = (r) => AGENTS.some((a) => r.who.includes(a)); // `agent` kept in the signature for callers
  const last = thread[thread.length - 1];
  // Any reply posted by the agent account counts (header is "[<model>]: N min"); test replies don't.
  const lastIsAgentFinal = !!last && isAgent(last) && !/\(test/i.test(last.text);
  // Done = the agent's real reply is the last word AND the request was not edited after it.
  // Someone answering the agent's question, or editing the request, makes it pending again.
  const done = lastIsAgentFinal && !(updated && last.at && updated > last.at);
  const lastActivity = Math.max(updated, ...thread.map((r) => r.at), 0);

  // Review: the agent's latest comment carrying "Mã review: <12 hex>", and the humans who replied after it.
  let reviewIdx = -1;
  thread.forEach((r, i) => { if (isAgent(r) && /Mã review:\s*[0-9a-f]{12}/i.test(r.text)) reviewIdx = i; });
  const reviewCode = reviewIdx >= 0 ? thread[reviewIdx].text.match(/Mã review:\s*([0-9a-f]{12})/i)[1].toLowerCase() : null;
  const humansAfter = reviewIdx >= 0 ? thread.slice(reviewIdx + 1).filter((r) => !isAgent(r)) : [];
  const approver = humansAfter.length ? humansAfter[humansAfter.length - 1].who : null;

  // The whole thread as the agent must read it: the PMS page collapses replies, so its DOM is not reliable (3340).
  let lastAgent = -1;
  thread.forEach((r, i) => { if (isAgent(r)) lastAgent = i; });
  const fmt = (r) => `### ${r.who} — ${hhmm(r.at)}${isAgent(r) ? ' (agent)' : ''}\n${plain(r.html)}\n`;
  const after = thread.slice(lastAgent + 1);
  const news = lastAgent < 0 ? ''
    : after.length ? `## NEW since the agent's last reply (${after.length}) — this is what to do now\n\n${after.map(fmt).join('\n')}`
      : updated > thread[lastAgent].at ? "## NEW: the request was edited after the agent's last reply"
        : "## Nothing new after the agent's last reply";
  const context = [
    `# ${key} — [Request] #${num} (comment id ${req.id})`,
    `Written by the watcher from the PMS JSON at ${hhmm(Date.now())}: the COMPLETE thread (the page collapses replies).`,
    '',
    `## Request — ${req.comment_user?.name || req.comment_user || '?'} — ${hhmm(ts(req.date_create))}${req.updated_at ? ` (edited ${req.updated_at})` : ''}`,
    plain(req.comment),
    '',
    `## Replies (${thread.length}, oldest first)`,
    '',
    ...(thread.length ? thread.map(fmt) : ['(none)']),
    news,
  ].join('\n');

  // Theme: last /themes/<id> mentioned in the request or its replies (an answer to "which theme?" counts).
  const themes = [req.comment, ...thread.map((r) => r.html)].join(' ').match(/themes\/(\d+)/g) || [];
  const theme = themes.length ? themes[themes.length - 1].split('/')[1] : null;
  const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  const store = (title.match(/([a-z0-9-]+)\.myshopify\.com/) || [])[1]
    || (html.match(/admin\.shopify\.com\/store\/([a-z0-9-]+)/) || [])[1] || null;
  const priority = Number((html.match(/Priority BS:\s*<\/span>\s*(\d+)/) || [])[1]) || 0; // 0..10, higher first
  // Images / attachments in the request and its replies (PMS downloads need the session → the watcher fetches them).
  const files = [...new Set([req.comment, ...thread.map((r) => r.html)].join(' ')
    .match(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)?.map((a) => a.replace(/^[^"']+["']|["']$/g, '').replace(/&amp;/g, '&'))
    .filter((u) => /\/download\/|storage\.crisp\.chat/i.test(u))
    .map((u) => new URL(u, PMS).href) || [])];
  return {
    commentId: req.id, num, done, theme, store, lastActivity, priority, createdAt: ts(req.date_create),
    status: statusOf(html), reviewCode, approver, context, files,
  };
}

// ---------- request files → jobs/<JOB>/input/ ----------
// PMS attachment URLs only work with the PMS session, which the watcher has: download them before the run (0 tokens)
// and list them in pms-thread.md, so the agent can look at them or upload them to the store.
const MAX_FILES = 20, MAX_BYTES = 50 * 1024 * 1024;
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg',
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'application/pdf': '.pdf', 'text/csv': '.csv', 'application/zip': '.zip' };
async function saveInputs(job) {
  if (!job.files?.length) return;
  const dir = join(ROOT, 'jobs', `${job.task}-${job.num}`, 'input');
  mkdirSync(dir, { recursive: true });
  const saved = [];
  for (const [i, url] of job.files.slice(0, MAX_FILES).entries()) {
    try {
      const res = await (await ensurePage()).request.get(url, { timeout: 120_000 });
      if (!res.ok()) { saved.push(`- (failed ${res.status()}) ${url}`); continue; }
      const body = await res.body();
      if (body.length > MAX_BYTES) { saved.push(`- (skipped, ${Math.round(body.length / 1048576)} MB) ${url}`); continue; }
      const type = (res.headers()['content-type'] || '').split(';')[0].trim();
      const cd = res.headers()['content-disposition'] || '';
      let name = decodeURIComponent((cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i) || [])[1] || '')
        || decodeURIComponent(new URL(url).pathname.split('/').pop() || '') || 'file';
      name = name.replace(/[^\w.\- ]+/g, '_').slice(-80);
      if (!/\.[a-z0-9]{2,5}$/i.test(name)) name += EXT[type] || '';
      const file = join(dir, `${String(i + 1).padStart(2, '0')}-${name}`);
      writeFileSync(file, body);
      saved.push(`- jobs/${job.task}-${job.num}/input/${file.split(/[\\/]/).pop()} (${type || '?'}, ${Math.round(body.length / 1024)} KB)`);
    } catch (e) { saved.push(`- (failed: ${e.message.split('\n')[0]}) ${url}`); }
  }
  if (job.files.length > MAX_FILES) saved.push(`- … ${job.files.length - MAX_FILES} more not downloaded`);
  job.context = `${job.context || ''}\n\n## Files from the request (downloaded by the watcher, use these local copies)\n${saved.join('\n')}`;
  log(`INPUT ${job.key}: ${saved.length} file(s)`);
}

// ---------- dispatch ----------
const watchState = () => readJson(join(STATE, 'watch.json'), { attempts: {}, gaveUp: {} });
const saveWatch = (s) => writeFileSync(join(STATE, 'watch.json'), JSON.stringify(s, null, 2));
const running = new Map(); // jobKey -> { child, lock }

const lockOf = (t) => `${t.store || '?'}:${t.theme || '*'}`;
const conflicts = (a, b) => {
  const [sa, ta] = a.split(':'); const [sb, tb] = b.split(':');
  return sa === sb && (ta === tb || ta === '*' || tb === '*' || sa === '?');
};

// `claude` on PATH, else the binary bundled with the VS Code extension (newest version).
function resolveClaude() {
  if (cfg.claudeCmd !== 'claude') return cfg.claudeCmd;
  const ext = join(homedir(), '.vscode', 'extensions');
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
  const found = existsSync(ext) && readdirSync(ext).filter((d) => d.startsWith('anthropic.claude-code-')).sort()
    .map((d) => join(ext, d, 'resources', 'native-binary', exe)).filter(existsSync).pop();
  return found || 'claude';
}
const CLAUDE = resolveClaude();

// Short preview in the watcher console: what the agent says, errors, end. Full log: jobs/<TASK>-<n>/claude.log.
function preview(key, lines) {
  const tag = key.replace(/^[A-Za-z]+-/, ''); // CSShopifyThemes-3340#1 → 3340#1
  for (const l of lines.split('\n')) {
    const m = l.match(/^(\S+) (SAY|ERROR|DONE)\s+(.*)/);
    if (!m) continue;
    const color = m[2] === 'ERROR' ? 31 : m[2] === 'DONE' ? 32 : 36;
    const text = `${m[1].slice(0, 5)} [${tag}] ${m[2] === 'SAY' ? '' : m[2] + ' '}${m[3]}`.slice(0, 140);
    process.stdout.write(`\r\x1b[K\x1b[${color}m${text}\x1b[0m\n`);
  }
}
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`; };

// One stream-json event → readable log lines (what the agent did, step by step).
const clip = (s, n = 300) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + ' …' : s; };
function readable(ev) {
  const t = new Date().toLocaleTimeString('en-GB');
  if (ev.type === 'system' && ev.subtype === 'init') return `${t} INIT    model=${ev.model} cwd=${ev.cwd}\n`;
  if (ev.type === 'assistant') {
    return (ev.message?.content || []).map((c) => {
      if (c.type === 'text') return `${t} SAY     ${clip(c.text, 600)}\n`;
      if (c.type === 'tool_use') {
        const i = c.input || {};
        const what = i.command || i.url || i.file_path || i.pattern || i.action || i.text || JSON.stringify(i);
        return `${t} TOOL    ${c.name.replace('mcp__claude-in-chrome__', 'chrome.')}: ${clip(what)}\n`;
      }
      return '';
    }).join('');
  }
  if (ev.type === 'user') {
    return (ev.message?.content || []).filter((c) => c.type === 'tool_result').map((c) => {
      const body = Array.isArray(c.content) ? c.content.map((x) => x.text || `[${x.type}]`).join(' ') : c.content;
      return `${t} ${c.is_error ? 'ERROR ' : 'RESULT'}  ${clip(body, 400)}\n`;
    }).join('');
  }
  if (ev.type === 'result') {
    const u = ev.usage || {};
    return `${t} DONE    ${ev.subtype} in ${Math.round((ev.duration_ms || 0) / 1000)}s, turns=${ev.num_turns}, `
      + `tokens in=${u.input_tokens ?? '?'} out=${u.output_tokens ?? '?'} cache_read=${u.cache_read_input_tokens ?? '?'}\n`
      + `${t} FINAL   ${clip(ev.result, 2000)}\n`;
  }
  return '';
}

function dispatch(job) {
  const url = `${PMS}/default/viewtaskdetail/${job.task}`;
  if (job.kind === 'deploy') {
    // The approval the deploy script checks: exactly the reviewed code, approved by a human on PMS.
    mkdirSync(APPROVALS, { recursive: true });
    writeFileSync(join(APPROVALS, `${job.task}_${job.num}.json`), JSON.stringify({
      task: job.task, num: job.num, code: job.reviewCode, approvedBy: job.approver, at: new Date().toISOString(),
    }, null, 2));
    log(`APPROVAL ${job.key} code=${job.reviewCode} by "${job.approver}"`);
  }
  const jobDir = join(ROOT, 'jobs', `${job.task}-${job.num}`);
  mkdirSync(jobDir, { recursive: true });
  // Full request + replies, fresh for this run (the PMS page collapses replies).
  if (job.context) writeFileSync(join(jobDir, 'pms-thread.md'), job.context + '\n');
  const cmd = job.kind === 'deploy' ? 'deploy' : isDevTask(job.task) ? 'xu-ly-dev' : 'xu-ly';
  const prompt = `/${cmd} ${url} #${job.num}`
    + (job.context ? ` — full thread: jobs/${job.task}-${job.num}/pms-thread.md` : '');
  const out = join(jobDir, 'claude.log');
  appendFileSync(out, `\n===== ${new Date().toISOString()} ${prompt}\n`);
  // .exe can be spawned directly (args passed verbatim); .cmd/.bat need a shell (args must be quoted).
  const shell = /\.(cmd|bat)$/i.test(CLAUDE) || CLAUDE === 'claude' && process.platform === 'win32';
  const arg = (s) => (shell ? `"${s.replace(/^"|"$/g, '').replace(/"/g, '')}"` : s.replace(/^"|"$/g, ''));
  // Chrome saves screenshots (zoom/screenshot with save_to_disk) under the OS temp dir; headless runs may only
  // touch the project dir unless the folder is added — without this, `cp` of the result image is denied.
  // Use the long path: Claude Code rejects 8.3 short names like C:\Users\ADMINT~1\… as "suspicious Windows path".
  let temp = tmpdir();
  try { temp = realpathSync.native(temp); } catch { /* keep as is */ }
  const extraDirs = ['--add-dir', temp];
  const child = spawn(CLAUDE, ['-p', arg(prompt), ...cfg.claudeArgs.map(arg), ...extraDirs.map(arg)], {
    cwd: ROOT, shell, env: process.env, stdio: ['ignore', 'pipe', 'pipe'], // no stdin → no 3 s wait
  });
  const trace = join(jobDir, 'trace.jsonl');
  appendFileSync(trace, JSON.stringify({ type: 'watcher', at: new Date().toISOString(), prompt }) + '\n');
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      appendFileSync(trace, line + '\n');
      const r = running.get(job.key);
      if (r) r.lastAt = Date.now();
      try {
        const ev = JSON.parse(line);
        if (ev.type === 'result' && (ev.api_error === 'usage_limit_reached' || LIMIT_RE.test(ev.result || ''))) {
          job.limitHit = ev.result || 'usage limit';
        }
        const text = readable(ev);
        appendFileSync(out, text);
        preview(job.key, text);
      } catch { appendFileSync(out, line + '\n'); }
    }
  });
  child.stderr.on('data', (d) => appendFileSync(out, d));
  running.set(job.key, { child, lock: job.lock, startAt: Date.now(), lastAt: Date.now() });
  log(`START ${job.kind} ${job.key} lock=${job.lock} pid=${child.pid}`);
  child.on('exit', (code) => {
    running.delete(job.key);
    const processed = readJson(join(STATE, 'processed.json'), {});
    const ws = watchState();
    if (processed[job.key]) {
      log(`END ${job.key} code=${code} status=${processed[job.key].status}`);
    } else if (job.limitHit) {
      // Account limit, not a task failure: pause everything until the reset, then run this task again.
      limitUntil = Math.max(limitUntil, limitResetAt(job.limitHit));
      log(`END ${job.key} code=${code} USAGE LIMIT (${clip(job.limitHit, 80)}) — not counted, paused until ${new Date(limitUntil).toLocaleTimeString()}`);
      lastPauseNotice = 0;
      noticePause(pausedReason());
    } else if (existsSync(BLOCKED)) {
      // The agent stopped on a login / 2FA wall: not a failure of this task — it runs again after the pause.
      log(`END ${job.key} code=${code} PAUSED (state/blocked.json) — not counted as a failed attempt`);
      noticePause(pausedReason());
    } else {
      ws.attempts[job.key] = (ws.attempts[job.key] || 0) + 1;
      log(`END ${job.key} code=${code} without result (attempt ${ws.attempts[job.key]})`);
      if (ws.attempts[job.key] >= cfg.maxAttempts) {
        ws.gaveUp[job.key] = new Date().toISOString();
        alert(`${job.key} failed ${ws.attempts[job.key]} times — see ${out}`);
      }
      saveWatch(ws);
    }
  });
}

// ---------- main loop ----------
async function scan(page) {
  const processed = readJson(join(STATE, 'processed.json'), {});
  const ws = watchState();
  const queue = [];
  const tasks = await listTasks(page);
  const time = new Date().toLocaleTimeString();
  // Heartbeat (console only): which task runs, for how long, and how long since its last step (stuck?).
  const busy = [...running].map(([k, r]) => `${k.replace(/^[A-Za-z]+-/, '')} ${ago(r.startAt)} (last step ${ago(r.lastAt)} ago)`);
  process.stdout.write(`\r\x1b[K${time} scan: ${tasks.length} assigned, ${busy.length ? 'running ' + busy.join(', ') : 'idle'}`);
  for (const task of tasks) {
    // One unreadable task must not stop the whole scan (only an expired login does).
    let t;
    try { t = await readTask(page, task, AGENT); } catch (e) {
      if (e.message === 'LOGIN') throw e;
      alertOnce(`read:${task}`, `cannot read ${task}: ${e.message.split('\n')[0]} — skipped`);
      continue;
    }
    if (!t) continue;
    const key = `${task}#${t.num}`;
    if (ws.gaveUp[key] || running.has(key)) continue;
    // Just handled (PMS may lag a moment behind the agent's reply) → skip for a short while. After that, PMS is the
    // truth: if the agent's reply was deleted and the task assigned back, it is processed again.
    // PMS times have minute precision, so an activity counts until the end of its minute.
    const handledAt = Date.parse(processed[key]?.at || '') || 0;
    if (handledAt && handledAt > t.lastActivity + 59_999 && Date.now() - handledAt < 10 * 60_000) continue;
    const base = { task, key, num: t.num, lock: lockOf(t), priority: t.priority, createdAt: t.createdAt, status: t.status, context: t.context, files: t.files };

    if (t.status === STATUS.REVIEW_CODE) continue; // waiting for the reviewer
    if (t.status === STATUS.DEPLOY) {
      if (!t.reviewCode) { alertOnce(key, `${key} is "Deploy" but has no agent review comment (Mã review) — not deploying`); continue; }
      if (!t.approver) { alertOnce(key, `${key} is "Deploy" but no human replied after the review — not deploying`); continue; }
      queue.push({ ...base, kind: 'deploy', reviewCode: t.reviewCode, approver: t.approver });
      continue;
    }
    if (t.done) continue;
    // Dev task in the pilot (dev.postToPms false): the agent only drafts the reply, so PMS never shows it as done —
    // a finished handoff (or drafted question/plan) for this request means "done, waiting for the dev to post",
    // until something new happens on PMS after it (an answer, a reopen) — then the request runs again.
    const handoff = join(ROOT, 'jobs', `${task}-${t.num}`, 'handoff.md');
    if (isDevTask(task) && !config.dev?.postToPms && existsSync(handoff) && statSync(handoff).mtimeMs > t.lastActivity + 59_999) continue;
    queue.push({ ...base, kind: 'task' }); // new request, or Reopen with the reviewer's comments
  }
  // Doing → Reopen → Deploy → Todo → other statuses; inside a status: Priority BS 10 → 0, then oldest request first.
  return queue.sort((a, b) => rankOf(a.status) - rankOf(b.status) || b.priority - a.priority || a.createdAt - b.createdAt);
}

async function main() {
  if (args.has('--login')) return loginFlow();
  ctx = await openContext(true);
  await ensurePage();
  log(`watcher started: every ${cfg.intervalSec}s, concurrency ${cfg.concurrency}, agent "${AGENT}", claude=${CLAUDE}`);
  let loginAlerted = false;
  for (;;) {
    const paused = pausedReason();
    if (paused) {
      process.stdout.write(`\r\x1b[K${new Date().toLocaleTimeString()} PAUSED (state/blocked.json): ${paused.slice(0, 90)}…`);
      noticePause(paused);
      await new Promise((r) => setTimeout(r, cfg.intervalSec * 1000));
      continue;
    }
    if (lastPauseNotice) { log('resumed'); lastPauseNotice = 0; }
    try {
      let queue;
      try {
        queue = await scan(await ensurePage());
      } catch (e) {
        if (!/crash|closed|Target/i.test(e.message)) throw e;
        log('tab crashed — retrying with a fresh tab');
        queue = await scan(await ensurePage(true));
      }
      loginAlerted = false;
      if (args.has('--once')) { console.log(JSON.stringify(queue, null, 2)); break; }
      if (queue.length) log(`queue: ${queue.map((j) => `${j.key}(${STATUS_NAME[j.status] || 'status ' + j.status}, P${j.priority})`).join(', ')}`);
      if (existsSync(join(STATE, 'STOP'))) { if (queue.length) log('state/STOP present — not dispatching'); }
      else {
        for (const job of queue) {
          if (running.size >= cfg.concurrency) break;
          if ([...running.values()].some((r) => conflicts(r.lock, job.lock))) continue; // same store/theme busy
          const cli = cliNeedsLogin(job.lock.split(':')[0]);
          if (cli) { // pause before spending tokens on a run that would hit the login wall
            writeFileSync(BLOCKED, JSON.stringify({ reason: cli, task: job.key, at: new Date().toISOString() }, null, 2));
            noticePause(cli);
            break;
          }
          await saveInputs(job);
          dispatch(job);
        }
      }
    } catch (e) {
      if (e.message === 'LOGIN') {
        if (!loginAlerted) alert('PMS session expired — run: node scripts/pms-watch.mjs --login');
        loginAlerted = true;
      } else {
        log('scan error: ' + e.message.split('\n')[0]);
        await ensurePage(true).catch(() => {}); // start the next scan on a clean tab
      }
      if (args.has('--once')) break;
    }
    await new Promise((r) => setTimeout(r, cfg.intervalSec * 1000));
  }
  await ctx?.close();
}

main().catch((e) => { log('fatal: ' + e.stack); process.exit(1); });
