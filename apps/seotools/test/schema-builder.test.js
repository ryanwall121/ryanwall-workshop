// Unit tests for the Local Business Schema Builder's pure modules. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, buildJsonLd, stringify, scriptTag, placeFromLine } from '../public/local-business-schema/js/build.js';
import { specsFromWeek, weekFromSpecs, presetWeek, describeWeek, DAYS, dayName, hhmm } from '../public/local-business-schema/js/hours.js';
import { checkState, decimals, usPhoneFix } from '../public/local-business-schema/js/checks.js';
import { stateFromText, blocksFrom } from '../public/local-business-schema/js/import.js';
import { encodeState, decodeState } from '../public/local-business-schema/js/share.js';
import { tokens } from '../public/local-business-schema/js/highlight.js';
import { parseCoords } from '../public/local-business-schema/js/geo.js';
import { TYPE_GROUPS } from '../public/local-business-schema/js/types.js';

/** A complete, valid state: every check should pass apart from the areaServed note. */
function goodState() {
  return {
    ...emptyState(),
    type: 'Plumber',
    name: 'Front Range Plumbing',
    url: 'https://frontrange.example/',
    telephone: '+1-719-555-0142',
    address: { street: '123 Main St', locality: 'Colorado Springs', region: 'CO', postalCode: '80903', country: 'US' },
    geo: { lat: '38.83390', lng: '-104.82136' },
    week: presetWeek('08:00', '17:00', DAYS.slice(0, 5)),
    sameAs: 'https://www.facebook.com/frontrange',
  };
}
const levels = (state) => checkState(state).map((f) => `${f.level}:${f.field}`);

test('build: a full state makes the JSON-LD Google documents, in a fixed key order', () => {
  const doc = buildJsonLd(goodState());
  assert.deepEqual(Object.keys(doc), ['@context', '@type', '@id', 'name', 'url', 'telephone', 'address', 'geo', 'openingHoursSpecification', 'sameAs']);
  assert.equal(doc['@id'], 'https://frontrange.example/#business');
  assert.deepEqual(doc.address, { '@type': 'PostalAddress', streetAddress: '123 Main St', addressLocality: 'Colorado Springs', addressRegion: 'CO', postalCode: '80903', addressCountry: 'US' });
  assert.deepEqual(doc.openingHoursSpecification, [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '08:00', closes: '17:00' }]);
});

test('build: empty fields are left out, and a country alone is not an address', () => {
  const doc = buildJsonLd({ ...emptyState(), name: 'X' });
  assert.deepEqual(doc, { '@context': 'https://schema.org', '@type': 'RoofingContractor', name: 'X' });
});

test('build: coordinates keep their trailing zeros (Google asks for 5 decimal places)', () => {
  const json = stringify(buildJsonLd(goodState()));
  assert.match(json, /"latitude": 38\.83390,/);
  assert.match(json, /"longitude": -104\.82136\n/);
  assert.doesNotThrow(() => JSON.parse(json));
  assert.doesNotMatch(json, /\\u0000/);
});

test('build: typed text cannot fake a raw-number marker', () => {
  const json = stringify(buildJsonLd({ ...emptyState(), name: '\u0000num:1' }));
  assert.equal(JSON.parse(json).name, 'num:1');
});

test('build: the script tag escapes "</" so a field cannot close the tag early', () => {
  const tag = scriptTag(buildJsonLd({ ...emptyState(), name: 'Evil </script><img src=x>' }));
  assert.equal((tag.match(/<\/script>/g) || []).length, 1);
  assert.equal(JSON.parse(tag.replace(/^<script[^>]*>|<\/script>$/g, '')).name, 'Evil </script><img src=x>');
});

test('build: service area lines become City, State or ZIP shapes, plus a radius in meters', () => {
  assert.deepEqual(placeFromLine('Monument'), { '@type': 'City', name: 'Monument' });
  assert.deepEqual(placeFromLine('co'), { '@type': 'State', name: 'Colorado' });
  assert.deepEqual(placeFromLine('New Mexico'), { '@type': 'State', name: 'New Mexico' });
  assert.deepEqual(placeFromLine('80921'), { '@type': 'GeoShape', postalCode: '80921', addressCountry: 'US' });
  const doc = buildJsonLd({ ...goodState(), places: 'Monument\nMonument\n', radiusMiles: '25' });
  assert.equal(doc.areaServed.length, 2, 'duplicate lines collapse');
  assert.equal(doc.areaServed[1]['@type'], 'GeoCircle');
  assert.equal(doc.areaServed[1].geoRadius, 40234);
});

test('build: one image is a string, several are an array', () => {
  assert.equal(buildJsonLd({ ...emptyState(), images: 'https://a.example/1.jpg' }).image, 'https://a.example/1.jpg');
  assert.deepEqual(buildJsonLd({ ...emptyState(), images: 'https://a.example/1.jpg\nhttps://a.example/2.jpg' }).image, ['https://a.example/1.jpg', 'https://a.example/2.jpg']);
});

test('hours: days with the same hours share one spec, in week order', () => {
  const week = presetWeek('08:00', '17:00', ['Monday', 'Wednesday', 'Friday']);
  week.Saturday = { open: true, opens: '09:00', closes: '12:00' };
  const specs = specsFromWeek(week);
  assert.deepEqual(specs.map((s) => [s.dayOfWeek, s.opens]), [[['Monday', 'Wednesday', 'Friday'], '08:00'], ['Saturday', '09:00']]);
  assert.deepEqual(describeWeek(week), ['Mon, Wed, Fri: 8:00 AM to 5:00 PM', 'Sat: 9:00 AM to 12:00 PM']);
  assert.deepEqual(describeWeek(presetWeek('00:00', '23:59')), ['Mon to Sun: Open 24 hours']);
});

test('hours: closed days can be listed the way Google documents it', () => {
  const specs = specsFromWeek(presetWeek('08:00', '17:00', DAYS.slice(0, 5)), { markClosed: true });
  assert.deepEqual(specs[1], { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday', 'Sunday'], opens: '00:00', closes: '00:00' });
});

test('hours: import reads URL day names and hh:mm:ss, and reports what it skips', () => {
  assert.equal(dayName('https://schema.org/Tuesday'), 'Tuesday');
  assert.equal(dayName('Sa'), 'Saturday');
  assert.equal(hhmm('8:00:00'), '08:00');
  const { week, markClosed, skipped } = weekFromSpecs([
    { dayOfWeek: ['https://schema.org/Monday', 'Tu'], opens: '08:00:00', closes: '17:00:00' },
    { dayOfWeek: 'Sunday', opens: '00:00', closes: '00:00' },
    { dayOfWeek: 'Friday', opens: '10:00', closes: '14:00', validFrom: '2026-12-24', validThrough: '2026-12-24' },
  ]);
  assert.deepEqual(week.Tuesday, { open: true, opens: '08:00', closes: '17:00' });
  assert.equal(week.Friday.open, false);
  assert.equal(markClosed, true);
  assert.deepEqual(skipped, ['seasonal hours (validFrom/validThrough)']);
});

test('checks: a complete state has nothing to fix or check', () => {
  assert.deepEqual(levels(goodState()), []);
});

test('checks: an empty form asks for the two fields Google requires', () => {
  const fixes = checkState({ ...emptyState(), name: '' }).filter((f) => f.level === 'fix');
  assert.deepEqual(fixes.map((f) => f.field), ['name', 'address.locality']);
  assert.ok(fixes.every((f) => f.source === 'Google' && f.href.startsWith('https://developers.google.com/')));
});

test('checks: the Google format rules', () => {
  const s = goodState();
  s.geo = { lat: '38.8339', lng: '-104.82136' };
  s.telephone = '(719) 555-0142';
  s.priceRange = '$'.repeat(100);
  s.week.Monday = { open: true, opens: '18:00', closes: '03:00' };
  const found = checkState(s);
  const by = (field) => found.find((f) => f.field === field);
  assert.equal(by('geo.lat').level, 'check');
  assert.match(by('geo.lat').message, /4 decimal places/);
  assert.deepEqual(by('telephone').fix, { field: 'telephone', value: '+1-719-555-0142', label: 'Use +1-719-555-0142' });
  assert.equal(by('priceRange').level, 'fix');
  assert.equal(by('hours.Monday').level, 'note', 'past midnight is allowed');
});

test('checks: bad values are fixes, with a schema.org source', () => {
  const s = { ...goodState(), url: 'frontrange.example', logo: 'logo.png', radiusMiles: '10', sameAs: 'facebook.com/x' };
  s.geo = { lat: '138.5', lng: '' };
  const found = levels(s);
  for (const want of ['fix:url', 'fix:logo', 'fix:geo.lng', 'fix:geo.lat', 'fix:sameAs', 'fix:radiusMiles']) assert.ok(found.includes(want), `${want} in ${found}`);
});

test('checks: a service-area business with no street and no area gets a practice nudge, labeled as practice', () => {
  const s = { ...goodState(), address: { ...goodState().address, street: '' } };
  const nudge = checkState(s).find((f) => f.field === 'places');
  assert.equal(nudge.source, 'Practice');
  s.places = 'Monument';
  assert.equal(checkState(s).find((f) => f.field === 'places').level, 'note', 'areaServed itself is only a note');
});

test('checks: sameAs pointing at your own site', () => {
  const found = checkState({ ...goodState(), sameAs: 'https://www.frontrange.example/about' });
  assert.ok(found.some((f) => f.field === 'sameAs' && f.level === 'check'));
});

test('checks: small helpers', () => {
  assert.equal(decimals('38.83390'), 5);
  assert.equal(decimals('38'), 0);
  assert.equal(usPhoneFix('1 (719) 555-0142'), '+1-719-555-0142');
  assert.equal(usPhoneFix('+44 20 7946 0958'), null);
  assert.equal(usPhoneFix('555-0142'), null);
});

test('import: finds the business inside @graph in a pasted page and reports what it left behind', () => {
  const page = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
    {"@type":"WebSite","name":"Site"},
    {"@type":["Plumber","LocalBusiness"],"name":"Pipes","telephone":"+1-719-555-0100",
     "address":{"@type":"PostalAddress","addressLocality":"Fountain","addressRegion":"CO","postalCode":"80817","addressCountry":{"@type":"Country","name":"US"}},
     "geo":{"latitude":38.68222,"longitude":-104.70081},
     "areaServed":[{"@type":"City","name":"Fountain"},"Security-Widefield",{"@type":"GeoCircle","geoRadius":"16093"}],
     "aggregateRating":{"ratingValue":5},"sameAs":"https://www.facebook.com/pipes"}]}</script></head></html>`;
  const r = stateFromText(page);
  assert.equal(r.found, 'Plumber');
  assert.equal(r.state.type, 'Plumber');
  assert.equal(r.state.address.country, 'US');
  assert.equal(r.state.places, 'Fountain\nSecurity-Widefield');
  assert.equal(r.state.radiusMiles, '10');
  assert.equal(r.state.sameAs, 'https://www.facebook.com/pipes');
  assert.deepEqual(r.notCarried, ['aggregateRating']);
  assert.deepEqual(r.skipped, ['extra types: LocalBusiness']);
});

test('import: round trip from the builder output gives back the same JSON-LD', () => {
  const s = { ...goodState(), places: 'Monument\n80921\nCO', radiusMiles: '25', markClosed: true, images: 'https://a.example/1.jpg' };
  const out = scriptTag(buildJsonLd(s));
  assert.equal(scriptTag(buildJsonLd(stateFromText(out).state)), out);
});

test('import: bad JSON reports a line, and non-business markup says so', () => {
  const bad = stateFromText('{\n"@type": "Plumber",\n"name": "x",,\n}');
  assert.equal(bad.found, null);
  assert.equal(bad.errors.length, 1);
  assert.equal(stateFromText('{"@type":"Article","headline":"x"}').found, null);
  assert.deepEqual(blocksFrom('{"a":1}'), ['{"a":1}']);
});

test('share: state survives the trip through the URL fragment', async () => {
  const s = goodState();
  const frag = await encodeState(s);
  assert.match(frag, /^s=[A-Za-z0-9_-]+$/, 'URL-safe characters only');
  assert.deepEqual(await decodeState('#' + frag), s);
  assert.equal(await decodeState('#s=not-real-data'), null);
  assert.equal(await decodeState(''), null);
});

test('geo: pasted coordinates and map links', () => {
  assert.deepEqual(parseCoords('38.83390, -104.82136'), { lat: '38.83390', lng: '-104.82136' });
  assert.deepEqual(parseCoords('https://www.google.com/maps/place/X/@38.8339012,-104.8213611,17z'), { lat: '38.8339012', lng: '-104.8213611' });
  assert.deepEqual(parseCoords('https://maps.google.com/?q=38.83390,-104.82136'), { lat: '38.83390', lng: '-104.82136' });
  assert.equal(parseCoords('123 Main St'), null);
  assert.equal(parseCoords('95.1, 10.2'), null);
});

test('highlight: tokens rebuild the exact text', () => {
  const json = stringify(buildJsonLd(goodState()));
  const t = tokens(json);
  assert.equal(t.map(([, text]) => text).join(''), json);
  assert.deepEqual(t.slice(0, 4), [['punct', '{'], ['', '\n  '], ['key', '"@context"'], ['punct', ':']]);
});

test('types: every home-service type is a real schema.org subtype (list checked 2026-12-13)', () => {
  const home = TYPE_GROUPS[0].types.map(([t]) => t);
  assert.deepEqual(home, ['Electrician', 'GeneralContractor', 'HVACBusiness', 'HousePainter', 'Locksmith', 'MovingCompany', 'Plumber', 'RoofingContractor', 'HomeAndConstructionBusiness']);
});

test('import: coordinates keep the digits as written, not as JSON.parse rounds them', async () => {
  const { rawCoord } = await import('../public/local-business-schema/js/import.js');
  const src = '{"@type":"Plumber","name":"x","geo":{"latitude": 38.83390,"longitude":"-104.82100"}}';
  assert.deepEqual(stateFromText(src).state.geo, { lat: '38.83390', lng: '-104.82100' });
  assert.equal(rawCoord('{"latitude": 1.50}', 'latitude', 9.5), '9.5', 'falls back to the parsed value when no source digits match');
});
