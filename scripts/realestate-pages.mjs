// Pure helpers for scripts/sync-realestate.mjs, kept in their own file so tests can import
// them without running a sync.
//
// The tools are written for the WealthBuilders repo, so their <head> has no search or share
// tags. addHead() fills those in on the copies served here: title, description, canonical,
// share card, icons and structured data. It is safe to run twice.

const ORIGIN = 'https://realestate.ryanwallworkshop.com';

// Folder in wealthbuilders-tools -> folder (and URL path) on this site.
// The market map is published here as "Housing Market Map" (Ryan, 2026-12-07); /map/ redirects (see _redirects).
// The old standalone calculator (apps/calculator there) is retired: /calculator/ redirects to the toolkit,
// whose deal analyzer replaced it and reads the same #zip-80817 style links.
export const TOOLS = { map: 'housing-market-map', toolkit: 'toolkit', 'triple-x': 'triple-x' };

// Folders inside a tool that are never copied here. data-src is the map pipeline's full-size output;
// the page only loads the optimized copies in data/.
export const SKIP_DIRS = new Set(['data-src']);

// Cloudflare refuses to deploy any single file over 25 MiB.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const PATHS = Object.values(TOOLS).join('|');

// Each tool was first published as a claude.ai artifact; these are those artifact ids.
const ARTIFACTS = {
  FqFjnPjhkGZaSTfsMMzWnR: '/housing-market-map/',
  SFsSKHq7vVT16kaupjj7Ws: '/toolkit/',
  '5pP34vLzTJEzVm1QUDFG35': '/triple-x/',
};

/** Rewrite artifact links and old paths to this site's paths, and apply the site's names. Safe to run twice. */
export function rewriteLinks(text) {
  let out = text;
  for (const [id, path] of Object.entries(ARTIFACTS)) {
    // https://claude.ai/artifact/<id>#debt -> /toolkit/#debt
    out = out.replaceAll(`https://claude.ai/artifact/${id}`, path);
  }
  // The source repo links to the map as /map/; here it lives at /housing-market-map/.
  out = out.replace(/(["'`])\/map\//g, '$1/housing-market-map/');
  // The map's "Copy link" button pastes PUB + '#metro-...'. It has to be a full URL to work when pasted elsewhere.
  out = out.replace(/const PUB='\/housing-market-map\/'/, `const PUB='${ORIGIN}/housing-market-map/'`);
  // Links between the tools now stay on this site, so they no longer need a new tab.
  out = out.replace(new RegExp(`(<a\\b[^>]*href="\\/(?:${PATHS})\\/[^"]*")\\s+target="_blank"(?:\\s+rel="noopener")?`, 'g'), '$1');
  // Drop the "opens elsewhere" arrow from those links: as plain text, in a <small>, or in a JS link object.
  out = out.replace(new RegExp(`<a\\b[^>]*href="\\/(?:${PATHS})\\/[^"]*"[^>]*>[\\s\\S]*?<\\/a>`, 'g'),
    (a) => a.replace(/\s*<small aria-hidden="true">↗<\/small>/g, '').replace(/\s*↗/g, ''));
  out = out.replace(new RegExp(`(href: '\\/(?:${PATHS})\\/[^']*'[^}]*?text: '[^']*?)\\s*↗'`, 'g'), "$1'");
  // Triple X can save to a claude.ai account when it runs as an artifact. Here it always saves to the browser.
  out = out.replace(' Sign in to claude.ai to keep your months across devices.', '');
  // The map's name here.
  out = out.replace('<h1>Count the cost before you build</h1>', '<h1>Housing Market Map</h1>');
  out = out.replaceAll('Count the Cost map', 'Housing Market Map').replaceAll('Count the Cost', 'Housing Market Map');
  // The nav buttons and the toolkit's "Still choosing where to buy?" card call it "Market map".
  out = out.replaceAll('<span class="lg">Market map</span>', '<span class="lg">Housing Market Map</span>');
  out = out.replace('The market map compares', 'The Housing Market Map compares').replace('Open the market map', 'Open the Housing Market Map');
  return out;
}

const BAR_START = '<!-- workshop-bar -->';
const BAR_END = '<!-- /workshop-bar -->';
// A thin strip above each tool's own header: a breadcrumb back to the hub and the main site on the
// left, and the workshop's main links on the right. It is added here, not in wealthbuilders-tools,
// so the WealthBuilders copies of the tools never show it.
// It stays one line at every width (narrow screens drop links instead of wrapping), so it never
// takes more height from the map than it did as a breadcrumb alone.
// Styles are inline in the block so it works with any tool's stylesheet; class names are prefixed to avoid collisions.
const BAR = `${BAR_START}
<style>.rww-bar{background:#14181f;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:8px max(4vw,16px)}.rww-bar-in{display:flex;justify-content:space-between;align-items:center;gap:8px 24px;margin:0 auto;max-width:1240px}.rww-bar ol,.rww-bar ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px 8px}.rww-bar ul{flex-wrap:nowrap;gap:18px;white-space:nowrap}.rww-bar ol li+li::before{content:"/";color:#8b93a3;margin-right:8px}.rww-bar a{color:#e8e4dc;text-decoration:none}.rww-bar ul a{color:#b9bfca}.rww-bar a:hover{color:#fff;text-decoration:underline}.rww-bar a:focus-visible{outline:2px solid #f0875f;outline-offset:2px;border-radius:3px}@media (max-width:40rem){.rww-wide{display:none}}@media (max-width:23rem){.rww-links{display:none}}@media print{.rww-bar{display:none}}</style>
<div class="rww-bar"><div class="rww-bar-in"><nav aria-label="Breadcrumb"><ol><li><a href="https://ryanwallworkshop.com/">Ryan Wall Workshop</a></li><li><a href="/">Real Estate Tools</a></li></ol></nav><nav class="rww-links" aria-label="Ryan Wall Workshop"><ul><li><a href="https://ryanwallworkshop.com/#tools">All tools</a></li><li class="rww-wide"><a href="https://ryanwallworkshop.com/case-studies/">Case studies</a></li><li class="rww-wide"><a href="https://ryanwallworkshop.com/#about">About</a></li></ul></nav></div></div>
${BAR_END}`;

/** Put the workshop breadcrumb bar at the top of <body>. Safe to run twice. */
export function addSiteBar(html) {
  let out = html;
  const s = out.indexOf(BAR_START);
  if (s !== -1) out = out.slice(0, s) + out.slice(out.indexOf(BAR_END) + BAR_END.length).replace(/^\n/, '');
  return out.replace(/(<body[^>]*>\r?\n?)/, `$1${BAR}\n`);
}

// Titles stay under 60 characters so Google shows them whole. Descriptions follow the cards on the Real Estate Tools hub page. Keep them under ~155 characters.
export const TOOL_META = {
  'housing-market-map': {
    name: 'Housing Market Map',
    title: 'Housing Market Map: US Rental Markets by Metro and Zip',
    description: 'Every US metro, county, city and zip colored by price to income, rent to price, 1% deal odds, supply, taxes, job growth and insurance.',
  },
  toolkit: {
    name: 'Stewardship Toolkit',
    title: 'Stewardship Toolkit: Rental and Debt Calculators',
    description: 'Rental deal analyzer, BRRRR, debt snowball, wealth projection, freedom number, refinance break-even, rent vs. buy and house hack calculators.',
  },
  'triple-x': {
    name: 'Triple X Factor planner',
    title: 'Triple X Factor Planner | Real Estate Tools',
    description: "Plan the three crossovers from Billy Epperhart's teaching and track your months against the plan. Saved in your browser.",
  },
};

const START = '<!-- workshop-head: added by scripts/sync-realestate.mjs -->';
const END = '<!-- /workshop-head -->';

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function headBlock(tool) {
  const m = TOOL_META[tool];
  if (!m) throw new Error(`No TOOL_META for "${tool}"`);
  const url = `${ORIGIN}/${tool}/`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: m.name,
    url,
    description: m.description,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    isPartOf: { '@type': 'WebSite', name: 'Real Estate Tools', url: `${ORIGIN}/` },
    author: { '@id': 'https://ryanwallworkshop.com/#ryan', '@type': 'Person', name: 'Ryan Wall', url: 'https://ryanwallworkshop.com/' },
  };
  return [
    START,
    `<meta name="description" content="${attr(m.description)}">`,
    `<link rel="canonical" href="${url}">`,
    '<meta name="author" content="Ryan Wall">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Ryan Wall Workshop">',
    `<meta property="og:title" content="${attr(m.name)}">`,
    `<meta property="og:description" content="${attr(m.description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${url}og.png">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${attr(m.name)} on Ryan Wall Workshop">`,
    '<meta name="twitter:card" content="summary_large_image">',
    '<link rel="icon" href="/favicon.ico" sizes="32x32">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    '<meta name="theme-color" content="#f6f3ee" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="#16181d" media="(prefers-color-scheme: dark)">',
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    END,
  ].join('\n');
}

/** Insert (or replace) the workshop head block and give the page a descriptive <title>. */
export function addHead(html, tool) {
  const m = TOOL_META[tool];
  let out = html;
  const s = out.indexOf(START);
  if (s !== -1) out = out.slice(0, s) + out.slice(out.indexOf(END) + END.length).replace(/^\n/, '');
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${m.title.replace(/&/g, '&amp;')}</title>`);
  // Right after <title> so it sits before the font and script tags.
  out = out.replace(/(<title>[^<]*<\/title>\r?\n?)/, `$1${headBlock(tool)}\n`);
  return out;
}
