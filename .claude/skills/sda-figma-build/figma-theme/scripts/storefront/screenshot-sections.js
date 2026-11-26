#!/usr/bin/env node
// Render a theme's LIVE/preview page in a real headless browser and screenshot it
// section-by-section — the live-side counterpart to figma/render-images.js, used by step 7's
// Auto-verify FE pass to visually compare the actual rendered layout against the Figma section
// image already rendered during step 5. Only a real browser engine can answer layout questions
// (column count, whether a carousel actually initializes, real computed alignment) — a plain
// HTML fetch (see shopify/read-theme-file.js/cheerio-based text checks) never executes the page's JS or
// computes real layout, so this script exists specifically to cover what those can't.
//
// Each Shopify section renders inside its own `<div id="shopify-section-{section-key}">` wrapper
// (Shopify's own standard convention, not a project-specific guess) — this script screenshots each
// one of those individually, matching the one-section-per-image convention figma/render-images.js
// already uses, so a section's live PNG and its Figma PNG are directly comparable side by side.
//
// Usage:
//   node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/screenshot-sections.js <store> <themeId> <path> <out-dir> [password] [sectionKeys] [viewport] [previewParams]
//   store: bare handle or full domain (e.g. "kizchann" or "kizchann.myshopify.com")
//   path: page path to load, e.g. "/", "/products/some-handle", "/collections/some-handle"
//   out-dir: where to save "<section-key>.png" files
//   password: storefront password, if the store has one (same one-off-arg convention as
//     shopify/fetch-collections.js — never stored anywhere, supplied fresh each call)
//   sectionKeys: optional comma-separated list to screenshot only those specific sections instead
//     of every section found on the page (e.g. after a step-7 fix, re-checking just one section).
//     Pass "" (empty string) to skip this and still supply a viewport.
//   viewport: optional "WIDTHxHEIGHT" (e.g. "390x844") — match whatever viewport the Figma design
//     you're comparing against actually is (mobile-only files are common, see CLAUDE.md step 1's
//     viewport-detection rule). Defaults to 1440x900 (desktop) when omitted.
//   previewParams: optional extra raw query-string params (e.g. "_cd=...&_uid=...&preview_token=...")
//     appended alongside `preview_theme_id`. CONFIRMED REAL CASE: on at least one store, a plain
//     `?preview_theme_id=<id>` alone hit the storefront's password wall instead of the preview —
//     Shopify's own "Share preview" link format bundles extra one-time tokens (`_cd`, `_uid`,
//     `preview_token`) that are required to actually bypass the password gate for an external
//     reviewer with no staff login. When a user supplies a full share-preview URL (not just a bare
//     `store`/`themeId` pair), pass everything after `?preview_theme_id=<id>&` here verbatim rather
//     than discarding it — confirmed via a real Playwright session that the full link renders the
//     real page (page `<title>` matched the real store) while a plain `preview_theme_id`-only
//     retry immediately after timed out. Pass "" when not needed (the common case).
//
// This uses `?preview_theme_id=<themeId>` (optionally plus previewParams above) on the public
// storefront domain to preview a theme that isn't necessarily the one currently published live —
// the same mechanism Shopify's own "Share preview" links use, expected to work without a staff
// login. If a store still shows the password wall / published theme regardless, that's a sign this
// store's share link needs previewParams too — don't assume preview_theme_id alone is always enough.
require('../../lib/env');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { resolvePrimaryDomain } = require('../../src/storefront/primary-domain');

const [, , storeArg, themeIdArg, pagePath, outDir, password, sectionKeysArg, viewportArg, previewParamsArg] = process.argv;
require('../../lib/no-password')(password);
// Pass "live" (or "") as themeId to test the currently-published theme directly, with no
// `?preview_theme_id=` param at all — used when the caller has no specific preview theme id
// (e.g. testing a live storefront by domain, not a draft preview link).
const themeId = themeIdArg && themeIdArg.toLowerCase() !== 'live' ? themeIdArg : null;

if (!storeArg || !themeIdArg || !pagePath || !outDir) {
  console.error(
    'Usage: node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/screenshot-sections.js <store> <themeId> <path> <out-dir> [password] [sectionKeys] [viewport]'
  );
  process.exit(1);
}

// A bare handle ("kizchann") gets ".myshopify.com" appended; anything that already looks like a
// real domain (contains a dot — ".myshopify.com" OR a custom domain like "elianaluxury.com") is
// used exactly as given, never suffixed.
// Reassigned to the primary domain once the browser is up (see src/storefront/primary-domain.js).
let domain = storeArg.includes('.') ? storeArg : `${storeArg}.myshopify.com`;

let viewportWidth = 1440;
let viewportHeight = 900;
if (viewportArg) {
  const m = viewportArg.match(/^(\d+)x(\d+)$/);
  if (!m) {
    console.error(`ERROR: viewport "${viewportArg}" must look like "390x844".`);
    process.exit(1);
  }
  viewportWidth = parseInt(m[1], 10);
  viewportHeight = parseInt(m[2], 10);
}
const wantedKeys = sectionKeysArg ? sectionKeysArg.split(',').map((s) => s.trim()) : null;

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: viewportWidth, height: viewportHeight } });
    const page = await context.newPage();
    domain = await resolvePrimaryDomain(context.request, domain);

    if (password) {
      // Submit the password form directly via a same-context API POST rather than driving the
      // /password PAGE's UI. Confirmed real case: on a store that hasn't picked a Shopify plan yet,
      // GET /password itself 30x-redirects straight back to the "Opening soon" home page before any
      // form ever renders, and that home page's own password entry lives behind a JS-driven modal
      // (an "Enter using password" toggle) that didn't reliably become interactive under
      // automation. A direct POST needs neither the redirect nor the modal — Playwright's
      // `context.request` shares the same cookie jar as `page`, so the resulting session cookie
      // (scoped correctly to THIS domain, since we post to it directly) is already attached for the
      // next `page.goto`.
      const passResp = await context.request.post(`https://${domain}/password`, {
        form: { form_type: 'storefront_password', utf8: '✓', password },
      });
      if (passResp.status() >= 400) {
        console.error(`Warning: password POST to /password returned status ${passResp.status()} — password may be wrong.`);
      }
    }

    const targetUrl = themeId
      ? `https://${domain}${pagePath}?preview_theme_id=${themeId}${
          previewParamsArg ? `&${previewParamsArg}` : ''
        }`
      : `https://${domain}${pagePath}`;
    // 'networkidle' can hang past any reasonable timeout on a real store running a chat widget,
    // analytics beacon, or other persistent/polling connection — the network never actually goes
    // quiet. 'load' plus the script's own scroll/wait sequence below is what actually gates
    // section content, so it's a safe, faster substitute (confirmed real case, this store).
    await page.goto(targetUrl, { waitUntil: 'load', timeout: 90000 });

    // Shopify's own theme-preview chrome (the "Draft" bar with Hide bar/Exit preview/Copy link) and
    // its platform-level privacy/consent banner are never real theme content — confirmed real case:
    // both bled into section screenshots because they're fixed-position, overlapping whatever
    // section happens to be in view at capture time. Hide them unconditionally, every capture.
    //
    // `#eurus-popup` (the Eurus theme's own discount/promo popup wrapper, seen across many of this
    // project's stores) is ALSO hidden here rather than relying only on the click-dismiss logic
    // below — CONFIRMED REAL CASE (rzqinn-fa, 2026-08-24): the popup's `x-intersect.full` handler
    // re-triggers `$store.xModal.focus(...)` every time it scrolls back into view during this
    // script's own section-by-section scrolling, so even a successful early dismiss click gets
    // silently undone later and the popup bleeds into whichever section is being captured at that
    // point (comparison tables, testimonials, FAQ, footer, etc.). A permanent CSS `display: none`
    // set up front, before Alpine's own show-state can toggle it back on, is immune to that replay.
    // `#cookies-banner` (this same theme's own cookie-consent banner id) is hidden here too for
    // the same reason: its own accept/decline button text is locale-dependent (German on this
    // store), so the click-dismiss logic below can silently fail on it exactly like the promo
    // popup did — a permanent CSS hide sidesteps the locale-text-matching problem entirely.
    await page.addStyleTag({
      content:
        '#PBarNextFrameWrapper, #shopify-pc__banner, #eurus-popup, #cookies-banner { display: none !important; }',
    });

    // Many sections only render their real content once scrolled into view (IntersectionObserver-
    // driven reveal animations, not just image lazy-loading) — confirmed real case: below-the-fold
    // sections screenshotted without this step came back completely blank even though the content
    // was genuinely configured correctly. Scroll the full page once, top to bottom, before
    // screenshotting anything, so every section's reveal animation has already fired.
    await page.evaluate(async () => {
      await new Promise((resolve) => {
        let total = 0;
        const step = 400;
        const timer = setInterval(() => {
          window.scrollBy(0, step);
          total += step;
          if (total >= document.body.scrollHeight) {
            clearInterval(timer);
            resolve();
          }
        }, 150);
      });
    });
    await page.waitForTimeout(1000);

    // Dismiss any cookie-consent banner before capturing — confirmed real case: this overlay sat
    // on top of several sections' content in a mobile-viewport capture, hiding enough of the real
    // layout underneath it to make a section's comparison unreliable. Try common
    // accept/decline/dismiss buttons; harmless no-op if no such banner exists on this theme.
    const cookieButton = page
      .locator(
        'button:has-text("Accept"), button:has-text("Decline"), button:has-text("Got it"), ' +
          '[id*="cookie" i] button, [class*="cookie" i] button'
      )
      .first();
    if (await cookieButton.count()) {
      await cookieButton.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(300);
    }

    // Dismiss a delayed marketing/email-signup popup (e.g. a theme's "promotion-popup" section
    // triggered a few seconds after load) — confirmed real case: such a popup renders as a
    // FIXED-position overlay that isn't tied to any `[id^="shopify-section-"]` element's own
    // bounding box at the point this script scans for sticky elements, so it's never added to
    // `stickyKeys` and never hidden for other sections' captures. It then visually sits on top of
    // every section captured after it appears, all the way to the footer. Also confirmed real: the
    // theme markup can render TWO close buttons sharing the same `id` (one `hidden md:block`, one
    // `block md:hidden`, toggled by breakpoint) — a plain `#the-id` or first-match selector can
    // land on the one that's `display:none` on this viewport and silently fail to click anything.
    // Wait for the popup's own real trigger delay (seen up to ~5s) before giving up, and click
    // whichever close control is actually visible at this viewport.
    //
    // CONFIRMED REAL GOTCHA (2026-08-24, rzqinn-fa): a `button[aria-label="Close" i]` selector
    // only matches an ENGLISH aria-label. A German-language store's popup close button had
    // `aria-label="Schließen"` instead — the selector silently matched nothing, the popup stayed
    // on screen, and it visually bled into every section screenshot taken after it (comparison
    // tables, testimonials, FAQ, footer, etc. all showed the popup overlay). Match by a
    // locale-agnostic id/class pattern too (`PromotionPopupClose`, `group-close-btn` are this
    // theme's own real selectors) instead of relying on an English aria-label alone.
    await page.waitForTimeout(6000);
    const closeButtons = page.locator(
      'button[aria-label="Close" i]:visible, button:has-text("No thanks"):visible, ' +
        '[class*="popup" i] button[class*="close" i]:visible, [id*="popup" i] button[aria-label="Close" i]:visible, ' +
        '[id*="PromotionPopupClose" i]:visible, .group-close-btn:visible'
    );
    const closeCount = await closeButtons.count();
    for (let i = 0; i < closeCount; i += 1) {
      await closeButtons.nth(i).click({ timeout: 2000 }).catch(() => {});
    }
    if (closeCount) {
      await page.waitForTimeout(300);
    }

    const sectionHandles = await page.$$('[id^="shopify-section-"]');
    if (!sectionHandles.length) {
      console.error(
        'ERROR: no `[id^="shopify-section-"]` elements found on the page — this usually means ' +
          'the theme/page failed to render as expected (wrong preview_theme_id, store requires ' +
          'staff login for preview, or wrong path). Nothing screenshotted.'
      );
      process.exit(1);
    }

    // A sticky/fixed header (or any other sticky section) visually overlaps whatever scrolls
    // beneath it — confirmed real case: a sticky header pasted itself over the top of an unrelated
    // section's screenshot. Find every section that's actually sticky/fixed up front, so each OTHER
    // section's capture can hide them just for that one screenshot (and a sticky section still gets
    // captured normally when it's its own turn).
    const stickyKeys = [];
    for (const handle of sectionHandles) {
      const isSticky = await handle.evaluate((el) => {
        const pos = getComputedStyle(el).position;
        return pos === 'sticky' || pos === 'fixed';
      });
      if (isSticky) {
        const rawId = await handle.getAttribute('id');
        stickyKeys.push(rawId.replace(/^shopify-section-/, ''));
      }
    }

    fs.mkdirSync(outDir, { recursive: true });
    let savedCount = 0;
    for (const handle of sectionHandles) {
      const rawId = await handle.getAttribute('id');
      const sectionKey = rawId.replace(/^shopify-section-/, '');
      if (wantedKeys && !wantedKeys.includes(sectionKey)) continue;

      const box = await handle.boundingBox();
      if (!box || box.width === 0 || box.height === 0) {
        console.log(`${sectionKey} -> SKIPPED (zero visible area — hidden/empty section)`);
        continue;
      }

      const othersToHide = stickyKeys.filter((k) => k !== sectionKey);
      if (othersToHide.length) {
        await page.evaluate((keys) => {
          const style = document.createElement('style');
          style.id = '__temp_hide_sticky__';
          // display:none, not visibility:hidden — a sticky header with a computed height of 0 can
          // still visually paint children that overflow past its own box (confirmed real case), and
          // some of those children reset their own visibility back to visible, defeating a
          // visibility rule on the ancestor. display:none removes the whole subtree from rendering,
          // no inheritance override possible.
          style.textContent = keys.map((k) => `#shopify-section-${k}`).join(', ') + ' { display: none !important; }';
          document.head.appendChild(style);
        }, othersToHide);
      }
      // Explicitly scroll each section into view and pause before capturing — confirmed real case:
      // some themes gate content behind IntersectionObserver-driven reveal (e.g. Alpine.js
      // `x-intersect`, used to lazy-load a map iframe's `src` or fade in text) that a single fast
      // full-page pre-scroll can skip past without ever crossing the trigger threshold on a
      // rendered frame. A deliberate per-section scroll+wait right before its own screenshot is
      // what actually guarantees the observer has fired for THIS element.
      await handle.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      // A section containing an iframe (Google Maps embeds are the confirmed real case) needs much
      // more time than 400ms: the IntersectionObserver firing only means the iframe's `src` just got
      // set, not that its own remote content (map tiles) has finished loading. A too-short wait here
      // produces a screenshot of a blank/solid-color placeholder that looks like broken content even
      // though the embed is genuinely configured correctly — confirmed by re-testing the same
      // section with a longer wait and seeing real map tiles render. Give any section with an
      // iframe several extra seconds before capturing.
      const hasIframe = await handle.evaluate((el) => !!el.querySelector('iframe'));
      if (hasIframe) {
        await page.waitForTimeout(5000);
      }
      const outPath = path.join(outDir, `${sectionKey}.png`);
      await handle.screenshot({ path: outPath });
      const stat = fs.statSync(outPath);
      console.log(`${sectionKey} -> ${outPath} (${(stat.size / 1024).toFixed(0)} KB)`);
      savedCount += 1;

      if (othersToHide.length) {
        await page.evaluate(() => {
          const style = document.getElementById('__temp_hide_sticky__');
          if (style) style.remove();
        });
      }
    }

    if (wantedKeys && savedCount < wantedKeys.length) {
      const found = sectionHandles.length;
      console.error(
        `Warning: requested ${wantedKeys.length} section key(s), only matched/saved ${savedCount} ` +
          `(page had ${found} total sections rendered — check the requested keys are correct).`
      );
    }
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
  }
})();
