// Unit tests for Just One More Script's rules and math (apps/home/public/playground/just-one-more-script/model.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../public/playground/just-one-more-script/model.js';
import { playThrough } from './game-solver.mjs';

const fresh = () => M.startRound(M.newGame());
const item = (g, id) => g.items.find((i) => i.id === id);

test('the page starts green before anyone asks for anything', () => {
  const m = M.measure(M.newGame().items);
  assert.deepEqual(m, { LCP: 1600, CLS: 0, INP: 82, weight: 400 });
  for (const k of Object.keys(M.LINES)) assert.equal(M.rate(k, m[k]), 'good', k);
});

test("ratings use Google's lines, inclusive at the good line", () => {
  assert.equal(M.rate('LCP', 2500), 'good');
  assert.equal(M.rate('LCP', 2501), 'needs-improvement');
  assert.equal(M.rate('LCP', 4001), 'poor');
  assert.equal(M.rate('CLS', 0.1), 'good');
  assert.equal(M.rate('CLS', 0.26), 'poor');
  assert.equal(M.rate('INP', 200), 'good');
  assert.equal(M.rate('INP', 501), 'poor');
});

test('the carousel arrives as asked and fails LCP', () => {
  const m = M.measure(fresh().items);
  assert.equal(M.rate('LCP', m.LCP), 'poor');
  assert.equal(m.CLS, 0.09);
});

test('shipping with nothing fixed loses on the first request', () => {
  const g = M.ship(fresh());
  assert.equal(g.phase, 'lost');
  assert.deepEqual(g.history[0].red, ['LCP']);
  assert.match(M.resultLine(g), /shipped 0 of 8 requests before LCP went red/);
});

test('lazy-loading the extra slides takes their bytes off the first load', () => {
  const g = M.applyFix(fresh(), 'carousel', 'lazy');
  const s = item(g, 'carousel').s;
  assert.equal(s.eagerKb, 0);
  assert.equal(s.imgKb, 240);
  assert.equal(M.measure(g.items).LCP, 2200);
});

test('fixes compose the same in either order', () => {
  const a = M.applyFix(M.applyFix(fresh(), 'carousel', 'lazy'), 'carousel', 'compress');
  const b = M.applyFix(M.applyFix(fresh(), 'carousel', 'compress'), 'carousel', 'lazy');
  assert.deepEqual(M.measure(a.items), M.measure(b.items));
});

test('two fixes per round, each fix once per item', () => {
  let g = M.applyFix(fresh(), 'carousel', 'lazy');
  assert.equal(M.applyFix(g, 'carousel', 'lazy'), g, 'same fix twice does nothing');
  g = M.applyFix(g, 'carousel', 'reserve');
  assert.equal(g.fixesLeft, 0);
  assert.equal(M.applyFix(g, 'page', 'preload'), g, 'no fixes left');
});

test('lazy-loading the hero photo is a trap: LCP gets worse, not better', () => {
  let g = playTo('photo');
  g = M.applyFix(g, 'photo', 'compress');
  const before = M.measure(g.items).LCP;
  g = M.applyFix(g, 'photo', 'lazy');
  assert.equal(M.measure(g.items).LCP, before + M.NET.lazyHeroPenalty);
});

test('deferring the A/B test trades the hidden page for flicker', () => {
  let g = playTo('abtest');
  const before = M.measure(g.items);
  g = M.applyFix(g, 'abtest', 'defer');
  const after = M.measure(g.items);
  assert.ok(after.LCP < before.LCP, 'LCP improves');
  assert.ok(after.CLS > before.CLS, 'CLS gets worse');
});

test('pushing back removes the request and costs goodwill', () => {
  const g = M.applyFix(fresh(), 'carousel', 'pushBack');
  assert.equal(g.goodwill, M.START_GOODWILL - 35);
  assert.deepEqual(M.measure(g.items), M.measure(M.newGame().items));
  assert.deepEqual(M.fixesFor(item(g, 'carousel')), []);
});

test('running out of goodwill ends the game even when the page passes', () => {
  let g = fresh();
  g = { ...g, goodwill: 30 };
  g = M.ship(M.applyFix(g, 'carousel', 'pushBack'));
  assert.equal(g.phase, 'lost');
  assert.match(M.resultLine(g), /goodwill ran out/);
});

test('the game can be won, and every round has a passing answer', () => {
  const { game, rounds } = playThrough();
  assert.equal(game.phase, 'won', M.resultLine(game));
  assert.equal(rounds.length, M.REQUESTS.length);
  for (const h of game.history) assert.deepEqual(h.red, [], h.request);
  assert.match(M.resultLine(game), /^Just One More Script: shipped all 8 requests/);
});

test('every request offers at least one fix, and every fix is used somewhere', () => {
  const used = new Set(['pushBack', ...M.PAGE.fixes]);
  for (const r of M.REQUESTS) {
    assert.ok(r.fixes.length, r.id);
    for (const f of r.fixes) { assert.ok(M.FIXES[f], `${r.id}: unknown fix ${f}`); used.add(f); }
    assert.ok(r.pushCost > 0, r.id);
  }
  assert.deepEqual([...used].sort(), Object.keys(M.FIXES).sort());
});

/** Plays the solver's moves until the named request is on the table. */
function playTo(id) {
  const { rounds } = playThrough();
  let g = fresh();
  for (const moves of rounds) {
    if (M.REQUESTS[g.round].id === id) return g;
    for (const [i, f] of moves) g = M.applyFix(g, i, f);
    g = M.nextRound(M.ship(g));
  }
  throw new Error(`never reached ${id}`);
}
