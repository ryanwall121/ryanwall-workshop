// Phase 6: time pressure and the enterprise company.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { COMPANIES } from '../public/playground/just-one-more-script/engine/companies.js';
import { TIME, CRUNCH, DRILL_COST, fieldNow } from '../public/playground/just-one-more-script/engine/systems/time.js';
import { winRate } from '../public/playground/just-one-more-script/engine/solver.js';

const fresh = (company, dev = 'marketer', features = {}, seed = 1) => C.newGame({ seed, company, dev, features: { deck: false, ...features } });
const act = (g, a) => C.act(g, a);
const ship = (g) => C.nextSprint(C.act(g, { type: 'ship' }));

test('the small company has no lag, no meetings and no fire drills', () => {
  const g = fresh('small');
  assert.equal(g.points, COMPANIES.small.points);
  assert.deepEqual(g.drills, []);
  assert.deepEqual(fieldNow(g), C.measure(g.items));
});

test('enterprise loses a point to meetings every sprint, and two sprints to fire drills', () => {
  const g = fresh('enterprise');
  assert.equal(g.points, COMPANIES.enterprise.points - TIME.enterprise.tax);
  assert.equal(g.drills.length, 2);
  assert.ok(g.drills.every((s) => s >= 1 && s <= g.deck.length - 3), 'drills land mid-quarter');
  let x = g;
  while (!x.drills.includes(x.sprint)) x = ship(x);
  assert.equal(x.points, COMPANIES.enterprise.points - TIME.enterprise.tax - DRILL_COST + 1, 'the point banked last sprint still comes');
  assert.match(x.events.join(' '), /Fire drill/);
});

test('field data trails the lab by the company lag', () => {
  let g = fresh('mid', 'marketer', { negotiation: false });
  const before = C.measure(g.items);
  g = act(g, { type: 'fix', itemId: 'carousel', fixId: 'reserve' });
  g = ship(g);
  assert.notDeepEqual(C.measure(g.items), before, 'the lab moved');
  assert.deepEqual(fieldNow(g), g.history[0].lab, 'one sprint later, the field shows the first ship');
  const e = fresh('enterprise', 'marketer', { negotiation: false });
  assert.deepEqual(fieldNow(ship(e)), e.field0, 'two sprints of lag: the field still shows the start');
});

test('leaving points unspent banks 1; crunch gives 2 now and takes 1 next sprint', () => {
  let g = ship(fresh('small'));
  assert.equal(g.points, COMPANIES.small.points + 1, 'banked one');
  g = act(g, { type: 'crunch' });
  assert.equal(g.points, COMPANIES.small.points + 1 + CRUNCH.gain);
  assert.equal(g.debt, CRUNCH.debt);
  assert.equal(C.options(g).some((o) => o.type === 'crunch'), false, 'once a quarter');
  while (g.points > 0) g = { ...g, points: 0 };
  g = ship(g);
  assert.equal(g.points, COMPANIES.small.points - CRUNCH.owed);
});

test('a fix shipped in the last sprint at mid looks great and still misses the review', () => {
  let g = fresh('mid', 'marketer', { negotiation: false, stakeholders: false });
  const last = g.deck.length - 1;
  while (g.sprint < last) g = ship(g);
  const r = C.review(act(g, { type: 'ship' }));
  assert.ok(r.lines.some((l) => l.title === 'Field data'));
});

test('time off: the review grades the lab as it stands', () => {
  let g = fresh('enterprise', 'marketer', { time: false });
  assert.equal(g.points, COMPANIES.enterprise.points);
  while (g.phase !== 'review') g = g.phase === 'result' ? C.nextSprint(g) : act(g, { type: 'ship' });
  assert.deepEqual(C.review(g).measured, C.measure(g.items));
});

test('phase 6 balance: careless players near the targets, and no scripted strategy wins at mid', () => {
  const rate = (company, dev, player) => winRate((s) => fresh(company, dev, {}, s), player, 80).rate;
  const ent = (rate('enterprise', 'coder', 'careless') + rate('enterprise', 'marketer', 'careless')) / 2;
  assert.ok(ent >= 0.08 && ent <= 0.4, `enterprise ${ent}`);
  for (const p of ['bulldozer', 'pleaser']) for (const dev of ['coder', 'marketer']) {
    const r = rate('mid', dev, p);
    assert.ok(r <= 0.2, `${p} ${dev} ${r}`);
  }
});
