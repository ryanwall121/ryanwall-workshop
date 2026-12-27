// The systems, in the order their hooks run. Each one is a module of its own and switches off
// with its flag in features.js. To walk one back for good, remove it from this list.
import { sprintPoints } from './sprint-points.js';
import { fakeFixes } from './fake-fixes.js';
import { stacking } from './stacking.js';
import { investigate } from './investigate.js';

export const SYSTEMS = [sprintPoints, fakeFixes, stacking, investigate];
