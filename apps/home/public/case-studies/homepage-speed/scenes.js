// Scenes for "Speeding up a 12-second WordPress homepage". Each function draws one scene at progress p (0 to 1).
// The engine that feeds p from the scroll position is in ../case-study.js.
import { reduce, clamp, segN, seg, ease, lerp, fmt, col, scenes, q, run } from '../case-study.js';

const R = {};

R.load = (p, s) => {
  const t = 12.2 * seg(p, .05, .85);
  q(s, '[data-k=clock]').textContent = t.toFixed(1) + ' s';
  q(s, '.load').style.width = t / 12.2 * 100 + '%';
  [1, 2.5, 4.5, 7, 9.5, 12].forEach((at, i) => s.vis.querySelectorAll('.pg b')[i].classList.toggle('on', t >= at));
  const f = t / 12.2;
  q(s, '[data-k=sec]').textContent = t.toFixed(1) + ' s';
  q(s, '[data-k=mb]').textContent = (8.8 * f).toFixed(1) + ' MB';
  q(s, '[data-k=req]').textContent = fmt(332 * f);
};

R.quote = (p, s) => {
  q(s, '[data-b=ext]').style.width = 100 * ease(seg(p, .1, .8)) + '%';
  q(s, '[data-b=us]').style.width = (3 / 17) * 100 * ease(seg(p, .1, .3)) + '%';
};

// Waterfall: 332 rows, seeded so it draws the same every time. Types are weighted toward scripts and images.
const wf = (() => {
  let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  const types = ['--bad', '--bad', '--bad', '--bad', '--accent', '--accent', '--accent', '--warn', '--good', '--muted'];
  return Array.from({ length: 332 }, (_, i) => ({ start: Math.min(.95, (i / 332) * .8 + rnd() * .12), len: .02 + rnd() ** 2 * .25, type: types[Math.floor(rnd() * types.length)] }));
})();
R.wf = (p, s) => {
  const cv = q(s, 'canvas'), W = cv.clientWidth, Ht = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Ht * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Ht * dpr); }
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, W, Ht);
  const top = 70, bottom = Ht - 50, left = 16, right = W - 16, rh = (bottom - top) / 332;
  const n = Math.floor(segN(p, .05, .85) * 332);
  const shown = reduce.matches ? (n < 100 ? 0 : n < 250 ? 166 : 332) : n;
  const colors = {};
  for (let i = 0; i < shown; i++) {
    const w = wf[i], c = colors[w.type] || (colors[w.type] = col(w.type));
    x.fillStyle = c;
    x.fillRect(left + w.start * (right - left) * .8, top + i * rh, Math.max(2, w.len * (right - left) * .8), Math.max(1, rh - .4));
  }
  q(s, '[data-k=wreq]').textContent = fmt(shown);
};

const chips = [['PNG images', 0], ['Image sizes', 0], ['Big backgrounds', 0], ['Blocking JS', 1], ['Unused CSS', 1], ['Huge DOM', 1], ['Icon fonts', 1], ['Font loading', 1], ['Mobile slider', 2], ['Layout shift', 2]];
{
  const s = scenes.find(x => x.name === 'triage');
  s.vis.insertAdjacentHTML('beforeend', chips.map(([t]) => `<span class="chip">${t}</span>`).join(''));
}
R.triage = (p, s) => {
  const W = s.vis.clientWidth, H = s.vis.clientHeight, pad = 16, gap = 10;
  const cw = (W - pad * 2 - gap * 2) / 3, chipW = cw - 12;
  const binTop = H * .46 + 34;
  const count = [0, 0, 0];
  let r = 3; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  s.vis.querySelectorAll('.chip').forEach((el, i) => {
    const bin = chips[i][1], slot = count[bin]++;
    const px = pad + rnd() * (W - pad * 2 - chipW), py = 40 + rnd() * (H * .46 - 80), rot = (rnd() - .5) * 16;
    const bx = pad + bin * (cw + gap) + 6, by = binTop + slot * 42;
    const t = ease(seg(p, .08 + i * .07, .14 + i * .07));
    el.style.width = chipW + 'px';
    el.style.transform = `translate(${lerp(px, bx, t)}px,${lerp(py, by, t)}px) rotate(${lerp(rot, 0, t)}deg)`;
    el.classList.toggle('done', t >= 1);
  });
};

R.scare = (p, s) => {
  const on = seg(p, .1, .14) >= 1 && seg(p, .36, .4) < 1;
  q(s, '.form').classList.toggle('broken', on);
  const tg = q(s, '.toggle b');
  tg.textContent = on ? 'ON' : 'OFF';
  tg.classList.toggle('on', on);
  const k = Math.round(segN(p, .45, .92) * 86);
  q(s, '[data-k=steps]').textContent = `${k} / 86 steps`;
  q(s, '[data-b=steps]').style.width = k / 86 * 100 + '%';
};

R.week = (p, s) => {
  const n = Math.floor(segN(p, .08, .8) * 5.01);
  s.vis.querySelectorAll('.day').forEach((d, i) => d.classList.toggle('on', i < n));
  q(s, '.backup').style.opacity = p > .85 ? 1 : .3;
};

R.dev = (p, s) => {
  const secs = s.vis.querySelectorAll('.dev section');
  const a = segN(p, .05, .35), b = segN(p, .38, .62), c = segN(p, .66, .9);
  secs.forEach((el, i) => el.classList.toggle('on', [a, b, c][i] > 0 || i === 0));
  const crumbs = s.vis.querySelectorAll('.crumb span'), k = Math.floor(a * 4.6);
  crumbs.forEach((el, i) => { el.classList.toggle('on', i < k); el.classList.toggle('hit', i === 3 && k >= 4); });
  const ph = [630, 2160, 810, 1270], tot = 4870, f = seg(p, .2, .35);
  s.vis.querySelectorAll('.lcp i').forEach((el, i) => { el.style.width = ph[i] / tot * 100 * f + '%'; });
  const g = ease(seg(p, .4, .6));
  s.vis.querySelectorAll('[data-v]').forEach(el => { el.style.width = el.dataset.v / 7349 * 100 * g + '%'; });
  const dupN = Math.floor(c * 6.01);
  s.vis.querySelectorAll('.tags li').forEach((el, i) => el.classList.toggle('dup', i > 0 && i < dupN + 1));
};

R.cut = (p, s) => {
  const beat = q(s, '.beat'), b = seg(p, .14, .28);
  beat.style.opacity = 1 - b;
  beat.style.transform = `scale(${1 + b * .15})`;
  beat.style.visibility = b >= 1 ? 'hidden' : 'visible';
  const t = ease(seg(p, .32, .85));
  s.vis.querySelectorAll('[data-w]').forEach(i => { i.style.width = i.dataset.w * t + '%'; });
  q(s, '[data-k=share]').textContent = (67.83 * t).toFixed(1) + '%';
};

R.res = (p, s) => {
  const t = ease(seg(p, .08, .6)), m = ease(seg(p, .62, .9));
  q(s, '[data-k=lt]').textContent = lerp(12.2, 1.69, t).toFixed(t >= 1 ? 2 : 1) + ' s';
  q(s, '[data-k=rq]').textContent = fmt(lerp(332, 160, t));
  q(s, '[data-k=ps]').textContent = lerp(8.8, 2.6, t).toFixed(1) + ' MB';
  q(s, '[data-k=gs]').textContent = fmt(lerp(42, 88, t));
  q(s, '[data-k=save]').textContent = '$' + fmt(3000 * m);
};

run(R);
