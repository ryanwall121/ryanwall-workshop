// Turn a parsed HTML document into plain facts. This is the only module that touches the DOM,
// so everything downstream (checks, schema, diff) is plain data and easy to test.
//
// The document comes from DOMParser, which builds the tree without running any scripts or
// loading any images, so inspecting a hostile page can't run its code here.

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

function resolve(href, base) {
  if (href == null) return null;
  try { return new URL(href, base).href; } catch { return null; }
}

/** One row per script host. `thirdParty` is false when the host is the page's own. */
export function scriptHosts(srcs, pageHost) {
  const page = String(pageHost || '').replace(/^www\./, '');
  const counts = new Map();
  for (const src of srcs) {
    let host = '';
    try { host = new URL(src).hostname.replace(/^www\./, ''); } catch { continue; }
    if (!host) continue;
    counts.set(host, (counts.get(host) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([host, count]) => ({ host, count, thirdParty: host !== page }))
    .sort((a, b) => b.count - a.count || a.host.localeCompare(b.host));
}

export function extractFacts(doc, pageUrl) {
  const $ = (sel) => doc.querySelector(sel);
  const $$ = (sel) => [...doc.querySelectorAll(sel)];
  const meta = (attr, name) => {
    const el = $$(`meta[${attr}]`).find((m) => m.getAttribute(attr).toLowerCase() === name);
    return el ? clean(el.getAttribute('content')) : null;
  };

  // <base href> changes how every relative link resolves, so honor it like a browser would.
  const base = resolve($('base[href]')?.getAttribute('href'), pageUrl) || pageUrl;
  const host = new URL(pageUrl).hostname.replace(/^www\./, '');
  const isHttps = pageUrl.startsWith('https:');

  const titles = $$('title');
  const descriptions = $$('meta[name]').filter((m) => m.getAttribute('name').toLowerCase() === 'description');
  const canonicals = $$('link[rel]').filter((l) => l.getAttribute('rel').toLowerCase().split(/\s+/).includes('canonical'));

  const headings = $$('h1, h2, h3, h4, h5, h6').map((h) => ({
    level: Number(h.tagName[1]),
    text: clean(h.textContent).slice(0, 200),
  }));

  const images = $$('img').map((img) => ({
    src: resolve(img.getAttribute('src') || img.getAttribute('data-src'), base),
    alt: img.hasAttribute('alt') ? clean(img.getAttribute('alt')) : null,
    hasDims: img.hasAttribute('width') && img.hasAttribute('height'),
    lazy: img.getAttribute('loading') === 'lazy',
  }));

  const links = { internal: 0, external: 0, nofollow: 0, noText: 0, tel: [], total: 0 };
  for (const a of $$('a[href]')) {
    const raw = a.getAttribute('href').trim();
    if (/^tel:/i.test(raw)) { links.tel.push(decodeURIComponent(raw.slice(4))); continue; }
    if (/^(mailto|javascript):|^#/i.test(raw)) continue;
    const href = resolve(raw, base);
    if (!href || !/^https?:/.test(href)) continue;
    links.total++;
    const linkHost = new URL(href).hostname.replace(/^www\./, '');
    if (linkHost === host) links.internal++; else links.external++;
    if ((a.getAttribute('rel') || '').toLowerCase().includes('nofollow')) links.nofollow++;
    const label = clean(a.textContent) || a.getAttribute('aria-label') || a.querySelector('img[alt]')?.getAttribute('alt');
    if (!clean(label)) links.noText++;
  }

  // Scripts in <head> without async/defer/module stop the page from rendering until they load.
  const headScripts = [...(doc.head?.querySelectorAll('script[src]') ?? [])];
  const blockingScripts = headScripts
    .filter((s) => !s.hasAttribute('async') && !s.hasAttribute('defer') && s.getAttribute('type') !== 'module')
    .map((s) => resolve(s.getAttribute('src'), base));
  const scriptSrcs = $$('script[src]').map((s) => resolve(s.getAttribute('src'), base)).filter(Boolean);

  const mixedContent = isHttps
    ? $$('script[src], link[rel~="stylesheet"][href], img[src], iframe[src], source[src], video[src], audio[src]')
        .map((el) => el.getAttribute('src') || el.getAttribute('href'))
        .filter((u) => /^http:\/\//i.test(u || ''))
    : [];

  // Count visible words only: drop script, style and template text from a copy of <body>.
  const body = doc.body?.cloneNode(true);
  body?.querySelectorAll('script, style, noscript, template, svg').forEach((n) => n.remove());
  const bodyText = clean(body?.textContent ?? '');

  return {
    url: pageUrl,
    title: titles.length ? clean(titles[0].textContent) : null,
    titleCount: titles.length,
    description: descriptions.length ? clean(descriptions[0].getAttribute('content')) : null,
    descriptionCount: descriptions.length,
    canonical: canonicals.length ? resolve(canonicals[0].getAttribute('href'), base) : null,
    canonicalCount: canonicals.length,
    robots: meta('name', 'robots'),
    lang: doc.documentElement.getAttribute('lang'),
    viewport: meta('name', 'viewport'),
    charset: !!$('meta[charset]') || !!meta('http-equiv', 'content-type'),
    favicon: !!$('link[rel~="icon"]'),
    headings,
    images,
    links,
    og: {
      title: meta('property', 'og:title'),
      description: meta('property', 'og:description'),
      image: resolve(meta('property', 'og:image'), base),
      url: meta('property', 'og:url'),
      type: meta('property', 'og:type'),
    },
    twitterCard: meta('name', 'twitter:card'),
    hreflang: $$('link[rel="alternate"][hreflang]').map((l) => ({ lang: l.getAttribute('hreflang'), href: resolve(l.getAttribute('href'), base) })),
    jsonLd: $$('script[type="application/ld+json" i]').map((s) => s.textContent),
    microdataTypes: [...new Set($$('[itemtype]').map((el) => el.getAttribute('itemtype').split('/').pop()))],
    scripts: { total: scriptSrcs.length, inline: $$('script:not([src])').length, blocking: blockingScripts, hosts: scriptHosts(scriptSrcs, host) },
    stylesheets: $$('link[rel~="stylesheet"]').length,
    mixedContent,
    wordCount: bodyText ? bodyText.split(' ').length : 0,
  };
}
