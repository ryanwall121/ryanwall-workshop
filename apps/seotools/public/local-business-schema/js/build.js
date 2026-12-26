// Form state -> LocalBusiness JSON-LD. Pure functions, no DOM.
import { specsFromWeek, emptyWeek } from './hours.js';

/** A blank form. Every value is the string the visitor typed, so nothing is lost to rounding. */
export function emptyState() {
  return {
    type: 'RoofingContractor',
    name: '', description: '', url: '', telephone: '', email: '', priceRange: '',
    logo: '', images: '', hasMap: '',
    address: { street: '', locality: '', region: '', postalCode: '', country: 'US' },
    geo: { lat: '', lng: '' },
    week: emptyWeek(), markClosed: false,
    places: '', radiusMiles: '',
    sameAs: '',
  };
}

const lines = (text) => [...new Set(String(text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean))];
// NUL is stripped so typed text can never look like a RawNumber marker (see below).
// eslint-disable-next-line no-control-regex -- stripping NUL is the point
const clean = (s) => String(s ?? '').replace(/\u0000/g, '').trim();
const METERS_PER_MILE = 1609.344;

const STATES = new Map(Object.entries({
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
  MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
  TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'District of Columbia',
}));
const STATE_NAMES = new Set([...STATES.values()].map((s) => s.toLowerCase()));

/**
 * One service-area line -> a schema.org place.
 * "80903" -> GeoShape with postalCode, "Colorado" or "CO" -> State, anything else -> City.
 * All three are in areaServed's range on schema.org.
 */
export function placeFromLine(line, country = 'US') {
  const s = clean(line);
  if (/^\d{5}(-\d{4})?$/.test(s)) return { '@type': 'GeoShape', postalCode: s, ...(country ? { addressCountry: country } : {}) };
  const upper = s.toUpperCase();
  if (STATES.has(upper)) return { '@type': 'State', name: STATES.get(upper) };
  if (STATE_NAMES.has(s.toLowerCase())) return { '@type': 'State', name: s };
  return { '@type': 'City', name: s };
}

/**
 * Latitude and longitude go out as JSON numbers, but JSON.stringify drops trailing zeros
 * (38.83390 becomes 38.8339), and Google asks for at least 5 decimal places. RawNumber
 * keeps the visitor's digits: toJSON leaves a marker that stringify() swaps for the raw text.
 */
class RawNumber {
  constructor(text) { this.text = text; }
  toJSON() { return `\u0000num:${this.text}`; }
}
const NUMBER = /^-?\d+(\.\d+)?$/;
const coord = (s) => (NUMBER.test(clean(s)) ? new RawNumber(clean(s)) : clean(s));

/** The URL of the business page, used to build a stable @id. Returns '' if it isn't a full URL. */
function idFor(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return '';
    u.hash = '';
    return `${u.href}#business`;
  } catch {
    return '';
  }
}

/** Drop empty strings, empty arrays and objects that only have an @type left. */
function prune(value) {
  if (value instanceof RawNumber) return value;
  if (Array.isArray(value)) {
    const out = value.map(prune).filter((v) => v !== undefined);
    return out.length ? out : undefined;
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const p = prune(v);
      if (p !== undefined) out[k] = p;
    }
    const keys = Object.keys(out);
    return keys.length && !(keys.length === 1 && keys[0] === '@type') ? out : undefined;
  }
  return value === '' || value === undefined || value === null ? undefined : value;
}

/** Build the JSON-LD object. Keys come out in a fixed, readable order. */
export function buildJsonLd(state) {
  const s = state;
  const images = lines(s.images);
  const places = lines(s.places).map((l) => placeFromLine(l, clean(s.address?.country)));
  const miles = Number(clean(s.radiusMiles));
  const hasGeo = clean(s.geo?.lat) && clean(s.geo?.lng);
  if (miles > 0 && hasGeo) {
    places.push({
      '@type': 'GeoCircle',
      geoMidpoint: { '@type': 'GeoCoordinates', latitude: coord(s.geo.lat), longitude: coord(s.geo.lng) },
      geoRadius: Math.round(miles * METERS_PER_MILE),
    });
  }
  const doc = {
    '@context': 'https://schema.org',
    '@type': s.type || 'LocalBusiness',
    '@id': idFor(clean(s.url)),
    name: clean(s.name),
    description: clean(s.description),
    url: clean(s.url),
    telephone: clean(s.telephone),
    email: clean(s.email),
    priceRange: clean(s.priceRange),
    logo: clean(s.logo),
    image: images.length > 1 ? images : images[0],
    address: {
      '@type': 'PostalAddress',
      streetAddress: clean(s.address?.street),
      addressLocality: clean(s.address?.locality),
      addressRegion: clean(s.address?.region),
      postalCode: clean(s.address?.postalCode),
      addressCountry: clean(s.address?.country),
    },
    geo: hasGeo ? { '@type': 'GeoCoordinates', latitude: coord(s.geo.lat), longitude: coord(s.geo.lng) } : undefined,
    hasMap: clean(s.hasMap),
    openingHoursSpecification: specsFromWeek(s.week, { markClosed: s.markClosed }),
    areaServed: places.length > 1 ? places : places[0],
    sameAs: lines(s.sameAs),
  };
  // An address with only a country in it says nothing; drop it so the "address missing" check fires.
  const a = doc.address;
  if (!a.streetAddress && !a.addressLocality && !a.addressRegion && !a.postalCode) doc.address = undefined;
  // A single-element sameAs reads better as a plain string, but schema.org allows both; keep arrays.
  return prune(doc) ?? {};
}

/** Pretty JSON with the raw coordinate digits put back. */
export function stringify(doc, indent = 2) {
  return JSON.stringify(doc, null, indent).replace(/"\\u0000num:(-?\d+(?:\.\d+)?)"/g, '$1');
}

/** The snippet to paste into a page. "</" is escaped so a stray "</script>" in a field can't end the tag early. */
export function scriptTag(doc) {
  const json = stringify(doc).replace(/<\//g, '<\\/');
  return `<script type="application/ld+json">\n${json}\n</script>`;
}
