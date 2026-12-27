// Phase 5: hidden consequences and tech debt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { REQUESTS } from '../public/playground/just-one-more-script/engine/requests.js';
import { DEBT } from '../public/playground/just-one-more-script/engine/systems/debt.js';
import { tellsFor } from '../public/playground/just-one-more-script/engine/systems/hidden.js';
import { winRate } from '../public/playground/just-one-more-script/engine/solver.js';

const LATER = { time: false, deck: false };
const fresh = (company, dev, features = {}, seed = 1) => C.newGame({ seed, company, dev, features: { ...LATER, ...features } });
const act = (g, a) => C.act(g, a);
const ship = (g) => C.nextSprint(C.act(g, { type: 'ship' }));
const fix = (g, itemId, fixId) => act(g, { type: 'fix', itemId, fixId });

test('every hidden consequence has a tell and a known fix', () => {
  for (const r of REQUESTS) for (const h of r.hidden || []) {
    assert.ok(h.tell && h.text, `${r.id}:${h.fix}`);
    assert.ok(r.fixes.includes(h.fix), `${r.id}:${h.fix} is one of its fixes`);
    assert.ok(h.in >= 1 && h.in <= 3, `${r.id}:${h.fix} flips 1 to 3 sprints later`);
  }
});

test('the tell shows on the request at mid, and not at small', () => {
  const at = (company) => { let g = fresh(company, 'marketer'); g = ship(g); return tellsFor(g, C.current(g)); };
  assert.deepEqual(at('mid'), ['Lee mentioned an audit of the cookie banner this quarter.']);
  assert.deepEqual(at('small'), []);
});

test("overruling Legal on the banner gets the fix taken back out two sprints later", () => {
  let h = ship(fresh('mid', 'marketer', { negotiation: false }));
  assert.equal(C.current(h).id, 'cookies');
  h = fix(h, 'cookies', 'defer');
  const blocking = () => h.items.find((i) => i.id === 'cookies').s.blockingMs;
  assert.equal(blocking(), 0);
  h = ship(h);
  h = ship(h);
  assert.equal(blocking(), 0, 'a sprint later, still fine');
  h = act(h, { type: 'ship' });
  assert.ok(blocking() > 0, 'two sprints later, it came back');
  assert.match(h.events.join(' '), /Legal's audit found the banner loading late/);
  assert.equal(h.flipped.length, 1);
  assert.deepEqual(h.items.find((i) => i.id === 'cookies').applied, []);
});

test('winning the argument first defuses it', () => {
  let g = ship(fresh('mid', 'marketer'));
  g = act(g, { type: 'investigate', itemId: 'cookies' });
  g = act(g, { type: 'negotiate', itemId: 'cookies', fixId: 'defer' });
  g = act(g, C.options(g).find((o) => o.type === 'argue' && /before any tracking/.test(o.label)));
  assert.equal(g.phase, 'sprint');
  for (let i = 0; i < 3; i++) g = ship(g);
  assert.equal(g.flipped.length, 0);
  assert.equal(g.items.find((i) => i.id === 'cookies').s.blockingMs, 0);
});

test('quick hacks add tech debt; at 5 fixes cost more; paying down costs 2 for 2', () => {
  let g = fresh('small', 'marketer');
  g = { ...g, debt: DEBT.slow };
  const reserve = C.options(g).find((o) => o.itemId === 'carousel' && o.fixId === 'reserve');
  assert.equal(reserve.cost, 2, '1 point, plus 1 for the debt');
  const pay = C.options(g).find((o) => o.type === 'payDebt');
  g = act(g, pay);
  assert.equal(g.debt, DEBT.slow - DEBT.payBack);
  let h = ship(ship(fresh('small', 'marketer')));
  h = fix(h, 'popup', 'hackTimeout');
  assert.equal(h.debt, 2);
});

test('at 8 debt, a past fix breaks and comes out at the start of a sprint', () => {
  let g = fix(fresh('small', 'marketer'), 'carousel', 'lazy');
  g = act({ ...g, debt: DEBT.breaks }, { type: 'ship' });
  g = C.nextSprint(g);
  assert.deepEqual(g.items.find((i) => i.id === 'carousel').applied, []);
  assert.match(g.events.join(' '), /Tech debt: "Lazy-load the images" on the hero carousel broke/);
});

// The careless win-rate targets now live in game-phase7.test.js, measured on the full game
// with the deck; company numbers were retuned for it. Here: the strong player still gets through.
test('phase 5 balance: the strong player gets through mid with hidden consequences and debt on', () => {
  for (const dev of ['coder', 'marketer']) assert.equal(winRate((s) => fresh('mid', dev, {}, s), 'strong', 8).rate, 1, dev);
});
