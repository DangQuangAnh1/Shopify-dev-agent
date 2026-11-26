// Resolves the store's PRIMARY storefront domain before any password POST or preview load.
//
// Why this exists: a `<handle>.myshopify.com` store with a custom primary domain 301s every
// storefront request to that domain (confirmed real case, FC-250 baharzaf-ebjentvg →
// fotainbeauty.com). The password POST then succeeds on the .myshopify.com host, but its session
// cookie is scoped to that host — the redirected page load lands on the primary domain without it
// and every "section" captured is the password page. Following the redirect once up front and
// using the final host for both the POST and the page load fixes this for every caller.
//
// resolvePrimaryDomain(request, domain) → final hostname (or `domain` unchanged on any error)
//   request: a Playwright APIRequestContext (`context.request`) — same cookie jar as the page.

async function resolvePrimaryDomain(request, domain) {
  try {
    const resp = await request.get(`https://${domain}/`, { timeout: 30000 });
    const host = new URL(resp.url()).hostname;
    if (host && host !== domain) {
      console.error(`Note: ${domain} redirects to primary domain ${host} — using ${host}.`);
      return host;
    }
  } catch (err) {
    console.error(`Warning: could not resolve primary domain for ${domain} (${err.message}) — using it as given.`);
  }
  return domain;
}

module.exports = { resolvePrimaryDomain };
