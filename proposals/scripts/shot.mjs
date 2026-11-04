#!/usr/bin/env node
// Chụp ảnh storefront/preview bằng Playwright, giả lập mobile Android hoặc desktop.
// Cũng dùng để làm task CSS KHÔNG CẦN ACCESS: đọc class thật trên storefront (--inspect), chèn CSS chỉ trong
// trình duyệt của agent (--css, giống Inspect — store không đổi gì) và chụp ảnh trước/sau làm bằng chứng.
//
//   node scripts/shot.mjs --url <url> --device mobile|desktop --out <file.png> [options]
//   node scripts/shot.mjs --url <url> --inspect "Add to cart"          (chỉ đọc, không cần --out)
//
// Options:
//   --click <selector>     click trước khi chụp (lặp lại được, theo thứ tự)
//   --block-media          chặn tải video/audio (giả lập Chrome Android chưa tải metadata)
//   --ua android|iphone    ghi đè user agent (mobile mặc định android)
//   --hide <selector>      ẩn phần tử (popup, cookie bar…) – lặp lại được
//   --scroll <selector>    cuộn tới phần tử trước khi chụp
//   --element <selector>   chỉ chụp phần tử này (mặc định: viewport)
//   --full                 chụp toàn trang
//   --measure <selector>   in kích thước (bounding box + computed style) của phần tử – lặp lại được
//   --inspect <text>       tìm phần tử hiển thị chứa đoạn chữ này: in tag, id, class, selector gợi ý, section
//                          bao ngoài (#shopify-section-…), màu/cỡ chữ hiện tại – lặp lại được
//   --css <css>            chèn CSS vào trang (chỉ trong trình duyệt này) trước khi chụp --out – lặp lại được
//   --css-file <file>      như --css nhưng đọc từ file
//   --before <file.png>    chụp thêm ảnh TRƯỚC khi chèn --css (cùng kiểu chụp với --out)
//   --wait <ms>            chờ thêm sau khi load (mặc định 1500)
//
// In ra 1 dòng JSON (url cuối, title, theme {name, version, id, role}, inspect, measure, ảnh) để agent đọc.
// Storefront đặt mật khẩu → dừng (agent không nhập mật khẩu): hỏi lại qua PMS.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const DEVICES = {
  mobile: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
const UA = {
  android:
    'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
};
const MEDIA_RE = /\.(mp4|webm|mov|m4v|m3u8|mpd|ts)(\?|$)/i;

function parseArgs(argv) {
  const multi = new Set(['click', 'hide', 'measure', 'inspect', 'css']);
  const flags = new Set(['block-media', 'full']);
  const o = { click: [], hide: [], measure: [], inspect: [], css: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`tham số lạ: ${a}`);
    const k = a.slice(2);
    if (flags.has(k)) { o[k] = true; continue; }
    const v = argv[++i];
    if (v === undefined) throw new Error(`thiếu giá trị cho --${k}`);
    if (multi.has(k)) o[k].push(v); else o[k] = v;
  }
  return o;
}

const opt = parseArgs(process.argv.slice(2));
if (!opt.url || (!opt.out && !opt.inspect.length && !opt.measure.length)) {
  console.error('usage: node scripts/shot.mjs --url <url> [--device mobile|desktop] (--out <file.png> | --inspect <text>) [...]');
  process.exit(2);
}
if (opt['css-file']) opt.css.push(readFileSync(opt['css-file'], 'utf8'));
const device = DEVICES[opt.device ?? 'mobile'];
if (!device) throw new Error(`device phải là mobile|desktop`);
const uaKey = opt.ua ?? (opt.device === 'desktop' ? null : 'android');

async function capture(page, path) {
  mkdirSync(dirname(path), { recursive: true });
  if (opt.element) await page.locator(opt.element).first().screenshot({ path });
  else await page.screenshot({ path, fullPage: !!opt.full });
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ...device, ...(uaKey ? { userAgent: UA[uaKey] } : {}) });
  const page = await context.newPage();

  if (opt['block-media']) {
    await page.route('**/*', (route) => {
      const req = route.request();
      if (req.resourceType() === 'media' || MEDIA_RE.test(req.url())) return route.abort();
      return route.continue();
    });
  }

  await page.goto(opt.url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  if (new URL(page.url()).pathname.startsWith('/password')) {
    throw new Error('storefront đang khoá mật khẩu (/password) — không xem được trang thật; hỏi lại qua PMS (mật khẩu storefront hoặc collaborator access).');
  }

  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  if (opt.hide.length) {
    await page.addStyleTag({ content: opt.hide.map((s) => `${s}{display:none!important}`).join('\n') });
  }
  for (const sel of opt.click) {
    await page.locator(sel).first().click({ timeout: 10_000 });
    await page.waitForTimeout(500);
  }
  if (opt.scroll) await page.locator(opt.scroll).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(Number(opt.wait ?? 1500));

  const theme = await page.evaluate(() => {
    const t = window.Shopify?.theme;
    return t ? { name: t.schema_name || t.name, version: t.schema_version || null, id: t.id, role: t.role, storeName: t.name } : null;
  });

  const inspect = [];
  for (const query of opt.inspect) {
    const items = await page.evaluate((q) => {
      const needle = q.trim().toLowerCase();
      const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
      const all = [...document.body.querySelectorAll('*')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)
        && (el.innerText || '').toLowerCase().includes(needle) && visible(el));
      // deepest matches only (no matching child)
      const deepest = all.filter((el) => ![...el.children].some((c) => all.includes(c)));
      const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : s);
      return deepest.slice(0, 5).map((el) => {
        const cls = [...el.classList];
        const section = el.closest('[id^="shopify-section-"]');
        const own = el.id ? `#${cssEsc(el.id)}` : `${el.tagName.toLowerCase()}${cls.slice(0, 3).map((c) => '.' + cssEsc(c)).join('')}`;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          text: (el.innerText || '').trim().slice(0, 80), tag: el.tagName.toLowerCase(), id: el.id || null, classes: cls,
          section: section ? section.id : null,
          sectionType: section ? [...section.classList].find((c) => c.startsWith('section-') || c.includes('section')) || null : null,
          selector: section ? `#${cssEsc(section.id)} ${own}` : own,
          matches: (section || document).querySelectorAll(own).length, // >1 → the selector also hits siblings
          style: { color: cs.color, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontFamily: cs.fontFamily.split(',')[0], textTransform: cs.textTransform, display: cs.display },
          box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        };
      });
    }, query);
    inspect.push({ query, count: items.length, items });
  }

  const measure = [];
  for (const sel of opt.measure) {
    const items = await page.locator(sel).evaluateAll((els) =>
      els.slice(0, 5).map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y),
          position: cs.position, display: cs.display, paddingBottom: cs.paddingBottom,
          aspectRatio: cs.aspectRatio, objectFit: cs.objectFit, color: cs.color, fontSize: cs.fontSize,
        };
      }),
    );
    measure.push({ selector: sel, count: items.length, items });
  }

  const shots = {};
  if (opt.before) { await capture(page, opt.before); shots.before = opt.before; }
  if (opt.css.length) {
    await page.addStyleTag({ content: opt.css.join('\n') }); // local to this browser only — the store is untouched
    await page.waitForTimeout(300);
  }
  if (opt.out) { await capture(page, opt.out); shots.after = opt.out; }

  console.log(JSON.stringify({
    ok: true, device: opt.device ?? 'mobile', url: page.url(), title: await page.title(), theme,
    cssInjected: opt.css.length > 0, shots, inspect, measure,
  }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, error: e.message }));
  process.exitCode = 1;
} finally {
  await browser.close();
}
