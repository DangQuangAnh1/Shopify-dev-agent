#!/usr/bin/env node
// Đo tốc độ storefront bằng Lighthouse (cùng cách chấm điểm với PageSpeed Insights: mobile = Moto G Power,
// Slow 4G + CPU x4 giả lập; desktop = cấu hình desktop của Lighthouse). Chạy N lần, lấy trung vị.
//
//   node .claude/skills/speed-optimize/tools/perf.mjs --url <storefront> [--theme <id>] --out <dir> [options]
//   node .claude/skills/speed-optimize/tools/perf.mjs --compare <dirA> <dirB>     (bảng so sánh 2 lần đo)
//   node .claude/skills/speed-optimize/tools/perf.mjs --field --url <storefront>  (field data CrUX qua PSI API)
//   node .claude/skills/speed-optimize/tools/perf.mjs --attribute <dir>          (main thread theo từng app/theme từ các JSON đã đo)
//   node .claude/skills/speed-optimize/tools/perf.mjs --render <dirA> <dirB>     (ảnh báo cáo PageSpeed A | B cạnh nhau,
//                        từ các JSON đã đo — dùng cho reply vì agent không mở được pagespeed.web.dev)
//
// Options:
//   --theme <id>         đo theme này qua ?preview_theme_id=<id>&pb=0 (luôn dùng cho cả live lẫn draft để so công bằng)
//   --pages <list>       home,collection,product (mặc định) — collection/product tự tìm link đầu tiên trên home
//   --path <name>=<path> trang cụ thể, vd --path product=products/abc (lặp lại được, ghi đè trang tự tìm;
//                        không cần "/" đầu — Git Bash đổi "=/…" thành đường dẫn Windows, tool tự sửa lại)
//   --device <d>         mobile | desktop | both (mặc định both)
//   --runs <n>           số lần đo mỗi trang/thiết bị (mặc định 3)
//   --out <dir>          ghi summary.json + <page>-<device>.html/.json (bản đo trung vị) vào đây
//   --block <pattern>    chặn URL khớp mẫu (vd '*klaviyo*') — đo thử "nếu bỏ app X", chỉ trong trình duyệt đo (lặp lại được)
//   --psi                đo bằng PageSpeed Insights API (server Google = số trên pagespeed.web.dev) thay cho Lighthouse
//                        local; không có file .html, không dùng được với --block
//
// --psi / --field cần PSI_API_KEY trong file .env ở gốc dự án, giống FIGMA_ACCESS_TOKEN (không có → ok:false, lấy
// field data từ ảnh/link PSI trong request).
// In ra bảng tóm tắt + 1 dòng JSON cuối (đường dẫn summary).
import 'dotenv/config'; // PSI_API_KEY from the project .env (like FIGMA_ACCESS_TOKEN) — never printed
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import * as chromeLauncher from 'chrome-launcher';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function parseArgs(argv) {
  const o = { path: [], compare: [], block: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (k === 'field' || k === 'psi') { o[k] = true; continue; }
    if (k === 'compare' || k === 'render') { o[k] = [argv[++i], argv[++i]]; continue; }
    const v = argv[++i];
    if (v === undefined) throw new Error(`thiếu giá trị cho --${k}`);
    if (k === 'path' || k === 'block') o[k].push(v); else o[k] = v;
  }
  return o;
}

const opt = parseArgs(process.argv.slice(2));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const kb = (b) => Math.round((b || 0) / 1024);
const ms = (x) => Math.round(x || 0);
const short = (u = '') => String(u).replace(/^https?:\/\//, '').replace(/\?.*$/, '').slice(0, 110);

function withTheme(url, theme) {
  if (!theme) return url;
  const u = new URL(url);
  u.searchParams.set('preview_theme_id', theme);
  u.searchParams.set('pb', '0');
  return u.toString();
}

// collection = first collection link on home; product = first product of that collection from its products.json
// (links in the page HTML start with the menu, often a service product), else the first product link on home.
async function discoverPages(base, theme) {
  const pages = { home: '/' };
  const get = async (path) => (await fetch(withTheme(new URL(path, base).toString(), theme), { redirect: 'follow' })).text();
  try {
    const home = await get('/');
    pages.collection = home.match(/href="(\/collections\/(?!all["/?#])[^"/?#]+)"/)?.[1];
    let handle;
    if (pages.collection) {
      try { handle = JSON.parse(await get(`${pages.collection}/products.json?limit=1`)).products?.[0]?.handle; } catch {}
    }
    pages.product = handle ? `/products/${handle}` : home.match(/href="(?:\/collections\/[^"/?#]+)?(\/products\/[^"/?#]+)"/)?.[1];
  } catch (e) {
    console.error(`không đọc được home để tìm trang: ${e.message}`);
  }
  return pages;
}

// Pull the facts a dev needs to decide WHAT to fix from one Lighthouse result.
function digest(lhr) {
  const a = lhr.audits;
  const items = (id) => a[id]?.details?.items || [];
  const sub = (id, type) => (items(id).find((x) => x.type === type) || {});
  const metric = a.metrics?.details?.items?.[0] || {};
  const lcpNode = sub('lcp-breakdown-insight', 'node');
  const diag = a.diagnostics?.details?.items?.[0] || {};
  return {
    score: Math.round((lhr.categories.performance.score || 0) * 100),
    fcp: ms(metric.firstContentfulPaint), lcp: ms(metric.largestContentfulPaint), tbt: ms(metric.totalBlockingTime),
    cls: +(metric.cumulativeLayoutShift || 0).toFixed(3), si: ms(metric.speedIndex), ttfb: ms(metric.timeToFirstByte),
    lcpElement: lcpNode.selector ? { selector: lcpNode.selector, snippet: (lcpNode.snippet || '').slice(0, 300) } : null,
    lcpBreakdown: Object.fromEntries((sub('lcp-breakdown-insight', 'table').items || []).map((x) => [x.subpart, ms(x.duration)])),
    lcpChecks: Object.fromEntries(Object.entries(sub('lcp-discovery-insight', 'checklist').items || {}).map(([k, v]) => [k, v.value])),
    renderBlocking: items('render-blocking-insight').map((x) => ({ url: short(x.url), kb: kb(x.totalBytes), ms: ms(x.wastedMs) })),
    thirdParties: items('third-parties-insight').slice(0, 10).map((x) => ({ entity: x.entity, mainThreadMs: ms(x.mainThreadTime), kb: kb(x.transferSize) })),
    bootup: items('bootup-time').slice(0, 10).map((x) => ({ url: short(x.url), totalMs: ms(x.total), scriptingMs: ms(x.scripting) })),
    mainThread: items('mainthread-work-breakdown').map((x) => ({ group: x.groupLabel, ms: ms(x.duration) })),
    clsCulprits: (items('cls-culprits-insight')[0]?.items || []).filter((x) => x.node?.type === 'node').map((x) => ({
      selector: x.node.selector, label: x.node.nodeLabel, score: +x.score.toFixed(3),
      causes: (x.subItems?.items || []).map((s) => `${s.cause}: ${short(s.extra?.value)}`),
    })),
    unsizedImages: items('unsized-images').map((x) => x.node?.selector),
    imageDelivery: items('image-delivery-insight').slice(0, 6).map((x) => ({ url: short(x.url), wastedKb: kb(x.wastedBytes) })),
    unusedJs: items('unused-javascript').slice(0, 10).map((x) => ({ url: short(x.url), totalKb: kb(x.totalBytes), wastedKb: kb(x.wastedBytes) })),
    forcedReflow: (items('forced-reflow-insight')[0]?.items || []).map((x) => ({ url: short(x.source?.url), ms: ms(x.reflowTime) })),
    dom: Object.fromEntries(items('dom-size-insight').map((x) => [x.statistic, x.value?.value ?? x.value])),
    htmlKb: kb(diag.mainDocumentTransferSize), totalKb: kb(diag.totalByteWeight), requests: diag.numRequests, scripts: diag.numScripts,
    benchmarkIndex: lhr.environment?.benchmarkIndex,
  };
}

async function measure() {
  if (!opt.url || !opt.out) throw new Error('cần --url và --out');
  const base = new URL(opt.url).origin + '/';
  const devices = opt.device === 'mobile' ? ['mobile'] : opt.device === 'desktop' ? ['desktop'] : ['mobile', 'desktop'];
  const runs = Number(opt.runs || 3);
  const found = await discoverPages(base, opt.theme);
  // Git Bash rewrites "name=/collections/x" into "name=C:/Program Files/Git/collections/x": undo it.
  for (const p of opt.path) {
    const [k, v] = p.split('=');
    found[k] = '/' + v.replace(/\\/g, '/').replace(/^[A-Za-z]:\/.*?\/(?=(collections|products|pages|blogs|search|cart)\b)/, '').replace(/^\/+/, '');
  }
  const wanted = (opt.pages || 'home,collection,product').split(',');
  mkdirSync(opt.out, { recursive: true });

  // Re-measuring some pages / one device into the same --out keeps the other results of the same theme.
  let prev = {};
  try { const old = JSON.parse(readFileSync(join(opt.out, 'summary.json'), 'utf8')); if (old.theme === (opt.theme || null)) prev = old.pages; } catch {}
  const summary = { base, theme: opt.theme || null, at: new Date().toISOString(), runs, source: opt.psi ? 'psi' : 'local', pages: prev };
  if (opt.psi && opt.block.length) throw new Error('--block chỉ dùng với Lighthouse local (bỏ --psi)');
  const chrome = opt.psi ? null : await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-first-run'] });
  const runOnce = async (url, device) => {
    if (opt.psi) return { lhr: await psiLab(url, device), report: null };
    return lighthouse(url, { port: chrome.port, output: 'html', onlyCategories: ['performance'], logLevel: 'error', blockedUrlPatterns: opt.block },
      device === 'desktop' ? desktopConfig : undefined);
  };
  try {
    for (const page of wanted) {
      if (!found[page]) { console.error(`bỏ qua ${page}: không tìm thấy link (dùng --path ${page}=/...)`); continue; }
      const url = withTheme(new URL(found[page], base).toString(), opt.theme);
      summary.pages[page] = { ...summary.pages[page], path: found[page] };
      for (const device of devices) {
        const results = [];
        for (let r = 0; r < runs; r++) {
          let res;
          try { res = await runOnce(url, device); } catch (e) { console.error(`${page} ${device} r${r + 1}: ${e.message}`); continue; }
          if (res.lhr.runtimeError) { console.error(`${page} ${device} r${r + 1}: ${res.lhr.runtimeError.message}`); continue; }
          results.push({ d: digest(res.lhr), html: res.report, lhr: res.lhr });
          console.error(`${page} ${device} r${r + 1}: ${results.at(-1).d.score}`);
        }
        if (!results.length) continue;
        const mid = [...results].sort((x, y) => x.d.score - y.d.score)[Math.floor((results.length - 1) / 2)];
        const pick = (k) => median(results.map((x) => x.d[k]));
        summary.pages[page][device] = {
          ...mid.d,
          score: pick('score'), fcp: pick('fcp'), lcp: pick('lcp'), tbt: pick('tbt'), cls: pick('cls'), si: pick('si'), ttfb: pick('ttfb'),
          scores: results.map((x) => x.d.score),
        };
        if (mid.html) writeFileSync(join(opt.out, `${page}-${device}.html`), mid.html);
        writeFileSync(join(opt.out, `${page}-${device}.json`), JSON.stringify(mid.lhr));
      }
    }
  } finally {
    if (chrome) await chrome.kill();
  }
  writeFileSync(join(opt.out, 'summary.json'), JSON.stringify(summary, null, 1));
  printTable(summary);
  console.log(JSON.stringify({ ok: true, summary: join(opt.out, 'summary.json') }));
}

function row(page, device, s) {
  return `${page.padEnd(11)}${device.padEnd(8)}${String(s.score).padStart(4)}  LCP ${(s.lcp / 1000).toFixed(1)}s  TBT ${s.tbt}ms  CLS ${s.cls}  FCP ${(s.fcp / 1000).toFixed(1)}s  SI ${(s.si / 1000).toFixed(1)}s  [${s.scores.join(',')}]`;
}

function printTable(summary) {
  console.log(`${summary.base} theme=${summary.theme || 'live (no preview)'} runs=${summary.runs}`);
  for (const [page, v] of Object.entries(summary.pages)) for (const dev of ['mobile', 'desktop']) if (v[dev]) console.log(row(page, dev, v[dev]));
}

function compare() {
  const [a, b] = opt.compare.map((d) => JSON.parse(readFileSync(join(d, 'summary.json'), 'utf8')));
  console.log(`A = theme ${a.theme} · B = theme ${b.theme}`);
  console.log('page       device  score A→B   LCP A→B        TBT A→B          CLS A→B');
  for (const page of Object.keys(b.pages)) for (const dev of ['mobile', 'desktop']) {
    const x = a.pages[page]?.[dev], y = b.pages[page]?.[dev];
    if (!x || !y) continue;
    console.log(`${page.padEnd(11)}${dev.padEnd(8)}${`${x.score}→${y.score}`.padEnd(12)}${`${(x.lcp / 1000).toFixed(1)}→${(y.lcp / 1000).toFixed(1)}s`.padEnd(15)}${`${x.tbt}→${y.tbt}ms`.padEnd(17)}${x.cls}→${y.cls}`);
  }
}

// Who uses the main thread: bootup-time per script URL grouped by owner. App embeds are
// cdn.shopify.com/extensions/<id>/<app-handle>-<n>/… (Lighthouse calls them all "Shopify").
const OWNERS = [
  [/googletagmanager|google-analytics|googleadservices|doubleclick|google\.com\/|gstatic\.com\/recaptcha/, 'Google tags (GTM / GA4 / Ads)'],
  [/facebook|fbcdn/, 'Meta pixel'], [/tiktok/, 'TikTok pixel'], [/clarity\.ms|hotjar|snap\.licdn|pinimg|pinterest/, 'Other tracking'],
  [/\/wpm\/|web-pixels/, 'Shopify web pixels (tracking apps / channels)'],
  [/\/cdn\/shop\/t\/\d+\/assets\//, 'Theme JS'],
  [/shopifycloud|cdn\.shopify\.com\/(storefront|shopifycloud)|\/checkouts\/|shop\.app|shopify-perf-kit|portable-wallets/, 'Shopify platform'],
];
function owner(url, docHost) {
  if (!url || url === 'Unattributable') return 'Unattributable (browser / mixed)';
  const ext = url.match(/\/extensions\/[^/]+\/([a-z0-9-]+?)-\d+\//i);
  if (ext) return `App: ${ext[1]}`;
  for (const [re, name] of OWNERS) if (re.test(url)) return name;
  let host = '';
  try { host = new URL(url).host; } catch {}
  if (host === docHost) return 'Theme HTML + inline scripts (document)';
  return `App/3rd: ${host.replace(/^www\./, '')}`;
}
function attribution(lhr) {
  const docHost = (() => { try { return new URL(lhr.finalDisplayedUrl).host; } catch { return ''; } })();
  const out = {};
  for (const x of lhr.audits['bootup-time']?.details?.items || []) {
    const k = owner(x.url, docHost);
    out[k] = (out[k] || 0) + (x.total || 0);
  }
  return Object.entries(out).map(([k, v]) => [k, ms(v)]).sort((a, b) => b[1] - a[1]);
}
function attribute() {
  const dir = opt.attribute;
  const files = readdirSync(dir).filter((f) => /^(home|collection|product|[a-z-]+)-(mobile|desktop)\.json$/.test(f));
  const table = {};
  for (const f of files) {
    const lhr = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const [k, v] of attribution(lhr)) (table[k] ||= {})[f.replace('.json', '')] = v;
  }
  const cols = files.map((f) => f.replace('.json', ''));
  console.log(`main-thread ms per owner (bootup-time, ${dir})`);
  console.log('owner'.padEnd(48) + cols.map((c) => c.slice(0, 14).padStart(15)).join(''));
  Object.entries(table)
    .sort((a, b) => Object.values(b[1]).reduce((s, x) => s + x, 0) - Object.values(a[1]).reduce((s, x) => s + x, 0))
    .forEach(([k, row]) => console.log(k.slice(0, 47).padEnd(48) + cols.map((c) => String(row[c] ?? '').padStart(15)).join('')));
}

// Screenshot the score gauge + metrics of the Lighthouse report rebuilt from each saved JSON (a PSI run's JSON is
// what pagespeed.web.dev shows), then put A | B side by side, one image per device: <dirB>/compare-<device>.png.
async function render() {
  const [{ ReportGenerator }, { chromium }, { default: sharp }] = await Promise.all([
    import('lighthouse/report/generator/report-generator.js'), import('playwright'), import('sharp'),
  ]);
  const [dirA, dirB] = opt.render;
  const label = (d) => {
    const dir = d.replace(/\\/g, '/').split('/').filter(Boolean).pop();
    try { const s = JSON.parse(readFileSync(join(d, 'summary.json'), 'utf8')); return `${dir} · theme ${s.theme} · ${s.source || 'local'}`; } catch { return dir; }
  };
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 860, height: 1000 } });
  const shot = async (dir, name) => {
    const file = join(dir, `${name}.json`);
    let lhr;
    try { lhr = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
    await page.setContent(ReportGenerator.generateReportHtml(lhr), { waitUntil: 'load' });
    // the preview URL always redirects (preview_theme_id → cookie): Lighthouse warns about it; the label says which theme
    await page.addStyleTag({ content: '.lh-warnings, .lh-warnings--toplevel { display: none !important; }' });
    await page.waitForTimeout(800); // gauge animation
    const box = await page.evaluate(() => {
      const cat = document.querySelector('.lh-category');
      const end = cat.querySelector('.lh-metrics-container') || cat;
      const top = document.querySelector('.lh-topbar') || cat;
      const r1 = top.getBoundingClientRect(), r2 = end.getBoundingClientRect(), c = cat.getBoundingClientRect();
      return { x: c.x, y: r1.top + scrollY, width: c.width, height: r2.bottom - r1.top + 12 };
    });
    return page.screenshot({ clip: box, fullPage: true });
  };
  const names = [...new Set(readdirSync(dirB).filter((f) => /^[a-z-]+-(mobile|desktop)\.json$/.test(f)).map((f) => f.replace('.json', '')))];
  const out = [];
  for (const device of ['mobile', 'desktop']) {
    const rows = [];
    for (const name of names.filter((n) => n.endsWith(`-${device}`))) {
      const [a, b] = [await shot(dirA, name), await shot(dirB, name)];
      if (!a || !b) continue;
      const [ma, mb] = [await sharp(a).metadata(), await sharp(b).metadata()];
      const h = Math.max(ma.height, mb.height) + 36, w = ma.width + mb.width + 24;
      const svg = Buffer.from(`<svg width="${w}" height="36"><rect width="100%" height="100%" fill="#202124"/>
        <text x="12" y="24" font-family="Arial" font-size="18" fill="#fff">${name} · A = ${label(dirA)}</text>
        <text x="${ma.width + 36}" y="24" font-family="Arial" font-size="18" fill="#fff">${name} · B = ${label(dirB)}</text></svg>`);
      rows.push(await sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } })
        .composite([{ input: svg, top: 0, left: 0 }, { input: a, top: 36, left: 0 }, { input: b, top: 36, left: ma.width + 24 }])
        .png().toBuffer());
    }
    if (!rows.length) continue;
    const metas = await Promise.all(rows.map((r) => sharp(r).metadata()));
    const W = Math.max(...metas.map((m) => m.width)), H = metas.reduce((s, m) => s + m.height + 16, 0);
    let y = 0;
    const layers = rows.map((r, i) => { const l = { input: r, top: y, left: 0 }; y += metas[i].height + 16; return l; });
    const file = join(dirB, `compare-${device}.png`);
    await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } }).composite(layers).png().toFile(file);
    out.push(file);
  }
  await browser.close();
  console.log(JSON.stringify({ ok: true, images: out }));
}

// PageSpeed Insights API (Google's servers = the numbers on pagespeed.web.dev). The key never goes into output.
async function psi(url, strategy) {
  const key = process.env.PSI_API_KEY;
  if (!key) throw new Error('no PSI_API_KEY in the project .env');
  const q = new URLSearchParams({ url, strategy, category: 'performance', key });
  const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`);
  const j = await r.json();
  if (!r.ok) throw new Error(`PSI ${r.status}: ${(j.error?.message || '').slice(0, 200)}`);
  return j;
}

// PSI returns a cached result for the same URL for a while (3 runs = 3 identical scores): a random, ignored query
// parameter makes every run a fresh measurement.
async function psiLab(url, device) {
  const u = new URL(url);
  u.searchParams.set('psi_run', Math.random().toString(36).slice(2, 8));
  return (await psi(u.toString(), device)).lighthouseResult;
}

async function field() {
  if (!process.env.PSI_API_KEY) { console.log(JSON.stringify({ ok: false, reason: 'no PSI_API_KEY in the project .env — lấy field data từ link/ảnh PSI trong request' })); return; }
  // CrUX p75; PSI reports CLS ×100 (5 = 0.05).
  const pick = (le) => le?.metrics && {
    overall: le.overall_category,
    ...Object.fromEntries(Object.entries(le.metrics).map(([k, v]) => [
      k.replace(/_MS$|_SCORE$/, '').replace('EXPERIMENTAL_', ''),
      `${/LAYOUT_SHIFT/.test(k) ? v.percentile / 100 : v.percentile} ${v.category}`,
    ])),
  };
  const out = {};
  for (const strategy of ['mobile', 'desktop']) {
    try {
      const j = await psi(opt.url, strategy);
      out[strategy] = { url: pick(j.loadingExperience) || 'no data for this URL', origin: pick(j.originLoadingExperience) || 'no data' };
    } catch (e) { out[strategy] = { error: e.message }; }
  }
  console.log(JSON.stringify({ ok: true, field: out }, null, 1));
}

(opt.render ? render() : opt.compare.length ? Promise.resolve(compare()) : opt.attribute ? Promise.resolve(attribute()) : opt.field ? field() : measure()).catch((e) => {
  console.log(JSON.stringify({ ok: false, error: e.message }));
  process.exit(1);
});
