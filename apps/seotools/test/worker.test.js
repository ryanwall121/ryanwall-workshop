import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { handleFetch, readCapped, LIMITS, underLimit } from '../src/worker.js';

let testIp = 0;
const req = (url, headers = {}) => new Request(`https://seotools.ryanwallworkshop.com/api/fetch?url=${encodeURIComponent(url)}`, {
  headers: { 'cf-connecting-ip': `test-${++testIp}`, ...headers },
});

/** A fake fetch that serves a small map of URL -> Response factories and records calls. */
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const make = routes[url];
    if (!make) throw new TypeError('fetch failed');
    return make();
  };
  fn.calls = calls;
  return fn;
}

test('fetches a page and returns body, headers and a one-entry chain', async () => {
  const f = fakeFetch({ 'https://example.com/': () => new Response('<title>Hi</title>', { headers: { 'content-type': 'text/html', 'x-robots-tag': 'noindex', 'set-cookie': 'secret=1' } }) });
  const res = await handleFetch(req('https://example.com/'), f);
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.body, '<title>Hi</title>');
  assert.equal(data.chain.length, 1);
  assert.equal(data.headers['x-robots-tag'], 'noindex');
  assert.equal(data.headers['set-cookie'], undefined, 'only an allowlist of headers is passed back');
  assert.equal(f.calls[0].init.redirect, 'manual');
});

test('follows redirects hop by hop and records each one', async () => {
  const f = fakeFetch({
    'http://example.com/': () => new Response(null, { status: 301, headers: { location: 'https://example.com/' } }),
    'https://example.com/': () => new Response(null, { status: 302, headers: { location: '/home' } }),
    'https://example.com/home': () => new Response('ok', { headers: { 'content-type': 'text/html' } }),
  });
  const data = await (await handleFetch(req('http://example.com/'), f)).json();
  assert.deepEqual(data.chain.map((h) => h.status), [301, 302, 200]);
  assert.equal(data.finalUrl, 'https://example.com/home');
});

test('a redirect to a private address is refused and never fetched', async () => {
  const f = fakeFetch({ 'https://example.com/': () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/' } }) });
  const res = await handleFetch(req('https://example.com/'), f);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /redirect went somewhere not allowed/);
  assert.equal(f.calls.length, 1);
});

test('stops a redirect loop', async () => {
  const f = fakeFetch({
    'https://a.example/': () => new Response(null, { status: 302, headers: { location: 'https://b.example/' } }),
    'https://b.example/': () => new Response(null, { status: 302, headers: { location: 'https://a.example/' } }),
  });
  const res = await handleFetch(req('https://a.example/'), f);
  assert.equal(res.status, 400);
  assert.equal(f.calls.length, LIMITS.maxRedirects + 1);
});

test('does not read non-text bodies', async () => {
  const f = fakeFetch({ 'https://example.com/a.pdf': () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }) });
  const data = await (await handleFetch(req('https://example.com/a.pdf'), f)).json();
  assert.equal(data.body, '');
  assert.equal(data.contentType, 'application/pdf');
});

test('rejects cross-site browser requests, bad input and non-GET', async () => {
  const f = fakeFetch({});
  assert.equal((await handleFetch(req('https://example.com/', { 'sec-fetch-site': 'cross-site' }), f)).status, 403);
  assert.equal((await handleFetch(req('http://localhost/'), f)).status, 400);
  assert.equal((await handleFetch(new Request('https://seotools.ryanwallworkshop.com/api/fetch'), f)).status, 400);
  assert.equal((await handleFetch(new Request('https://seotools.ryanwallworkshop.com/api/fetch?url=x', { method: 'POST' }), f)).status, 405);
  assert.equal(f.calls.length, 0);
});

test('rate limit: the binding and the local window both stop the 21st call', async () => {
  const blocked = { FETCH_LIMIT: { limit: async () => ({ success: false }) } };
  const res = await handleFetch(req('https://example.com/'), fakeFetch({}), blocked);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '60');

  const hits = new Map();
  const ip = 'one-person';
  for (let i = 0; i < LIMITS.fetchesPerMinute; i++) assert.equal(await underLimit(ip, {}, 1_000 + i, hits), true);
  assert.equal(await underLimit(ip, {}, 1_000 + LIMITS.fetchesPerMinute, hits), false);
});

test('reports network errors as 502', async () => {
  const res = await handleFetch(req('https://down.example/'), fakeFetch({}));
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /Could not reach/);
});

test('readCapped stops at the byte limit, even mid-chunk', async () => {
  const chunks = ['a'.repeat(6), 'b'.repeat(6), 'c'.repeat(6)];
  const body = new ReadableStream({ pull(c) { const next = chunks.shift(); if (next) c.enqueue(new TextEncoder().encode(next)); else c.close(); } });
  const out = await readCapped(new Response(body), 10);
  assert.equal(out.text, 'aaaaaabbbb');
  assert.equal(out.bytes, 10);
  assert.equal(out.truncated, true);
});

test('routes: /api/fetch to the handler, other /api/* 404, everything else to static assets', async () => {
  const env = { ASSETS: { fetch: async () => new Response('static') } };
  assert.equal(await (await worker.fetch(new Request('https://seotools.ryanwallworkshop.com/page-inspector/'), env)).text(), 'static');
  assert.equal((await worker.fetch(new Request('https://seotools.ryanwallworkshop.com/api/nope'), env)).status, 404);
});
