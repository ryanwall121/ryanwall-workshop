// The systems, in the order their hooks run. Each one is a module of its own and switches off
// with its flag in features.js. To walk one back for good, remove it from this list.
import { deck } from './deck.js';
import { sprintPoints } from './sprint-points.js';
import { fakeFixes } from './fake-fixes.js';
import { stacking } from './stacking.js';
import { investigate } from './investigate.js';
import { freezes } from './freezes.js';
import { companies } from './companies.js';
import { stakeholders } from './stakeholders.js';
import { negotiation } from './negotiation.js';
import { devs } from './devs.js';
import { hidden } from './hidden.js';
import { debt } from './debt.js';
import { time } from './time.js';
import { reviewTip } from './review-tip.js';

export const SYSTEMS = [deck, companies, devs, sprintPoints, fakeFixes, stacking, investigate, freezes, stakeholders, negotiation, hidden, debt, time, reviewTip];
