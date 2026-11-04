# Store content via the Admin GraphQL API (Chrome, admin tab)

For requests that ask to create / change **pages, menus, collections, files, metafields, metaobjects**.
The agent calls the Admin GraphQL API from an open `admin.shopify.com/store/<store>/…` tab with the BOT's own
session — no clicking through the UI, no app, no token. Verified on the dev store.
A PreToolUse hook runs `scripts/guard-admin-api.mjs` on every page script: only the mutations listed below pass.

## Allowed
| Data | Mutations | Limits (CLAUDE.md hard rules) |
|---|---|---|
| Menus | `menuCreate`, `menuUpdate` | nested items (3 levels); edit ≤ 5 items per task |
| Pages | `pageCreate`, `pageUpdate` | `isPublished: true` unless the request says draft/hidden |
| Collections | `collectionCreate`, `collectionUpdate`, `collectionAddProducts(V2)`, `collectionReorderProducts`, `publishablePublish` (collections only, Online Store) | manual collections; never `ruleSet`; never unpublish |
| Files | `stagedUploadsCreate`, `fileCreate`, `fileUpdate` | only files from the request (`jobs/<JOB>/input/`) |
| Metafields / metaobjects | `metafieldsSet`, `metafieldDefinition*`, `metaobjectDefinition*`, `metaobjectCreate/Update/Upsert` | values on ≤ 5 items |
Everything else (products, prices, inventory, orders, customers, discounts, publishing, any `…Delete`) is blocked.

## 1. Helper (once per tab)
Open any admin page of the store (e.g. `…/store/<store>/content/menus`), then `javascript_tool`:
```js
const csrf = (document.documentElement.outerHTML.match(/csrfToken\\?"\s*:\s*\\?"([^"\\]+)/) || [])[1];
const store = location.pathname.split('/')[2];
window.adminGql = async (query, variables = {}) => {
  const op = (query.match(/(?:query|mutation)\s+(\w+)/) || [])[1] || 'Agent';
  const type = /^\s*mutation/.test(query) ? 'mutation' : 'query';
  const r = await fetch(`/api/shopify/${store}?operation=${op}&type=${type}`, { method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', 'x-csrf-token': csrf },
    body: JSON.stringify({ operationName: op, query, variables }) });
  return r.json();
};
!!csrf
```
- Never return or print the token. `{"error":"CSRF"}` / 403 → reload the tab and run the helper again.
- Give every operation a name (`mutation AgentMenuUpdate(…)`); write mutations as literal strings (the guard reads them).
- The admin uses its own API version: a field error ("Selections can't be made on scalars…") → drop that field or check
  it with `query { __type(name: "Collection") { fields { name } } }`.
- Always read `userErrors` (and `errors`) — a mutation can return 200 with nothing changed.

## 2. Back up before every change
Read the object first and save it to `jobs/<JOB>/admin-changes.json` (Write tool) before the mutation:
`[{ "type": "menu", "id": "…", "handle": "…", "before": {…}, "after": {…}, "at": "<ISO>" }]`.
The reply says what changed; the file lets a dev restore it.

## 3. Menus (items nest up to 3 levels)
`menuUpdate` **replaces the whole item tree**: read it with ids, change the copy, send everything back with the ids
(items without an id are created, items left out are deleted — never leave one out unless the request says so).
```js
const F = 'id title type url resourceId tags';
const m = await adminGql(`query AgentMenu($id: ID!) { menu(id: $id) { id title handle items { ${F} items { ${F} items { ${F} } } } } }`, { id });
// find a menu: query AgentMenus { menus(first: 50) { nodes { id title handle } } }
const toInput = (it) => ({ id: it.id, title: it.title, type: it.type, url: it.url, resourceId: it.resourceId, tags: it.tags, items: (it.items || []).map(toInput) });
const items = m.data.menu.items.map(toInput);
// …edit items: rename, add { title, type: 'HTTP', url: '/collections/sale' } (or type COLLECTION/PAGE/PRODUCT + resourceId), add children in .items, reorder…
await adminGql(`mutation AgentMenuUpdate($id: ID!, $title: String!, $handle: String, $items: [MenuItemUpdateInput!]!) {
  menuUpdate(id: $id, title: $title, handle: $handle, items: $items) { menu { id items { title items { title items { title } } } } userErrors { field message } } }`,
  { id: m.data.menu.id, title: m.data.menu.title, handle: m.data.menu.handle, items });
```
New menu: `menuCreate(title, handle, items: [MenuItemCreateInput!]!)` (same item shape, no ids).

## 4. Upload a file from `jobs/<JOB>/input/` (images, video, PDF)
1. Put a file input on the page (`javascript_tool`):
   `const el = document.createElement('input'); el.type = 'file'; el.id = 'agent-upload'; el.multiple = true; document.body.appendChild(el);`
2. `find` "file input" → its ref → `file_upload` with the long absolute path
   (`C:/Users/<user>/Downloads/Omni Agent/jobs/<JOB>/input/<file>`; ≤ 10 MB per call).
3. Upload and wait for the CDN URL:
```js
const f = document.getElementById('agent-upload').files[0];
const st = await adminGql(`mutation AgentStaged($input: [StagedUploadInput!]!) { stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { message } } }`,
  { input: [{ filename: f.name, mimeType: f.type, resource: f.type.startsWith('image/') ? 'IMAGE' : f.type.startsWith('video/') ? 'VIDEO' : 'FILE', httpMethod: 'POST', fileSize: String(f.size) }] });
const t = st.data.stagedUploadsCreate.stagedTargets[0];
const fd = new FormData(); t.parameters.forEach((p) => fd.append(p.name, p.value)); fd.append('file', f);
await fetch(t.url, { method: 'POST', body: fd });                       // 201 = uploaded
const fc = await adminGql(`mutation AgentFileCreate($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id fileStatus } userErrors { message } } }`,
  { files: [{ originalSource: t.resourceUrl, contentType: f.type.startsWith('image/') ? 'IMAGE' : f.type.startsWith('video/') ? 'VIDEO' : 'FILE', alt: '<alt from the request>' }] });
// poll: query AgentFile($id: ID!) { node(id: $id) { ... on MediaImage { fileStatus image { url } } ... on GenericFile { fileStatus url } ... on Video { fileStatus } } }
```
The CDN URL (`https://cdn.shopify.com/s/files/…`) is what pages, collections and theme settings use.

## 5. Pages
```js
await adminGql(`mutation AgentPageCreate($page: PageCreateInput!) { pageCreate(page: $page) { page { id handle isPublished } userErrors { field message } } }`,
  { page: { title, body: '<p>…</p><p><img src="<CDN url>" alt="…"></p>', isPublished: true, templateSuffix: null } });
// edit: pageUpdate(id, page: { title, body, isPublished, templateSuffix }) — back up the old body first
```

## 6. Collections (manual)
```js
await adminGql(`mutation AgentCollectionCreate($input: CollectionInput!) { collectionCreate(input: $input) { collection { id handle image { url } productsCount } userErrors { field message } } }`,
  { input: { title, descriptionHtml, image: { src: '<CDN url>', altText }, products: [productIds…], templateSuffix } });
// image / text on an existing one: collectionUpdate(input: { id, image: { src, altText }, descriptionHtml })
// product ids: query AgentProducts { products(first: 20, query: "title:'…'") { nodes { id title } } }
```
A new collection is on no sales channel → publish it to the Online Store (unless the request says hidden). Write the
collection gid literally in the script (the guard only lets `publishablePublish` through for collections):
```js
const pubs = await adminGql(`query AgentPublications { publications(first: 20) { nodes { id name } } }`);
const online = pubs.data.publications.nodes.find((p) => /online store/i.test(p.name));
await adminGql(`mutation AgentPublish($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { field message } } }`,
  { id: 'gid://shopify/Collection/<id>', input: [{ publicationId: online.id }] });
```
`productsCount` updates a few seconds after the mutation.

## 7. Check and report
- Storefront: `/pages/<handle>`, `/collections/<handle>` (published only), the menu where the theme shows it
  (header/footer setting) — `shot.mjs` → Drive. Password-protected storefront → Chrome
  `admin.shopify.com/store/<store>/themes/current/editor?previewPath=%2Fpages%2F<handle>` (live theme preview, view only)
  → `computer` `zoom` + `save_to_disk`. Hidden items: screenshot the admin page instead.
- Reply "Xử lý": one line per object — type, title/handle, what changed, admin link
  (`https://admin.shopify.com/store/<store>/content/menus/<id>`, `/pages/<id>`, `/collections/<id>`, `/content/files`);
  "- Lưu ý: thay đổi trong admin đã có hiệu lực ngay; bản trước lưu ở jobs/<JOB>/admin-changes.json".
