// The people. All made up. Each cares about one thing (which arguments land, see negotiation)
// and watches some areas (the tags on requests). A company lists who works there.
export const PEOPLE = {
  founder: { name: 'Dana', title: 'the founder', cares: 'mission', watches: [] },
  marketing: { name: 'Morgan', title: 'Marketing Director', cares: 'conversions', watches: ['brand', 'photo', 'video', 'campaign'] },
  legal: { name: 'Lee', title: 'General Counsel', cares: 'risk', watches: ['consent', 'tracking'] },
  analytics: { name: 'Avery', title: 'Analytics Lead', cares: 'data', watches: ['tracking', 'optimization', 'personalization'] },
  content: { name: 'Casey', title: 'Content Lead', cares: 'quality', watches: ['photo', 'video', 'content'] },
  fundraising: { name: 'Frankie', title: 'Development Director', cares: 'conversions', watches: ['fundraising', 'donate'] },
  cmo: { name: 'Jordan', title: 'Chief Marketing Officer', cares: 'optics', watches: ['brand', 'campaign', 'tracking'], exec: true },
  comms: { name: 'Sam', title: 'Communications Director', cares: 'quality', watches: ['video', 'content'] },
};

export const START_STAKEHOLDER_GOODWILL = 6;
export const MAX_STAKEHOLDER_GOODWILL = 10;

/** "Morgan, Marketing Director" */
export const who = (id) => `${PEOPLE[id].name}, ${PEOPLE[id].title}`;
