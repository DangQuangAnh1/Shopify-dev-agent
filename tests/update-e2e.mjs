#!/usr/bin/env node
// End-to-end test of the pipeline on a tiny fake theme:
// vendor repo with tags 1.0.0 → 1.0.1 → 1.1.0, a customized live store on 1.0.1, update to 1.1.0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-agent-e2e-'));
const HOME = path.join(TMP, 'home');
const VENDOR = path.join(TMP, 'vendor');
const LIVE = path.join(TMP, 'live');
const env = { ...process.env, THEME_AGENT_HOME: HOME };

const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env, ...opts });
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${cmd} ${args.join(' ')} -> ${r.status}\n${r.stdout}\n${r.stderr}`);
  return r;
};
const node = (script, ...args) => sh('node', [path.join(TOOL, 'scripts', 'update', script), ...args], { cwd: HOME });
const vgit = (...args) => sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: VENDOR });
const put = (root, files) => {
  for (const [f, c] of Object.entries(files)) {
    const p = path.join(root, f);
    if (c === null) fs.rmSync(p, { force: true });
    else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, c);
    }
  }
};
const j = (o) => JSON.stringify(o, null, 2) + '\n';
const schemaJson = (v, extra = []) => j([{ name: 'theme_info', theme_name: 'Demo', theme_version: v, theme_author: 'BSS' }, { name: 'Colors', settings: [{ type: 'color', id: 'color_primary', label: 'Primary', default: '#000000' }, ...extra] }]);
const step = (s) => console.log(`\n▶ ${s}`);

// ---------- vendor repo ----------
step('build vendor repo with tags 1.0.0, 1.0.1, 1.1.0');
fs.mkdirSync(VENDOR, { recursive: true });
vgit('init', '-q', '-b', 'main');
const S = (files) => Object.fromEntries(Object.entries(files).map(([k, v]) => [`src/${k}`, v]));
const mainProduct = (vendorLine, priceLine, setting) => `<div class="product">
  <h1>{{ product.title }}</h1>
  {%- if section.settings.${setting} -%}
    <p class="vendor">${vendorLine}</p>
  {%- endif -%}
  ${priceLine}
  <div class="description">{{ product.description }}</div>
  {%- for block in section.blocks -%}
    {%- case block.type -%}
      {%- when 'text' -%}<p>{{ block.settings.text }}</p>
    {%- endcase -%}
  {%- endfor -%}
</div>
{% schema %}
{
  "name": "Product",
  "settings": [
    { "type": "checkbox", "id": "${setting}", "label": "Show", "default": false }
  ],
  "blocks": [
    { "type": "text", "name": "Text", "settings": [ { "type": "text", "id": "text", "label": "Text" } ] }
  ]
}
{% endschema %}
`;
const footer = (top, bottom) => `<div class="footer-note">\n  <p>${top}</p>\n  <span>line 2</span>\n  <span>line 3</span>\n  <span>line 4</span>\n  <small>${bottom}</small>\n</div>\n`;
const locale = (extra = '') => `{\n  "general": {\n    "menu": "Menu",\n    "search": "Search",\n    "price": "Price"${extra}\n  }\n}\n`;

put(VENDOR, {
  'README.md': '# Demo theme\n',
  'src/.shopifyignore': 'config/settings_data.json\ntemplates/*.json\nassets/dev-*.js\n',
  ...S({
    'layout/theme.liquid': `<!doctype html>\n<html>\n<head>{{ 'theme.css' | asset_url | stylesheet_tag }}</head>\n<body>\n{% sections 'header-group' %}\n{{ content_for_layout }}\n{% render 'footer-note' %}\n</body>\n</html>\n`,
    'sections/header.liquid': `<header class="header">\n  <a href="/" class="logo">{{ shop.name }}</a>\n  <nav>{% render 'menu' %}</nav>\n</header>\n{% schema %}\n{ "name": "Header", "settings": [] }\n{% endschema %}\n`,
    'sections/header-group.json': j({ type: 'header', name: 'Header group', sections: { header: { type: 'header', settings: {} } }, order: ['header'] }),
    'sections/main-product.liquid': mainProduct('{{ product.vendor }}', `{% render 'price-tag', product: product %}`, 'show_vendor'),
    'snippets/menu.liquid': `<ul>{% for l in linklists.main-menu.links %}<li>{{ l.title }}</li>{% endfor %}</ul>\n`,
    'snippets/price-tag.liquid': `<span class="price">\n  {{ product.price | money }}\n</span>\n{%- comment -%} shared price markup {%- endcomment -%}\n`,
    'snippets/footer-note.liquid': footer('Thanks', 'v1'),
    'assets/theme.css': `.header{display:flex}\n.product{padding:1rem}\n`,
    'assets/dev-helper.js': `console.log('dev only');\n`,
    'config/settings_schema.json': schemaJson('1.0.0'),
    'config/settings_data.json': j({ current: { color_primary: '#000000' } }),
    'templates/index.json': j({ sections: {}, order: [] }),
    'templates/product.json': j({ sections: { main: { type: 'main-product', settings: { show_vendor: false } } }, order: ['main'] }),
    'locales/en.default.json': locale(),
  }),
});
vgit('add', '-A');
vgit('commit', '-qm', 'release 1.0.0');
vgit('tag', '1.0.0');

put(VENDOR, S({ 'assets/theme.css': `.header{display:flex;gap:1rem}\n.product{padding:1rem}\n.fixed{position:fixed}\n`, 'config/settings_schema.json': schemaJson('1.0.1') }));
vgit('commit', '-qam', 'release 1.0.1');
vgit('tag', '1.0.1');
fs.cpSync(path.join(VENDOR, 'src'), LIVE, { recursive: true }); // store installed 1.0.1

put(VENDOR, {
  'src/snippets/price-tag.liquid': null,
  ...S({
    'snippets/price.liquid': `<span class="price">\n  {{ product.price | money }}\n</span>\n{%- comment -%} shared price markup {%- endcomment -%}\n`,
    'sections/header.liquid': `<header class="header">\n  <a href="{{ routes.root_url }}" class="header__logo">{{ shop.name }}</a>\n  <nav>{% render 'menu' %}</nav>\n</header>\n{% schema %}\n{ "name": "Header", "settings": [] }\n{% endschema %}\n`,
    'sections/main-product.liquid': mainProduct('{{ product.vendor | escape }}', `{% render 'price', product: product %}`, 'show_brand'),
    'snippets/footer-note.liquid': footer('Thanks', 'v1.1'),
    'assets/theme.css': `.header{display:flex;gap:1rem}\n.product{padding:1rem}\n`, // utility .fixed purged from the new build
    'config/settings_schema.json': schemaJson('1.1.0', [{ type: 'color', id: 'color_secondary', label: 'Secondary', default: '#ffffff' }]),
    'templates/product.json': j({ sections: { main: { type: 'main-product', settings: { show_brand: true } } }, order: ['main'] }),
    'locales/en.default.json': locale(',\n    "cart": "Cart"'),
  }),
});
vgit('add', '-A');
vgit('commit', '-qm', 'release 1.1.0');
vgit('tag', '1.1.0');

// ---------- live store theme (1.0.1 + customizations), as pulled by Shopify CLI ----------
step('build live theme: 1.0.1 + customizations, with CRLF / reformatted JSON noise');
fs.rmSync(path.join(LIVE, '.shopifyignore'));
put(LIVE, {
  'assets/dev-helper.js': null, // never pushed (shopifyignore)
  'assets/theme.css': `.header{display:flex;gap:1rem}\r\n.product{padding:1rem}\r\n.fixed{position:fixed}\r\n`, // CRLF noise only
  'sections/header.liquid': `<header class="header">\n  {%- comment -%}BSS-CUSTOM: CUS-001 logo class{%- endcomment -%}\n  <a href="/" class="logo logo--bss">{{ shop.name }}</a>\n  <nav>{% render 'menu' %}</nav>\n</header>\n{% schema %}\n{ "name": "Header", "settings": [] }\n{% endschema %}\n`,
  'sections/main-product.liquid': mainProduct('{{ product.vendor }}', `{% render 'price-tag', product: product %}`, 'show_vendor').replace('{%- endfor -%}\n', `{%- endfor -%}\n  {% render 'bss-sticky-atc', product: product %}\n`),
  'snippets/bss-sticky-atc.liquid': `<div class="bss-sticky-atc fixed">{% render 'price-tag', product: product %}</div>\n`,
  'assets/bss-custom.css': `.bss-sticky-atc{position:fixed;bottom:0}\n`,
  'snippets/footer-note.liquid': footer('Thanks for shopping with ACME', 'v1'),
  'config/settings_data.json': `/*\r\n * IMPORTANT: The contents of this file are auto-generated.\r\n */\r\n{"current":{"color_primary":"#ff0000"}}`,
  'templates/product.json': JSON.stringify({ sections: { main: { type: 'main-product', settings: { show_vendor: true }, blocks: { t1: { type: 'text', settings: { text: 'Free ship' } } }, block_order: ['t1'] } }, order: ['main'] }),
  'locales/en.default.json': `{"general":{"menu":"Main menu","search":"Search","price":"Price"}}`,
});

// ---------- pipeline: one command, then resolve, then finalize ----------
put(HOME, {
  'config/themes.json': j({ demo: { vendorRepo: VENDOR, srcDir: 'src', workspace: 'workspaces/demo', pushExclude: ['assets/dev-*.js'], buildOutputs: ['assets/theme.css'] } }),
  'themes/demo/migrations/1.0.1_to_1.1.0.json': j({ sectionSettings: [{ sectionType: 'main-product', from: 'show_vendor', to: 'show_brand' }] }),
});
const REPO = path.join(HOME, 'workspaces/demo/repo');
const WT = path.join(HOME, 'workspaces/demo/stores/acme');
const g = (...args) => sh('git', args, { cwd: WT }).stdout.trim();
const run = (script, ...args) => sh('node', [path.join(TOOL, 'scripts', 'update', script), ...args], { cwd: HOME, allowFail: true });

step('update.mjs --store=acme --theme=111 --version=1.1.0 (with a pre-pulled folder)');
const up = run('update.mjs', '--store=acme', '--theme=111', '--version=1.1.0', '--pulled', LIVE);
console.log(up.stdout, up.stderr);
assert.equal(up.status, 0);
assert.match(up.stdout, /Theme: Demo 1\.0\.1/);
assert.match(up.stdout, /\| 1\.0\.1 \| .* \| closest, declared \|/, 'detected base is the declared 1.0.1');
const customFiles = sh('git', ['diff', '--name-only', '1.0.1', 'store/acme'], { cwd: REPO }).stdout.trim().split('\n').sort();
assert.deepEqual(customFiles, [
  'src/assets/bss-custom.css',
  'src/config/settings_data.json',
  'src/locales/en.default.json',
  'src/sections/header.liquid',
  'src/sections/main-product.liquid',
  'src/snippets/bss-sticky-atc.liquid',
  'src/snippets/footer-note.liquid',
  'src/templates/product.json',
], 'diff vs base must contain only real customizations (no CRLF noise, dev-only file kept)');
assert.equal(sh('git', ['diff', '1.0.1', 'store/acme', '--', 'src/locales/en.default.json'], { cwd: REPO }).stdout.split('\n').filter((l) => /^[+-]\s/.test(l)).length, 2, 'reformatted locale JSON reduced to a 1-line change');

const analysis = JSON.parse(fs.readFileSync(path.join(HOME, 'stores/acme/updates/1.1.0/analysis.json'), 'utf8'));
const cat = (p) => analysis.items.find((i) => i.path === `src/${p}`)?.category;
assert.equal(cat('sections/header.liquid'), 'conflict');
assert.equal(cat('sections/main-product.liquid'), 'merged-review');
assert.equal(cat('snippets/footer-note.liquid'), 'merged-review');
assert.equal(cat('snippets/bss-sticky-atc.liquid'), 'store-added');
assert.equal(cat('config/settings_data.json'), 'data-kept');
assert.equal(cat('templates/product.json'), 'data-kept');
assert.deepEqual(analysis.items.find((i) => i.path === 'src/sections/header.liquid').markers, ['CUS-001']);
const merged = (p) => fs.readFileSync(path.join(WT, 'src', p), 'utf8');
assert.match(merged('sections/main-product.liquid'), /render 'bss-sticky-atc'/, 'store insertion carried');
assert.match(merged('sections/main-product.liquid'), /render 'price', product/, 'vendor change applied');
assert.match(merged('snippets/footer-note.liquid'), /ACME[\s\S]*v1\.1/, 'both sides merged');
assert.match(merged('config/settings_data.json'), /#ff0000/, 'merchant settings kept');
assert.match(up.stdout, /"show_vendor" → "show_brand"/, 'shared data rename rules applied automatically');
const productJson = JSON.parse(merged('templates/product.json'));
assert.equal(productJson.sections.main.settings.show_brand, true, 'merchant value preserved under new id');
assert.equal(productJson.sections.main.blocks.t1.settings.text, 'Free ship');
assert.match(up.stdout, /CONFLICT_MARKER/);
assert.match(up.stdout, /MISSING_SNIPPET .*bss-sticky-atc.*price-tag/, 'custom snippet references renamed vendor snippet');
assert.match(up.stdout, /CSS_CLASS_PURGED .*bss-sticky-atc.*"fixed"/, 'utility class purged from the new CSS build');

step('guards: re-running without --fresh, finalizing with conflicts');
// --pull (alias of --theme) and no --version: the target defaults to the latest vendor tag (1.1.0)
const again = run('update.mjs', '--store=acme', '--pull=111', '--pulled', LIVE);
assert.match(again.stdout, /latest demo tag 1\.1\.0/);
assert.match(again.stderr, /already exists[\s\S]*--fresh/);
const early = run('finalize.mjs', '--store=acme');
assert.equal(early.status, 1);
assert.match(early.stderr, /unresolved conflicts:[\s\S]*header\.liquid/);

step('agent-style resolution: re-apply intent on new code');
put(WT, {
  'src/sections/header.liquid': `<header class="header">\n  {%- comment -%}BSS-CUSTOM: CUS-001 logo class{%- endcomment -%}\n  <a href="{{ routes.root_url }}" class="header__logo logo--bss">{{ shop.name }}</a>\n  <nav>{% render 'menu' %}</nav>\n</header>\n{% schema %}\n{ "name": "Header", "settings": [] }\n{% endschema %}\n`,
  'src/snippets/bss-sticky-atc.liquid': `<div class="bss-sticky-atc fixed">{% render 'price', product: product %}</div>\n`,
  'src/assets/bss-custom.css': `.bss-sticky-atc{position:fixed;bottom:0}\n.fixed{position:fixed}\n`,
});
g('add', 'src/sections/header.liquid');

step('carry-over check: detects a dropped customization');
const headerResolved = merged('sections/header.liquid');
put(WT, { 'src/sections/header.liquid': sh('git', ['show', '1.1.0:src/sections/header.liquid'], { cwd: WT }).stdout });
const co = run('check-carryover.mjs', '--store=acme');
console.log(co.stdout);
assert.equal(co.status, 1);
assert.match(co.stdout, /DROPPED\s+src\/sections\/header\.liquid/);
assert.equal(run('finalize.mjs', '--store=acme').status, 1, 'finalize refuses when a customization is lost');
put(WT, { 'src/sections/header.liquid': headerResolved });

step('finalize → ready-to-push folder');
const fin = run('finalize.mjs', '--store=acme');
console.log(fin.stdout, fin.stderr);
assert.equal(fin.status, 0);
assert.match(fin.stdout, /0 error\(s\), 0 warning\(s\)/);
const out = path.join(HOME, 'output/acme-1.1.0');
assert.ok(fs.existsSync(path.join(out, 'config/settings_data.json')), 'output includes data files despite .shopifyignore');
assert.ok(fs.existsSync(path.join(out, 'templates/product.json')));
assert.ok(!fs.existsSync(path.join(out, 'assets/dev-helper.js')), 'pushExclude respected');
assert.ok(!fs.existsSync(path.join(out, '.shopifyignore')));
assert.match(fs.readFileSync(path.join(out, 'sections/header.liquid'), 'utf8'), /routes\.root_url[^\n]*logo--bss/, 'new vendor code + customization');
assert.match(fin.stdout, /shopify theme push --store acme\.myshopify\.com --path ".*acme-1\.1\.0" --unpublished/);
assert.equal(sh('git', ['merge-base', '--is-ancestor', '1.1.0', 'update/acme/1.1.0'], { cwd: REPO, allowFail: true }).status, 0, 'merge committed');

step('review page');
assert.match(fin.stdout, /Review page: stores\/acme\/updates\/1\.1\.0\/review\.html/, 'finalize builds the review page');
put(path.join(HOME, 'stores/acme/updates/1.1.0'), { 'review-notes.json': j({ summary: 'test', after: { 'sections/header.liquid': { cus: 'CUS-001', text: 'logo class </script> kept' } } }) });
const rv = node('review.mjs', '--store=acme');
assert.match(rv.stdout, /1 notes/);
const page = fs.readFileSync(path.join(HOME, 'stores/acme/updates/1.1.0/review.html'), 'utf8');
assert.match(page, /^<title>acme 1\.1\.0 Review<\/title>/);
assert.equal(page.match(/<\/script>/g).length, 1, 'diff and note content cannot close the page script');
const pageJs = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));
const R = new Function(pageJs.slice(0, pageJs.indexOf('const M =')) + 'return R;')();
assert.match(R.diffs.before, /diff --git a\/src\/sections\/header\.liquid/);
assert.match(R.diffs.after, /logo--bss/);
assert.equal(R.notes.after['sections/header.liquid'].text, 'logo class </script> kept');

step('vendor-diff');
console.log(node('vendor-diff.mjs', '--theme', 'demo', '--from', '1.0.1', '--to', '1.1.0').stdout);
const notes = fs.readFileSync(path.join(HOME, 'themes/demo/version-notes/1.0.1_to_1.1.0.md'), 'utf8');
assert.match(notes, /price-tag\.liquid` → `src\/snippets\/price\.liquid|price-tag/);
assert.match(notes, /settings removed: `show_vendor`/);

// (The Shopify/vendor guard is the project hook .claude/hooks/guard-shopify.sh, tested by tests/test-guard.sh.)

step('push target: Shopify updated copy');
const { updatedCopies } = await import(new URL('../scripts/update/lib/shopify.mjs', import.meta.url));
const copies = updatedCopies(
  [
    { id: 1, name: 'Updated copy of backup LIVE 26/10', role: 'unpublished' },
    { id: 2, name: 'Updated copy of Old Eurus Version with October 2...', role: 'unpublished' }, // name cut by the CLI
    { id: 3, name: 'Copy of Updated copy of backup LIVE 26/10', role: 'unpublished' },
    { id: 4, name: 'Updated copy of backup LIVE 26/10', role: 'live' },
    { id: 5, name: 'Updated copy of backup LIVE 26/10', role: 'unpublished', processing: true },
    { id: 6, name: 'Updated copy of Other theme', role: 'unpublished' },
  ],
  ['backup LIVE 26/10', 'Old Eurus Version with October 2026 updates']
);
assert.deepEqual(copies.map((t) => t.id), [1, 2]);

fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n✅ e2e passed');
