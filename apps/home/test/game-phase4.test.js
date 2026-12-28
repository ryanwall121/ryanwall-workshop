// Phase 4: negotiation and the first two devs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/playground/just-one-more-script/engine/core.js';
import { DEVS } from '../public/playground/just-one-more-script/engine/devs.js';
import { COMPANIES } from '../public/playground/just-one-more-script/engine/companies.js';
import { FIXES } from '../public/playground/just-one-more-script/engine/fixes.js';
import { winRate } from '../public/playground/just-one-more-script/engine/solver.js';

const LATER = { hidden: false, debt: false, time: false, deck: false };
const fresh = (company, dev, features = {}, seed = 1) => C.newGame({ seed, company, dev, features: { ...LATER, ...features } });
const opt = (g, itemId, fixId) => C.options(g).find((o) => o.itemId === itemId && o.fixId === fixId);
const act = (g, a) => C.act(g, a);

test('a fix that breaks a rule is held until you negotiate', () => {
  const g = fresh('mid', 'marketer');
  const o = opt(g, 'carousel', 'lazy');
  assert.equal(o.ok, false);
  assert.deepEqual(o.needs, { by: 'marketing' });
  assert.equal(act(g, { type: 'fix', itemId: 'carousel', fixId: 'lazy' }), g, 'not without talking first');
});

test('data beats vibes: one fitting finding wins the Great Coder their single turn', () => {
  let g = fresh('mid', 'coder');
  g = act(g, { type: 'investigate', itemId: 'carousel' });
  g = act(g, { type: 'negotiate', itemId: 'carousel', fixId: 'lazy' });
  g = act(g, C.options(g).find((o) => o.type === 'argue' && /lose donors/.test(o.label)));
  assert.equal(g.phase, 'sprint');
  assert.deepEqual(g.items.find((i) => i.id === 'carousel').applied, ['lazy']);
});

test('the right argument wins: the fix ships with no goodwill cost', () => {
  let g = fresh('mid', 'marketer');
  g = act(g, { type: 'investigate', itemId: 'carousel' });
  g = act(g, { type: 'negotiate', itemId: 'carousel', fixId: 'lazy' });
  assert.equal(g.phase, 'negotiation');
  assert.equal(g.negotiation.turns, 3, 'charisma 5: three turns');
  const card = C.options(g).find((o) => o.type === 'argue' && /lose donors/.test(o.label));
  g = act(g, card);
  assert.equal(g.phase, 'sprint');
  assert.deepEqual(g.items.find((i) => i.id === 'carousel').applied, ['lazy']);
  assert.equal(g.goodwill, 100);
  assert.equal(g.stakeholders.marketing.goodwill, 6, 'they agreed, so nothing is noticed');
  assert.equal(g.points, COMPANIES.mid.points - 1 - 1 - 1, 'investigate, negotiate, the fix');
});

test('the wrong argument backfires, and a lost argument can be overruled or dropped', () => {
  let g = fresh('mid', 'coder');
  g = act(g, { type: 'negotiate', itemId: 'carousel', fixId: 'lazy' });
  assert.equal(g.negotiation.turns, 1, 'charisma 2: one turn');
  g = act(g, { type: 'argue', cardId: 'faster' });
  assert.equal(g.negotiation.result, 'lost');
  const dropped = act(g, { type: 'drop' });
  assert.equal(dropped.phase, 'sprint');
  assert.deepEqual(dropped.items.find((i) => i.id === 'carousel').applied, []);
  const overruled = act(g, { type: 'overrule' });
  assert.deepEqual(overruled.items.find((i) => i.id === 'carousel').applied, ['lazy']);
  assert.equal(overruled.goodwill, DEVS.coder.goodwill - 8);
});

test('with negotiation off, breaking a rule just costs goodwill', () => {
  const g = fresh('mid', 'marketer', { negotiation: false });
  assert.equal(opt(g, 'carousel', 'lazy').ok, true);
  assert.equal(act(g, { type: 'fix', itemId: 'carousel', fixId: 'lazy' }).goodwill, 92);
});

test('the Great Coder sees every description and pays less for big fixes', () => {
  const g = { ...fresh('mid', 'coder'), sprint: 9 };
  assert.equal(C.describes(g), true);
  assert.equal(C.costOf(g, g.items.find((i) => i.id === 'carousel'), 'split'), FIXES.split.cost - 1);
  assert.equal(g.goodwill, DEVS.coder.goodwill);
});

test('Narrow it down hides the fake fixes and half the wrong ones, once', () => {
  let g = fresh('small', 'coder');
  const before = C.options(g).filter((o) => o.type === 'fix' && o.itemId === 'carousel').length;
  g = act(g, { type: 'power' });
  const after = C.options(g).filter((o) => o.type === 'fix' && o.itemId === 'carousel');
  assert.ok(after.length < before);
  assert.equal(after.some((o) => FIXES[o.fixId].fake), false);
  assert.equal(C.options(g).some((o) => o.type === 'power'), false, 'once a quarter');
});

test('Take them to lunch lifts the rule on this request for this sprint', () => {
  let g = fresh('mid', 'marketer');
  g = act(g, { type: 'power' });
  assert.equal(opt(g, 'carousel', 'lazy').ok, true);
  assert.equal(act(g, { type: 'fix', itemId: 'carousel', fixId: 'lazy' }).goodwill, 100);
});

// The careless win-rate targets now live in game-phase7.test.js, measured on the full game
// with the deck; company numbers were retuned for it. Here: the strong player still gets through.
test('phase 4 balance: the strong player gets through as either dev', () => {
  for (const dev of ['coder', 'marketer']) assert.equal(winRate((s) => fresh('mid', dev, {}, s), 'strong', 8).rate, 1, dev);
});

test('only this problem\'s findings come into the talk, not ones from other requests', () => {
  let g = fresh('mid', 'marketer');
  g = act(g, { type: 'investigate', itemId: 'carousel' });
  g = C.nextSprint(act(g, { type: 'ship' }));
  g = act(g, { type: 'investigate', itemId: 'cookies' });
  g = act(g, { type: 'negotiate', itemId: 'cookies', fixId: 'defer' });
  const said = C.options(g).filter((o) => o.type === 'argue').map((o) => o.label).join(' | ');
  assert.doesNotMatch(said, /carousel/i, said);
  assert.match(said, /cookie banner/);
  assert.ok(g.findings.some((f) => f.itemId === 'carousel'), 'the carousel findings are still on file');
});
