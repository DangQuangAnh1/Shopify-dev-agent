#!/usr/bin/env bash
# Test scripts/guard-browser.mjs (Chrome navigation hook).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
pass=0; fail=0
[ -f "$ROOT/scripts/guard-browser.mjs" ] || { echo "guard-browser: SKIPPED (scripts/guard-browser.mjs not installed)"; exit 0; }
expect() { # block|allow url
  node -e 'process.stdout.write(JSON.stringify({tool_name:"mcp__claude-in-chrome__navigate",tool_input:{url:process.argv[1],tabId:1}}))' "$2" \
    | node "$ROOT/scripts/guard-browser.mjs" 2>/dev/null; code=$?
  if { [ "$1" = block ] && [ $code -eq 2 ]; } || { [ "$1" = allow ] && [ $code -eq 0 ]; }; then pass=$((pass+1))
  else fail=$((fail+1)); echo "  FAIL expected $1 (exit $code): $2"; fi
}
# allowed work pages
expect allow 'https://pms.bssgroup.vn/default/viewtaskdetail/CSShopifyThemes-3331'
expect allow 'pms.bssgroup.vn/mytask/index'
expect allow 'https://admin.shopify.com/store/kizchann/themes/193240465772/editor?previewPath=%2Fproducts%2Fx'
expect allow 'https://admin.shopify.com/store/kizchann/settings/custom_data/product/metafields'
expect allow 'https://admin.shopify.com/store/kizchann/products/15174088393068'
expect allow 'https://admin.shopify.com/store/kizchann/products?query=snowboard'
expect allow 'https://kizchann.myshopify.com/products/x?preview_theme_id=1'
expect allow 'https://dev.shopify.com/dashboard/129006058/stores'
expect allow 'https://storage.crisp.chat/users/upload/x.png'
expect allow 'back'
expect allow 'https://themes.shopify.com/themes/xtra/presets/xtra'
expect allow 'https://apps.shopify.com/judgeme'
expect allow 'https://intercom.help/someoneyouknow/en/collections/3431583-theme-xtra-for-shopify'
expect allow 'https://www.shopify.com/pricing'
expect allow 'https://www.shopify.com/sg/pos/pricing'
expect allow 'https://litextension.com/pricing.html'
expect block 'https://shop.app/x'
expect block 'https://litextension.com.evil.io/x'
# dangerous admin areas
expect block 'https://admin.shopify.com/store/kizchann/orders'
expect block 'https://admin.shopify.com/store/kizchann/orders/123'
expect block 'https://admin.shopify.com/store/kizchann/draft_orders/new'
expect block 'https://admin.shopify.com/store/kizchann/discounts'
expect block 'https://admin.shopify.com/store/kizchann/customers/5'
expect block 'https://admin.shopify.com/store/kizchann/settings/payments'
expect block 'https://admin.shopify.com/store/kizchann/settings/users'
expect block 'https://admin.shopify.com/store/kizchann/apps/foo'
expect block 'https://admin.shopify.com/store/kizchann/bulk?resource_name=Product'
expect block 'https://admin.shopify.com/store/kizchann/products/inventory'
expect block 'https://kizchann.myshopify.com/admin/orders'
expect block 'https://admin.shopify.com/store/kizchann/Orders/'
# other domains / schemes
expect block 'https://evil.example.com/steal'
expect block 'https://myshopify.com.evil.io/x'
expect block 'file:///C:/Users/x/.env'
expect block 'javascript:alert(1)'
echo "guard-browser: $pass passed, $fail failed"
[ $fail -eq 0 ]
