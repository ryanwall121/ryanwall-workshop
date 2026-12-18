// Business types the builder offers. The first group is every schema.org subtype of
// HomeAndConstructionBusiness (checked against schema.org's data file, 2026-12-13).
// Trades without their own type (landscaping, pest control, cleaning) use the parent type,
// because Google's docs say additionalType isn't supported for local business markup.
export const TYPE_GROUPS = [
  {
    label: 'Home services',
    types: [
      ['Electrician', 'Electrician'],
      ['GeneralContractor', 'General contractor'],
      ['HVACBusiness', 'HVAC business'],
      ['HousePainter', 'House painter'],
      ['Locksmith', 'Locksmith'],
      ['MovingCompany', 'Moving company'],
      ['Plumber', 'Plumber'],
      ['RoofingContractor', 'Roofing contractor'],
      ['HomeAndConstructionBusiness', 'Other home service (landscaping, pest control, cleaning...)'],
    ],
  },
  {
    label: 'Other local businesses',
    types: [
      ['AutoRepair', 'Auto repair'],
      ['ProfessionalService', 'Professional service'],
      ['LegalService', 'Legal service'],
      ['AccountingService', 'Accounting service'],
      ['RealEstateAgent', 'Real estate agent'],
      ['Dentist', 'Dentist'],
      ['LocalBusiness', 'Local business (generic)'],
    ],
  },
];

export const TYPES = new Map(TYPE_GROUPS.flatMap((g) => g.types));

/** The two catch-all types. Google asks for the most specific type that fits. */
export const GENERIC_TYPES = new Set(['LocalBusiness', 'HomeAndConstructionBusiness']);

export const typeLabel = (type) => (TYPES.get(type) || type).replace(/ \(.*\)$/, '');
