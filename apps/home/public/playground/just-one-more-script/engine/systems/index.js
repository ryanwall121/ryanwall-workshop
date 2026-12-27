// The systems, in the order their hooks run. Each one is a module of its own and switches off
// with its flag in features.js. To walk one back for good, remove it from this list.
import { sprintPoints } from './sprint-points.js';
import { fakeFixes } from './fake-fixes.js';
import { stacking } from './stacking.js';
import { investigate } from './investigate.js';
import { companies } from './companies.js';
import { stakeholders } from './stakeholders.js';

export const SYSTEMS = [companies, sprintPoints, fakeFixes, stacking, investigate, stakeholders];
