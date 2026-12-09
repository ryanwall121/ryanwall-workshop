// Animation engine for the case study pages.
//
// Each <section class="scene" data-scene="name"> has a renderer that draws the scene at a
// progress value from 0 to 1. A scene waits at 0 until its picture (.vis) is mostly in view,
// then plays from 0 to 1 once, on a timer, like a short clip. It doesn't replay or run
// backwards when the reader scrolls around; scrolling only decides when each clip starts.
//
// Reduced motion: scenes are drawn finished (progress 1) from the start, so nothing moves
// and no in-between value ever shows. seg() also snaps to 0 or 1 in that mode, and counted
// steps (frames, tiles, checklist items) use segN().

export const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Raw progress of p through the window [a, b], from 0 to 1. */
export const segN = (p, a, b) => clamp((p - a) / (b - a));
/** Same, but snapped to 0 or 1 when the reader prefers reduced motion. */
export const seg = (p, a, b) => { const t = segN(p, a, b); return reduce.matches ? (t >= .5 ? 1 : 0) : t; };
export const ease = (t) => t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

// Canvas can't read CSS variables, so resolve one through a hidden element's computed color.
const probe = document.createElement('i');
probe.hidden = true;
document.body.append(probe);
export const col = (name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; };

export const scenes = [...document.querySelectorAll('.scene')].map((el) => ({
  el, name: el.dataset.scene, vis: el.querySelector('.vis'),
  // Clip length in ms; a scene can set its own with data-dur.
  dur: Number(el.dataset.dur) || 3400,
  p: 0, start: 0, playing: false, played: false,
}));
export const q = (s, sel) => s.vis.querySelector(sel);

/** Start drawing. R maps each scene name to a function (progress, scene) => void. */
export function run(R) {
  const chapters = [...document.querySelectorAll('.chap a')];
  const fill = document.querySelector('.chap .fill');
  let ticking = false;

  const draw = (s) => R[s.name](s.p, s);

  const tick = (now) => {
    ticking = false;
    for (const s of scenes) {
      if (!s.playing) continue;
      if (!s.start) s.start = now;
      s.p = clamp((now - s.start) / s.dur);
      if (s.p >= 1) { s.playing = false; s.played = true; }
      draw(s);
    }
    if (scenes.some((s) => s.playing)) { ticking = true; requestAnimationFrame(tick); }
  };
  const play = (s) => {
    if (s.played || s.playing) return;
    if (reduce.matches) { s.p = 1; s.played = true; draw(s); return; }
    s.playing = true; s.start = 0;
    if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  };

  // Start a scene when most of its picture is on screen (or all of the screen is picture).
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const s = scenes.find((x) => x.vis === e.target);
      if (s && (e.intersectionRatio >= .55 || e.intersectionRect.height >= innerHeight * .6)) play(s);
    }
  }, { threshold: [0, .25, .55, .8, 1] });
  scenes.forEach((s) => io.observe(s.vis));

  // Chapter bar: reading position, and which scene is current.
  let queued = false;
  const bar = () => {
    queued = false;
    const doc = document.documentElement;
    fill.style.width = clamp(scrollY / (doc.scrollHeight - innerHeight)) * 100 + '%';
    let cur = -1;
    scenes.forEach((s, i) => { if (s.el.getBoundingClientRect().top < innerHeight * .5) cur = i; });
    chapters.forEach((a, i) => (i === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(bar); } }, { passive: true });

  // Redraw at the current progress when size, motion setting or color theme changes.
  const redraw = () => {
    for (const s of scenes) {
      if (reduce.matches && (s.played || s.playing)) { s.playing = false; s.played = true; s.p = 1; }
      draw(s);
    }
    bar();
  };
  addEventListener('resize', redraw);
  reduce.addEventListener('change', redraw);
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
  redraw();
}
