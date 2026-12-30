// Keep end-to-end checks out of production analytics, including cross-subdomain
// hops. No tracking ids, contacts or arbitrary query strings are copied.
if (new URLSearchParams(location.search).get('qa') === '1') {
  const sites = new Set(['https://zvladnem.to', 'https://vyklizeni.zvladnem.to', 'https://stehovani.zvladnem.to']);
  for (const link of document.links) {
    const target = new URL(link.href);
    if (!sites.has(target.origin) || link.getAttribute('href').startsWith('#')) continue;
    target.searchParams.set('qa', '1');
    link.href = target.href;
  }
}
