// Scroll engine for the case study pages.
//
// Each <section class="scene" data-scene="name"> gets a progress value from 0 to 1 as the
// reader scrolls through it, and the page's renderer for that name draws the scene at that
// point. Scrolling back up runs it backwards, like scrubbing a video.
//
// Wide screens: the scene is 230vh tall and its .stage is position: sticky, so progress is
// how far the scene has scrolled past the top. Narrow screens: no sticky, so progress follows
// the picture (.vis) as it moves up through the viewport.
//
// Reduced motion: scenes still respond to scroll, but seg() snaps to 0 or 1, so pictures jump
// between finished states and never show an in-between value (a gauge stuck at 43% would be
// a number that never happened). Counted steps (frames, tiles, checklist items) use segN().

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

export const scenes = [...document.querySelectorAll('.scene')].map((el) => ({ el, name: el.dataset.scene, vis: el.querySelector('.vis'), last: -1 }));
export const q = (s, sel) => s.vis.querySelector(sel);

/** Start drawing. R maps each scene name to a function (progress, scene) => void. */
export function run(R) {
  let sticky = true, queued = false;
  const chapters = [...document.querySelectorAll('.chap a')];
  const fill = document.querySelector('.chap .fill');

  const progress = (s) => {
    const vh = innerHeight;
    if (sticky) {
      const r = s.el.getBoundingClientRect(), span = r.height - vh;
      return span > 0 ? clamp(-r.top / span) : 1;
    }
    const v = s.vis.getBoundingClientRect();
    return clamp((vh * .92 - v.top) / (vh * .7));
  };

  const frame = () => {
    queued = false;
    for (const s of scenes) {
      const p = progress(s);
      if (Math.abs(p - s.last) < .002) continue;
      s.last = p;
      R[s.name](p, s);
    }
    const doc = document.documentElement;
    fill.style.width = clamp(scrollY / (doc.scrollHeight - innerHeight)) * 100 + '%';
    let cur = -1;
    scenes.forEach((s, i) => { if (s.el.getBoundingClientRect().top < innerHeight * .5) cur = i; });
    chapters.forEach((a, i) => (i === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  // Redraw everything when the layout mode, motion setting or color theme changes.
  const measure = () => {
    sticky = getComputedStyle(scenes[0].el.querySelector('.stage')).position === 'sticky';
    scenes.forEach((s) => { s.last = -1; });
    queue();
  };

  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', measure);
  reduce.addEventListener('change', measure);
  const themeWatch = new MutationObserver(measure);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', measure);
  measure();
}
