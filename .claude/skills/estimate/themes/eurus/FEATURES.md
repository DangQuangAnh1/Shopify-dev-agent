# Eurus: feature map for presale

Use it to answer: "Does Eurus already do X? With which section, block or setting? What are the limits?"
For architecture and update notes, see `KNOWLEDGE.md`.

- **Version read**: 10.4.1, the latest tag in `workspaces/eurus/repo`, read with `git archive 10.4.1 src`. The working tree is
  still at 10.3.0+5, so don't read it. `settings_schema.json` theme_info = Eurus 10.4.1, author BSS Commerce.
- **Date**: 2026-11-13.
- **Sources**: section and block schemas (labels resolved from `locales/en.default.schema.json`), snippets and JS in
  `src/`, and the official docs at support.omnithemes.com (feature list, plus about 25 guides).
- **Markers**:
  - No marker: the setting exists in the 10.4.1 schema and a vendor guide covers the feature.
  - **(code)**: verified only in code.
  - **(docs)**: stated only in the docs, not checked in code.
  - **[since x.y.z]**: the feature is NOT in older versions. Rows without it were checked by section / block name
    against 10.3.0 code (2026-11-27) and exist there too; settings inside a section were not compared one by one.
    Store on an older version → a row marked [since …] is NOT Supported there: theme update (skill theme-update) or
    Customize, and say which in the row.
- **Doc column**: paths are relative to `https://support.omnithemes.com/blogs/`. Abbreviations: `sb/` = `sections-blocks/`,
  `pp/` = `product-page/`, `ts/` = `theme-settings/`, `hd/` = `user-guide-header-1/`, `ov/` = `overlay-group-1/`,
  `ug/` = `user-guide/`.
- **Editor names**: "TS › X" = Theme settings › group X. Section and block names are as shown in the theme editor.
  Setting ids are given in `code` font when they help a dev find them.

## 1. Global settings and presets

| Feature | How | Limits | Doc |
|---|---|---|---|
| Presets | 5 listings: **Eurus, Arise, Mystique, Placid, Whiff**. They differ only in templates and section-group JSON; the sections and snippets are shared. | Colours: TS › Store colors offers 3 colour sets per preset (15 in total). The docs page "Theme styles" still uses the old names (Breeze, Breath, Swirl, Whiff, Puff). | ts/theme-styles |
| Colours | TS › Store colors, Header colors, Footer colors, plus 3 extra schemes (Soft, Bold, Accent). Most sections offer "Color scheme" = store / scheme2–4. | 4 schemes in total (code) | ts/color-schemes |
| Dark mode | TS › Theme mode: `theme_mode_enabled`, mode auto or switch, default light or dark. Mobile toggle in the header or the navigation. Each logo has a "(dark)" image. | — | ts/theme-mode |
| Typography | TS › Typography: body font, heading font, a heading **highlight font** (the text-highlight marker), menu font, button font. Base size 50–200 %, letter spacing, text transform. | Shopify font picker only. Custom fonts are covered by the FAQ "add a custom font" (code change). | ug/styling |
| Design | TS › Design: edges square or rounded, 4 button styles, 4 hover animations, icon set classic or modern, page transition, disable parallax / zoom / heading animation, page width 1000–1600 px, carousel pagination style. | — | ts/design |
| RTL | TS › Design › Layout › "RTL languages" (`lang_direction`, language codes) | — | ug/rtl-support |
| Product card | TS › Product: image ratio, hover = second image or image slider (2–4 images), quick-add picker dropdown or button, **highlighted features** (rich text) and **highlighted attributes** (4 icon + label metafields), custom price format per collection or product, price range | — | ts/products, ts/highlighted-icons-on-product-cards |
| Swatches | TS › Product swatches: text, colour, or both. Swatches shown 0–12. Visual filter style compact or large. | — | ts/product-swatches |
| Labels and badges | Overlay section **Product labels and badges**: Sale ≤1, Sold out ≤1, Pre-order ≤1, plus any number of Text / Image / New labels. TS › Product labels and badges › "Metafields used in labels". | Up to 5 metafield labels per card (up to 3 on mobile) | ov/user-guide-product-labels-badges, ts/product-labels-badges |
| Pre-order | TS › Product › Pre-order: `preorder_show` = no / yes / on_backordered, applies to a product list and/or a collection list. Card button label. Cart message (line property "Preorder: …"). Also a template `product.pre-order.json` (code). | Theme only: no deposit, no partial payment, no charge-later (docs are silent; no selling-plan code). "On backordered" needs track quantity + continue selling. | pp/pre-order-product |
| Tab attention, scroll to top, favicon | TS › Advanced › Tab attention (2 messages). TS › Scroll to top. | — | ts/advanced, ts/scroll-to-top |
| SEO | TS › SEO: canonical collection URL, simplified product URLs, Organization schema (business info), breadcrumb schema, SearchAction schema. Product / FAQ / article microdata toggles per section. | — | ug/search-engine-optimization-seo |
| Custom code | TS › Advanced › "HTML for &lt;head&gt; tag". Sections **Custom Liquid** and **Page**; block **HTML** in the product page and flexible areas. | — | sb/custom-liquid |
| JS events | `eurus:<scope>:<action>` CustomEvents (cart, variant select, bundle…) | — | ug/javascript-events-in-eurus-theme |
| Combined listings | TS › Combined Listings (Plus only) › `enable_combined` | **Shopify Plus + the Combined Listings app.** Known card/Quick add limits; Product bundle section not supported (docs, 7.1.0). | ug/combined-listings-app-compatibility-for-plus-only |

## 2. Header and navigation

| Feature | How | Limits | Doc |
|---|---|---|---|
| Header layouts | **Header** › "Desktop header layout": left-left, left-center, above-center, center-left, left-right. "Mobile header layout": center-left, center-right, left-right. Separate mobile and dark logos. "Assign H1 tag to logo". | Logo width 50–800 px (40–150 px on mobile) | hd/user-guide-header-section-header-block |
| Sticky header | "Sticky header": none, on-scroll-up, always, reduce-logo-size | — | same |
| Transparent header | Header › Transparent header: on the homepage, on collection pages, and on "Custom pages" (a link list). Transparent logo. | Only those page types plus the listed pages | same |
| Dropdown trigger | "Dropdown menu trigger": hover or click | — | hd/how-to-create-basic-drop-down-menus |
| Mega menu | Header **blocks**, linked by "Menu item" (the title of the top-level menu item). Block types: **Simple menu** (columns + up to 3 promo images), **Tree menu**, **Tabbed menu** (vertical or horizontal tabs, collection/product images, up to 3 promos, up to 4 quick-access blocks), **Banner menu** (1–5 banners), **Product menu** (product cards from a menu), **Blog menu** (1–4 columns × 1–4 rows, featured post), **Contact menu** ≤1 (form + map + contact info), **Button** (CTA in the nav), **Sidebar content**. | Tree menu = up to 4 levels (docs). Images can be filled automatically from collection / first product / a collection metafield. Promo images are fixed slots: 3 per Simple / Tabbed menu, 5 per Banner menu. | hd/how-to-create-mega-menus (+ one guide per block) |
| Menu labels / highlight | Header › "Enable menu highlight" (marker, circle, bling_bling). Label position above or aside, with an icon (per menu block too). | — | hd/… |
| Hamburger / drawer / sidebar | "Enable hamburger menu", "Enable drawer menu", "Enable sidebar" (header sidebar). **Menu drawer** section (header group) blocks: Menu, Accordion menu, Carousel menu, Cart ≤1, Account ≤1, Image ≤1, Social ≤1, Text ≤1, Button. | — | hd/menu-drawer, hd/sidebar-content |
| Mobile navigation | **Mobile navigation** section: same block types as the menu drawer | — | hd/mobile-navigation |
| Mobile dock | Section **Mobile dock** (aside group): Home, Menu, Search, Account, Cart (≤1 each), Link ≤6 | max_blocks 6 | ov/mobile-dock |
| Announcement bar | Section **Announcement bar** (`max_blocks` 12): Announcement and Promo code blocks, each with an optional countdown (standard or evergreen) and "Hide when countdown ends". Options: carousel / auto-switch every 3–10 s, sticky, homepage only, social icons, language/currency selector. | 12 bars | hd/user-guide-group-section-header-section-announcement-bar |
| Account icon | `<shopify-account>` web component in the header, using TS › Customer accounts › "Customer account menu" (code) | — | — |
| Store selector | Aside-group section **Store selector** (see §11) | — | ov/store-selector |

## 3. Home and landing sections (any template; header/footer groups excluded unless noted)

| Section | Purpose / key limits |
|---|---|
| Slideshow | Hero slides: Slide ≤5, slide_text, three_fold; max_blocks 5 |
| Vertical slideshow | Vertical hero, max 5 blocks |
| Video hero (`video-with-text`) | Video background + text, optional product ≤1 |
| Video | Single video (upload / YouTube / Vimeo) |
| Video looping / Video shopping | Short shoppable videos, each linked to products (hotspots) |
| Image with scrolling text | Image + marquee text, content ≤8 |
| Scrolling promotion | Marquee of icon / text / image / button / heading, max 16 |
| Media with text (`image-with-text`) | Image/video + heading + button + columns |
| Highlight text with image | Text with inline images |
| Rich text | Heading ≤3, caption ≤3, text ≤3, button ≤2, media |
| Collage | Mosaic of image / product / collection / video blocks |
| Media gallery | Media / product / collection grid |
| Promotion grid · Promotion banner | Promo tiles (promotion, product, collection); banner with countdown ≤1 and menu ≤1 |
| Flash sale | Banner + buttons + countdown (standard or evergreen), "Used as Hero" |
| Promo code list | Coupon columns with start/end date, copy code |
| Featured collections | Tabs of up to 5 collections (product carousels) |
| Featured product | One product with the full product-info block set (+ @app) |
| Featured categories | Category tiles |
| Collection list / Collection list carousel | Up to 16 collections + promotion blocks |
| Collection list banner | Up to 6 slides with collection hotspots |
| Shop by attribute **[since 10.4.1]** | Up to 12 items (colour / image / text tabs) → product grid filtered by collection(s) |
| Shop the look | Look (products + hotspots) / Media with text / Collection with text, max 5 |
| Product highlight | Up to 4 feature columns around a product |
| Product bundle / Buy your own bundle / Curated bundle | See §6 Bundles |
| Product comparison table | Merchant-picked products (up to 5) or auto-filled from recommendations; rows = summary, vendor, description, variant, rating, **product metafield** |
| Product attribute table | Up to 5 products × attributes, freeze first column |
| Comparison table | "Us vs them" criteria table (store vs external) |
| Image comparison | Before/after slider (+ product ≤1) |
| Quiz | Product finder quiz (see §6) |
| Recently viewed products | 2–10 products, clear history (browser storage) |
| Testimonials / Testimonial with cards | Quote sliders (manual content) |
| Logo list | Brand logos |
| Text columns with icons / with images | Feature columns |
| Timeline | Milestones with images |
| Event calendar | Event blocks with date/time, time zone, 12/24 h |
| FAQ | Questions + categories, collapsible, 1–2 columns, FAQ microdata |
| Social feeds | **Manual** social posts (image/video + link per post); "Integrated social media" only sets the icon/link. No API feed (code). |
| Blog posts (`featured-blog`) | Article cards from one blog |
| Map | One store address → Google Maps embed + store info |
| Multiple stores | List of store locations (see §11) |
| Contact Form | See §11 |
| Email signup / Email signup banner | Newsletter (customer form, optional name field) |
| Flexible area | Free layout with theme blocks (heading, rich text, button, image, video, icon, countdown, counter box, image comparison, item group, discount code, text with icon, media with text, collection, HTML) + **@app** |
| Tabs (`product-tabs`) | Tab blocks with page/text content + @app |
| Custom Liquid · Page · Apps | Raw Liquid; page content; app blocks only |

## 4. Collection and filters

| Feature | How | Limits | Doc |
|---|---|---|---|
| Filters | **Product grid** › "Enable filtering", desktop layout drawer / aside / above, mobile combined or separate, sticky toolbar, expand / hide by default | Filter **data comes from Shopify Search & Discovery** (or a filter app); the theme only renders it | collection-page/product-filter |
| Dynamic grid filters | Product grid › Dynamic grid filters: "Filter labels" list, image width, columns 2–12, hide unavailable values. Values come from swatches or a metaobject-reference metafield. | **Up to 2 filters** | same |
| Visual / swatch filters | Shopify visual filters + TS › Product swatches › Filter | — | ts/product-swatches |
| Sorting, count | "Enable sorting", "Enable collection count" | — | sb/product-grid |
| Grid | 2–5 per row on desktop, 1–2 on mobile, "Products per page" (text). Pagination: infinite scroll, click to load, or numbered. List view with description. | — | sb/product-grid |
| Promotion blocks in grid | Product grid › Promotion block: image/video tile at position 1–50, spanning 1–5 columns × 1–3 rows | — | sb/product-grid |
| Quick view / quick add | "Show Quick View button" (popup or drawer, set in the Quick view section). Quick add: TS picker type. | See §6 | ov/quick-view |
| B2B order view | Product grid › "Enable order view", B2B default view grid or list (quick-add table for B2B customers) | B2B customers only (code) | — |
| Collection banner / description | **Collection banner** (image, title, breadcrumbs, description) · **Collection description** (read-more) | — | collection-page/collection-banner |
| Related collections | Section on the collection template, `custom.related_collections` metafield, 1–12 shown | — | sb/related-collections |
| Related blog posts | Section on product / collection templates | — | sb/related-blog-posts |
| Collections list page | Sort by alphabet, date or product count; text overlay | — | page-templates/collection-list-page |
| Microdata | "Enable microdata schema" (CollectionPage) | — | — |

## 5. Search

| Feature | How | Limits | Doc |
|---|---|---|---|
| Predictive search | TS › Search and navigation: enable, "Search results" = product / product+collection / +page / +article combos. Vendor and price toggles. | Desktop 1–10 results, mobile 1–6 | ts/search-and-navigation |
| Empty-state content | "Popular products search" (one collection, 1–6 products), "Search recommendation" (a menu) | — | same |
| Search prompts | 3 animated placeholder texts, optional on mobile | 3 | same |
| Exclusions | "Exclude collections" + "Also hide products in collection(s)" | — | same |
| Voice search | "Enable speech search" (browser speech API, code) | Browser support varies | same |
| Search page | **Search results** section: same filter, sort and pagination options as the collection page; blog cards (date, author) | — | page-templates/search-page |
| Header search bar | Header › "Show search bar on header", layout vertical or horizontal, "refined search box" | — | hd/user-guide-group-section-header-section-search-bar |

## 6. Product page (`Product information` section; blocks marked ≤1 can be added once)

| Feature | How | Limits | Doc |
|---|---|---|---|
| Media | Desktop media layout: thumbnail slider, stacked, or 2 columns. Thumbnails horizontal or vertical. Zoom: enlarge, magnifier, or gallery. Video autoplay/loop. 3D models (model-viewer, code). Sticky content. | — | pp/product-information |
| Variant images | "Only show media associated with the selected variant" + "Options to classify variant media" | — | pp/how-to-show-multiple-images-for-each-product-variant |
| Variant picker ≤1 | Type: dropdown, button, or adapt. Swatches small/medium/large. Max buttons 0–50. Built-in **size chart** link per option. | Shopify limit of 3 options / 2048 variants | pp/how-to-show-product-basic-information-title-price-description-etc |
| Sibling products | Block **Sibling products**: link option load or redirect; button or dropdown; swatches. Metafields set in TS › Product (collection-handle mf + option-value mf; the docs use `custom.sibling_collection_handle`, `custom.sibling_type`). | Siblings grouped by one collection | ug/product-siblings |
| Customizable options | Block **Customizable options** (one block = one option): single text, multi text, checkbox, dropdown, radio, **file upload**, colour swatches, button, colour picker, date, time. Required, min/max selections, max length. **Add-on product** (charges a price, qty follows main product optional). Linked products/collection. | Saved as line-item properties. **File upload ≤5 MB per file (code)**. No price formula: price only via add-on products. No live preview. | ug/customizable-options |
| Engraving ≤1 | Block **Engraving** + TS › Product additional options › Engraving product (paid add-on) | Max length, required | pp/engraving |
| Gift wrap ≤1 | Block **Gift wrap** + TS › Gift wrapping product (hide from catalogue) | One wrap product store-wide | pp/how-to-show-the-gift-wrapping-option |
| Buy buttons ≤1 | ATC, quantity, dynamic checkout, price on button, hide compare-at, gift card recipient form, **pickup availability** (native Shopify store availabilities), pre-order label | — | pp/how-to-set-up-add-to-cart-and-buy-buttons |
| Sticky add to cart ≤1 | Desktop popup or full width, quantity selector | — | pp/how-to-show-a-sticky-add-to-cart-bar |
| Price ≤1 | Tax/shipping note, custom price format, price-guide popup page (TS) | — | pp/how-to-show-product-basic-information-title-price-description-etc |
| Volume pricing table ≤1 | Table or label layout, progress bar | Uses Shopify quantity price breaks (B2B catalogs) | pp/volume-pricing-table |
| Discount progress bar ≤1 | Up to 5 goals, by quantity or amount, scoped to collections/products, tiers table | **Display only**: the discount itself must exist in admin | pp/discount-progress-bar |
| Coupon code | Up to 2 codes, apply button, countdown (standard or evergreen) | Codes must exist in admin | pp/coupon-code |
| Inventory status ≤1 | Low-stock threshold, bar, quantity (TS › Product). Incoming-transfer notice, backorder notice. | — | pp/how-to-show-product-inventory-status |
| Back in stock alert ≤1 | Email form, only when unavailable | **Sends a contact email to the merchant only; no automatic restock email** | pp/how-to-show-a-back-in-stock-alert |
| Estimated delivery ≤1 | TS › Shipping and delivery: min/max days, **cut-off time**, weekend + holiday exclusions, working-day calculation. Per product/variant metafields `custom.delivery_date_min/max/message` (code). Also shown in the cart. | — | pp/how-to-show-estimated-shipping-date-of-the-product, ts/cut-off-time |
| Size chart | Block **Size chart** or inside the variant picker: page or image, drawer or popup | — | pp/how-to-add-size-chart |
| Tabs / info | **Collapsible tab** (text/page + image/video), **Horizontal tabs** (description, specifications, 2 custom page tabs), **Table of information**, **Description** (in tab, read-more), **Text**, **Disclosures** (accordion or modal, `shopify.disclosure` mf, CA warning) | 2 custom tabs in Horizontal tabs | pp/how-to-create-collapsible-tabs, pp/how-to-add-the-horizontal-tabs |
| Specs | Section **Product specifications** (product template, `custom.product_specs`) and block **Table of information** | — | pp/product-specifications |
| Nutrition fact bar | Block, from a metafield key list | — | pp/how-to-add-a-nutrition-fact-bar |
| Product score | Block, bar or icons, max score 2–10 | — | pp/product-score |
| Trust / icons | **Trust badge**, **Featured icon** (6 features, per collection), **Text with icon**, **Payment methods**, **Social sharing** (FB, X, Pinterest, WhatsApp, Telegram, LINE, email, SMS) | — | pp/how-to-show-trust-badges |
| Rating ≤1 | Block **Product rating** + TS › Advanced › "Product reviews app": Judge.me, Loox, Okendo, Stamped, Yotpo, Trustoo, ReviewXpo, TrustShop, other | **Needs a reviews app** | pp/how-to-show-ratings |
| Complementary products ≤1 | Shopify Search & Discovery complementary products, 1–10, carousel, "Add as bundle" | Needs S&D app data | pp/how-to-show-complementary-products |
| Frequently bought together ≤1 | Product list or a collection; variant picker | Theme block (manual list) | pp/how-to-show-frequently-bought-together-products |
| Complete the set | Up to 3 products (+ variant, qty), discount % or fixed, out-of-stock disable/hide | Discount display only (admin discount needed, code) | pp/complete-the-set |
| Collection link ≤1, Buttons | Link to the product's collection. 2 buttons (URL or metafield link). | — | pp/buttons |
| Video shopping | Block with up to 5 videos, each tied to a product | 5 | pp/video-shopping |
| Subscription ≤1 | Selling-plan picker | **Needs a subscription app** (Shopify Subscriptions, Appstle, Seal…). Hidden without selling plans. | pp/subscription |
| Quote request ≤1 **[since 10.4.1]** | See §9 | — | — |
| Breadcrumb, SKU, vendor, separator, HTML, labels & badges | Standard blocks. The vendor can link to a page. | — | pp/how-to-show-other-blocks |
| App blocks | **@app** in Product information (+ Featured product, Quick view) | — | — |
| Other product-template sections | **Product description**, **Product recommendations** (2–10 + recently viewed tab), **Quick order list** (§9), **Related blog posts** | — | pp/product-recommendations |
| Quick view | Section **Quick view** (overlay): popup or drawer; most product blocks (+ @app). Quick add position: image or card. | No complementary or sticky ATC | ov/quick-view |

### Bundles and quiz

| Feature | How | Limits | Doc |
|---|---|---|---|
| Product bundle | Section: products from a collection or list (2–12 shown), minimum items 2–12, discount % or amount, once per order | **The theme only displays the discount.** The merchant must create an admin automatic "Amount off products" discount covering all bundle products. Not supported with Combined listings. | sb/product-bundle |
| Buy your own bundle | Section with **Step ≤5** blocks (a collection or product list per step, min/max per step) and **3 discount goals** (by quantity or amount) | Display only, as above (code) | sb/buy-your-own-bundle |
| Curated bundle (`fixed-bundle`) | Product blocks ≤5 (variant, qty, badge) + countdown ≤1. Layout conversion / mixed / storytelling. Out of stock: lock / hide / partial. | Display only (code) | sb/curated-bundle |
| Quiz | Section with Question blocks (single or multi) → Option blocks (strong match +2 / partial +1 / exclude, skip questions) + Email form ≤1. Results 1–5 products, default products, "add all". | Scoring by manual product lists (no tags or metafields). The email is sent to the store notification email. | sb/quiz |

## 7. Cart and cart drawer (TS › Cart and TS › Shipping and delivery)

| Feature | How | Limits | Doc |
|---|---|---|---|
| Cart type | `cart_type` drawer / popup / page; open after add; mobile drawer size; cart page layout side or above | — | ts/cart |
| Cart page blocks | **Cart** / **Side cart** sections: Subtotal, Checkout button (dynamic checkout), Cart message, **@app** | — | page-templates/cart-page |
| Cart note | "Enable cart note" | — | ts/cart |
| Custom field | "Enable Custom field", label, required, validation regex → cart attribute (code) | 1 field | ts/cart |
| Delivery date picker | "Enable delivery date picker", "Slot visibility" (days shown; `custom.slot_visibility` mf per product/variant, larger wins), required. Honours weekend/holiday exclusions (code). Saved as cart attribute "Delivery date" (code). | **Date only: no time slots, no per-day capacity**, not shown in checkout UI | ts/cart |
| Terms checkbox | "Enable terms and conditions checkbox" + page | Bypassed by dynamic checkout buttons | ts/cart |
| Free-shipping / gift bar | TS › Shipping and delivery › "Enable cart progress bar": free-shipping amount per country:currency line + "Other offer" amount (e.g. free gift) | Display only: the shipping rate / gift must be set up in admin | ts/free-shipping-bar |
| Shipping estimate | "Estimated shipping rates" (+ auto-calculation) | Needs the customer's address | ts/estimated-delivery-rates-in-cart-page-minicart |
| Shipping insurance | Extra-fee product added to the cart (optionally by default) | A simple product with no variants | ts/cart |
| Cart upsell | "Enable in minicart", position aside or under, product list, 1–20 shown. Per product `cart.upsell` (product list mf) overrides the default (Shopify related). Section **Cart upsell** on the cart page. | — | ts/cart, ug/custom-data-metafields |
| Discount code field, savings | "Enable discount code field", "Show savings amount" | — | ts/cart |
| Save & share cart | "Enable Save & Share cart" → cart permalink | — | ts/cart |
| Cart timer | "Enable cart timer" 4–120 min; on expiry repeat / hide / **clear cart** | — | ts/cart |
| Catalog mode | "Hide cart" (removes cart, quick add, ATC) | Store-wide | ts/cart |
| Empty cart | Text + collection list (≤50) | — | ts/cart |
| Payment icons | "Enable payment icons" + custom SVG | — | ts/cart |
| Reorder | TS › Reorder: button on the order grid in the account | Unavailable items are skipped | ug/user-guide-reorder-feature |
| Gift wrap / engraving / disclosures | Added from the product page; disclosures can also show in the drawer/page | — | — |

## 8. Customer account

| Feature | How | Limits | Doc |
|---|---|---|---|
| Classic account templates | `customers/account, order, addresses, login, register, activate, reset_password` (sections main-*) | Only used with **classic** customer accounts. New customer accounts are Shopify-hosted (no theme sections). | page-templates/customer-account-pages |
| Header account | `<shopify-account>` component (Sign in with Shop, account menu, B2B account switcher (docs)) | — | (docs) feature list |
| Order history | Account page with order grid, pagination, **Reorder** | — | ug/user-guide-reorder-feature |

## 9. B2B / wholesale

| Feature | How | Limits | Doc |
|---|---|---|---|
| Approved B2B customer | TS › B2B: approved if **Shopify B2B company customer** with a location, **or** a tag in "Approved customer tags", **or** "Approved metafield" `custom.b2b_approved` = true (code: `snippets/b2b-customer-approved`) | Approval is manual (tag/metafield) | ts/price-visibility-login-to-see-price |
| Hide price / login to see price | TS › B2B › "Enable hide price", scope: all / collections / products. CTAs: guest → registration page, logged-in not approved → contact link. B2B label, compare-at. | **Storefront display only** (Liquid). Cart/checkout prices are not blocked. | same |
| B2B registration form | Section: Company name, Branch, Address, Tax/VAT, Contact person, Email, Phone, Role (≤1 each) + Form item (text, dropdown, radio, checkbox, date, time). Success message or redirect. | **Contact-form email to the merchant**. Does not create a customer or company. One form per page. | sb/b2b-registration-form |
| Quote request **[since 10.4.1]** | TS › Quote requests (enable, show when price hidden, show on quick order and cart, collect full details or name+email, offer B2B sign-up) + product block **Quote request** ≤1 ("Only show for B2B customers") | **Sent as a contact-form email** (code). No draft order, no quote management. | (code) |
| Fast order | Section **Fast order** (page template): search by SKU/name, table, "Add all to cart", **CSV import** | B2B only by default. CSV ≤150 rows (SKU, qty). One per page. | sb/fast-order |
| Quick order list | Product-template section: variant matrix with qty, SKU, inventory, **volume pricing**, **quantity rules** (min/increment/max), sibling products, additional products (`custom.quick_order_additional` mf) | Variants 1–250. Up to 8 additional products (docs). | pp/quick-order-list |
| B2B low stock | TS › B2B › B2B low stock threshold, show quantity | Approved B2B only | ts/b2b-low-stock |
| B2B collection view | Product grid › B2B order view grid or list (§4) | — | — |

## 10. Marketing

| Feature | How | Limits | Doc |
|---|---|---|---|
| Popup | Section **Popup** (overlay group = site-wide, template group = one template): trigger delay (2–60 s) / exit intent / scroll % / copy-to-clipboard. Guests only, mobile on/off, schedule (start/end), reappear 1–30 days. Full or minimal (sticky teaser). Blocks: countdown ≤1, heading, text ≤3, button, email form ≤1, social icons. | Unlimited popups. Coupon codes are typed by hand (`{coupon_code}`), not generated. No page-URL or UTM targeting. | ov/popup |
| Newsletter | **Email signup** / **Email signup banner** sections, footer **Newsletter** block, popup email form → Shopify customer (accepts marketing) | — | sb/email-signup-newsletter |
| Age verification | Section **Age Verification popup**: Content + Buttons (accept, decline label + **decline redirect URL**), reappear 1–30 days, site-wide or per template | Yes/No buttons only, no date-of-birth check | ov/age-verification-popup |
| Cookie banner | Section **Cookie banner**: enable, delay, "manage preferences" (categories from Shopify privacy settings) | Uses Shopify customer privacy settings; an admin-built banner overrides it | ov/cookie-banner |
| Countdowns | Announcement bar, Flash sale, Promotion banner, Popup, Coupon code, Curated bundle, theme block "Countdown timer": standard or evergreen loop | — | — |
| Labels, highlighted text, tab attention, scrolling text | See §1 / §3 | — | — |
| EU withdrawal | Section **Withdrawal request form** (email, order ID, request type, reason, description → contact email) + **Withdrawal button** (aside) + footer/menu links | Email only | sb/withdrawal-request-form, ov/withdrawal-button |

## 11. Content pages

| Feature | How | Limits | Doc |
|---|---|---|---|
| Templates shipped | index, product, product.pre-order, collection, list-collections, search, cart, page, page.contact, page.faq, blog, article, 404, password, gift_card, customers/* | Merchants add more alternate templates themselves | page-templates/template |
| About / static pages | Any sections + **Page** (page content), **Timeline**, **Text columns**, **Media with text** | — | page-templates/static-page |
| FAQ | Section **FAQ** (question + category blocks, FAQ schema) | Manual content (no metaobject source, code) | sb/faqs |
| Contact | Section **Contact Form**: Name, Email, Phone, Message + Form item (text, dropdown, radio, checkbox, date, time), required flags, side info/image | **No file upload field**. Shopify contact email only. | sb/contact-form |
| Store locations | **Multiple stores** (one block per store: image, heading, address, details, "Get directions" → Google Maps link). **Map** (one address, Google Maps embed). | **No store-finder search, distance or geolocation, and no multi-pin map** (docs + code) | sb/multiple-stores, sb/map-1 |
| Store pickup selector | Aside section **Store selector**: Store blocks (name, pickup price, pickup time, details, images), header picker, product-card text for ≤50 collections/products | Store data is typed in the theme (not read from Shopify locations). Pickup at checkout is native Shopify local pickup. | ov/store-selector |
| Lookbook | **Shop the look** (hotspots, up to 5 looks), Collection list banner, Video shopping/looping | No dedicated lookbook template | sb/shop-the-look |
| Blog | **Blog page**: tag filter, 1–4 columns, pagination, author/date/excerpt/comment count. **Blog post**: **table of contents** (sticky, left/right), share, comments, microdata. **Side bar** (article: highlight text, product, promo banner, share). Banner image `blog.metafields.custom.image`. | — | page-templates/blog-blog-detail-pages |
| Events | Section **Event calendar** | Manual events | sb/user-guide-event-calendar |
| Footer | Up to 5 columns. Blocks: Menu, Custom text (+ email signup), Image, Newsletter ≤1, Contact, Withdrawal link. Language/currency selectors, payment icons, Follow on Shop, "Powered by" toggle. **Quick links** (footer group). | — | footer/footer, footer/quicklinks |
| Password, 404, gift card | Dedicated templates | — | page-templates/password-page |

## 12. Apps integration

| Where | App blocks |
|---|---|
| Product information, Featured product, Quick view | `@app` blocks |
| Cart, Side cart | `@app` |
| Tabs (`product-tabs`), Flexible area, theme block Item group | `@app` |
| Apps section | `@app` only (any template) |
| App embeds | Standard Shopify app embeds (layout untouched) |
| Vendor-listed partners (docs) | Reviews: Judge.me, Loox, Trustoo, ReviewXpo, Okendo, Stamped, Yotpo, TrustShop (rating via TS › Advanced). Subscriptions: Shopify Subscriptions, Appstle, Seal, Utterbond, Subify, Recurpay. Search: S&D, Searchanise, Boost. Wishlist: Wishlist Guru / Hero / King / Plus. Back in stock: XFlow. Others: BOGOS, Parcel Panel, Willdesk, Chizy. |

## 13. Multi-language, currency, markets

| Feature | How | Limits | Doc |
|---|---|---|---|
| Language selector | Header, Announcement bar, Footer: "Show language selector" | Languages via Settings › Languages (Translate & Adapt for content). Full page refresh. | hd/user-guide-group-section-header-section-language-currency |
| Currency / country selector | Same places: "Show currency selector" (country list → `localization` form) | Needs Shopify Markets with several currencies. **No auto-redirect or geolocation in the theme** (Shopify handles it). | same |
| Currency display | TS › Currency format: "Show currency codes", "Stack market currency values" | — | ts/currency-formats |
| Locales | 31 storefront locale files + RTL support | — | ug/theme-support-language-list |
| Per-market free-shipping threshold | Free-shipping amounts are entered one per line as `COUNTRY:CURRENCY:amount` (e.g. `US:USD:100`) (code) | — | ts/free-shipping-bar |

## Metafields the theme reads (code; namespace.key)

- **Product**: `cart.upsell`, `custom.product_specs`, `custom.set_companions`, `custom.excluded_from_recommendation`,
  `custom.delivery_date_min/max/message` (also on variants), `custom.slot_visibility` (also on variants),
  `custom.vendor_detail_page`, `custom.custom_price_format`, `custom.quick_order_additional`, `shopify.disclosure`,
  `reviews.rating` / `rating_count` (plus Okendo and Loox metafields).
- **Configurable in TS**: label metafields, highlighted-attribute metafields, sibling metafields, the collection-image
  metafield for mega menus, nutrition keys, and grid-filter metaobject references.
- **Other objects**: collection `custom.related_collections`, blog `custom.image`, customer `custom.b2b_approved`.

## Not in Eurus (needs an app or custom work) — verified absent in the 10.4.1 code

| Wish | Status / cheapest path |
|---|---|
| Wishlist / favourites | No code. Use an app (Wishlist Hero/King/Plus/Guru are vendor partners). |
| Shopper "add to compare" across products | No code. Only the merchant-curated **Product comparison table** (≤5 fixed products). App or custom work. |
| Product reviews (collect / show) | Rating display only; needs a reviews app |
| Subscriptions engine | Block only; needs a selling-plan app |
| Loyalty / rewards / referral / affiliate | No code. Use an app. |
| Vehicle / YMM fitment finder, part finder | No code. The Quiz is manual-scoring only. Use an app or custom work. |
| Product configurator with price formula or live preview | Customizable options give inputs + add-on products only. Use an app or custom work. |
| Automatic bundle / tier discounts | Bundle sections, discount bar and complete-the-set only **display** the discount. An admin discount or a discount app is required. |
| Automatic back-in-stock emails | The block only emails the merchant. Use an app (e.g. XFlow). |
| Quote → draft order, quote management | Quote request = contact email only. Use an app (or Shopify B2B draft orders by hand). |
| B2B self-registration that creates a company / auto-approval | The form emails the merchant. Approval by tag/metafield, or native Shopify B2B (Plus; per the team also Basic / Grow / Advanced with new Markets + new customer accounts — check the plan). Shopify Flow / app for automation. |
| Hard price protection for guests (cart/checkout) | Hiding is theme-level. Native Shopify B2B catalogs (see the B2B row above for plans) or an app for real price lists. |
| Delivery time slots, per-day capacity, cut-off per slot | Date picker = dates only. Use an app (date/slot picker). |
| Store locator with search, distance, geolocation or multi-pin map | Multiple stores = list + Google Maps links. Use an app or custom work. |
| Contact / custom forms with file upload, multi-step forms, stored submissions | The contact form has no file field and only sends emails. Use a form app. File upload exists only in product Customizable options (≤5 MB). |
| Pre-order deposits / pay later | Theme pre-order = label + button only. Use a pre-order / selling-plan app. |
| Live Instagram / TikTok feed | Social feeds = manual posts. Use an app (e.g. OT: Easy Instagram Feed). |
| Gift registry, size recommender, AR try-on, live chat, order tracking page | No code. Use an app. |
| Geo/IP language or currency redirect | Not in the theme. Use Shopify Markets settings or an app. |
