// Unit tests for Just One More Script's core: the vitals math, sprint points, fake fixes, the
// review, and the solver's phase 1 balance check. Each later system has its own test file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { rate, measure } from '../public/playground/just-one-more-script/engine/vitals.js';
import { FIXES } from '../public/playground/just-one-more-script/engine/fixes.js';
import { REQUESTS, BASES, CLASSIC } from '../public/playground/just-one-more-script/engine/requests.js';
import { playStrong, winRate } from '../public/playground/just-one-more-script/engine/solver.js';

// The classic game: phase 1 systems only, everything later switched off.
const LATER = { stacking: false, investigate: false, companies: false, stakeholders: false, negotiation: false, devs: false, hidden: false, debt: false, time: false, deck: false };
const fresh = (features = {}, seed = 1) => C.newGame({ seed, features: { ...LATER, ...features } });
const item = (g, id) => g.items.find((i) => i.id === id);
const fix = (g, itemId, fixId) => C.act(g, { type: 'fix', itemId, fixId });

test('both pages start green before anyone asks for anything', () => {
  const m = measure(BASES.map((b) => ({ id: b.id, page: b.page, s: b.start })));
  assert.deepEqual(m.home, { LCP: 1600, CLS: 0, INP: 82, weight: 400 });
  for (const v of Object.values(m)) for (const k of ['LCP', 'CLS', 'INP', 'weight']) assert.equal(rate(k, v[k]), 'good', k);
});

test("ratings use Google's lines, inclusive at the good line", () => {
  assert.equal(rate('LCP', 2500), 'good');
  assert.equal(rate('LCP', 2501), 'needs-improvement');
  assert.equal(rate('LCP', 4001), 'poor');
  assert.equal(rate('CLS', 0.1), 'good');
  assert.equal(rate('INP', 501), 'poor');
});

test('the first request lands as asked and fails LCP on the homepage', () => {
  const g = fresh();
  assert.equal(C.current(g).id, 'carousel');
  assert.equal(rate('LCP', C.measure(g.items).home.LCP), 'poor');
});

test('fixes cost sprint points, and an empty budget stops them', () => {
  let g = fresh();
  assert.equal(g.points, 7);
  g = fix(g, 'carousel', 'split');
  assert.equal(g.points, 5);
  g = { ...g, points: 1 };
  assert.equal(fix(g, 'carousel', 'smallerLib'), g, 'costs 2, only 1 left');
  assert.equal(C.options(g).find((o) => o.fixId === 'smallerLib').why, 'Not enough points');
});

test('with sprint points off, it plays like the first version: two fixes a request', () => {
  let g = fresh({ sprintPoints: false });
  assert.equal(g.points, 2);
  g = fix(fix(g, 'carousel', 'smallerLib'), 'carousel', 'split');
  assert.equal(g.points, 0);
});

test('fixes compose the same in either order', () => {
  const a = fix(fix(fresh(), 'carousel', 'lazy'), 'carousel', 'compress');
  const b = fix(fix(fresh(), 'carousel', 'compress'), 'carousel', 'lazy');
  assert.deepEqual(C.measure(a.items), C.measure(b.items));
});

test('each request offers one fake fix when fake fixes are on, and none when off', () => {
  const on = fresh();
  const fakes = C.options(on).filter((o) => o.itemId === 'carousel' && FIXES[o.fixId].fake);
  assert.equal(fakes.length, 1);
  const off = fresh({ fakeFixes: false });
  assert.equal(C.options(off).filter((o) => FIXES[o.fixId]?.fake).length, 0);
});

test('no fake fix makes a page better', () => {
  for (const f of Object.keys(FIXES).filter((k) => FIXES[k].fake)) {
    const g = fresh();
    const before = C.measure(g.items).home;
    const it = item(g, 'carousel');
    const after = C.measure(g.items.map((i) => (i === it ? { ...i, s: FIXES[f].apply(i.s) } : i))).home;
    assert.ok(after.LCP >= before.LCP && after.INP >= before.INP && after.CLS >= before.CLS, f);
  }
});

test('lazy-loading the hero photo is a trap: LCP gets worse', () => {
  const photo = REQUESTS.find((r) => r.id === 'photo');
  const s = FIXES.lazy.apply(FIXES.compress.apply({ ...photo.start }));
  const base = { id: 'b', page: 'home', s: BASES[0].start };
  const withLazy = measure([base, { id: 'p', page: 'home', s }]).home.LCP;
  const without = measure([base, { id: 'p', page: 'home', s: FIXES.compress.apply({ ...photo.start }) }]).home.LCP;
  assert.equal(withLazy, without + 700);
});

test('pushing back removes the request and costs goodwill', () => {
  const g = fix(fresh(), 'carousel', 'pushBack');
  assert.equal(g.goodwill, 65);
  assert.equal(item(g, 'carousel').s.removed, true);
  assert.equal(rate('LCP', C.measure(g.items).home.LCP), 'good');
});

test('shipping a failing page costs goodwill and goes in the ledger', () => {
  const g = C.act(fresh(), { type: 'ship' });
  assert.equal(g.goodwill, 100 - C.RED_SHIP_COST);
  assert.match(g.ledger[0].why, /Home LCP failing/);
  assert.equal(g.phase, 'result');
});

test('the same seed plays the same quarter', () => {
  assert.deepEqual(playStrong(fresh({}, 42)).history, playStrong(fresh({}, 42)).history);
});

test('every fix a request lists exists, and every request has real fixes', () => {
  for (const r of [...REQUESTS, ...BASES]) {
    for (const f of r.fixes) assert.ok(FIXES[f] && !FIXES[f].fake, `${r.id}: ${f}`);
    assert.ok(r.fixes.filter((f) => f !== 'pushBack').length >= 2, r.id);
  }
  assert.equal(CLASSIC.length, 8);
});

test('the strong player wins the classic quarter, promoted', () => {
  const end = playStrong(fresh());
  assert.equal(C.review(end).grade, 'promoted', C.resultLine(end));
});

// Phase 1 alone (no stacking, no people) is the easy end of the game. Since phase 3 the careless
// player reads full descriptions when they show, which lifts this from about 50% to about 80%.
test('phase 1 balance: a careless player wins most classic quarters, not all', () => {
  const { rate: r } = winRate((s) => fresh({}, s), 'careless', 150);
  assert.ok(r >= 0.5 && r <= 0.92, `careless win rate ${r}`);
});
