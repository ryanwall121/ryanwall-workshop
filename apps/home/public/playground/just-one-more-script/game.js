// Just One More Script: the page around the engine. The rules live in engine/, with no DOM.
// Each screen part is in ui/. Systems that need their own panel register it in ui/panels.js.
import { act, nextSprint, current, measure, sprintsIn, resultLine } from './engine/core.js';
import { byId, OWNERS } from './engine/requests.js';
import { dealQuarter } from './engine/solver.js';
import { PAGES } from './engine/vitals.js';
import { $, el, field, announce } from './ui/dom.js';
import { drawMeters } from './ui/meters.js';
import { drawToolbox } from './ui/toolbox.js';
import { drawSketches } from './ui/sketch.js';
import { drawReview } from './ui/review.js';
import { drawSetup, readSetup, loadChoices, saveChoices } from './ui/setup.js';
import { PANELS, HUD, TELLS, makeGame, meterExtra, fieldFor } from './ui/panels.js';

let game = null;
let before = null;
let choices = loadChoices();

function show(id) {
  for (const s of ['intro', 'board', 'end']) $(s).hidden = s !== id;
}

function drawHud() {
  const hud = $('hud');
  hud.replaceChildren();
  const items = [
    ['Sprint', `${game.sprint + 1} of ${sprintsIn(game)}`],
    ['Points left', String(game.points)],
    ['Goodwill', String(Math.max(0, game.goodwill))],
    ...HUD.flatMap((f) => f(game) || []),
  ];
  for (const [k, v] of items) {
    const d = el('div', 'hud-item');
    d.append(el('span', 'muted', k), el('b', null, v));
    hud.append(d);
  }
}

function drawRequest() {
  const item = current(game);
  const req = item.def;
  const card = $('request');
  field(card, 'round').textContent = `Sprint ${game.sprint + 1} of ${sprintsIn(game)}`;
  field(card, 'from').textContent = TELLS.from?.(game, req) || OWNERS[req.owner] || req.owner;
  field(card, 'page').textContent = PAGES[req.page].label;
  field(card, 'label').textContent = req.label;
  field(card, 'ask').textContent = req.ask;
  field(card, 'why').textContent = req.why;
  const tells = $('tells');
  tells.replaceChildren();
  for (const t of TELLS.lines?.(game, item) || []) tells.append(el('p', 'tell', t));
}

function draw() {
  drawHud();
  drawRequest();
  drawToolbox($('fix-groups'), $('sprint-actions'), game, onAct);
  drawSketches($('sketches'), game);
  for (const p of PANELS) p.draw(game, { onAct, field: fieldFor });
  const r = drawMeters($('meters'), game, before, (page, k) => meterExtra(game, page, k));
  before = r.m;
  $('toolbox').hidden = game.phase !== 'sprint';
  if (game.phase === 'negotiation') $('readouts').hidden = true;
  $('result').hidden = game.phase !== 'result';
  return r.changes;
}

function start(ev) {
  ev?.preventDefault();
  choices = readSetup(/** @type {HTMLFormElement} */ ($('setup')));
  saveChoices(choices);
  game = makeGame(dealQuarter, choices);
  before = measure(game.items);
  show('board');
  draw();
  focusRequest();
  announce(arrival());
}

function focusRequest() {
  $('request-title').setAttribute('tabindex', '-1');
  $('request-title').focus();
}

function arrival() {
  const req = byId[game.deck[game.sprint]];
  return `Sprint ${game.sprint + 1}: ${req.label}, on the ${PAGES[req.page].label.toLowerCase()}. ${game.points} points to spend.`;
}

function onAct(action) {
  const prev = game;
  game = act(game, action);
  if (game === prev) return;
  if (game.phase === 'review') return end();
  if (game.phase === 'result') return result();
  const changes = draw();
  const panel = PANELS.find((p) => p.focus?.(game, prev));
  if (panel) return;
  const same = action.itemId && $('fix-groups').querySelector(`[data-item="${action.itemId}"]:not(:disabled)`);
  /** @type {HTMLElement} */ (same || $('ship')).focus();
  announce([action.type === 'fix' ? 'Done.' : '', ...changes, `${game.points} points left.`].filter(Boolean).join(' '));
}

function result() {
  draw();
  const h = game.history[game.history.length - 1];
  const r = $('result');
  r.className = `result ${h.red.length ? 'bad' : h.green ? 'good' : ''}`;
  field(r, 'resultTitle').textContent = h.red.length ? `Shipped with ${h.red.join(' and ')} failing.` : h.green ? 'Shipped. Nobody noticed, which is the goal.' : 'Shipped, with some amber.';
  const ev = $('events');
  ev.replaceChildren();
  for (const e of game.events) ev.append(el('li', null, e));
  if (!game.events.length) ev.append(el('li', null, 'Nothing else happened. Enjoy it.'));
  $('next').textContent = `Next sprint (${game.sprint + 2} of ${sprintsIn(game)})`;
  r.focus();
  announce(field(r, 'resultTitle').textContent);
}

function onNext() {
  game = nextSprint(game);
  before = measure(game.items.slice(0, -1));
  draw();
  focusRequest();
  announce(arrival());
}

function end() {
  show('end');
  const line = drawReview($('end'), game);
  $('copy').textContent = 'Copy my result';
  $('end').focus();
  announce(line);
}

drawSetup($('setup-fields'), $('system-list'), choices);
$('setup').hidden = false;
$('setup').addEventListener('submit', start);
$('system-list').addEventListener('change', () => drawSetup($('setup-fields'), $('system-list'), readSetup(/** @type {HTMLFormElement} */ ($('setup')))));
$('again').addEventListener('click', () => { show('intro'); drawSetup($('setup-fields'), $('system-list'), choices); $('start').focus(); });
$('ship').addEventListener('click', () => onAct({ type: 'ship' }));
$('next').addEventListener('click', onNext);
$('copy').addEventListener('click', () => {
  const text = `${resultLine(game)} ${location.origin}${location.pathname}`;
  navigator.clipboard.writeText(text).then(
    () => { $('copy').textContent = 'Copied'; announce('Result copied.'); },
    () => { announce('Your browser blocked the clipboard.'); },
  );
});
