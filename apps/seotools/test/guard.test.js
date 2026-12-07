import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTarget, parseIPv4, isPrivateIPv4 } from '../src/guard.js';

test('allows normal public URLs and strips the fragment', () => {
  const r = checkTarget('https://example.com/page?x=1#top');
  assert.equal(r.ok, true);
  assert.equal(r.url.href, 'https://example.com/page?x=1');
});

test('blocks other schemes', () => {
  for (const u of ['file:///etc/passwd', 'ftp://example.com/', 'javascript:alert(1)', 'data:text/html,hi']) {
    assert.equal(checkTarget(u).ok, false, u);
  }
});

test('blocks private, loopback and metadata addresses, including odd spellings', () => {
  for (const u of [
    'http://127.0.0.1/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://172.16.0.1/', 'http://172.31.255.255/',
    'http://169.254.169.254/latest/meta-data/', 'http://100.64.0.1/',
    'http://2130706433/', 'http://0x7f.0.0.1/', 'http://0177.0.0.1/', 'http://127.1/',
    'http://[::1]/', 'http://[::ffff:127.0.0.1]/',
    'http://localhost/', 'http://printer.local/', 'http://db.internal/', 'http://intranet/',
  ]) {
    assert.equal(checkTarget(u).ok, false, u);
  }
});

test('blocks public raw IPs too, and credentials, and odd ports', () => {
  assert.equal(checkTarget('http://8.8.8.8/').ok, false);
  assert.equal(checkTarget('https://user:pass@example.com/').ok, false);
  assert.equal(checkTarget('https://example.com:8443/').ok, false);
  assert.equal(checkTarget('https://example.com:443/').ok, true);
});

test('refuses to inspect itself', () => {
  assert.equal(checkTarget('https://seotools.ryanwallworkshop.com/api/fetch?url=x').ok, false);
  assert.equal(checkTarget('https://ryanwallworkshop.com/').ok, false);
  assert.equal(checkTarget('https://notryanwallworkshop.com/').ok, true);
});

test('IPv4 helpers', () => {
  assert.deepEqual(parseIPv4('1.2.3.4'), [1, 2, 3, 4]);
  assert.equal(parseIPv4('1.2.3.256'), null);
  assert.equal(parseIPv4('example.com'), null);
  assert.equal(isPrivateIPv4([172, 15, 0, 1]), false);
  assert.equal(isPrivateIPv4([172, 32, 0, 1]), false);
  assert.equal(isPrivateIPv4([172, 20, 0, 1]), true);
});
