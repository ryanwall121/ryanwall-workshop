import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runChecks, score, headingSkips } from '../public/page-inspector/js/checks.js';
import { scriptHosts } from '../public/page-inspector/js/extract.js';

// A healthy page. Tests override one thing at a time.
function facts(over = {}) {
  return {
    url: 'https://a.example/roofing/',
    title: 'Roof Repair in Colorado Springs | A Example Roofing',
    titleCount: 1,
    description: 'Hail damage, leaks and replacements across Colorado Springs. Free inspections and insurance help.',
    descriptionCount: 1,
    canonical: 'https://a.example/roofing/',
    canonicalCount: 1,
    robots: null,
    lang: 'en',
    viewport: 'width=device-width',
    charset: true,
    favicon: true,
    headings: [{ level: 1, text: 'Roof repair' }, { level: 2, text: 'Hail' }],
    images: [{ src: 'https://a.example/a.jpg', alt: 'Crew', hasDims: true, lazy: false }],
    links: { internal: 5, external: 1, nofollow: 0, noText: 0, tel: [], total: 6 },
    og: { title: 't', description: 'd', image: 'https://a.example/og.jpg', url: null, type: null },
    twitterCard: null,
    hreflang: [],
    jsonLd: [JSON.stringify({ '@type': 'WebSite', name: 'A', url: 'https://a.example/' })],
    microdataTypes: [],
    scripts: { total: 1, inline: 0, blocking: [] },
    stylesheets: 1,
    mixedContent: [],
    wordCount: 900,
    ...over,
  };
}
const info = { status: 200, finalUrl: 'https://a.example/roofing/', chain: [{ url: 'https://a.example/roofing/', status: 200, ms: 120 }], headers: {}, bytes: 40_000 };
const find = (r, id) => r.findings.find((f) => f.id === id);

test('a healthy page scores 100 with no problems', () => {
  const r = runChecks(facts(), info);
  const problems = r.findings.filter((f) => f.severity === 'fail' || f.severity === 'warn');
  assert.deepEqual(problems, []);
  assert.equal(r.score, 100);
});

test('noindex from the meta tag or the X-Robots-Tag header fails', () => {
  assert.equal(find(runChecks(facts({ robots: 'noindex, follow' }), info), 'noindex').severity, 'fail');
  assert.equal(find(runChecks(facts(), { ...info, headers: { 'x-robots-tag': 'noindex' } }), 'noindex').severity, 'fail');
  assert.equal(find(runChecks(facts({ robots: 'index, follow' }), info), 'noindex').severity, 'pass');
});

test('canonical: trailing slash differences are fine, other URLs warn, two canonicals fail', () => {
  assert.equal(find(runChecks(facts({ canonical: 'https://a.example/roofing' }), info), 'canonical').severity, 'pass');
  assert.equal(find(runChecks(facts({ canonical: 'https://a.example/' }), info), 'canonical').severity, 'warn');
  assert.equal(find(runChecks(facts({ canonicalCount: 2 }), info), 'canonical').severity, 'fail');
});

test('title length counts characters, not UTF-16 units', () => {
  const emoji = '🏠'.repeat(30); // 30 characters, 60 UTF-16 units
  assert.equal(find(runChecks(facts({ title: emoji }), info), 'title').severity, 'pass');
});

test('redirect chains: one hop is a note, two or more warn', () => {
  const chain = (n) => ({ ...info, chain: Array.from({ length: n + 1 }, (_, i) => ({ url: 'x', status: i < n ? 301 : 200, ms: 10 })) });
  assert.equal(find(runChecks(facts(), chain(1)), 'redirects').severity, 'info');
  assert.equal(find(runChecks(facts(), chain(2)), 'redirects').severity, 'warn');
});

test('NAP: schema phone that does not match the page tel: link warns', () => {
  const local = JSON.stringify({ '@type': 'Plumber', name: 'P', address: { streetAddress: '1', addressLocality: 'x', addressRegion: 'CO', postalCode: '80903' }, telephone: '(719) 555-0100' });
  const mismatch = runChecks(facts({ jsonLd: [local], links: { ...facts().links, tel: ['719-555-0199'] } }), info);
  assert.equal(find(mismatch, 'nap-phone').severity, 'warn');
  const match = runChecks(facts({ jsonLd: [local], links: { ...facts().links, tel: ['+1 719 555 0100'] } }), info);
  assert.equal(find(match, 'nap-phone').severity, 'pass');
  const none = runChecks(facts({ jsonLd: [local] }), info);
  assert.equal(find(none, 'tel').severity, 'warn');
});

test('broken JSON-LD is a failure, not a crash', () => {
  const r = runChecks(facts({ jsonLd: ['{ "@type": "Plumber", }'] }), info);
  assert.equal(find(r, 'jsonld-syntax').severity, 'fail');
});

test('score: warn is half, fail is zero, info is ignored', () => {
  assert.equal(score([{ severity: 'pass', weight: 1 }, { severity: 'fail', weight: 1 }]), 50);
  assert.equal(score([{ severity: 'warn', weight: 2 }, { severity: 'info', weight: 9 }]), 50);
  assert.equal(score([]), 0);
});

test('third-party script hosts are named, and same-site scripts are not', () => {
  const hosts = scriptHosts([
    'https://cdn.example/jquery.js',
    'https://cdn.example/widget.js',
    'https://www.peak-roofing.example/js/app.js',
  ], 'peak-roofing.example');
  assert.deepEqual(hosts, [
    { host: 'cdn.example', count: 2, thirdParty: true },
    { host: 'peak-roofing.example', count: 1, thirdParty: false },
  ]);
  const r = runChecks(facts({ scripts: { total: 3, inline: 0, blocking: [], hosts } }), info);
  const f = find(r, 'script-hosts');
  assert.equal(f.severity, 'info');
  assert.match(f.message, /cdn\.example/);
  assert.doesNotMatch(f.message, /peak-roofing/);
  assert.equal(r.score, 100);
  assert.equal(find(runChecks(facts(), info), 'script-hosts'), undefined);
});

test('heading skips are found going down, not coming back up', () => {
  assert.deepEqual(headingSkips([{ level: 1, text: 'a' }, { level: 3, text: 'b' }, { level: 2, text: 'c' }, { level: 2, text: 'd' }]), ['H1 → H3: "b"']);
});
