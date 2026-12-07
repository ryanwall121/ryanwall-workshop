import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonLd, checkSchema, schemaPhones, digits } from '../public/page-inspector/js/schema.js';

test('flattens @graph and finds nested typed objects', () => {
  const { nodes, errors } = parseJsonLd([JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Plumber', name: 'A', address: { '@type': 'PostalAddress', addressLocality: 'X' } },
      { '@type': 'WebSite', name: 'A', url: 'https://a.example/' },
    ],
  })]);
  assert.equal(errors.length, 0);
  assert.deepEqual(nodes.map((n) => [n.types[0], n.nested]), [['Plumber', false], ['PostalAddress', true], ['WebSite', false]]);
});

test('reports invalid JSON with a line number instead of throwing', () => {
  const { nodes, errors } = parseJsonLd(['{\n  "@type": "Thing",\n  "name": "x",\n}']);
  assert.equal(nodes.length, 0);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 4);
});

test('tolerates HTML comment wrappers and full schema.org type URLs', () => {
  const { nodes } = parseJsonLd(['<!-- {"@type":"http://schema.org/Organization","name":"A"} -->']);
  assert.deepEqual(nodes[0].types, ['Organization']);
});

test('survives circular-looking and deeply nested data without hanging', () => {
  let deep = { '@type': 'Thing' };
  for (let i = 0; i < 50; i++) deep = { '@type': 'Thing', child: deep };
  const { nodes } = parseJsonLd([JSON.stringify(deep)]);
  assert.ok(nodes.length <= 10);
});

test('home-service subtypes get LocalBusiness checks, with address detail', () => {
  const { nodes } = parseJsonLd([JSON.stringify({
    '@type': 'HVACBusiness', name: 'Cool Co',
    address: { '@type': 'PostalAddress', streetAddress: '1 Main', addressLocality: 'Springs' },
  })]);
  const [r] = checkSchema(nodes);
  assert.equal(r.group, 'LocalBusiness');
  assert.deepEqual(r.missingRequired, []);
  assert.ok(r.missingRecommended.includes('telephone'));
  assert.ok(r.notes.includes('address is missing addressRegion'));
  assert.ok(r.notes.includes('address is missing postalCode'));
});

test('missing required properties are reported; nested nodes are not checked on their own', () => {
  const { nodes } = parseJsonLd([JSON.stringify({ '@type': 'Electrician', telephone: '1', author: { '@type': 'Person' } })]);
  const results = checkSchema(nodes);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].missingRequired, ['name', 'address']);
});

test('FAQ questions without answers are flagged', () => {
  const { nodes } = parseJsonLd([JSON.stringify({ '@type': 'FAQPage', mainEntity: [
    { '@type': 'Question', name: 'a', acceptedAnswer: { '@type': 'Answer', text: 'yes' } },
    { '@type': 'Question', name: 'b' },
  ] })]);
  const faq = checkSchema(nodes).find((r) => r.type === 'FAQPage');
  assert.match(faq.notes[0], /^1 of 2 questions/);
});

test('phone numbers normalize to the same digits', () => {
  assert.equal(digits('+1 (719) 555-0100'), digits('719.555.0100'));
  const { nodes } = parseJsonLd([JSON.stringify({ '@type': 'Plumber', telephone: ['719-555-0100', '+17195550100'] })]);
  assert.deepEqual(schemaPhones(nodes), ['7195550100']);
});
