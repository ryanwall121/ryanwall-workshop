// Existing JSON-LD -> form state, so someone can load the markup already on their site and fix it.
// Pure functions, no DOM. Reuses Page Inspector's parser, which handles @graph, nesting,
// HTML comment wrappers and CDATA, and reports JSON errors with a line number.
import { parseJsonLd, LOCAL_TYPES } from '../../page-inspector/js/schema.js';
import { emptyState } from './build.js';
import { weekFromSpecs } from './hours.js';
import { TYPES } from './types.js';

const METERS_PER_MILE = 1609.344;
// Keys the form has a place for. Anything else is listed back to the visitor as not carried over.
const KNOWN = new Set(['@context', '@type', '@id', 'name', 'description', 'url', 'telephone', 'email', 'priceRange', 'logo', 'image',
  'address', 'geo', 'hasMap', 'openingHoursSpecification', 'areaServed', 'sameAs']);

/** Pull JSON-LD blocks out of pasted text: a whole page, a <script> tag, or bare JSON. */
export function blocksFrom(text) {
  const src = String(text ?? '');
  const tags = [...src.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  return tags.length ? tags : [src];
}

/**
 * JSON.parse turns 38.83390 into 38.8339, and the builder would then warn about 4 decimal places
 * that the original markup didn't have. Find the digits as written in the pasted text instead:
 * the first latitude/longitude number in the source with the same value.
 */
export function rawCoord(source, key, value) {
  if (typeof value !== 'number') return value === undefined || value === null ? '' : String(value);
  for (const m of String(source).matchAll(new RegExp(`"${key}"\\s*:\\s*"?(-?\\d+(?:\\.\\d+)?)`, 'g'))) {
    if (Number(m[1]) === value) return m[1];
  }
  return String(value);
}

const str = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? (v.url ?? v['@id'] ?? v.name ?? '') : String(v));
const typesOf = (node) => [].concat(node?.['@type'] ?? []).map((t) => String(t).replace(/^https?:\/\/schema\.org\//, ''));

/** areaServed entries -> lines for the textarea, plus the radius if there's a GeoCircle. */
function areaFrom(value) {
  const places = [];
  let radiusMiles = '';
  let center = null;
  for (const p of [].concat(value ?? [])) {
    if (typeof p === 'string') { places.push(p); continue; }
    if (!p || typeof p !== 'object') continue;
    const types = typesOf(p);
    if (types.includes('GeoCircle')) {
      const r = typeof p.geoRadius === 'object' ? NaN : Number(String(p.geoRadius).replace(/[^\d.]/g, ''));
      if (r > 0) radiusMiles = String(Math.round((r / METERS_PER_MILE) * 10) / 10);
      if (p.geoMidpoint) center = p.geoMidpoint;
      continue;
    }
    const name = p.name ?? p.postalCode ?? p.address?.postalCode ?? p.address?.addressLocality;
    if (name) places.push(String(name));
  }
  return { places: places.join('\n'), radiusMiles, center };
}

/**
 * Returns { state, found, notCarried: [key], skipped: [reason], errors: [{ message, line }] }.
 * found is the @type that was loaded, or null if no local business was in the text.
 */
export function stateFromText(text) {
  const { nodes, errors } = parseJsonLd(blocksFrom(text));
  const node = nodes.find((n) => n.types.some((t) => TYPES.has(t) || LOCAL_TYPES.has(t)));
  const state = emptyState();
  if (!node) return { state, found: null, notCarried: [], skipped: [], errors };

  const d = node.data;
  const type = node.types.find((t) => TYPES.has(t)) ?? node.types.find((t) => LOCAL_TYPES.has(t));
  state.type = TYPES.has(type) ? type : 'LocalBusiness';
  const skipped = TYPES.has(type) ? [] : [`type ${type} (not in this builder's list, loaded as LocalBusiness)`];
  if (node.types.length > 1) skipped.push(`extra types: ${node.types.filter((t) => t !== type).join(', ')}`);

  for (const k of ['name', 'description', 'url', 'telephone', 'email', 'priceRange', 'logo', 'hasMap']) state[k] = str(d[k]);
  state.images = [].concat(d.image ?? []).map(str).filter(Boolean).join('\n');
  state.sameAs = [].concat(d.sameAs ?? []).map(str).filter(Boolean).join('\n');

  const a = [].concat(d.address ?? [])[0];
  if (typeof a === 'string') skipped.push('address written as plain text (re-enter it in the fields)');
  else if (a) {
    state.address = {
      street: str(a.streetAddress), locality: str(a.addressLocality), region: str(a.addressRegion),
      postalCode: str(a.postalCode), country: str(a.addressCountry?.name ?? a.addressCountry),
    };
  }
  const coords = (g) => ({ lat: rawCoord(text, 'latitude', g.latitude), lng: rawCoord(text, 'longitude', g.longitude) });
  if (d.geo) state.geo = coords(d.geo);

  const hours = weekFromSpecs(d.openingHoursSpecification);
  state.week = hours.week;
  state.markClosed = hours.markClosed;
  skipped.push(...hours.skipped);
  if (d.openingHours && !d.openingHoursSpecification) skipped.push('openingHours text (re-enter the hours in the grid)');

  const area = areaFrom(d.areaServed);
  state.places = area.places;
  state.radiusMiles = area.radiusMiles;
  if (area.center && !d.geo) state.geo = coords(area.center);

  const notCarried = Object.keys(d).filter((k) => !KNOWN.has(k));
  return { state, found: type, notCarried, skipped, errors };
}
