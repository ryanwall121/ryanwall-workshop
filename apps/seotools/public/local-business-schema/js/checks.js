// Checks on the form, each tied to where the rule comes from. Pure functions, no DOM.
//
// source:
//   'Google'     Google Search Central, local business and organization structured data pages
//                (both last updated 2026-09-08). Required fields are "fix"; recommended are "check".
//   'schema.org' The vocabulary itself: wrong value types, URLs that aren't URLs.
//   'Practice'   Common local SEO habit. Not a rule anyone enforces; the message says so.
//
// level: 'fix' (output is wrong or Google says it's required), 'check' (worth a look), 'note' (FYI).
import { DAYS } from './hours.js';
import { GENERIC_TYPES } from './types.js';

const GOOGLE_LB = 'https://developers.google.com/search/docs/appearance/structured-data/local-business';
const GOOGLE_ORG = 'https://developers.google.com/search/docs/appearance/structured-data/organization';
const SCHEMA = (term) => `https://schema.org/${term}`;

const t = (s) => String(s ?? '').trim();
const lines = (text) => String(text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

export function isAbsoluteUrl(s) {
  try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; }
}

/** Digits after the decimal point, as typed: "38.83390" -> 5. */
export const decimals = (s) => (/\.(\d+)$/.exec(t(s))?.[1].length ?? 0);

/** A US-style number with no country code, made into +1-719-555-0100. Returns null if it isn't one. */
export function usPhoneFix(phone) {
  const d = t(phone).replace(/\D/g, '');
  const ten = d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
  if (ten.length !== 10 || t(phone).startsWith('+')) return null;
  return `+1-${ten.slice(0, 3)}-${ten.slice(3, 6)}-${ten.slice(6)}`;
}

/** Run every check. Returns [{ id, level, field, source, message, href, fix? }] */
export function checkState(s) {
  const out = [];
  const add = (level, field, source, message, href, fix) => out.push({ id: `${field}:${out.length}`, level, field, source, message, href, ...(fix ? { fix } : {}) });
  const a = s.address ?? {};
  const hasAddress = [a.street, a.locality, a.region, a.postalCode].some((v) => t(v));
  const hasGeo = t(s.geo?.lat) || t(s.geo?.lng);
  const places = lines(s.places);

  // Type
  if (GENERIC_TYPES.has(s.type)) {
    add('note', 'type', 'Google', `${s.type} is a catch-all type. Google asks for the most specific type that fits; use this one only when none of the others do.`, GOOGLE_LB);
  }

  // Name and address: the two fields Google requires
  if (!t(s.name)) add('fix', 'name', 'Google', 'Business name is required.', GOOGLE_LB);
  if (!hasAddress) {
    add('fix', 'address.locality', 'Google', 'Google requires an address. At minimum give the city, state and ZIP.', GOOGLE_LB);
  } else {
    if (!t(a.locality)) add('check', 'address.locality', 'Google', 'Address has no city (addressLocality).', GOOGLE_LB);
    if (!t(a.region)) add('check', 'address.region', 'Google', 'Address has no state or region (addressRegion).', GOOGLE_LB);
    if (!t(a.postalCode)) add('check', 'address.postalCode', 'Google', 'Address has no ZIP or postal code.', GOOGLE_LB);
    if (!t(a.street)) {
      add('note', 'address.street', 'Practice', 'No street address. Google\'s docs ask for as many address fields as you have. Service-area businesses that hide their street in their Business Profile often leave it out here too, so the two match. That is a habit, not a Google rule.', GOOGLE_LB);
    }
  }
  if (t(a.country) && !/^[A-Z]{2}$/.test(t(a.country))) {
    add('check', 'address.country', 'schema.org', `Country "${t(a.country)}" works, but schema.org recommends the 2-letter ISO code, like US.`, SCHEMA('addressCountry'));
  } else if (hasAddress && !t(a.country)) {
    add('check', 'address.country', 'Google', 'No country. Google lists addressCountry as recommended.', GOOGLE_ORG);
  }
  if (t(a.country).toUpperCase() === 'US' && t(a.postalCode) && !/^\d{5}(-\d{4})?$/.test(t(a.postalCode))) {
    add('check', 'address.postalCode', 'Practice', `"${t(a.postalCode)}" doesn't look like a US ZIP code (12345 or 12345-6789).`);
  }

  // URL
  if (!t(s.url)) add('check', 'url', 'Google', 'No website URL. Google recommends the URL of this location\'s page.', GOOGLE_LB);
  else if (!isAbsoluteUrl(t(s.url))) add('fix', 'url', 'Google', 'Website URL must be a full URL, starting with https://.', GOOGLE_LB);
  else if (t(s.url).startsWith('http://')) add('check', 'url', 'Practice', 'Website URL uses http://. If the site redirects to https://, use the https:// address.');

  // Phone
  if (!t(s.telephone)) add('check', 'telephone', 'Google', 'No phone number. Google recommends one.', GOOGLE_LB);
  else if (!t(s.telephone).startsWith('+')) {
    const fixed = usPhoneFix(s.telephone);
    add('check', 'telephone', 'Google', 'Google asks for the country code and area code in the phone number.', GOOGLE_LB, fixed ? { field: 'telephone', value: fixed, label: `Use ${fixed}` } : undefined);
  }

  if (t(s.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t(s.email))) add('check', 'email', 'Practice', `"${t(s.email)}" doesn't look like an email address.`);

  // Geo
  if (!hasGeo) {
    add('check', 'geo.lat', 'Google', 'No coordinates. Google recommends geo with latitude and longitude.', GOOGLE_LB);
  } else {
    const lat = t(s.geo.lat), lng = t(s.geo.lng);
    if (!lat || !lng) add('fix', lat ? 'geo.lng' : 'geo.lat', 'schema.org', 'Coordinates need both latitude and longitude.', SCHEMA('GeoCoordinates'));
    for (const [v, field, max, name] of [[lat, 'geo.lat', 90, 'Latitude'], [lng, 'geo.lng', 180, 'Longitude']]) {
      if (!v) continue;
      if (!/^-?\d+(\.\d+)?$/.test(v) || Math.abs(Number(v)) > max) add('fix', field, 'schema.org', `${name} "${v}" isn't a number between -${max} and ${max}.`, SCHEMA('GeoCoordinates'));
      else if (decimals(v) < 5) add('check', field, 'Google', `${name} has ${decimals(v)} decimal places. Google asks for at least 5.`, GOOGLE_LB);
    }
  }

  // Hours
  const openDays = DAYS.filter((d) => s.week?.[d]?.open);
  if (!openDays.length) add('check', 'hours', 'Google', 'No hours. Google recommends openingHoursSpecification.', GOOGLE_LB);
  for (const d of openDays) {
    const { opens, closes } = s.week[d];
    if (!opens || !closes) add('fix', `hours.${d}`, 'schema.org', `${d} is marked open but has no ${!opens ? 'opening' : 'closing'} time.`, SCHEMA('OpeningHoursSpecification'));
    else if (opens === closes) add('check', `hours.${d}`, 'Google', `${d} opens and closes at the same time. For 24 hours, Google uses 00:00 to 23:59.`, GOOGLE_LB);
    else if (closes < opens) add('note', `hours.${d}`, 'Google', `${d} runs past midnight (${opens} to ${closes}). Google's docs allow this.`, GOOGLE_LB);
  }

  if (t(s.priceRange).length >= 100) add('fix', 'priceRange', 'Google', `Price range is ${t(s.priceRange).length} characters. Google ignores it at 100 or more.`, GOOGLE_LB);

  // URLs in the media and profile fields
  for (const [field, label] of [['logo', 'Logo'], ['hasMap', 'Map link']]) {
    if (t(s[field]) && !isAbsoluteUrl(t(s[field]))) add('fix', field, 'schema.org', `${label} must be a full URL, starting with https://.`, SCHEMA(field));
  }
  const badImages = lines(s.images).filter((u) => !isAbsoluteUrl(u));
  if (badImages.length) add('fix', 'images', 'schema.org', `${badImages.length === 1 ? 'An image line isn\'t' : `${badImages.length} image lines aren't`} a full URL: ${badImages[0]}`, SCHEMA('image'));

  const profiles = lines(s.sameAs);
  const badProfiles = profiles.filter((u) => !isAbsoluteUrl(u));
  if (badProfiles.length) add('fix', 'sameAs', 'schema.org', `Profile links must be full URLs: ${badProfiles[0]}`, SCHEMA('sameAs'));
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const own = host(t(s.url));
  if (own && profiles.some((u) => host(u) === own)) {
    add('check', 'sameAs', 'Google', 'A profile link points at your own site. sameAs is for pages on other sites about the business, like a Facebook page or a directory listing.', GOOGLE_ORG);
  }
  if (!profiles.length) add('note', 'sameAs', 'Google', 'No profile links. Google\'s organization docs recommend sameAs links to social and review profiles.', GOOGLE_ORG);

  // Service area
  const miles = t(s.radiusMiles);
  if (miles && !(Number(miles) > 0)) add('fix', 'radiusMiles', 'schema.org', 'Radius must be a number of miles above 0.', SCHEMA('GeoCircle'));
  else if (miles && !(t(s.geo?.lat) && t(s.geo?.lng))) add('fix', 'radiusMiles', 'schema.org', 'A radius needs a center point. Add latitude and longitude above.', SCHEMA('GeoCircle'));
  if (places.length || Number(miles) > 0) {
    add('note', 'places', 'schema.org', 'areaServed is valid schema.org. Google\'s local business docs don\'t list it, so don\'t count on Google using it.', SCHEMA('areaServed'));
  } else if (hasAddress && !t(a.street)) {
    add('check', 'places', 'Practice', 'No street address and no service area. A service-area business usually lists the cities or ZIP codes it covers.');
  }

  return out;
}

export const counts = (findings) => ({
  fix: findings.filter((f) => f.level === 'fix').length,
  check: findings.filter((f) => f.level === 'check').length,
  note: findings.filter((f) => f.level === 'note').length,
});
