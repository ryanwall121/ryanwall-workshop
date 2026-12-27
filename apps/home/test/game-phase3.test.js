// Phase 3: companies and stakeholders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { COMPANIES } from '../public/playground/just-one-more-script/engine/companies.js';
import { OVERRULE } from '../public/playground/just-one-more-script/engine/systems/stakeholders.js';
import { winRate } from '../public/playground/just-one-more-script/engine/solver.js';

const LATER = { negotiation: false, devs: false, hidden: false, debt: false, time: false, deck: false };
const fresh = (company, features = {}, seed = 1) => C.newGame({ seed, company, features: { ...LATER, ...features } });
const opt = (g, itemId, fixId) => C.options(g).find((o) => o.itemId === itemId && o.fixId === fixId);
const fix = (g, itemId, fixId) => C.act(g, { type: 'fix', itemId, fixId });

test('each company sets the sprint budget and who works there', () => {
  assert.equal(fresh('small').points, COMPANIES.small.points);
  assert.equal(fresh('mid').points, COMPANIES.mid.points);
  assert.deepEqual(Object.keys(fresh('small').stakeholders), ['founder']);
  assert.deepEqual(Object.keys(fresh('mid').stakeholders), ['marketing', 'legal', 'analytics']);
});

test('with companies off, everyone plays the small company', () => {
  const g = fresh('mid', { companies: false });
  assert.equal(g.company, 'small');
  assert.deepEqual(Object.keys(g.stakeholders), ['founder']);
});

test("breaking a rule warns first, then costs goodwill with them and with everyone", () => {
  const g = fresh('mid');
  const o = opt(g, 'carousel', 'lazy');
  assert.equal(o.ok, true);
  assert.match(o.why, /Breaks Morgan's rule/);
  const after = fix(g, 'carousel', 'lazy');
  assert.equal(after.goodwill, 100 - OVERRULE.yours);
  assert.equal(after.stakeholders.marketing.goodwill, 6 - OVERRULE.theirs);
  assert.equal(opt(g, 'carousel', 'reserve').warn, undefined, 'reserving space breaks no rule');
});

test('a stakeholder at zero blocks every fix in their area', () => {
  const g = { ...fresh('mid'), stakeholders: { ...fresh('mid').stakeholders, marketing: { goodwill: 0, watching: false } } };
  const o = opt(g, 'carousel', 'reserve');
  assert.equal(o.ok, false);
  assert.match(o.why, /Morgan won't approve anything here/);
  assert.equal(opt(g, 'carousel', 'pushBack').ok, true, 'pushing back still works');
});

test('a visible change in a watched area is sometimes noticed, a quiet one never', () => {
  let noticed = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let g = fresh('mid', {}, seed);
    for (let i = 0; i < 4; i++) g = C.nextSprint(C.act(g, { type: 'ship' }));
    assert.equal(C.current(g).id, 'photo');
    const before = g.goodwill;
    assert.equal(fix(g, 'photo', 'modern').goodwill, before, 'a format swap is quiet');
    if (fix(g, 'photo', 'compress').goodwill < before) noticed++;
  }
  assert.ok(noticed > 20 && noticed < 80, `noticed ${noticed} of 200 at a 25% chance`);
});

test('descriptions show for the first sprints at mid, all quarter at small', () => {
  const mid = { ...fresh('mid'), sprint: COMPANIES.mid.describe };
  assert.equal(C.describes(mid), false);
  const small = { ...fresh('small'), sprint: 7 };
  assert.equal(C.describes(small), true);
});

// The careless win-rate targets now live in game-phase7.test.js, measured on the full game
// with the deck; company numbers were retuned for it. Here: the strong player still gets through.
test('phase 3 balance: the strong player gets through every small and mid quarter', () => {
  for (const company of ['small', 'mid']) assert.equal(winRate((s) => fresh(company, {}, s), 'strong', 10).rate, 1, company);
});
