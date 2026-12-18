import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUrl } from '../public/redirect-mapper/js/urls.js';
import { toCsv, toApache, toNginx, toCloudflare, toBulkCsv, toRedirection, targetOf, isUnchanged, findProblems } from '../public/redirect-mapper/js/formats.js';

const row = (from, to, score = 90, reason = 'Shared words') => ({ from: parseUrl(from), to: parseUrl(to), score, reason });
const body = (text) => text.split('\n').filter((l) => l && !l.startsWith('#'));

const ROWS = [
  row('/services/roof-repair/', '/roof-repair/'),
  row('/?page_id=42', '/financing/'),
  row('/About Us/', '/about/'),
];

test('targets stay paths on the same site and become full URLs across domains', () => {
  assert.equal(targetOf(row('https://old.example/a', 'https://old.example/b?x=1')), '/b?x=1');
  assert.equal(targetOf(row('https://old.example/a', 'https://new.example/b')), 'https://new.example/b');
  assert.equal(targetOf(row('/a', 'https://new.example/b')), '/b');
});

test('unchanged rows and loops are spotted', () => {
  assert.equal(isUnchanged(row('/about', '/about/')), true);
  assert.equal(isUnchanged(row('https://a.example/x', 'https://b.example/x')), false);
  const rows = [row('/a', '/b'), row('/b', '/c'), row('/d', '/D/')];
  assert.deepEqual(findProblems(rows), ['chain', null, 'case']);
  assert.deepEqual(findProblems([row('/x', '/x/'), row('/y', '/y?z=1')]), [null, null]);
});

test('CSV has a header and quotes commas', () => {
  const t = toCsv([row('/a,b', '/c')]).text.split('\n');
  assert.equal(t[0], 'old_url,new_url,status,confidence,match');
  assert.equal(t[1], '"/a,b",/c,301,90,Shared words');
});

test('Apache uses anchored RewriteRules without a leading slash', () => {
  const { text, skipped } = toApache(ROWS);
  assert.deepEqual(skipped, []);
  assert.match(text, /^RewriteEngine On$/m);
  assert.match(text, /BEGIN WordPress/);
  const lines = body(text).filter((l) => l.startsWith('Rewrite') && l !== 'RewriteEngine On');
  assert.deepEqual(lines, [
    'RewriteRule "^services/roof-repair/?$" "/roof-repair/" [R=301,L]',
    'RewriteCond %{QUERY_STRING} "^page_id=42$"',
    'RewriteRule "^$" "/financing/" [R=301,L,QSD]',
    'RewriteRule "^About Us/?$" "/about/" [R=301,L]',
  ]);
});

test('Apache escapes regex characters and writes cross-domain targets in full', () => {
  const { text } = toApache([row('https://old.example/c++/file.v2', 'https://new.example/caf%C3%A9/')], { code: 308 });
  assert.match(text, /RewriteRule "\^c\\\+\\\+\/file\\\.v2\/\?\$" "https:\/\/new\.example\/café\/" \[R=308,L\]/);
});

test('Apache skips targets with literal % or $', () => {
  const { skipped } = toApache([row('/a', '/b?q=100%25'), row('/c', '/price-$5')]);
  assert.equal(skipped.length, 2);
});

test('Nginx writes a $uri map with both slash spellings and a $request_uri map for queries', () => {
  const { text } = toNginx(ROWS);
  assert.match(text, /map \$uri \$redirect_mapper_path \{/);
  assert.match(text, /^ {4}"\/services\/roof-repair" "\/roof-repair\/";$/m);
  assert.match(text, /^ {4}"\/services\/roof-repair\/" "\/roof-repair\/";$/m);
  assert.match(text, /^ {4}"\/About Us" "\/about\/";$/m, '$uri is decoded, so keys are too');
  assert.match(text, /map \$request_uri \$redirect_mapper_query \{\n {4}default "";\n {4}"\/\?page_id=42" "\/financing\/";/);
  assert.match(text, /if \(\$redirect_mapper_query\) \{ return 301 \$redirect_mapper_query; \}/);
  assert.match(text, /if \(\$redirect_mapper_path\) \{ return 301 \$redirect_mapper_path; \}/);
});

test('Nginx skips case-only changes, which would loop', () => {
  const { text, skipped } = toNginx([row('/About-Us', '/about-us/')]);
  assert.equal(skipped.length, 1);
  assert.doesNotMatch(text, /about-us/i);
});

test('Nginx never writes the same key twice (map keys ignore case)', () => {
  const { text } = toNginx([row('/A', '/x'), row('/a/', '/y')]);
  assert.equal(text.match(/^ {4}"\/a\/?"/gim).length, 2);
});

test('Cloudflare _redirects skips query strings and warns past 2,000 rules', () => {
  const { text, skipped } = toCloudflare(ROWS, { code: 308 });
  assert.deepEqual(body(text), ['/services/roof-repair/ /roof-repair/ 308', '/About%20Us/ /about/ 308']);
  assert.equal(skipped.length, 1);
  const many = Array.from({ length: 2001 }, (_, i) => row(`/p${i}`, `/q${i}`));
  assert.match(toCloudflare(many).notes[0], /2,000/);
});

test('Bulk Redirects CSV: no header, host in the source, full target, no queries', () => {
  const { text, skipped } = toBulkCsv(ROWS, { oldHost: 'old.example' });
  assert.deepEqual(text.trim().split('\n'), ['old.example/services/roof-repair/,https://old.example/roof-repair/,301', 'old.example/About%20Us/,https://old.example/about/,301']);
  assert.equal(skipped.length, 1);
  assert.equal(toBulkCsv([row('/a', '/b')]).skipped[0].why.includes('Old site domain'), true);
  assert.equal(toBulkCsv([row('https://old.example/a', 'https://new.example/b')]).text, 'old.example/a,https://new.example/b,301\n');
});

test('Redirection CSV: source, target, regex 0, code; 308 falls back to 301', () => {
  const { text, notes } = toRedirection(ROWS, { code: 308 });
  assert.deepEqual(text.trim().split('\n'), ['/services/roof-repair/,/roof-repair/,0,301', '/?page_id=42,/financing/,0,301', '/About%20Us/,/about/,0,301']);
  assert.equal(notes.length, 1);
});
