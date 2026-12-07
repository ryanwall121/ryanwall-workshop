// Structured data (JSON-LD) parsing and checks. Pure functions, no DOM.
//
// The property lists are a practical subset of Google's rich result guidelines plus a few
// local SEO habits. They are a checklist, not Google's validator: when in doubt, confirm with
// https://search.google.com/test/rich-results.

// Home-service and other common LocalBusiness subtypes. Anything here gets the LocalBusiness checks.
export const LOCAL_TYPES = new Set([
  'LocalBusiness', 'HomeAndConstructionBusiness', 'Plumber', 'Electrician', 'HVACBusiness',
  'RoofingContractor', 'GeneralContractor', 'HousePainter', 'Locksmith', 'MovingCompany',
  'ProfessionalService', 'AutoRepair', 'Dentist', 'Physician', 'LegalService', 'Attorney',
  'RealEstateAgent', 'Restaurant', 'Store', 'HealthAndBeautyBusiness', 'HomeGoodsStore',
  'LodgingBusiness', 'FinancialService', 'AccountingService', 'InsuranceAgency', 'ChildCare',
  'DryCleaningOrLaundry', 'EmergencyService', 'AnimalShelter', 'SelfStorage', 'TravelAgency',
]);

const RULES = {
  LocalBusiness: {
    required: ['name', 'address'],
    recommended: ['telephone', 'url', 'image', 'geo', 'openingHoursSpecification', 'priceRange', 'areaServed'],
  },
  Organization: { required: ['name'], recommended: ['url', 'logo', 'sameAs', 'contactPoint'] },
  WebSite: { required: ['name', 'url'], recommended: [] },
  Article: { required: ['headline'], recommended: ['image', 'datePublished', 'dateModified', 'author'] },
  Product: { required: ['name'], recommended: ['image', 'description', 'offers', 'aggregateRating', 'brand'] },
  Service: { required: ['name'], recommended: ['provider', 'areaServed', 'serviceType', 'description'] },
  FAQPage: { required: ['mainEntity'], recommended: [] },
  BreadcrumbList: { required: ['itemListElement'], recommended: [] },
  Event: { required: ['name', 'startDate', 'location'], recommended: ['endDate', 'image', 'offers', 'description'] },
  Review: { required: ['itemReviewed', 'author', 'reviewRating'], recommended: [] },
  Person: { required: ['name'], recommended: ['url', 'sameAs', 'jobTitle'] },
};
const ARTICLE_TYPES = new Set(['Article', 'NewsArticle', 'BlogPosting']);

/** Where a JSON parse error happened, as a line number, so the visitor can find it. */
function errorLine(text, message) {
  const pos = /position (\d+)/.exec(message)?.[1];
  if (pos === undefined) return null;
  return text.slice(0, Number(pos)).split('\n').length;
}

/** Strip the HTML comment wrappers and CDATA some CMSs put around JSON-LD. */
function unwrap(text) {
  return text.trim().replace(/^<!--/, '').replace(/-->$/, '').replace(/^\/\*<!\[CDATA\[\*\//, '').replace(/\/\*\]\]>\*\/$/, '').trim();
}

const typesOf = (node) => [].concat(node?.['@type'] ?? []).map((t) => String(t).replace(/^https?:\/\/schema\.org\//, ''));

/**
 * Parse every JSON-LD block and flatten @graph arrays and nested objects into a list of typed nodes.
 * Returns { nodes: [{ types, data, block }], errors: [{ block, message, line }] }
 */
export function parseJsonLd(blocks) {
  const nodes = [];
  const errors = [];
  blocks.forEach((raw, block) => {
    const text = unwrap(raw);
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      errors.push({ block, message: err.message, line: errorLine(text, err.message) });
      return;
    }
    const seen = new Set();
    const walk = (value, depth) => {
      if (!value || typeof value !== 'object' || seen.has(value) || depth > 8) return;
      seen.add(value);
      if (Array.isArray(value)) { value.forEach((v) => walk(v, depth)); return; }
      const types = typesOf(value);
      if (types.length) nodes.push({ types, data: value, block, nested: depth > 0 });
      for (const [key, v] of Object.entries(value)) {
        if (key === '@context') continue;
        walk(v, key === '@graph' ? depth : depth + 1);
      }
    };
    walk(data, 0);
  });
  return { nodes, errors };
}

function ruleFor(type) {
  if (LOCAL_TYPES.has(type)) return ['LocalBusiness', RULES.LocalBusiness];
  if (ARTICLE_TYPES.has(type)) return ['Article', RULES.Article];
  return RULES[type] ? [type, RULES[type]] : [null, null];
}

const has = (obj, key) => obj[key] !== undefined && obj[key] !== null && obj[key] !== '' && !(Array.isArray(obj[key]) && !obj[key].length);

/**
 * Check each top-level typed node against the property lists.
 * Returns [{ type, group, missingRequired, missingRecommended, notes }]
 */
export function checkSchema(nodes) {
  const results = [];
  for (const node of nodes) {
    if (node.nested) continue; // nested objects (an address inside a business) are checked by their parent
    for (const type of node.types) {
      const [group, rule] = ruleFor(type);
      if (!rule) continue;
      const d = node.data;
      const notes = [];

      if (group === 'LocalBusiness') {
        const addr = d.address;
        if (addr && typeof addr === 'object') {
          for (const k of ['streetAddress', 'addressLocality', 'addressRegion', 'postalCode']) {
            if (!has(addr, k)) notes.push(`address is missing ${k}`);
          }
        } else if (typeof addr === 'string') {
          notes.push('address is a plain string; use a PostalAddress object');
        }
        if (has(d, 'geo') && (!has(d.geo, 'latitude') || !has(d.geo, 'longitude'))) notes.push('geo needs latitude and longitude');
        if (has(d, 'openingHours') && !has(d, 'openingHoursSpecification')) notes.push('openingHours works, but openingHoursSpecification is the form Google documents');
      }
      if (group === 'FAQPage') {
        const qs = [].concat(d.mainEntity ?? []);
        const bad = qs.filter((q) => !typesOf(q).includes('Question') || !q.acceptedAnswer?.text);
        if (bad.length) notes.push(`${bad.length} of ${qs.length} questions are missing a Question type or acceptedAnswer.text`);
      }
      if (group === 'BreadcrumbList') {
        const items = [].concat(d.itemListElement ?? []);
        const bad = items.filter((it) => it.position === undefined || !(it.name || it.item?.name));
        if (bad.length) notes.push(`${bad.length} breadcrumb items are missing position or name`);
      }
      if (group === 'Product' && !has(d, 'offers') && !has(d, 'review') && !has(d, 'aggregateRating')) {
        notes.push('Product needs offers, review or aggregateRating to show as a rich result');
      }

      results.push({
        type,
        group,
        missingRequired: rule.required.filter((k) => !has(d, k)),
        missingRecommended: rule.recommended.filter((k) => !has(d, k)),
        notes,
      });
    }
  }
  return results;
}

/** Phone numbers found in schema, as digits only, for comparing with tel: links on the page. */
export function schemaPhones(nodes) {
  return [...new Set(nodes.flatMap((n) => [].concat(n.data.telephone ?? [])).map(digits).filter(Boolean))];
}

/** Keep the last 10 digits so +1 (719) 555-0100 and 719.555.0100 compare equal. */
export function digits(phone) {
  const d = String(phone).replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}
