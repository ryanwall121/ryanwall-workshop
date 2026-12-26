// Just One More Script: the page around the model. The rules and math are in model.js.
import {
  newGame, startRound, applyFix, ship, nextRound, measure, rate, fixesFor, costOf, noteFor,
  resultLine, FIXES, LINES, REQUESTS, START_GOODWILL, FIXES_PER_ROUND,
} from './model.js';

const $ = (id) => document.getElementById(id);
const field = (root, name) => root.querySelector(`[data-field="${name}"]`);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const RATING_WORDS = { 'good': 'Good', 'needs-improvement': 'Needs work', 'poor': 'Fails' };

export function format(metric, v) {
  if (metric === 'LCP') return `${(v / 1000).toFixed(2)} s`;
  if (metric === 'CLS') return v.toFixed(2);
  if (metric === 'INP') return `${v} ms`;
  if (metric === 'weight') return v >= 1000 ? `${(v / 1000).toFixed(1)} MB` : `${v} KB`;
  return String(v);
}

/** Where the marker sits on a meter: the middle third is "needs work". */
function position(metric, v) {
  const [good, poor] = LINES[metric];
  const t = v <= good ? (v / good) / 3 : v <= poor ? 1 / 3 + ((v - good) / (poor - good)) / 3 : 2 / 3 + Math.min(1, (v - poor) / poor) / 3;
  return `${(Math.min(1, Math.max(0, t)) * 100).toFixed(1)}%`;
}

let game = newGame();
let last = null; // previous measurements, to point out what just changed

const announce = (text) => {
  const a = $('announce');
  a.textContent = '';
  requestAnimationFrame(() => { a.textContent = text; });
};

function drawMeters() {
  const m = measure(game.items);
  const changes = [];
  for (const row of $('meters').querySelectorAll('.meter')) {
    const k = row.dataset.metric;
    if (k === 'goodwill') {
      const g = game.goodwill;
      row.querySelector('.value').textContent = String(g);
      const r = g > 50 ? 'good' : g > 20 ? 'needs-improvement' : 'poor';
      row.dataset.rating = r;
      row.querySelector('.rating').textContent = r === 'good' ? 'Fine' : r === 'needs-improvement' ? 'Strained' : 'Thin';
      row.querySelector('.mark').style.setProperty('--pos', `${100 - Math.max(0, Math.min(100, (g / START_GOODWILL) * 100))}%`);
      continue;
    }
    const v = m[k];
    const r = rate(k, v);
    row.dataset.rating = r;
    row.querySelector('.value').textContent = format(k, v);
    row.querySelector('.rating').textContent = RATING_WORDS[r];
    row.querySelector('.mark').style.setProperty('--pos', position(k, v));
    const moved = last && last[k] !== v;
    row.classList.toggle('changed', !!moved);
    if (moved) changes.push(`${k === 'weight' ? 'Weight' : k} ${format(k, v)}, ${RATING_WORDS[r].toLowerCase()}`);
  }
  last = m;
  return changes;
}

function drawRequest() {
  const req = REQUESTS[game.round];
  const card = $('request');
  field(card, 'round').textContent = `Request ${game.round + 1} of ${REQUESTS.length}`;
  field(card, 'from').textContent = req.from;
  field(card, 'label').textContent = req.label;
  field(card, 'ask').textContent = req.ask;
  field(card, 'why').textContent = req.why;
}

function drawFixes() {
  const left = game.fixesLeft;
  field($('toolbox'), 'fixesLeft').textContent = `${left} of ${FIXES_PER_ROUND} left`;
  const groups = $('fix-groups');
  groups.replaceChildren();
  // The new request first, then the rest of the page, newest first.
  const order = [game.items[game.items.length - 1], ...game.items.slice(0, -1).reverse()];
  for (const item of order) {
    if (item.s.removed) continue;
    const g = el('section', 'fix-group');
    const h = el('h3', null, item.def.label);
    if (item === order[0]) h.append(el('span', 'tag', 'new'));
    g.append(h);
    const ids = fixesFor(item);
    if (ids.length) {
      const ul = el('ul', 'fixes');
      for (const id of ids) {
        const cost = costOf(item, id);
        const b = el('button', `fix${cost ? ' cost' : ''}`);
        b.type = 'button';
        b.dataset.item = item.id;
        b.dataset.fix = id;
        b.append(document.createTextNode(FIXES[id].name));
        b.append(el('small', null, `Helps ${FIXES[id].helps}${cost ? `. Costs ${cost} goodwill` : ''}`));
        b.disabled = left < 1;
        const li = el('li');
        li.append(b);
        ul.append(li);
      }
      g.append(ul);
    } else {
      g.classList.add('done');
    }
    if (item.applied.length) {
      const ul = el('ul', 'applied');
      for (const id of item.applied) ul.append(el('li', null, `${FIXES[id].name}: ${noteFor(item, id)}`));
      g.append(ul);
    }
    groups.append(g);
  }
}

/** A sketch of the homepage, drawn from what's on it. */
function drawPreview() {
  const page = $('pv-page');
  const list = $('pv-list');
  page.replaceChildren();
  list.replaceChildren();
  const live = new Map(game.items.filter((i) => !i.s.removed).map((i) => [i.id, i]));
  const shifts = (id) => (live.get(id)?.s.shift || 0) > 0.025;
  const add = (cls, html, id) => {
    const n = el('div', `pv ${cls}`);
    if (typeof html === 'string') n.textContent = html; else n.append(...html);
    if (id && shifts(id)) n.classList.add('shifts');
    page.append(n);
    return n;
  };
  const cookies = live.get('cookies');
  if (cookies && !cookies.applied.includes('reserve')) add('pv-banner-top', 'We use cookies. Accept?', 'cookies');
  add('pv-nav', [el('b', null, 'Riverbend Pantry'), el('span', null, 'Give  Volunteer  Find food')]);
  const hero = add('pv-hero', []);
  if (live.get('photo')) hero.append(el('b', null, live.get('photo').applied.includes('compress') ? 'Hero photo, 150 KB' : 'Hero photo, 6 MB'));
  else if (live.get('carousel')) hero.append(el('b', null, 'Slide 1 of 5'));
  else hero.append(el('b', null, 'Hero image'));
  if (live.get('carousel')) {
    const dots = el('div', 'pv-dots');
    for (let i = 0; i < 5; i++) dots.append(el('i'));
    hero.append(dots);
    if (shifts('carousel')) hero.classList.add('shifts');
  }
  const headline = live.get('headline');
  add('pv-headline', [el('b', null, headline ? 'Welcome back, friend' : 'Nobody in our county should go hungry')], 'headline');
  const ab = live.get('abtest');
  add('pv-btn', ab ? 'Donate (now in teal, maybe)' : 'Donate', 'abtest');
  // While the A/B test hides the page, the sketch fades too.
  page.classList.toggle('hidden-page', !!ab?.s.lcpDelay);
  const video = live.get('video');
  if (video) add('pv-video', video.applied.includes('facade') ? 'Play video (loads when pressed)' : 'Video player, loading');
  add('pv-text', 'This week: 2,140 families served.');
  if (live.get('pixels')) { const p = add('pv-pixels', []); for (let i = 0; i < 3; i++) p.append(el('i')); }
  if (cookies && cookies.applied.includes('reserve')) add('pv-banner-bottom', 'We use cookies. Accept?');
  if (live.get('popup')) add('pv-overlay', [el('b', null, 'Before you go: give $25?')]);

  for (const item of game.items) {
    if (item.id === 'page') continue;
    list.append(el('li', null, `${item.def.label}${item.s.removed ? ': pushed back' : item.applied.length ? `: ${item.applied.map((f) => FIXES[f].name.toLowerCase()).join(', ')}` : ''}`));
  }
}

function show(id) {
  for (const s of ['intro', 'board', 'end']) $(s).hidden = s !== id;
}

function draw() {
  drawRequest();
  drawFixes();
  drawPreview();
  return drawMeters();
}

function start() {
  game = startRound(newGame());
  last = null;
  show('board');
  $('result').hidden = true;
  $('toolbox').hidden = false;
  draw();
  last = measure(game.items);
  $('request-title').setAttribute('tabindex', '-1');
  $('request-title').focus();
  announce(arrival());
}

function arrival() {
  const req = REQUESTS[game.round];
  const m = measure(game.items);
  const red = ['LCP', 'CLS', 'INP'].filter((k) => rate(k, m[k]) === 'poor');
  return `Request ${game.round + 1}: ${req.from} wants a ${req.label.toLowerCase()}. ${red.length ? `${red.join(' and ')} now fail.` : 'Nothing fails yet.'}`;
}

function onFix(btn) {
  const before = game;
  const item = game.items.find((i) => i.id === btn.dataset.item);
  game = applyFix(game, btn.dataset.item, btn.dataset.fix);
  if (game === before) return;
  const changes = draw();
  // Keep focus in the toolbox: on the next fix of the same item, or the Ship button.
  const nextBtn = $('fix-groups').querySelector(`.fix[data-item="${item.id}"]:not(:disabled)`) || $('ship');
  nextBtn.focus();
  announce(`${FIXES[btn.dataset.fix].name}. ${noteFor(item, btn.dataset.fix)} ${changes.join('. ')}${changes.length ? '.' : ''} ${game.fixesLeft} ${game.fixesLeft === 1 ? 'fix' : 'fixes'} left.`);
}

function onShip() {
  game = ship(game);
  draw();
  const h = game.history[game.history.length - 1];
  if (game.phase === 'lost' || game.phase === 'won') return end();
  $('toolbox').hidden = true;
  const r = $('result');
  r.hidden = false;
  r.className = `result ${h.allGreen ? 'good' : ''}`;
  field(r, 'resultTitle').textContent = h.allGreen ? 'Shipped. Nobody noticed, which is the goal.' : 'Shipped, with some amber.';
  field(r, 'resultText').textContent = h.allGreen
    ? `Every meter is green. Goodwill is up to ${game.goodwill}.`
    : 'Nothing failed, but something needs work, and the next request will not help.';
  $('next').textContent = `Next request (${game.round + 2} of ${REQUESTS.length})`;
  r.focus();
}

function onNext() {
  game = nextRound(game);
  $('result').hidden = true;
  $('toolbox').hidden = false;
  last = measure(game.items.slice(0, -1));
  draw();
  $('request-title').focus();
  announce(arrival());
}

function end() {
  show('end');
  const e = $('end');
  const won = game.phase === 'won';
  const h = game.history[game.history.length - 1];
  e.className = `end ${won ? 'good' : 'bad'}`;
  field(e, 'endTitle').textContent = won ? 'You shipped every request.' : h.red.length ? `${h.red.join(' and ')} went red.` : 'Goodwill ran out.';
  field(e, 'endText').textContent = won
    ? `All ${REQUESTS.length} requests are live, and the page still passes. ${game.history.filter((x) => x.allGreen).length} of ${REQUESTS.length} rounds shipped all green.`
    : h.red.length
      ? `The page failed Core Web Vitals after the ${REQUESTS[game.round].label.toLowerCase()} went out. In real life, nobody would tell you for about 28 days.`
      : 'You said no one too many times. The page is fast, and nobody asks you to meetings anymore.';
  const recap = $('recap');
  recap.replaceChildren();
  for (const x of game.history) {
    const req = REQUESTS.find((r) => r.id === x.request);
    const m = x.metrics;
    recap.append(el('li', null, `${req.label}: LCP ${format('LCP', m.LCP)}, CLS ${format('CLS', m.CLS)}, INP ${format('INP', m.INP)}${x.red.length ? ', failed' : x.allGreen ? ', all green' : ''}`));
  }
  e.focus();
  announce(resultLine(game));
}

$('start').hidden = false;
$('start').addEventListener('click', start);
$('again').addEventListener('click', start);
$('ship').addEventListener('click', onShip);
$('next').addEventListener('click', onNext);
$('fix-groups').addEventListener('click', (ev) => {
  const b = /** @type {HTMLElement} */ (ev.target).closest('.fix');
  if (b && !(/** @type {HTMLButtonElement} */ (b)).disabled) onFix(b);
});
$('copy').addEventListener('click', () => {
  const text = `${resultLine(game)} ${location.origin}${location.pathname}`;
  navigator.clipboard.writeText(text).then(
    () => { $('copy').textContent = 'Copied'; announce('Result copied.'); },
    () => { announce('Your browser blocked the clipboard.'); },
  );
});
