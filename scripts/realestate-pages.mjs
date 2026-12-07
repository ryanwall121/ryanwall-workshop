// Pure helpers for scripts/sync-realestate.mjs, kept in their own file so tests can import
// them without running a sync.
//
// The tools are written for the WealthBuilders repo, so their <head> has no search or share
// tags. addHead() fills those in on the copies served here: title, description, canonical,
// share card, icons and structured data. It is safe to run twice.

const ORIGIN = 'https://realestate.ryanwallworkshop.com';

// Titles stay under 60 characters so Google shows them whole. Descriptions follow the cards on the Real Estate Tools hub page. Keep them under ~155 characters.
export const TOOL_META = {
  map: {
    name: 'Count the Cost',
    title: 'Count the Cost: US Rental Market Map | Real Estate Tools',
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
  calculator: {
    name: 'Run the Numbers',
    title: 'Run the Numbers: Rental Cash Flow Calculator',
    description: 'Rental cash flow calculator that autofills price, rent, tax and insurance by zip, county, metro or city.',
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
  out = out.replace(/(<title>[^<]*<\/title>\n?)/, `$1${headBlock(tool)}\n`);
  return out;
}
