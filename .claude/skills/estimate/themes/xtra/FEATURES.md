# Xtra: feature map for presale

Use it to answer: "Does Xtra already do X? With which section, block or setting? What are the limits?"
We do **not** have the Xtra code. Nothing here is verified in code; treat every row as a claim to confirm on a
trial theme before quoting a fixed price.

- **Theme**: Xtra by **Someone You Know** (Eindhoven, NL). **Price: $150 USD** one-time (Theme Store, 2026-11-27).
  98 % positive, 414 reviews.
- **Version read**: **8.3.0** (2026-09-22), the latest on the Theme Store release notes. The Xtra demo store reports
  `schema_version 8.3.0`. Note: 7.0.0 was rolled back by 7.1.0; 8.0.0 re-shipped most of 7.0.0 except the
  "theme-blocks product card" rewrite.
- **Date**: 2026-11-27.
- **Sources**:
  - Listing + feature list: https://themes.shopify.com/themes/xtra/presets/xtra
  - Release notes 1.0.1 → 8.3.0: https://themes.shopify.com/themes/xtra/presets/xtra/modal_version_details
  - Vendor docs (Intercom, ~75 articles): https://intercom.help/someoneyouknow/en/collections/3431583-theme-xtra-for-shopify
  - Demos (one per preset): Xtra = xtra-warehouse.myshopify.com, Seed = xtra-diy.myshopify.com,
    Calm = xtra-minimal.myshopify.com, Vault = xtra-wholesale.myshopify.com, Rover = xtra-rover.myshopify.com.
    Demo pages read: home, /pages/theme-features, /pages/faq, /pages/contact, /pages/events, /cart, /blogs/beauty.
    Product and collection pages could not be read (HTTP 429 rate limit), so product-page rows rely on docs/changelog.
- **Markers** (every row has one or more):
  - **(docs)**: stated in a vendor doc article **or** in the official release notes (changelog version given as `vX.Y`).
  - **(listing)**: only in the Theme Store feature list.
  - **(demo)**: seen on a live demo store.
- **Doc column**: article slugs relative to `https://intercom.help/someoneyouknow/en/articles/`; `rn vX.Y` = release notes.
- **Docs are stale in places**: many articles predate the v5.0 header rewrite, the v5.0 colour-scheme change and the
  v8.0 "Overlay group" move. Setting names and limits from old articles may have changed; re-check in the editor.

## 1. Global settings and presets

| Feature | How | Limits | Doc |
|---|---|---|---|
| Presets | 5: **Xtra, Seed, Calm, Vault (wholesale), Rover** (Rover added v6.1) (listing, docs) | Old doc still names 3 launch styles (Maximum, Minimal, Creative); Theme settings › Theme style switches preset and drops some settings (docs) | 6600658-theme-styles, rn v6.1 |
| Colours | Shopify colour schemes (since v5.0) (docs) | v5.0 migration reset button/colour settings (docs) | 6554606-color-schemes, rn v5.0 |
| Typography, buttons | Theme settings › Typography, Buttons; button font case/weight (v6.1) (docs) | Custom fonts = vendor guide (code upload) (docs) | 6208031-typography, 6208034-buttons |
| Layout width | Content width range slider (v6.1) + per-section width (v6.3) (docs) | — | rn v6.1, v6.3 |
| Accessibility mode | Visitor toggle in the header ("Toggle accessibility mode": bigger fonts, contrast) (docs, demo) | "Enable by default" setting removed v8.0 (docs) | 6208028-accessibility |
| RTL | Automatic RTL detection (docs, demo theme-features page) | — | rn v6.3 |
| Back to top | Button (docs v1.1.2, listing) | — | rn v1.1.2 |
| Custom code | Custom Liquid section, Custom HTML section, Custom HTML block on product page, Custom HTML/Liquid blocks in Rich text (v6.4), "Custom section" for AI-generated blocks (v6.1) (docs) | — | 6595706-section-custom-liquid, 6693129-section-custom-html |
| JS events for apps | `themeVariantUpdated`, `themeCartOpened` window events (v6.1); Shopify standard Storefront Events & Actions (v8.2) (docs) | Event payloads not documented | rn v6.1, v8.2 |
| Combined listings | Supported (v5.1) (docs, listing "Shopify Plus") | **Shopify Plus + Combined Listings app** | rn v5.1 |
| Quantity pricing | Quantity rules + Volume pricing blocks on product page and Featured product (v5.1) (docs) | **Shopify Plus** (B2B catalogs) | rn v5.1 |
| Catalog mode | Header › Online store › "Disable cart and account" (docs) | From a pre-v5 article; confirm it still exists | 6208055-header-settings |
| Trust badge | Theme settings › Trustbadge: product page, Featured product, cart drawer, cart page (v3.0) (docs) | Image-based | 7229817-trustbadge-support |

## 2. Header and navigation

| Feature | How | Limits | Doc |
|---|---|---|---|
| Header layouts | Header section › Layout. Demo "theme features" page: **8 preset layouts**. Old doc lists 4 (logo left + extended search, logo left variant, logo center + compact search, logo center + extended search) (docs, demo) | v5.0 rewrite added layouts, promo banners, a custom button; logo settings moved to general settings (docs). Exact list for 8.3.0 = check editor | 6208055-header-settings, rn v5.0 |
| Top bar | Country + language selector, extra menu link, info items as slider/autoplay or "Smooth scroll" kinetic text (v6.4) (docs) | Old doc: max **3** top-bar information items, **1** Button menu | 6208055-header-settings |
| Sticky header | Whole header or menu bar only (docs) | — | same |
| Mega menu | Header › Navigation › Menu type = default submenu or **mega menu**; collection images in dropdown (auto-fill from first product), circle images (v8.0), items per column / submenu items per column (v6.1), submenu item limit + "View more menu items" link (v1.0.2) (docs, demo) | Built from one Shopify menu; demo shows 3 levels (docs, demo) | same, rn v1.0.2 |
| Menu promos | Header promo blocks ("In-menu promos"), "Menu promo collections" block, "show in button menu" (v8.2) (docs, listing) | Number of promo blocks per menu not documented | rn v5.0, v8.0, v8.2 |
| Button menu | 1 extra menu in a button ("View catalog" on demo), optional in mobile nav (docs, demo) | Max 1 (docs) | 6208055-header-settings |
| Sale highlight | "Highlight sale menu item" / custom sale name (v4.1) (docs) | — | rn v4.1 |
| Mobile | Separate mobile logo; compact search icon; "Make menu items clickable on mobile" (docs) | — | 6208055-header-settings |
| Announcement bar | Header group section: multiple text blocks, image upload, display types incl. kinetic text (v6.4); closable (choice remembered per visitor) (docs, demo) | Old doc = 1 text only; the v6.4 version is undocumented. Countdown in bar not mentioned | 6208054-announcement-bar, rn v6.4 |
| Information bar (USP) | Section: blocks as row or slider, autoplay, arrows; mobile layout (v5.4) (docs) | — | 6208070-section-information-bar |
| Account icon | Shopify native account component (v8.1) (docs, demo) | Legacy account dropdown removed | rn v8.1 |
| Wishlist icon | A hidden `wishlist-header` heart icon exists in the header markup (demo) | No wishlist feature in docs; likely an app hook (see Unverified) | — |

## 3. Home and landing sections

| Section | Purpose / key limits |
|---|---|
| Slideshow, Video banner, Image with text, Image banner + products, Image with banners (v5.1), Flexible grid banners (v5.1, with Shop-the-look drawer) | Banners (docs, demo) |
| Kinetic text banner (v8.3), Background (v6.1), Divider (v6.2) | Layout helpers (docs) |
| Featured collection, Featured products, Featured product, Content tabs (product tabs per collection) | Product rows; slider when more than "per row" (docs) |
| Collection list | Pick collections; slider or grid (v3.1); image ratio; circle images (v8.0); hidden when empty (v6.3) (docs, demo) |
| Promo gallery, Image gallery, Multicolumn, Rich text, Testimonials, Brand logo slider, Counters | Content (docs) |
| Image hotspot banner (v3.0), Image specifications banner (v5.1), Shop the look (v5.1), Image comparison before/after (v1.1.2) | Merchandising (docs, demo) |
| Countdown banner (v3.0) | Fixed-date countdown section (docs) |
| Events calendar (v2.0.3) | Manual event list (date, title, location, link) (docs, demo /pages/events) |
| Newsletter section, Contact form, Collapsible content, Recently viewed products | See §10, §11 (docs) |
| Lookbooks, Press coverage, Promo tiles | (listing) only; no named section in docs (likely Shop the look / Promo gallery / Brand logo slider) |

## 4. Collection and filters

| Feature | How | Limits | Doc |
|---|---|---|---|
| Filters | Shopify Search & Discovery filters in a sidebar; sticky filters; "show more" after N values; sticky mobile filter button (docs) | Shopify limits: ≤20 custom filters, no tag filters, no filters on collections > 5,000 products, price filter hidden in non-primary currency (docs) | 6569641-adding-filters, 6208044-collections |
| Swatch filters | Shopify swatch metaobjects (visual filters) on collection + search (v4.1) (docs, listing) | — | rn v4.1 |
| Sort | "Sorting options" block (sort + view switch + product count) (docs) | Shopify sort options only | 6208044-collections |
| Grid / list toggle | Default grid or list; switch in sorting bar; "products per row" switch (v6.3) (docs) | Products per row applies to grid only | same, rn v6.3 |
| Pagination | "Pages" or **"Show more" button** (AJAX load more) + "seen x of y" summary; 12–48 per page (docs) | Listing says "Infinite scroll" but docs describe a **button**, not auto-scroll | 6208044-collections |
| Sidebar navigation | "Show menu" (any menu) and "Show collections" (hand-picked related collections, duplicates hidden); "collections menu" (v4.0) (docs) | Manual picks; no automatic sub-collection logic | same, rn v4.0 |
| Collection header | Collection image, description top/bottom with "read more" (docs) | — | same |
| Collection list page | Template built from general sections only (docs) | No dedicated list-collections section settings beyond heading size | 6208090-collection-list |

## 5. Search

| Feature | How | Limits | Doc |
|---|---|---|---|
| Predictive search | Shopify search suggestions (v2.0.4) with vendor + price; search drawer types: collections, products, pages, blog posts (v2.0.2) (docs, demo: `predictive_search_url`) | Shopify predictive search API only | rn v2.0.2, v2.0.4 |
| Empty-state content | Search panel shows "Popular collections" + "Popular products" (demo) | Hand-picked | — |
| Search page | Same layout options as collection (filters, show-more, grid/list, 12–48) (docs) | — | 6208051-search-page |

## 6. Product page (main Product section blocks)

| Feature | How | Limits | Doc |
|---|---|---|---|
| Gallery | Thumbnails left or bottom, per device; image zoom, videos (docs, listing) | — | 6208042-productpage |
| Title | Vendor, ratings (from review app), share buttons (docs) | — | same |
| Short description | Part of description or metafield custom short description (docs) | — | 6208038-products |
| Variant picker | Dropdown or buttons; separate pickers; variant images; show unavailable; show one-value options (v5.2); high-variant support (v5.4) (docs) | — | same, rn v5.2, v5.4 |
| Colour swatches | Triggered by option name ("Color"); custom `Name: #hex` lines; two-colour swatches; image swatches = PNG uploaded to theme assets named after the value (docs) | Image swatches need a code-editor upload; not Shopify swatch metaobjects on PDP (docs silent) | 6208038-products, 9157253-customize-product-swatches-with-images |
| Product codes | SKU, barcode (docs) | — | 6208042-productpage |
| Price | Incl./excl. tax text; unit price (docs) | — | same |
| Buy button | Quantity, dynamic checkout (docs) | — | same |
| Inventory + delivery time | Block uses TS › Products / Shipping settings (see §7) (docs) | — | same |
| Stock urgency | Bar below N stock; metafield stock override; show count; layouts small/large; out-of-stock text (v4.0) (docs) | — | same |
| Shipping timer | Cut-off countdown block (see §7) (docs) | — | same |
| Information | USP line with check icon (stack several) (docs) | — | same |
| Content (tabs / accordions) | "Product content" block: heading, icon/custom image, text **or page content**, image; accordion option (docs, listing "Product tabs") | One block per tab; content is static or from a page | same |
| Specs, pros & cons | Section settings pick **list-type single-line-text metafields**; specs as `Title : Value` (docs) | The word "and" (or its translation) is not allowed in values (docs) | same |
| Complementary products | Block (Search & Discovery complementary), default heading "Pairs well with"; list or grid/swipe; accordion; quick shop (docs) | Needs S&D app data | 6660104-complementary-products |
| Bulk upsell | Block (v4.0) — listing: "bulk upsell feature" (docs, listing) | Settings not documented | rn v4.0 |
| Upsell (add-on) | Upsell block supporting nested cart lines (v6.3) (docs) | — | rn v6.3 |
| Disclosures | Block for Shopify Disclosure metafields (v8.2) (docs) | — | rn v8.2 |
| Gift card recipient, subscriptions | Gift card recipient form (v3.2); selling plans (v3.1) (docs) | Subscriptions need an app | rn v3.1, v3.2 |
| Pickup availability | Shopify pickup drawer (demo: `#pickup-availability`), listing "In-store pickups" | Shopify local-pickup locations only | — |
| Size chart, ingredients/nutrition, usage info | (listing) only; likely the Content block | — | — |
| Sticky add to cart | Section (v3.0), mobile toggle (v3.1) (docs) | — | rn v3.0 |
| Recommendations | Section: S&D related products, max N, slider when more than per row (docs) | — | 6208042-productpage |
| Reviews | Section needs a reviews app (doc names Shopify's Product Reviews app) (docs) | Display only | same |
| Remote seller template | Product template for Shopify Remote Products (v6.4) (docs) | — | rn v6.4 |

### Bundles and upsells

| Feature | How | Limits | Doc |
|---|---|---|---|
| Bundles | Cart drawer + cart page display Shopify bundles / nested lines (v5.2, v6.3) (docs) | **No bundle builder** section; needs Shopify Bundles or an app | rn v5.2, v6.3 |
| Upsell popup | `plugin-upsell-popup.js` + `upsell-popup` markup on the demo (demo) | Trigger and settings undocumented | — |

## 7. Stock, delivery, cart and cart drawer

| Feature | How | Limits | Doc |
|---|---|---|---|
| Stock on cards / PDP | Show available stock; always show stock (v2.0.2); "Last stock!" label below N (docs, listing "Stock counter") | — | 6208038-products |
| Delivery message | TS › Shipping and delivery: metafield delivery time in stock / out of stock (`namespace.key` typed in), or default texts; extra info popup (v1.1.1); applies to non-tracked products optionally (docs) | Text only; no date calculation | 6208035-shipping-and-delivery |
| Cut-off countdown | Shipping timer: order-before time, show-from time, active weekdays, hide when unavailable (docs) | One global cut-off; no holiday calendar documented | same |
| Free-shipping bar | TS › Shipping: one threshold amount, shown in cart (docs) | **Single currency** — converts badly in multi-currency (docs) | same |
| Cart drawer | Overlay group section (v8.0); can be disabled (then ATC shows a check icon) (docs) | — | 6208049-cart, rn v8.0 |
| Drawer: notes | Order notes, open by default (v8.0) (docs) | — | rn v4.4, v8.0 |
| Drawer: upsell | Complementary products from S&D, max products (v6.4), layout incl. slider (v8.1) (docs) | Needs S&D data | rn v3.0, v6.4, v8.1 |
| Drawer: extras | Undo delete with timer (v3.0), view cart button, discount-code field (v6.1), total on checkout button, tax texts (v8.1), trust badge (docs) | — | 7222933-undo-deleted-products |
| Cart page | Dynamic checkout, discount/gift-card field, payment icons, order notes (left/right), required checkbox (terms), USP blocks, shipping timer block, tab blocks (v5.2), app blocks (v5.1) (docs) | — | 6208049-cart |
| Empty cart | "These products had your attention" (recently viewed) (demo) | — | — |
| Gift wrapping | (listing) only | Mechanism unknown (see Unverified) | — |
| Pre-order | TS › Products › Preorder: pre-order button + label; "Show inventory for pre-order products"; delivery label/metafield on buy button (docs) | Product must be **out of stock + "continue selling"**. No deposit / pay-later | 13457893-pre-order-support, rn v3.0, v4.0 |
| Quick add | Quick shop per section: desktop/mobile, qty, compact cart icon, **quick shop drawer** (mini PDP) (docs, demo) | Configured per section | 6208044-collections |
| Quick order list | (listing) only; Vault/wholesale preset | Undocumented | — |

## 8. Product cards and badges

| Feature | How | Limits | Doc |
|---|---|---|---|
| Sale label | Show saved amount: none / % / price difference (v2.0.2) (docs) | — | 6208038-products |
| Last stock label | Threshold setting (docs) | — | same |
| New label | Recently published products (v6.4) (docs) | — | rn v6.4 |
| Custom label | One metafield, e.g. `custom.label` (docs, demo page "Custom labels") | Docs show **one** label metafield | 6208038-products |
| Card options | Second image on hover, price range, vendor, ratings, short description, swatches (variant images instead of colours v4.4), text alignment, fade unavailable (v8.0), delivery time (docs) | — | same |

## 9. Customer account and B2B

| Feature | How | Limits | Doc |
|---|---|---|---|
| Accounts | Shopify new customer accounts component (v8.1); legacy pages with order tracking + province selector (v2.0.4) (docs) | — | rn v2.0.4, v8.1 |
| Wholesale | Vault preset (originally "Wholesale", v1.1.3), quantity rules / volume pricing (Plus) (docs) | B2B pricing needs Shopify B2B (Plus) | rn v1.1.3, v5.1 |

## 10. Marketing and overlays (Overlay group since v8.0)

| Feature | How | Limits | Doc |
|---|---|---|---|
| Age verification | Overlay section: enable, test mode, image (e.g. NIX18), heading/text, approve + decline labels, "declined" heading/text, optional cookie text (docs, listing "Age verifier") | Yes/no confirm only (no date-of-birth field in docs); remembered by cookie; newsletter popup waits until passed | 6686994-age-verification-popup |
| Cookie banner | **Removed in v8.1** → use Shopify admin › Customer privacy banner (docs) | Old banner/popup article is obsolete | rn v8.1, 6234586-cookies |
| Newsletter popup | Delay in seconds, image, consent checkbox, test mode (docs) | Shopify customer list only | 6234589-newsletter |
| Promo popups, banners, countdown | (listing); countdown banner section (docs) | — | rn v3.0 |
| Toast / notifications | Not documented (no toast on add to cart; drawer or check icon) (docs) | See Not in Xtra | rn v8.0 |
| Follow on Shop | Footer button (v3.2) (docs) | — | rn v3.2 |

## 11. Content pages

| Feature | How | Limits | Doc |
|---|---|---|---|
| Blog | Blog template: posts per page **3–15**, image/date/author/excerpt, tag filter buttons (v4.4) (docs, demo) | — | 6285804-blogs |
| Article | Article template + Article structured data (v4.3) (docs) | — | 6208048-blogposts, rn v4.3 |
| Blog posts section | Homepage list, stretch first image (v6.3) (docs) | — | 6208065-section-blog-posts |
| FAQ | FAQ page template + Collapsible content section (icon, text or content from a page; hides empty rows v6.1) (docs, demo /pages/faq) | No FAQPage JSON-LD on the demo FAQ (demo) | 6208047-default-pages, 6208071-section-collapsible-content |
| Contact | Contact form section: add/remove fields (label, placeholder, required), compact view; demo has marketing yes/no radios (docs, demo) | Shopify contact form (email only). File upload not documented | 6208059-section-contact-form |
| Contact page layout | Contact page template: help topics, FAQ, form, account links, one "Visit our store" block with hours (demo) | One store only | 6208047-default-pages |
| About us, default page, 404, password | Templates (docs) | — | 6208047-default-pages, 6208050-404-page, 6287875-password-page |
| Store locator | Not present (no section in docs or demo) (docs, demo) | See Not in Xtra | — |

## 12. Apps integration

| Feature | How | Limits | Doc |
|---|---|---|---|
| Search & Discovery | Filters, recommendations, complementary products, cart upsells (docs) | — | 6660104-complementary-products |
| Reviews | Ratings on cards/title from a review app; reviews section (docs) | App required | 6208042-productpage |
| App blocks | Cart page app blocks (v5.1) (docs); OS 2.0 theme (docs) | Product-page app blocks assumed (OS 2.0) but not stated | rn v5.1, 6151899-shopify-online-store-2-0-os-2-0 |
| Back in stock | No native block; apps can listen to `themeVariantUpdated` (docs) | App required | rn v6.1 |
| Vendor app | "Syncer Store Migration & SEO" add-on (listing) | — | — |

## 13. Multi-language, currency, markets

| Feature | How | Limits | Doc |
|---|---|---|---|
| Languages | Shopify Languages + Translate & Adapt; language selector in top bar / mobile menu; flag images (v4.1) (docs) | Bundled translations: EN, FR, IT, DE, ES (listing) | 7936829-how-to-add-another-language |
| Currency / country | Country selector in top bar (docs, demo: currency) | Free-shipping threshold single currency (docs) | 6208055-header-settings |
| Markets | Languages per market (docs) | — | 7936863-manage-languages-for-markets |
| RTL | Auto (docs) | — | rn v6.3 |
| SEO schema | Organization (+ContactPoint, PostalAddress) and WebSite JSON-LD sitewide (demo); Article (docs v4.3); product rich snippets (rn v5.4 "rich snippet data"); breadcrumbs (listing) | No BreadcrumbList / FAQPage JSON-LD seen on demo home, blog, FAQ (demo) | rn v4.3, v5.4 |

## Metafields the theme reads (docs; keys are typed into settings unless noted)

- **Product**: custom label (e.g. `custom.label`), custom short description, delivery time in stock / out of stock
  (e.g. `my_fields.deliverytime_in_stock`), stock-urgency metafield stock, pros / cons / specifications
  (list of single-line text, chosen in the product section), Shopify Disclosure metafields (v8.2),
  review rating from the review app.
- **Shopify standard**: swatch metaobjects for visual filters (v4.1), S&D complementary / related products.
- Exact metafield list for 8.3.0 is not documented; confirm in the editor.

## Not in Xtra (needs an app or custom work) — per docs, listing and demo; not verified in code

| Wish | Status / cheapest path |
|---|---|
| Cookie consent banner | Removed in v8.1. Use Shopify's Customer privacy banner (no dev) or a consent app. (docs) |
| Toast / snackbar notifications | Not documented. Custom JS/CSS. (docs) |
| Back-in-stock alerts | No block. App (Klaviyo, Notify Me, etc.). (docs) |
| Store locator / multi-store map | Only Shopify pickup availability + one store address block. App or custom. (docs, demo) |
| Bundle builder / mix & match | Only display of Shopify bundles. Shopify Bundles app or a bundle app. (docs) |
| Sibling products as swatches (non-Plus) | Only Combined Listings (Plus). Custom metafield swatches or an app. (docs) |
| Pre-order deposit / charge later | Button + label only. Pre-order / selling-plan app. (docs) |
| Wishlist | Hidden header icon only. App. (demo) |
| Delivery date / time-slot picker | Not documented (a datepicker asset loads on demo; purpose unknown). App. (docs, demo) |
| Per-currency free-shipping threshold | Single amount. Custom Liquid/JS. (docs) |
| FAQPage / BreadcrumbList schema | Not seen on demo. Custom JSON-LD or SEO app. (demo) |
| Contact form file upload, multi-step forms | Shopify contact form only. Form app. (docs) |
| Age check with date of birth | Yes/no popup only. Custom or app. (docs) |
| Product compare | Not documented. App. (docs) |

## Unverified / ask the vendor

- Exact 8.3.0 header layout list (demo says 8; doc lists 4) and mega-menu promo limits per menu.
- Announcement bar after v6.4: number of blocks, countdown support, close behaviour.
- Whether the age-verification "cookie text" still works after the v8.1 cookie-banner removal.
- "Infinite scroll" (listing) = auto-load on scroll, or only the "Show more" button the docs describe.
- Bulk upsell block and the upsell popup: settings, data source, limits.
- Gift wrapping (listing): product-based, cart attribute, or app?
- Quick order list (listing): which section/template, which presets.
- Number of custom label metafields per card (docs show one).
- Lookbooks, press coverage, promo tiles, size chart, ingredients: dedicated sections/blocks or content blocks?
- Header wishlist icon: which wishlist apps it integrates with.
- Datepicker asset on the demo (`plugin-datepicker.js`): is there a cart delivery-date field?
- Recently viewed: max products stored/shown.
- "Disable cart and account" catalog mode: still present after the v5.0 header rewrite?
- Whether product-page app blocks are allowed in the main Product section (needed for back-in-stock / bundle apps).
- Collection list section: max collections; any automatic sub-collection (by metafield or menu) support.
