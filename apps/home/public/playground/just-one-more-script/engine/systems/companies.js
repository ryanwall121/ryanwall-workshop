// Companies: the difficulty setting. Sets the sprint budget, how long fix descriptions stay
// visible, and how many fake fixes each request brings. Off: the small company's rules.
import { COMPANIES } from '../companies.js';

const company = (g) => COMPANIES[g.company] || COMPANIES.small;

export const companies = {
  id: 'companies',
  init(g) {
    const c = COMPANIES[g.company] ? g.company : 'small';
    return { ...g, company: c, fakeCount: COMPANIES[c].fakes };
  },
  points: (g, p) => (g.features.sprintPoints ? company(g).points : p),
  describes: (g, d) => d && g.sprint < company(g).describe,
};

export { company };
