// Scenes for "The white screen that kept coming back". Each function draws one scene at progress p (0 to 1).
// The engine that plays each scene once when it comes into view is in ../case-study.js.
import { segN, seg, ease, fmt, scenes, q, run } from '../case-study.js';

const R = {};
const all = (s, sel) => [...s.vis.querySelectorAll(sel)];
// Show the first n items of a list, for counted steps (snaps cleanly in reduced motion since p is 0 or 1 there).
const reveal = (els, n, cls = 'on') => els.forEach((el, i) => el.classList.toggle(cls, i < n));

// Load 1 draws the whole page. Load 2 gets the header, then the page goes white. The badge always shows.
R.blank = (p, s) => {
  const second = p >= .5;
  const t = second ? segN(p, .55, .8) : segN(p, .05, .4);
  q(s, '[data-k=try]').textContent = second ? 'Load 2' : 'Load 1';
  q(s, '.load').style.width = t * 100 + '%';
  const blocks = all(s, '.pg b');
  const n = second ? (p >= .85 ? 0 : 1) : Math.ceil(t * blocks.length);
  reveal(blocks, n);
  q(s, '.browser').classList.toggle('white', second && p >= .85);
};

R.source = (p, s) => {
  const lines = all(s, '.lines li');
  reveal(lines, Math.floor(segN(p, .05, .7) * lines.length + (p >= .7 ? 1 : 0)));
  q(s, '.cut').classList.toggle('hit', p >= .75);
  q(s, '.eof').classList.toggle('on', p >= .82);
};

// Ten source rows per side: the first eight match, the ninth is where they split.
{
  const s = scenes.find((x) => x.name === 'diff');
  for (const ul of s.vis.querySelectorAll('.rows')) ul.innerHTML = Array.from({ length: 9 }, (_, i) => `<li${i === 8 ? ' class="split-row"' : ''}></li>`).join('');
}
R.diff = (p, s) => {
  for (const ul of s.vis.querySelectorAll('.rows')) {
    const rows = [...ul.children];
    rows.forEach((li, i) => {
      const k = segN(p, .05 + i * .06, .1 + i * .06) >= 1;
      li.classList.toggle('same', k && i < 8);
      li.classList.toggle('differ', k && i === 8);
    });
  }
  q(s, '.split').classList.toggle('on', p >= .65);
};

R.console = (p, s) => {
  q(s, '.err').classList.toggle('on', p >= .05);
  q(s, '.code .hot').classList.toggle('lit', p >= .3);
  q(s, '.in').classList.toggle('on', p >= .5);
  q(s, '.out').classList.toggle('on', p >= .62);
  q(s, '.why').classList.toggle('on', p >= .78);
};

R.headers = (p, s) => {
  const rows = all(s, 'dl div');
  reveal(rows, Math.ceil(segN(p, .05, .45) * rows.length));
  rows.forEach((el, i) => el.classList.toggle('hot', [1, 2, 4].includes(i) && p >= .5));
  q(s, '[data-k=age]').textContent = fmt(2448 * ease(seg(p, .5, .9)));
};

R.guard = (p, s) => {
  q(s, '.del').classList.toggle('gone', p >= .2);
  const adds = all(s, '.add');
  reveal(adds, Math.ceil(segN(p, .3, .75) * adds.length));
  q(s, '[data-k=ok]').classList.toggle('on', p >= .82);
};

// Eight requests: cached and fine, then cache off and some 502, then Perfmatters off and all 200.
const bad = [1, 4, 6];
{
  const s = scenes.find((x) => x.name === 'bypass');
  q(s, '.reqs').innerHTML = Array.from({ length: 8 }, () => '<span></span>').join('');
}
R.bypass = (p, s) => {
  const phase = p < .25 ? 0 : p < .7 ? 1 : 2;
  all(s, '.reqs span').forEach((el, i) => {
    const err = phase === 1 && bad.includes(i);
    el.textContent = err ? '502' : phase === 0 ? 'HIT' : '200';
    el.classList.toggle('e', err);
  });
  q(s, '.logline').classList.toggle('on', p >= .45);
  const off = p >= .7;
  const pm = q(s, '[data-k=pm]');
  pm.textContent = off ? 'OFF' : 'ON';
  pm.classList.toggle('on', !off);
};

// Click opens then snaps shut while the duplicate is there. Delete it, click again, and it stays open.
R.boot = (p, s) => {
  const dupe = q(s, '[data-k=dupe]'), menu = q(s, '.ddmenu'), note = q(s, '[data-k=dd]');
  dupe.classList.toggle('flag', p >= .3);
  dupe.classList.toggle('gone', p >= .55);
  const open = (p >= .1 && p < .18) || p >= .75;
  menu.classList.toggle('on', open);
  note.textContent = p >= .75 ? 'click: open' : 'click: open, close';
  note.classList.toggle('good', p >= .75);
};

R.counts = (p, s) => {
  const beat = q(s, '.beat'), b = seg(p, .12, .26);
  beat.style.opacity = 1 - b;
  beat.style.visibility = b >= 1 ? 'hidden' : 'visible';
  q(s, '.del').classList.toggle('gone', p >= .35);
  q(s, '.add').classList.toggle('on', p >= .4);
  const groups = all(s, '.groups li');
  const n = Math.floor(segN(p, .45, .8) * (groups.length + .01));
  groups.forEach((el, i) => el.classList.toggle('done', i < n));
  q(s, '[data-k=gc]').textContent = String(groups.length - n);
  q(s, '[data-k=total]').classList.toggle('gone', p >= .85);
};

R.res = (p, s) => {
  const rows = all(s, '.res-log div');
  reveal(rows, Math.floor(segN(p, .05, .85) * (rows.length + .01)), 'fixed');
};

run(R);
