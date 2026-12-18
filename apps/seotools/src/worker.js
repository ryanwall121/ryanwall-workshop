// Worker for seotools.ryanwallworkshop.com.
// Static files are served by Cloudflare's asset handler. Only /api/* reaches this code.
//
// GET /api/fetch?url=https://example.com/
//   Fetches the page server side (browsers can't, because of CORS), follows redirects
//   one hop at a time so every hop is checked and recorded, and returns JSON.

import { checkTarget } from './guard.js';

export const LIMITS = {
  maxRedirects: 6,
  timeoutMs: 10_000,
  maxBytes: 3 * 1024 * 1024, // stop reading after 3 MB; the result is flagged as truncated
  // Per IP. The Cloudflare binding is the real limiter in production; the in-memory
  // window covers local dev and tests when the binding is not there.
  fetchesPerMinute: 20,
  rateWindowMs: 60_000,
};

const localHits = new Map();

const TEXT_TYPES = /^(text\/html|application\/xhtml\+xml|text\/plain|text\/xml|application\/xml)/i;
const KEEP_HEADERS = [
  'content-type', 'content-length', 'content-encoding', 'cache-control', 'last-modified', 'etag',
  'x-robots-tag', 'link', 'server', 'strict-transport-security', 'content-security-policy',
  'x-frame-options', 'vary', 'age', 'cf-cache-status', 'x-cache',
];
const UA = 'Mozilla/5.0 (compatible; RWWInspector/1.0; +https://seotools.ryanwallworkshop.com/page-inspector/)';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/fetch') return handleFetch(request, fetch, env);
    if (pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};

export async function handleFetch(request, fetchImpl = fetch, env = {}) {
  if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);

  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (!(await underLimit(ip, env))) {
    return json({ error: 'Too many inspections from this network. Wait a minute and try again.' }, 429);
  }

  // Only this site's own pages may call the proxy. Browsers set Sec-Fetch-Site and it can't be
  // faked from another site's JavaScript. There are no CORS headers either, so other sites can't
  // read the response. Scripts outside a browser can still call it; see the fix log for limits.
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return json({ error: 'Cross-site requests are not allowed.' }, 403);

  const target = new URL(request.url).searchParams.get('url');
  if (!target) return json({ error: 'Add ?url= with the page to inspect.' }, 400);

  const started = Date.now();
  const chain = [];
  let current = target;
  const signal = AbortSignal.timeout(LIMITS.timeoutMs);

  try {
    for (let hop = 0; hop <= LIMITS.maxRedirects; hop++) {
      const check = checkTarget(current);
      if (!check.ok) {
        return json({ error: hop === 0 ? check.reason : `A redirect went somewhere not allowed: ${check.reason}`, chain }, 400);
      }
      const hopStart = Date.now();
      const res = await fetchImpl(check.url.href, {
        redirect: 'manual',
        signal,
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
      });
      const location = res.headers.get('location');
      chain.push({ url: check.url.href, status: res.status, ms: Date.now() - hopStart, location: location || null });

      if (res.status >= 300 && res.status < 400 && location) {
        res.body?.cancel();
        current = new URL(location, check.url).href;
        continue;
      }

      const headers = {};
      for (const name of KEEP_HEADERS) {
        const v = res.headers.get(name);
        if (v !== null) headers[name] = v;
      }
      const type = res.headers.get('content-type') || '';
      let body = '';
      let bytes = 0;
      let truncated = false;
      if (TEXT_TYPES.test(type) || type === '') {
        ({ text: body, bytes, truncated } = await readCapped(res, LIMITS.maxBytes));
      } else {
        res.body?.cancel();
      }

      return json({
        requestedUrl: target,
        finalUrl: check.url.href,
        status: res.status,
        contentType: type,
        headers,
        chain,
        bytes,
        truncated,
        ms: Date.now() - started,
        body,
      });
    }
    return json({ error: `More than ${LIMITS.maxRedirects} redirects. That is a redirect loop or close to one.`, chain }, 400);
  } catch (err) {
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    return json({
      error: timedOut ? `The site took longer than ${LIMITS.timeoutMs / 1000} seconds to answer.` : `Could not reach the site (${err?.message || 'network error'}).`,
      chain,
    }, 502);
  }
}

/** Read a response body as text, stopping after maxBytes. */
export async function readCapped(res, maxBytes) {
  if (!res.body) return { text: '', bytes: 0, truncated: false };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = maxBytes - bytes;
    if (value.byteLength > room) {
      text += decoder.decode(value.subarray(0, room), { stream: true });
      bytes += room;
      truncated = true;
      await reader.cancel();
      break;
    }
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  return { text, bytes, truncated };
}

/** True when this IP may start another inspection. */
export async function underLimit(ip, env, now = Date.now(), hits = localHits) {
  if (env.FETCH_LIMIT) {
    const { success } = await env.FETCH_LIMIT.limit({ key: ip });
    return success;
  }
  const windowStart = now - LIMITS.rateWindowMs;
  const recent = (hits.get(ip) || []).filter((t) => t > windowStart);
  if (recent.length >= LIMITS.fetchesPerMinute) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      // Always Use HTTPS is already on. One day, so this can be shortened or removed quickly.
      'strict-transport-security': 'max-age=86400',
      ...(status === 429 ? { 'retry-after': '60' } : {}),
    },
  });
}
