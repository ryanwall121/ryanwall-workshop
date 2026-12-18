// A sample report, so a first-time visitor can see what the inspector does before typing a URL.
// The page below is made up (".example" domains and a 555 phone number can't belong to anyone).
// It has the problems the inspector looks for planted in it: a skipped heading level, a phone
// number that differs from the schema, an image without alt text, an http image on an https page,
// a render-blocking script, a relative og:image and a JSON-LD block with a syntax error.
// The response around it has the same shape the Worker returns (src/worker.js), so the report
// runs through exactly the same checks as a real one. Nothing is fetched.

export const SAMPLE_URL = 'http://peak-roofing.example/roof-repair';
const FINAL_URL = 'https://peak-roofing.example/roof-repair/';

const body = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Roof Repair in Colorado Springs | Peak Example Roofing</title>
  <meta name="description" content="Hail damage, leaks and full replacements across Colorado Springs and Monument. Free inspections, insurance claim help, and a crew that shows up when it says it will.">
  <link rel="canonical" href="https://peak-roofing.example/roof-repair/">
  <meta property="og:title" content="Roof Repair in Colorado Springs">
  <meta property="og:image" content="/img/og.jpg">
  <script src="https://cdn.example/jquery.js"></script>
  <script src="/js/app.js" defer></script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RoofingContractor",
        "name": "Peak Example Roofing",
        "telephone": "+1 (719) 555-0100",
        "address": { "@type": "PostalAddress", "streetAddress": "1 Main St", "addressLocality": "Colorado Springs", "addressRegion": "CO" },
        "url": "https://peak-roofing.example/"
      },
      { "@type": "WebSite", "name": "Peak Example Roofing", "url": "https://peak-roofing.example/" }
    ]
  }
  </script>
  <script type="application/ld+json">
  { "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [ { "@type": "Question", "name": "Do you do hail?", } ] }
  </script>
</head>
<body>
  <h1>Roof Repair in Colorado Springs</h1>
  <p>Hail, wind and age all leave their mark. We find the damage, show you photos and fix it, usually in a day.</p>
  <h2>Hail damage</h2>
  <p>Most hail claims start with a free inspection. We meet your adjuster on the roof and walk them through what we found.</p>
  <h4>What we check</h4>
  <p>Shingles, flashing, vents, gutters and the decking underneath. <a href="tel:719-555-0199">Call 719-555-0199</a> or <a href="/contact">send us a note</a>.</p>
  <p><a href="https://elsewhere.example/" rel="nofollow">Our supply partner</a> <a href="/financing"><img src="/icon-financing.png"></a></p>
  <img src="/crew.jpg" alt="Our crew on a roof in Monument" width="800" height="600">
  <img src="http://insecure.example/badge.png" alt="">
  <script>var notCounted = "words inside scripts never count toward the total";</script>
</body>
</html>
`;

const bytes = new TextEncoder().encode(body).length;

/** The Worker's response for the sample page: one 301 from http to https, then the page. */
export const SAMPLE_DATA = {
  requestedUrl: SAMPLE_URL,
  finalUrl: FINAL_URL,
  status: 200,
  contentType: 'text/html; charset=utf-8',
  headers: {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'max-age=60',
    server: 'example',
  },
  chain: [
    { url: SAMPLE_URL, status: 301, ms: 42, location: FINAL_URL },
    { url: FINAL_URL, status: 200, ms: 188, location: null },
  ],
  bytes,
  truncated: false,
  ms: 230,
  body,
};
