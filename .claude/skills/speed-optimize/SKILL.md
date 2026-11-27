---
name: speed-optimize
description: Speed-optimize a Shopify store theme (Eurus, Maximize) to raise the PageSpeed / Lighthouse performance score or to pass Core Web Vitals (LCP, INP, CLS). Measures live vs draft with PageSpeed Insights + local Lighthouse, separates theme cost from app cost, fixes theme-side causes in an unpublished theme, re-measures and reports what is left (apps, tracking) with numbers. Use when a PMS request asks for "speed optimize", "tối ưu tốc độ", "tăng điểm pagespeed", "điểm performance", "pass CWV / Core Web Vitals", or links pagespeed.web.dev.
---

# Speed optimize

One run = one PMS request. Result: theme-side fixes pushed to an **unpublished** theme, numbers live vs draft
(before / after), the theme-only ceiling (apps blocked), one PMS reply that says what was fixed, what is left, who
must do it and how much it is worth.

`$P` = `node .claude/skills/speed-optimize/tools/perf.mjs` — always write it out in full (one permission rule covers
it), run from the project root. `JOB=jobs/<TASK>-<CMT>`. One simple command per Bash call. Log every step to
`$JOB/timeline.md` (CLAUDE.md "Logging"). A full run (3 pages × 2 devices × 3 runs) takes ~15 min → run it in the
background (`run_in_background`) and read the code meanwhile. Never run two **local** measurements at the same time
(they share this CPU); `--psi` runs on Google's servers, so PSI live, PSI draft and one local run may go in parallel.
Don't push to the draft while a measurement of the draft is running.

**Token budget**: measuring costs no tokens (the tool runs outside the model; PSI free quota 25k requests/day),
reading does. Read the printed table and the needed `summary.json` fields only; never `cat` a Lighthouse JSON
(MBs). Dig into `<page>-<device>.json` with one small `node -e` query for a specific question (e.g. tasks before
FCP, LCP request timing). No ad-hoc Playwright experiments when a `$P` option (`--block`, `--runs`) can answer it.

## Tools — which measurement for what
| Need | Command | Notes |
|---|---|---|
| Official numbers (= pagespeed.web.dev) | `$P --psi --url https://<domain> --theme <id> --out …` | Google's servers, the numbers PM/customer see. Use for live vs after in the reply |
| Field data / CWV pass (CrUX p75, 28 days) | `$P --field --url https://<domain>/` | URL + origin, mobile + desktop |
| Diagnosis, HTML reports | `$P --url … --theme <id> --out …` (local Lighthouse) | Same engine as PSI, mobile reads ~5–10 lower. Writes `<page>-<device>.html` |
| "What if app X / all apps were gone" | local + `--block "*<host>*"` (repeatable) | Blocked only in the measuring browser, the store is untouched |
| Compare two runs | `$P --compare <dirA> <dirB>` | |
| Who uses the main thread | `$P --attribute <dir>` | ms per owner: tracking, each app embed, theme document, theme JS, Shopify |
| PageSpeed before / after images | `$P --render <dirA> <dirB>` | `<dirB>/compare-<device>.png`, for the reply |

- `--psi` / `--field` need `PSI_API_KEY` in the project `.env` (like the Figma token). The tool loads it. Never read,
  print or grep the `.env` file (the hook blocks any command that names it). No key → local Lighthouse only, and field
  data from the PSI link / screenshot in the request.
- pagespeed.web.dev is an allowed Chrome domain: open the request's PSI link to read what the customer / PM saw
  (field data, the run's date). Numbers for the reply still come from `$P --psi` medians — one web run is a single
  noisy sample.
- PSI caches results per URL: the tool adds a random `psi_run` parameter so each run is a real one. Identical scores
  across runs (63, 63, 63) = cached → don't report them. PSI mobile varies as much as local (30 / 33 / 57 on one page):
  mobile `--runs 5`, desktop `--runs 3`. A live → draft difference smaller than the spread of the runs is noise:
  report it as "không đổi", never as a gain or a loss.
- Local and PSI can disagree on what is slow (e.g. a slideshow-autoplay LCP shows locally, not on PSI). Report the PSI
  numbers as the result and use local only to explain causes; never put a local-only gain in the headline.
- Always pass `--theme`, also for live, so every run goes through the same preview URL (`preview_theme_id` + `pb=0`;
  PSI follows it too, check `cdn/shop/t/<n>` in the saved JSON when in doubt).
- Pages: home, collection, product found automatically (product = first product of the collection). Named pages →
  `--path name=collections/…` (no leading `/`: Git Bash turns `=/x` into a Windows path). Use the **same pages** for
  every run (copy the paths from the first `summary.json`). A re-measure into the same `--out` keeps other pages.
- `summary.json` per page/device: score, metrics, `lcpElement`, `lcpBreakdown`, `lcpChecks`, `renderBlocking`,
  `thirdParties`, `bootup`, `mainThread`, `clsCulprits`, `unsizedImages`, `imageDelivery`, `unusedJs`, `dom`, `htmlKb`.

## 1. Task type — decide first, write it in the PLAN line
There are two kinds of speed task. They differ in what "done" means and in how it is proven.

| | **Type 1: PSI score** | **Type 2: Pass CWV** |
|---|---|---|
| Request says | "điểm", "score", "PSI / pagespeed xanh", a lab number, "tăng điểm" | "CWV", "Core Web Vitals", "pass", "field data", Search Console, Shopify Web performance |
| Site | any; often **not live yet** (new store, no real traffic → no field data) | **live** site with real visitors |
| Goal | PSI performance score per page / device (green = 90+) | p75 of real visitors: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 |
| Proof now | PSI `--psi` on the draft preview, live (or before) → after | which metric fails today (field), lab proxy improved on the draft (LCP / CLS directly, **TBT for INP**) |
| Proof later | — | after publish: Shopify Web performance report / CrUX turn green (RUM lags up to 36 h, CrUX is a 28-day window) |
| Scope | everything that weighs on the score: TBT 30 %, LCP 25 %, CLS 25 %, FCP 10 %, SI 10 % | only the failing metric(s); passing metrics only must not regress |

- No target in the request (only "tối ưu tốc độ"): live site with field data → Type 2 (team default) + report the PSI
  score; no field data → Type 1.
- **Type 2 data, before anything else**:
  - `$P --field --url https://<domain>/` → CrUX for the URL and the whole origin, mobile + desktop.
  - Shopify admin (view only): Online Store → Themes shows the summary (Today / 7 / 30 days); full reports in
    Analytics → Reports, search "contentful" (LCP), "next" (INP), "cumulative" (CLS). Real visitors (RUM), p75, 90 days,
    needs the store live and not in private mode. Screenshot it for the reply when the request mentions it.
  - Fix only what fails. INP has no lab number: reduce long tasks (TBT) from apps and theme handlers on the pages and
    devices where INP fails; CLS in the field also includes shifts after load and on interaction (lab sees only the load).
- **Type 1 on a site that is not live**: no field data, PSI is the only judge. A **password-protected** storefront
  can't be measured by PSI or the local tool (the agent never types the password) → ask via PMS for the storefront
  password to be turned off for the measurement window, or for a test URL, and hand back.
- Never promise mobile 90+ (Type 1): run the theme-only ceiling (step 3) and quote it. If it is below 90, the reply
  says so with the number and proposes Type 2 (pass CWV) as the realistic target.

## 2. Theme — ALWAYS a draft (overrides CLAUDE.md "Which theme" / live-push for speed tasks)
- The request links an **unpublished** theme → work there.
- No theme link, or the link is the **live** theme → `bash scripts/theme-copy.sh <store> <live_id> $JOB` (duplicate of
  live) and work on the new id (last line). Never test, toggle or push anything speed-related on live, not even a
  setting or "small" CSS. exit 4 (too many themes) → CS note `Cần dev check: store đủ theme…` and hand back.
- The reply hands the draft to a dev to review and publish. `bash scripts/theme-pull.sh <store> <draft> $JOB`.

### Project mode (`project.local.json` at the agent root — skill sda-core "Project mode")
Overrides the draft / push rules above: no `theme-copy.sh`, no push of any kind (the hook blocks it).
- Fix the theme files **in place** in the project repo (Ánh commits and pushes); `project.mjs start/guard` as in sda-dev-task.
- Baseline: `$P --psi --url https://<domain> --theme <live_id> --out $JOB/perf/psi-live` (+ `--field`) — live is only read.
- After: `project.mjs preview $JOB --content live` → `shopify theme dev … --port 9293` → local `$P --url http://127.0.0.1:9293/… --out $JOB/perf/after`
  and the same local run on the live preview before the fix (`$JOB/perf/before`). Compare local vs local only — PSI can't
  reach 127.0.0.1, and `theme dev` serves unminified assets, so treat the numbers as direction, not the final score.
- Handoff: the PSI numbers for the dev theme are measured AFTER Ánh pushes it: write the exact `$P --psi … --theme <dev_id>`
  command in the handoff under "Cần dev check".

## 3. The three answers every speed task must have (before any fix, before any reply)
1. **Why is it slow — theme or apps, which app, and can it be handled?** `$P --attribute <dir>` on the baseline
   (PSI or local JSONs) → main-thread ms per owner: Google tags, Meta, web pixels, each app embed (by its handle),
   theme document (HTML + inline scripts), theme JS, Shopify platform. For every owner above ~150 ms write how it
   can be handled: theme fix (agent) · turn embed off (agent on draft, after OK) · app setting / contact the app
   (customer / CS) · tracking consolidation (customer / marketing) · nothing (Shopify platform).
2. **Theme-side gain**: PSI before → after the theme fixes on the draft.
3. **App-side gain**: local runs with groups blocked — tracking · tracking + widgets · all apps (step below) → the
   score for each level. Per-app numbers only when PM asks.
The reply states all three with numbers. Missing one → the task is not done.

## 3b. Measure before + split theme vs apps (background, one after another)
1. `$P --psi … --theme <live_id> --out $JOB/perf/psi-live` (official baseline).
2. `$P … --theme <draft_id> --out $JOB/perf/before` (local, for diagnosis + HTML reports).
3. **Block everything first** → apps or theme? Local run on the draft with every third party blocked —
   `--block "*googletagmanager*" --block "*doubleclick*" --block "*google.com/*" --block "*googleadservices*"
   --block "*facebook*" --block "*/extensions/*" --block "*/wpm/*" --block "*web-pixels*"` + one `--block` per other
   host seen in `thirdParties` / `bootup` → `--out $JOB/perf/theme-only`.
   - Tracking pasted into the theme itself (GTM / gtag / fbq / pixels in `layout/theme.liquid`, snippets, Custom
     liquid sections: `grep -rnE "googletagmanager|gtag\(|fbq\(|clarity|hotjar" $JOB/work`) counts as an app here.
     A script with a URL → `--block` it. Inline code (no URL) → comment it out on the draft **only for this
     measurement**, push, measure, then restore and push again (log both in timeline). It stays off only when PM
     confirms it is a duplicate of an app / web pixel.
   - TBT drops to ~0 → TBT is the apps'. What is still red here (often mobile LCP / FCP) **is the theme's job**.
4. **Which apps — judge, don't test one by one.** From the normal `before` run take `thirdParties` (main-thread ms per
   vendor) and `bootup` (per script): the top 2–4 by main-thread time explain most of the TBT. Block them as **one
   group** (one run, `--runs 3`) to confirm the gain; split the group only if PM needs a per-app number.
   App embed scripts are `cdn.shopify.com/extensions/<id>/<app-handle>-<n>/…`: the handle in the URL names the app.

Noise: scores move ±10 between runs, and mobile can be **bimodal** (28 / 55 / 29): async app scripts run long tasks
before the first paint in some runs (observed FCP 0.7 s → 2.4 s, image already loaded). Which mode wins changes
with the time of day → `--runs 5` for such pages, and compare after vs a live run from the **same time window**.
Suspect one app → prove it with `--block` before naming it; no change when blocked → it's not that app.

## 4. Diagnose → fix (theme side)
Fix what the numbers point at, cheapest and safest first, and do **all** theme-side work the goal needs (the
request's metrics). Don't stop at quick wins and list the rest as "optional" when it is in scope.
Customization conventions: skill **theme-customize** (`bss-` snippets, one marked hook line in vendor files).

**LCP** (`lcpElement`, `lcpBreakdown`, `lcpChecks`)
1. LCP image `loading="lazy"` / `priorityHinted:false` → the first hero / product image / first collection cards:
   `loading="eager" fetchpriority="high"` (only above-the-fold images).
2. LCP element is a **later slide** of an autoplay slideshow (slide 2+, seconds of `resourceLoadDelay`) → mount
   autoplay paused and start it on the first user interaction (Splide `autoplay: "pause"` + `el.splide.Components.Autoplay.play()`
   on pointerdown/touchstart/keydown/scroll/mousemove), progress bars paused until then. Also removes Splide's
   per-frame autoplay timer, which shows as seconds of `splide*.js` in `bootup`.
3. Hero with separate mobile/desktop images → `image_tag preload: true` sends a Link header **without media**, so
   every device downloads both. Replace with `<link rel="preload" as="image" fetchpriority="high" media=…
   imagesrcset=… imagesizes=…>` per device, srcsets identical to the `<source>` / `<img>`.
4. LCP image loaded early but painted late (`elementRenderDelay` high, also in the theme-only run) → something
   holds the first paint. Work in this order, measuring after each step (theme-only run, home mobile, `--runs 3`):
   a. **Theme settings** (no code, draft only): Eurus `page_transition` puts a full-screen black overlay
      (`#x-page-transition`) on the page until `DOMContentLoaded` (= after every deferred script) + a 1 s fade;
      scroll / image reveal animations; products per tab / per section on home. A setting that changes what visitors
      see (no transition, fewer products) → list it in the reply for PM to confirm before publish.
   b. **Section size**: find the heavy sections (HTML KB + elements per `#shopify-section-*` of the draft home HTML).
      Verify in the HTML before planning a fix (count the panels / cards actually rendered): Eurus Featured
      collection already renders only the first tab (`paginate … by 1`, other tabs load by AJAX), its weight is the
      card markup (inline SVG, per-card `<style>`). Big inline `<script>`s are mostly apps / Shopify (web pixel loader,
      app configs), not the theme — check their first characters before counting them as theme cost.
      Fix only what is really there, with a `bss-` snippet + one marked hook line, never by rewriting the vendor section.
   c. Never rewrite vendor core files (`theme.css`, `vendors.js`, minified JS) for speed: the next theme update loses
      it and the gain is small next to (a) and (b).
5. Render-blocking (`renderBlocking`): theme CSS is already preloaded in Eurus; a sync **theme** script → `defer`.
   App CSS/JS → report.
6. Oversized image (`imageDelivery`) → correct `sizes` / `widths` on the theme's `image_tag`.

**CLS** (`clsCulprits`, `unsizedImages`)
1. `<img>` without width/height → add them from the image object.
2. App bar / widget injected above content → reserve the space with section/theme Custom CSS `min-height`
   (no CSS comments, CLAUDE.md "Fix principles").
3. Web-font swap shifts → usually < 0.08; leave them unless they are the main culprit.

**TBT / INP**
1. Theme JS doing heavy work on load for a section that is not on the page → load it only where the section exists.
   Never edit minified vendor files.
2. Apps (where things live — the agent only does the first one, and only after confirmation):
   | What | Where | Who |
   |---|---|---|
   | Turn an app embed off | draft theme: `config/settings_data.json` → `current.blocks.<id>.disabled: true` (= Theme editor → App embeds; per theme, live untouched, app stays installed) | agent, only for embeds the request / PM names as unused (ask via PMS with the theme-only and per-app numbers) |
   | Load an app later / lighter (chat, reviews, loyalty, popups) | the app's own settings | customer / CS |
   | GTM / Google Ads / Facebook / tracking | tag-manager app embed settings, Shopify admin → Customer events (web pixels) | customer |
   | Remove an app | Shopify admin → Apps | customer |
3. Dynamic checkout buttons on cards / quick add (~2 MB Shopify checkout JS) → propose turning the setting off.

**Bigger levers — advise them with numbers; do them on the draft only after PM / the customer confirms the list**
(theme fixes alone rarely move a store with many apps by more than a few points: say so, then offer these):
| Lever | How | Where / who | Trade-off |
|---|---|---|---|
| Tracking (GA4, GTM, Google Ads, Meta pixel, Clarity, Hotjar) | one source only (duplicates: a tag-manager app + a channel web pixel + code in theme). Code in the theme → `snippets/bss-deferred-tracking.liquid`: inject the tag after `load` + `requestIdleCallback` (or ~3 s); Type 1 may use "first interaction" instead. Or move it to Shopify Customer Events (web pixels load after the page) | theme draft (agent) + customer removes the duplicate source (app / channel settings) | pageviews of visitors who leave in the first seconds; marketing must agree |
| Widgets (chat, reviews carousel, loyalty, popups) | the app's own "load later" setting; else, if the app documents a manual install snippet: turn its embed off on the draft and load that snippet on interaction / when scrolled into view (chat: a look-alike button that loads the real widget on click) | app settings (customer) or theme draft (agent, manual snippet only, never the versioned `/extensions/…` asset URL) | widget appears ~1 s later |
| Duplicate apps (several upsell / bundle / promo apps) | keep one; turn the others' embeds off on the draft | customer chooses, agent toggles | lost features |
| Theme extras | `page_transition` off, animations off, lazy tabs, fewer products per home section | theme draft (agent) | visual changes, PM confirms |

- Estimate the gain before doing it: block the lever's hosts with `--block` (step 3) → score with that lever.
- **Pre-authorized** = the request (or a PM reply on it) says the agent may turn off / delay apps or tracking on the
  draft ("được tắt / delay app, tracking không cần thiết", optionally "giữ: <apps>"). Then do the levers on the draft
  without asking: keep every app named as kept and every app that sells (product options, upsell/bundle actually
  shown on the page, subscriptions, B2B pricing) unless named; list each embed turned off / script delayed in the reply
  so the reviewer can switch it back before publish. Not pre-authorized → measure with `--block`, reply with the
  numbers per lever and ask PM which ones (CLAUDE.md "Questions via PMS"); the theme fixes are done meanwhile.
- The store already at the theme limit (theme-copy exit 4) → no extra test theme: work on the given draft, commit
  before each lever (`git -C $JOB/work commit`) so it can be reverted file by file.
- **Type 1 (PSI score)**: delaying to the first interaction gives the largest lab gain (Lighthouse never interacts),
  but say plainly that real-user gain is smaller and the first click can get slower.
- **Type 2 (pass CWV)**: prefer removing / consolidating scripts; if delaying, use after-load + idle, not
  first-interaction, which piles the work onto the first click and can worsen INP (the metric usually failing).

**Never**: detect Lighthouse / PageSpeed by user agent, hide content or scripts from it only for the test, fake LCP
with tiny placeholder images, lazy-load the LCP image, edit or string-replace `content_for_header`, load an app's
versioned `/extensions/…` asset URL from the theme, push to live. These either cheat (real-user CWV doesn't change)
or break apps and tracking on the next app update.

## 5. Push and verify
- `bash scripts/push-guard.sh` → `bash scripts/theme-push.sh <store> <draft> $JOB/work` → `git -C $JOB/work commit -qam pushed`.
- Check the draft HTML really has the change (Playwright: open the preview URL, wait for `load`, then read the DOM;
  config inside HTML attributes is entity-escaped) and the behaviour (e.g. slider index stays 0 without input, moves
  after a mouse move). Screenshots: `node scripts/shot.mjs` home desktop + mobile on the preview.
- Re-measure: local `--out $JOB/perf/after` (same `--path`s) + `$P --compare $JOB/perf/before $JOB/perf/after`, then
  the official `$P --psi … --theme <draft_id> --out $JOB/perf/psi-after` + `$P --compare $JOB/perf/psi-live $JOB/perf/psi-after`.
- Report a fix with the metric it moved (e.g. desktop LCP 6.4 s → 0.8 s). A fix that moves nothing → revert it.
  A metric that got worse on a page the fix doesn't touch → re-measure live in the same window before blaming the fix.

## 6. Reply (`.claude/skills/pms-reply/pms-reply.md`, request language) and hand back
Answer the three questions of step 3, each opening with its answer in bold, in words a store owner understands
(no file names, no ms tables). Shape only:
~~~
[Opus 5.5]: 45 min — PM review to <request author>
Theme: <draft editor link> (draft, theo request)
1. **Chậm chủ yếu do app/tracking, không phải theme.** <top 2–3 causes in plain words, e.g. "Google tags và Meta pixel chạy nhiều nhất">.
2. **Theme đã tối ưu trên bản draft: <one line of scores live → draft per device, median>.** <what the user will notice: e.g. "ảnh banner hiện sớm hơn, bỏ hiệu ứng chuyển trang">.
3. **Nếu xử lý app/tracking: desktop lên khoảng <x>, mobile khoảng <y>.** <who does what: customer / marketing / agent>.
<Pass CWV: one line — which metric still fails and what fixes it.>
Commit: <Drive link of review.pdf — `review-pack.mjs … --pushed draft`, xu-ly.md step 3 "Commit PDF"; omit only if no code file / custom CSS changed>
Kết quả: ảnh PageSpeed trước / sau <Drive links>

ET: <x>h (red bold, `.claude/skills/pms-reply/pms-reply.md` "ET") — <remaining theme work items + hours, only when asked or needed>

CS: Chưa publish, dev review + publish draft. <files / embeds changed, for the reviewer>. <1-run pagespeed.web.dev links>. CWV cập nhật sau 2–4 tuần khi live.
~~~
- Mobile 90+ not reachable → point 3 says so with the theme-only number and names pass-CWV as the target (step 1).
- No "what else could be done" lists: one recommendation per cause at most, the one with the biggest gain.
- **PageSpeed images are required** (reviewers expect them): `$P --render $JOB/perf/psi-live $JOB/perf/psi-after`
  → `psi-after/compare-mobile.png` + `compare-desktop.png` (the PageSpeed report header — score gauge + metrics — rebuilt
  from the saved PSI JSON, A left / B right, one row per page). It shows the median run side by side, which a single
  pagespeed.web.dev run can't. Also run pagespeed.web.dev in Chrome for the home page (live URL, and the draft preview
  URL) and put both share links in the CS note, marked "1 lần đo, tham khảo". The web UI **drops `preview_theme_id`**
  (shown struck through in red = it measured LIVE): click "Run with original URL" — the share link then carries
  `use_original_url=true`; without it the "draft" link is the live theme. Read the scores with `javascript_tool`
  (`.lh-gauge__percentage`), not `find` on the whole page (too large). Don't click the cookie banner. Look at both images, then `bash scripts/drive-upload.sh` each and
  put the links in the reply. The image is the median-score run, its metrics can differ a little from the medians.
- Status / assignee: PM review → request author (CLAUDE.md). ET for the work left: skill **estimate** ("Speed").
- Record the store's speed facts in `stores/<store>/SPEED.md` (field data, apps, fixes, numbers) for the next task.
