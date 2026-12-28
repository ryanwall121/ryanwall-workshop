// Phase 2: stacking and investigate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { FIXES } from '../public/playground/just-one-more-script/engine/fixes.js';
import { measurePage, rate } from '../public/playground/just-one-more-script/engine/vitals.js';
import { liveFixes } from '../public/playground/just-one-more-script/engine/systems/stacking.js';
import { readouts, costOfItem } from '../public/playground/just-one-more-script/engine/systems/investigate.js';
import { playSprint } from '../public/playground/just-one-more-script/engine/solver.js';

const LATER = { companies: false, stakeholders: false, negotiation: false, devs: false, hidden: false, debt: false, time: false, deck: false };
const fresh = (features = {}, seed = 1) => C.newGame({ seed, features: { ...LATER, ...features } });
const fix = (g, itemId, fixId) => C.act(g, { type: 'fix', itemId, fixId });
const opt = (g, itemId, fixId) => C.options(g).find((o) => o.itemId === itemId && o.fixId === fixId);

test('a fix used on a page is spent for that page', () => {
  let g = fix(fresh(), 'carousel', 'lazy');
  g = C.nextSprint(C.act(g, { type: 'ship' }));
  for (let i = 0; i < 3; i++) g = C.nextSprint(C.act(g, { type: 'ship' }));
  assert.equal(C.current(g).id, 'photo');
  const o = opt(g, 'photo', 'lazy');
  assert.equal(o.ok, false);
  assert.equal(o.why, 'Already used on this page');
  assert.equal(fix(g, 'photo', 'lazy'), g);
});

test('pushing back and removing a vendor never stack', () => {
  const g = fix(fresh(), 'carousel', 'pushBack');
  assert.deepEqual(g.spent, {});
});

test('with stacking off, the same fix works again on the same page', () => {
  let g = fix(fresh({ stacking: false }), 'carousel', 'lazy');
  for (let i = 0; i < 4; i++) g = C.nextSprint(C.act(g, { type: 'ship' }));
  assert.equal(opt(g, 'photo', 'lazy').ok, true);
});

test('fairness: with good play, every failing metric on a new request has two live fixes', () => {
  const low = [];
  for (let seed = 1; seed <= 15; seed++) {
    let g = fresh({}, seed);
    while (g.phase !== 'review') {
      if (g.phase === 'result') { g = C.nextSprint(g); continue; }
      const it = C.current(g);
      const m = measurePage(g.items, it.page);
      for (const k of ['LCP', 'CLS', 'INP']) if (rate(k, m[k]) !== 'good' && liveFixes(g, it.page, k, FIXES).length < 2) low.push(`${seed} ${it.id} ${k}`);
      g = playSprint(g);
    }
  }
  assert.deepEqual(low, []);
});

test('investigating costs a point, opens the readouts and reveals descriptions', () => {
  const g0 = fresh();
  const g = C.act(g0, { type: 'investigate', itemId: 'carousel' });
  assert.equal(g.points, g0.points - 1);
  assert.deepEqual(g.readout, { itemId: 'carousel', page: 'home' });
  assert.ok(g.findings.some((f) => f.metric === 'LCP' && f.amount === 3000));
  assert.equal(C.options(g).some((o) => o.type === 'investigate' && o.itemId === 'carousel'), false, 'once per item');
});

test('the readouts agree with the meters', () => {
  for (let seed = 1; seed <= 10; seed++) {
    let g = fresh({}, seed);
    while (g.phase !== 'review') {
      if (g.phase === 'result') { g = C.nextSprint(g); continue; }
      for (const page of ['home', 'donate']) {
        const r = readouts(g, page);
        assert.deepEqual(r.lab, measurePage(g.items, page));
        for (const o of r.opportunities) {
          const it = g.items.find((i) => i.def.label === o.label && i.page === page);
          assert.deepEqual(o.c, costOfItem(g, it));
        }
      }
      g = playSprint(g);
    }
  }
});
