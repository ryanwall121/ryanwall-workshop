// Scenes for "Fixing a slow WordPress database query". Each function draws one scene at progress p (0 to 1).
// The engine that feeds p from the scroll position is in ../case-study.js.
import { reduce, clamp, segN, seg, ease, lerp, fmt, col, scenes, q, run } from '../case-study.js';

const R = {};

R.problem = (p, s) => {
  const t = ease(seg(p, .08, .7));
  q(s, '[data-k=err]').textContent = (98.7 * t).toFixed(1) + '%';
  q(s, '[data-b=err]').style.width = 98.7 * t + '%';
  q(s, '[data-k=rt]').textContent = (2.5 * t).toFixed(1) + ' s';
  q(s, '[data-b=rt]').style.width = (2.5 * t / 3) * 100 + '%';
  const ap = lerp(1, .02, t);
  q(s, '[data-k=ap]').textContent = ap.toFixed(2);
  q(s, '[data-b=ap]').style.width = ap * 100 + '%';
  q(s, '[data-b=ap]').style.background = ap > .5 ? 'var(--good)' : 'var(--bad)';
};

const layers = [
  ['Visitor’s browser', 'asks for a page'],
  ['Web server + PHP', 'starts WordPress'],
  ['WordPress + Elementor', 'builds the page'],
  ['Toolset content template', 'fills in the content'],
  ['Shortcode', 'runs a database query'],
  ['Database: wp_postmeta', 'about 55,000 rows read']
];
{
  const s = scenes.find(x => x.name === 'stack');
  s.vis.insertAdjacentHTML('afterbegin', layers.map(([a, b]) => `<div class="layer"><i class="plate"></i><p class="t"><b>${a}</b><span>${b}</span></p></div>`).join(''));
}
R.stack = (p, s) => {
  const H = s.vis.clientHeight, top = 70, bottom = H - 60, n = layers.length;
  const open = ease(seg(p, .05, .45));
  const ys = layers.map((_, i) => lerp(H / 2 - 20 + i * 9, top + i * (bottom - top) / (n - 1), open));
  s.vis.querySelectorAll('.layer').forEach((el, i) => {
    el.style.transform = `translateY(${ys[i]}px)`;
    el.querySelector('.t').style.opacity = open;
    el.classList.toggle('hot', i === n - 1 && p > .82);
  });
  const ride = seg(p, .5, .82);
  const tok = q(s, '.token');
  tok.style.opacity = ride > 0 && ride < 1 ? 1 : 0;
  tok.style.transform = `translateY(${lerp(ys[0], ys[n - 1], ease(ride)) - 8}px)`;
};

{
  const s = scenes.find(x => x.name === 'trail');
  q(s, '.tpl').innerHTML = Array.from({ length: 37 }, (_, i) => `<i>${i + 1}</i>`).join('');
}
R.trail = (p, s) => {
  const fr = s.vis.querySelectorAll('.frames li');
  const k = Math.floor(segN(p, .05, .45) * (fr.length + .01));
  fr.forEach((li, i) => { li.classList.toggle('on', i < k); li.classList.toggle('hit', i === fr.length - 1 && k >= fr.length); });
  const c = Math.round(segN(p, .5, .92) * 37);
  s.vis.querySelectorAll('.tpl i').forEach((t, i) => t.classList.toggle('ok', i < c));
  q(s, '[data-k=tpl]').textContent = `${c} / 37 checked`;
};

R.scan = (p, s) => {
  const cv = q(s, 'canvas'), W = cv.clientWidth, H = cv.clientHeight - 56, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(cv.clientHeight * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(cv.clientHeight * dpr); }
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, W, H + 56);
  const N = 2200, pad = 16, cols = Math.max(20, Math.round(Math.sqrt(N * (W - pad * 2) / (H - pad * 2)))), rows = Math.ceil(N / cols);
  const cell = Math.min((W - pad * 2) / cols, (H - pad * 2) / rows), g = cell > 6 ? 1.5 : .8;
  const ox = (W - cols * cell) / 2, oy = pad;
  const k = Math.floor((reduce.matches ? Math.floor(segN(p, .1, .85) * 4.01) / 4 : segN(p, .1, .85)) * N);
  const cLine = col('--line'), cBad = col('--bad'), cAcc = col('--accent');
  for (let i = 0; i < N; i++) {
    const cx = ox + (i % cols) * cell, cy = oy + Math.floor(i / cols) * cell;
    x.fillStyle = i < k - cols ? cBad : i < k ? cAcc : cLine;
    x.globalAlpha = i < k - cols ? .35 : 1;
    x.fillRect(cx, cy, cell - g, cell - g);
  }
  x.globalAlpha = 1;
  q(s, '[data-k=rows]').textContent = fmt(k / N * 54900);
};

R.fix = (p, s) => {
  const beat = q(s, '.beat');
  const b = seg(p, .14, .28);
  beat.style.opacity = 1 - b;
  beat.style.transform = `scale(${1 + b * .15})`;
  beat.style.visibility = b >= 1 ? 'hidden' : 'visible';
  const sv = q(s, 'svg'), W = sv.clientWidth, H = sv.clientHeight - 64;
  const lv = [1, 3, 9], path = [0, 1, 4], ys = [H * .16, H * .45, H * .74];
  const step = [seg(p, .32, .45), seg(p, .45, .58), seg(p, .58, .72)];
  const found = p > .78;
  const xs = lv.map(n => Array.from({ length: n }, (_, i) => (W / n) * (i + .5)));
  const bw = Math.min(W / 9 - 6, 62);
  let out = '';
  for (let l = 1; l < 3; l++) xs[l].forEach((x, i) => {
    const par = l === 1 ? 0 : Math.floor(i / 3);
    const on = path[l] === i && path[l - 1] === par && step[l] >= 1;
    out += `<line x1="${xs[l - 1][par]}" y1="${ys[l - 1] + 14}" x2="${x}" y2="${ys[l] - 14}" stroke="var(${on ? '--good' : '--line'})" stroke-width="${on ? 3 : 1.5}"/>`;
  });
  lv.forEach((n, l) => xs[l].forEach((x, i) => {
    const on = path[l] === i && step[l] >= 1;
    const w = l === 2 ? bw : Math.min(110, W / n - 12);
    out += `<rect x="${x - w / 2}" y="${ys[l] - 14}" width="${w}" height="28" rx="6" fill="var(${on ? '--good' : '--surface'})" fill-opacity="${on ? .2 : 1}" stroke="var(${on ? '--good' : '--line'})" stroke-width="${on ? 2.5 : 1.5}"/>`;
  }));
  const lab = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="13" font-family="ui-monospace,Menlo,monospace" fill="var(--muted)">${t}</text>`;
  out += lab(xs[0][0], ys[0] + 4.5, 'root');
  out += `<text x="14" y="24" font-size="13" font-family="ui-monospace,Menlo,monospace" fill="var(--muted)">Index: sorted by meta_key, then meta_value</text>`;
  const lx = xs[2][4];
  out += `<line x1="${lx}" y1="${ys[2] + 14}" x2="${lx}" y2="${H - 22}" stroke="var(${found ? '--good' : '--line'})" stroke-width="${found ? 3 : 1.5}" stroke-dasharray="4 4"/>`;
  out += `<circle cx="${lx}" cy="${H - 18}" r="${found ? 9 : 5}" fill="var(${found ? '--good' : '--line'})"/>`;
  if (found) out += `<text x="${lx - 16}" y="${H - 13}" text-anchor="end" font-size="14" font-weight="700" fill="var(--good)" font-family="system-ui,sans-serif">matching rows</text>`;
  sv.innerHTML = out;
  q(s, '[data-k=idx]').textContent = found ? 'a handful' : step[0] > 0 ? 'searching the index' : '55,000';
};

R.scare = (p, s) => {
  const cta = q(s, '.cta'), gone = seg(p, .08, .22), back = seg(p, .38, .48);
  const empty = gone * (1 - back);
  q(s, '.cta .in').style.opacity = 1 - empty;
  q(s, '.cta .gone').style.opacity = empty;
  cta.classList.toggle('empty', empty > .5);
  const n = Math.floor(segN(p, .45, .95) * 5.01);
  s.vis.querySelectorAll('.steps li').forEach((li, i) => li.classList.toggle('ok', i < n));
};

R.log = (p, s) => {
  const n = Math.floor(segN(p, .12, .8) * 3.01);
  s.vis.querySelectorAll('.log > div').forEach((d, i) => d.classList.toggle('fixed', i < n));
};

// One query on the same clock, before and after. Totals are the measured averages; the split inside each is illustrative.
R.race = (p, s) => {
  const sv = q(s, 'svg'), W = sv.clientWidth, H = sv.clientHeight;
  const u = segN(p, .08, .88);
  const t = reduce.matches ? (u < .4 ? 0 : u < .9 ? 1.0 : 2.5) : u * 2.5;
  const pad = 18, half = H / 2, mono = 'font-family="ui-monospace,Menlo,monospace"', sans = 'font-family="system-ui,sans-serif"';
  const box = (x, y, w, h, c, on, fillOn) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="var(${fillOn ? c : '--surface'})" fill-opacity="${fillOn ? .2 : 1}" stroke="var(${on ? c : '--line'})" stroke-width="${on ? 2.5 : 1.5}"/>`;
  const head = (y, name, c, total) => {
    const done = t >= total - .02;
    return `<text x="${pad}" y="${y}" font-size="15" font-weight="800" fill="var(${c})" ${sans}>${name}</text>`
      + `<text x="${W - pad}" y="${y}" text-anchor="end" font-size="15" font-weight="700" fill="var(${done ? c : '--muted'})" ${mono}>${Math.min(t, total).toFixed(1)} s${done ? ' done' : ''}</text>`;
  };
  let out = '';
  // Before: a flat pile of rows, read one by one. The matches turn up early, but the scan can't stop:
  // without an index it has no way to know there aren't more further down.
  const cols = Math.max(6, Math.floor((W - pad * 2 + 6) / 46)), rowsN = 3, N = cols * rowsN;
  const bw = (W - pad * 2 - (cols - 1) * 6) / cols, bh = 22, top = 46;
  const scanned = Math.floor(clamp((t - .05) / 2.35) * N + .0001);
  const match = [Math.floor(N * .18), Math.floor(N * .21)];
  out += head(24, 'Before: read every row', '--bad', 2.5);
  for (let i = 0; i < N; i++) {
    const x = pad + (i % cols) * (bw + 6), y = top + Math.floor(i / cols) * (bh + 7);
    const seen = i < scanned, hit = seen && match.includes(i), cur = i === scanned - 1 && t < 2.5;
    out += box(x, y, bw, bh, hit ? '--good' : '--bad', cur || hit, seen);
  }
  const rowsRead = Math.round(55000 * clamp((t - .05) / 2.35));
  out += `<text x="${pad}" y="${top + rowsN * (bh + 7) + 16}" font-size="13" fill="var(--muted)" ${mono}>${fmt(rowsRead)} of 55,000 rows read${t > 1 && t < 2.5 ? ', still going' : ''}</text>`;
  out += `<line x1="${pad}" y1="${half + 4}" x2="${W - pad}" y2="${half + 4}" stroke="var(--line)"/>`;
  // After: walk the sorted index straight to the matching rows.
  out += head(half + 34, 'After: use the index', '--good', 1.0);
  const lv = [1, 3, 9], path = [0, 1, 4], ys = [half + 70, half + 120, half + 170];
  const reach = [.1, .3, .5], found = t >= .7;
  const xs = lv.map(n => Array.from({ length: n }, (_, i) => pad + ((W - pad * 2) / n) * (i + .5)));
  const lw = Math.min((W - pad * 2) / 9 - 6, 62), tw = Math.min(110, (W - pad * 2) / 3 - 14), h2 = 26;
  for (let l = 1; l < 3; l++) xs[l].forEach((x, i) => {
    const par = l === 1 ? 0 : Math.floor(i / 3), on = path[l] === i && path[l - 1] === par && t >= reach[l];
    out += `<line x1="${xs[l - 1][par]}" y1="${ys[l - 1] + h2 / 2}" x2="${x}" y2="${ys[l] - h2 / 2}" stroke="var(${on ? '--good' : '--line'})" stroke-width="${on ? 3 : 1.5}"/>`;
  });
  lv.forEach((n, l) => xs[l].forEach((x, i) => {
    const on = path[l] === i && t >= reach[l], w = l === 2 ? lw : l === 0 ? Math.min(90, tw) : tw;
    out += box(x - w / 2, ys[l] - h2 / 2, w, h2, '--good', on, on);
  }));
  out += `<text x="${xs[0][0]}" y="${ys[0] + 4.5}" text-anchor="middle" font-size="13" fill="var(--muted)" ${mono}>root</text>`;
  const lx = xs[2][4], ly = Math.min(H - 14, ys[2] + 44);
  out += `<line x1="${lx}" y1="${ys[2] + h2 / 2}" x2="${lx}" y2="${ly - 8}" stroke="var(${found ? '--good' : '--line'})" stroke-width="${found ? 3 : 1.5}" stroke-dasharray="4 4"/>`;
  out += `<circle cx="${lx}" cy="${ly}" r="${found ? 8 : 5}" fill="var(${found ? '--good' : '--line'})"/>`;
  if (found) out += `<text x="${lx - 14}" y="${ly + 5}" text-anchor="end" font-size="14" font-weight="700" fill="var(--good)" ${sans}>matching rows</text>`;
  sv.innerHTML = out;
};

R.after = (p, s) => {
  const sv = q(s, '.gauge svg'), W = sv.clientWidth, H = sv.clientHeight;
  const r = Math.max(60, Math.min(W / 2 - 30, H - 70)), cx = W / 2, cy = H - 34;
  const a = seg(p, .08, .38), b = seg(p, .45, .7);
  const v = b > 0 ? lerp(9.43, .8, ease(b)) : lerp(98.7, 9.43, ease(a));
  const label = b >= 1 ? 'under 1%' : (v < 10 ? v.toFixed(2) : v.toFixed(1)) + '%';
  const when = b > 0 ? 'the week after' : a > 0 ? 'June 17, 2025' : 'before the fix';
  const pt = (pct, rr) => { const t = Math.PI * (1 - pct / 100); return [cx + rr * Math.cos(t), cy - rr * Math.sin(t)]; };
  const [ex, ey] = pt(v, r), [sx, sy] = pt(0, r), [fx, fy] = pt(100, r), [nx, ny] = pt(v, r - 18);
  const c = v > 50 ? '--bad' : v > 5 ? '--warn' : '--good';
  sv.innerHTML = `<path d="M${sx} ${sy} A${r} ${r} 0 0 1 ${fx} ${fy}" fill="none" stroke="var(--line)" stroke-width="16" stroke-linecap="round"/>`
    + `<path d="M${sx} ${sy} A${r} ${r} 0 0 1 ${ex} ${ey}" fill="none" stroke="var(${c})" stroke-width="16" stroke-linecap="round"/>`
    + `<line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="var(--ink)"/>`
    + `<text x="${cx}" y="${cy - r * .38}" text-anchor="middle" font-size="${Math.min(44, r * .36)}" font-weight="800" fill="var(${c})" font-family="system-ui,sans-serif">${label}</text>`
    + `<text x="${cx}" y="${cy - r * .38 + 24}" text-anchor="middle" font-size="13.5" fill="var(--muted)" font-family="ui-monospace,Menlo,monospace">error rate, ${when}</text>`
    + `<text x="${sx}" y="${cy + 26}" text-anchor="middle" font-size="13" fill="var(--muted)" font-family="ui-monospace,Menlo,monospace">0%</text><text x="${fx}" y="${cy + 26}" text-anchor="middle" font-size="13" fill="var(--muted)" font-family="ui-monospace,Menlo,monospace">100%</text>`;
  const d = ease(seg(p, .72, .95));
  const set = (k, from, to, max, f) => {
    const t = q(s, `[data-t=${k}]`), A = from / max * 100, B = lerp(from, to, d) / max * 100;
    t.querySelector('.a').style.left = A + '%';
    t.querySelector('.b').style.left = B + '%';
    t.querySelector('.b').style.opacity = d > 0 ? 1 : 0;
    t.querySelector('.seg').style.left = Math.min(A, B) + '%';
    t.querySelector('.seg').style.width = Math.abs(B - A) + '%';
    q(s, `[data-k=${k}2]`).textContent = d > 0 ? `${f(from)} → ${f(lerp(from, to, d))}` : f(from);
  };
  set('rt', 2.5, 1.0, 3, x => x.toFixed(1) + ' s');
  set('ap', .02, .55, 1, x => x.toFixed(2));
};

run(R);
