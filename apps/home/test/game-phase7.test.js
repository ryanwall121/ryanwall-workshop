// Phase 7: the 30-request deck, the daily quarter, the review tip and the last two devs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { REQUESTS, BASES, CLASSIC, byId } from '../public/playground/just-one-more-script/engine/requests.js';
import { FIXES } from '../public/playground/just-one-more-script/engine/fixes.js';
import { COMPANIES } from '../public/playground/just-one-more-script/engine/companies.js';
import { measurePage, rate } from '../public/playground/just-one-more-script/engine/vitals.js';
import { deal, HARD } from '../public/playground/just-one-more-script/engine/systems/deck.js';
import { auditLines } from '../public/playground/just-one-more-script/engine/systems/devs.js';
import { dailySeed } from '../public/playground/just-one-more-script/engine/rng.js';
import { dealQuarter, playStrong, winRate } from '../public/playground/just-one-more-script/engine/solver.js';

const act = (g, a) => C.act(g, a);
const ship = (g) => C.nextSprint(C.act(g, { type: 'ship' }));
const subsets = (a, k) => (k === 0 ? [[]] : a.flatMap((x, i) => subsets(a.slice(i + 1), k - 1).map((s) => [x, ...s])));

test('40 requests on both pages, and each one alone can be brought out of the red within a sprint', () => {
  assert.equal(REQUESTS.length, 40);
  assert.ok(REQUESTS.filter((r) => r.page === 'donate').length >= 10);
  for (const r of REQUESTS) {
    const base = BASES.find((b) => b.page === r.page);
    const fixes = r.fixes.filter((f) => f !== 'pushBack' && f !== 'removeVendor');
    const cheapest = Math.min(...[0, 1, 2, 3, 4].flatMap((k) => subsets(fixes, k)).filter((sub) => {
      const s = sub.reduce((acc, f) => FIXES[f].apply(acc), { ...r.start });
      const m = measurePage([{ page: r.page, s: base.start }, { page: r.page, s }], r.page);
      return ['LCP', 'CLS', 'INP'].every((k) => rate(k, m[k]) !== 'poor');
    }).map((sub) => sub.reduce((t, f) => t + FIXES[f].cost, 0)));
    assert.ok(cheapest <= 4, `${r.id} needs ${cheapest} points`);
    for (const f of r.fixes) assert.ok(FIXES[f], `${r.id}: ${f}`);
  }
});

test('the deal ramps: easy first, medium and hard last, no repeats, hard cards only from sprint 5', () => {
  for (const [id, c] of Object.entries(COMPANIES)) for (let seed = 1; seed <= 30; seed++) {
    const d = deal(c.sprints, seed, 1, c.mix || 0);
    assert.equal(d.length, c.sprints, id);
    assert.equal(new Set(d).size, d.length, `${id} ${seed} repeats`);
    assert.ok(d.slice(0, 3).every((r) => byId[r].level === 1), `${id} ${seed} starts easy`);
    assert.ok(d.slice(-3).every((r) => byId[r].level >= 2), `${id} ${seed} ends hard`);
    assert.ok(d.findIndex((r) => HARD.includes(r)) >= 4, `${id} ${seed} hard card at sprint 5 or later`);
  }
  assert.deepEqual(deal(10, 42, 0.5, 0.75), deal(10, 42, 0.5, 0.75), 'same seed, same deal');
});

test('every dealt quarter has a way through: the strong player wins it', () => {
  for (const company of Object.keys(COMPANIES)) for (let seed = 1; seed <= 6; seed++) {
    const g = dealQuarter({ seed, company, dev: 'marketer' });
    assert.equal(g.deck.length, COMPANIES[company].sprints);
    assert.ok(C.won(playStrong(g, { depth: 1 })), `${company} ${seed}`);
  }
});

test('deck off: the first version\'s eight, in order', () => {
  assert.deepEqual(C.newGame({ features: { deck: false } }).deck, CLASSIC);
});

test('the daily quarter is the same deal for everyone on the same day', () => {
  const day = dailySeed(new Date(2026, 11, 27));
  assert.equal(day, 20261227);
  const a = dealQuarter({ seed: day, company: 'mid', dev: 'coder', daily: true });
  const b = dealQuarter({ seed: day, company: 'mid', dev: 'coder', daily: true });
  assert.deepEqual(a.deck, b.deck);
  let g = a;
  while (g.phase !== 'review') g = g.phase === 'result' ? C.nextSprint(g) : act(g, { type: 'ship' });
  assert.match(C.resultLine(g), /daily quarter for 2026-12-27/);
});

test('the review ends with one thing to try next run', () => {
  let g = dealQuarter({ seed: 3, company: 'small', dev: 'coder' });
  while (g.phase !== 'review') g = g.phase === 'result' ? C.nextSprint(g) : act(g, { type: 'ship' });
  const r = C.review(g);
  assert.ok(r.tip && r.tip.length > 20, r.tip);
  assert.equal(C.review({ ...g, features: { ...g.features, tips: false } }).tip, undefined);
});

test('the Accessibility Specialist audits a page: it shows what comes back, and what it finds counts', () => {
  let g = C.newGame({ seed: 1, company: 'mid', dev: 'a11y', features: { deck: false, negotiation: false } });
  g = act(g, C.options(g).find((o) => o.type === 'power'));
  const carousel = C.current(g);
  assert.ok(auditLines(g, carousel).some((l) => /pause button/.test(l)));
  assert.equal(g.a11y.length, 1);
  const fix = C.options(g).find((o) => o.fixId === 'a11yFix');
  assert.ok(fix && fix.ok);
  const before = C.review(g).extra.find((e) => /accessibility/.test(e.label));
  assert.equal(before.points, -1);
  g = act(g, fix);
  assert.equal(C.review(g).extra.find((e) => /audit/.test(e.label)).points, 1);
});

test('the SRE rolls back last sprint\'s request and pays a point more for quick hacks', () => {
  let g = C.newGame({ seed: 1, company: 'mid', dev: 'sre', features: { deck: false, negotiation: false } });
  assert.equal(C.options(g).find((o) => o.type === 'power').ok, false, 'nothing shipped yet');
  g = ship(g);
  const hack = C.options(g).find((o) => o.itemId === 'cookies' && o.fixId === 'hackHide');
  assert.equal(hack.cost, FIXES.hackHide.cost + 1);
  g = act(g, C.options(g).find((o) => o.type === 'power'));
  assert.equal(g.items.find((i) => i.id === 'carousel').s.removed, true);
  assert.match(g.events.join(' '), /Rolled back the hero carousel/);
});

test('phase 7 balance: careless players near the targets, and the four devs close at small and mid', () => {
  const rate = (company, dev, runs) => winRate((s) => dealQuarter({ seed: s, company, dev }), 'careless', runs).rate;
  for (const [company, lo, hi] of [['small', 0.6, 0.95], ['mid', 0.35, 0.7]]) {
    const rates = ['coder', 'marketer', 'a11y', 'sre'].map((dev) => rate(company, dev, 50));
    const avg = rates.reduce((a, b) => a + b) / rates.length;
    assert.ok(avg >= lo && avg <= hi, `${company} ${rates.join(' ')}`);
    assert.ok(Math.max(...rates) - Math.min(...rates) <= 0.25, `${company} ${rates.join(' ')}`);
  }
  const ent = rate('enterprise', 'marketer', 30);
  assert.ok(ent >= 0.05 && ent <= 0.45, `enterprise ${ent}`);
});

test('a launch freeze blocks visible fixes on its page for its sprints, and invisible ones still work', () => {
  let x = C.newGame({ seed: 1, company: 'small', dev: 'coder', deckIds: ['galaLaunch', 'iconFont', 'storyPhotos'] });
  assert.deepEqual(x.deck.slice(0, 3), ['galaLaunch', 'iconFont', 'storyPhotos']);
  const opt = (id, fix) => C.options(x).find((o) => o.itemId === id && o.fixId === fix);
  assert.equal(opt('galaLaunch', 'compress').ok, false);
  assert.match(opt('galaLaunch', 'compress').why, /Frozen: launch week for the gala campaign/);
  assert.equal(opt('galaLaunch', 'modern').ok, true, 'not visible, so allowed');
  assert.equal(opt('galaLaunch', 'pushBack').ok, true, 'pushing back is still allowed');
  x = ship(x);
  assert.equal(opt('iconFont', 'svgIcons').ok, false, 'still frozen the next sprint');
  x = ship(x);
  assert.equal(opt('storyPhotos', 'compress').ok, true, 'thawed');
  assert.equal(C.options(C.newGame({ seed: 1, company: 'small', dev: 'coder', deckIds: ['galaLaunch'], features: { freezes: false } })).find((o) => o.fixId === 'compress' && o.itemId === 'galaLaunch').ok, true);
});
