// Lighthouse CI settings. CI runs this once per site:  SITE=home npx @lhci/cli autorun
// Each page loads 3 times on a simulated mid-range phone and the middle run counts, since one run can be noisy.
const site = process.env.SITE || 'home';
const pages = {
  home: ['/', '/case-studies/', '/case-studies/homepage-speed/', '/case-studies/slow-database-query/', '/templates/article/', '/playground/just-one-more-script/'],
  seotools: ['/', '/page-inspector/', '/local-business-schema/', '/redirect-mapper/'],
  realestate: ['/', '/housing-market-map/', '/toolkit/', '/triple-x/'],
  // Built by Vite: run npm run build:components first (CI does).
  components: ['/', '/accordion/', '/tabs/', '/dialog/', '/cta-card/', '/testing/', '/wordpress/'],
};

// The bar every page has to clear. Scores run 0 to 1; the timing limits are Google's "good" Core Web Vitals lines.
const strict = {
  'categories:performance': ['error', { minScore: 0.9 }],
  'categories:accessibility': ['error', { minScore: 0.95 }],
  'categories:best-practices': ['error', { minScore: 0.9 }],
  'categories:seo': ['error', { minScore: 0.9 }],
  'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
  'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
  'total-blocking-time': ['error', { maxNumericValue: 200 }],
};

// Known problems, written down instead of hidden. These pages fail the speed bar today (see
// docs/github-standards.md, "Known exceptions"). They warn instead of fail until each gets its own fix,
// and accessibility, best practices and SEO still have to pass.
const knownSlow = {
  ...strict,
  'categories:performance': ['warn', { minScore: 0.9 }],
  'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
  'cumulative-layout-shift': ['warn', { maxNumericValue: 0.1 }],
  'total-blocking-time': ['warn', { maxNumericValue: 200 }],
};

module.exports = {
  ci: {
    collect: {
      staticDistDir: `apps/${site}/public`,
      url: pages[site].map((p) => `http://localhost${p}`),
      numberOfRuns: 3,
      settings: { chromeFlags: '--no-sandbox --headless=new' },
    },
    assert: {
      assertMatrix: [
        { matchingUrlPattern: '/(housing-market-map|triple-x)/$', assertions: knownSlow },
        { matchingUrlPattern: '^(?!.*/(housing-market-map|triple-x)/$).*', assertions: strict },
      ],
    },
    // Reports go to Google's free public storage for 7 days, so the CI log links to the full report.
    upload: { target: 'temporary-public-storage' },
  },
};
