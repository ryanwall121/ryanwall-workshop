// Small finishing touches on the home page. Each one checks its class on <html> (up-reveal,
// up-glow, up-intro, up-cards, up-count) before it acts, so removing a class in index.html
// turns that piece off. Styles live in home.css (polish section). Nothing here moves layout: only opacity,
// transform and CSS variables change, so none of it can cause a layout shift.

const on = (name) => document.documentElement.classList.contains('up-' + name);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Reveal on scroll. Blocks that are already on screen at load are left alone: hiding them
 * would flash, and hiding the biggest one would push Largest Contentful Paint later.
 */
function startReveal() {
  if (!on('reveal') || still()) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of document.querySelectorAll('.section-head, .card, .panel, #about p')) {
    if (el.getBoundingClientRect().top < innerHeight) continue;
    const i = [...el.parentElement.children].indexOf(el);
    el.style.setProperty('--d', Math.min(i, 4) * 80 + 'ms'); // cards in one grid arrive one after another
    el.classList.add('rv');
    io.observe(el);
  }
}

/** A soft light in the hero that eases toward the pointer, the same at 60 Hz and 144 Hz. */
function startGlow() {
  const hero = document.querySelector('.hero');
  if (!hero || !on('glow')) return;
  const glow = document.createElement('div');
  glow.className = 'hero-glow';
  glow.setAttribute('aria-hidden', 'true');
  hero.prepend(glow);
  let x = hero.clientWidth * 0.72, y = hero.clientHeight * 0.45, tx = x, ty = y, last = 0, moving = false;
  const follow = (now) => {
    const k = last ? 1 - Math.pow(0.5, (now - last) / 120) : 1;
    last = now;
    x += (tx - x) * k; y += (ty - y) * k;
    glow.style.setProperty('--gx', x + 'px');
    glow.style.setProperty('--gy', y + 'px');
    if (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) requestAnimationFrame(follow);
    else { moving = false; last = 0; }
  };
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = hero.getBoundingClientRect();
    tx = e.clientX - r.left; ty = e.clientY - r.top;
    if (still()) { x = tx; y = ty; last = 0; follow(performance.now()); return; }
    if (!moving) { moving = true; requestAnimationFrame(follow); }
  }, { passive: true });
  follow(performance.now());
}

/** Card and panel edges light up toward the pointer. */
function startCards() {
  if (!on('cards')) return;
  let queued = false, px = 0, py = 0;
  const paint = () => {
    queued = false;
    for (const el of document.querySelectorAll('.card, .panel')) {
      const r = el.getBoundingClientRect();
      const near = px > r.left - 80 && px < r.right + 80 && py > r.top - 80 && py < r.bottom + 80;
      el.style.setProperty('--lit', near ? 1 : 0);
      if (near) { el.style.setProperty('--cx', px - r.left + 'px'); el.style.setProperty('--cy', py - r.top + 'px'); }
    }
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX; py = e.clientY;
    if (!queued) { queued = true; requestAnimationFrame(paint); } // once per frame, however fast the mouse
  }, { passive: true });
}

/**
 * "132 ms" -> { to: 132, places: 0, unit: " ms" }. Returns null for text that isn't a number
 * ("–", "Click something"), which is then shown as is.
 */
export function parseReading(text) {
  const m = /^(\d+(?:\.\d+)?)(\s*\S.*)?$/.exec(text.trim());
  if (!m) return null;
  return { to: parseFloat(m[1]), places: (m[1].split('.')[1] || '').length, unit: m[2] || '' };
}

/** The vitals numbers roll up to their value, the first time the panel comes into view. */
function startCount() {
  const panel = document.getElementById('metrics');
  if (!panel || !on('count') || still()) return;
  const shown = new WeakMap(); // what we last wrote into each value, to tell our writes from metrics.js's
  const roll = (el, text) => {
    const r = parseReading(text);
    if (!r) return;
    const t0 = performance.now(), token = {};
    shown.set(el, token);
    const step = (now) => {
      if (shown.get(el) !== token) return;            // a newer value arrived; that roll takes over
      const k = Math.min(1, (now - t0) / 700), ease = 1 - Math.pow(1 - k, 3);
      const out = k < 1 ? (r.to * ease).toFixed(r.places) + r.unit : text;
      token.text = out;
      el.textContent = out;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  let visible = false;
  new IntersectionObserver((entries, obs) => {
    if (!entries[0].isIntersecting) return;
    obs.disconnect();
    visible = true;
    for (const el of panel.querySelectorAll('.m-value')) roll(el, el.textContent);
  }, { threshold: 0.4 }).observe(panel);
  // Values that change after the panel is visible (INP after a click) roll too.
  new MutationObserver((muts) => {
    if (!visible) return;
    const seen = new Set();
    for (const mu of muts) {
      const el = mu.target.nodeType === 3 ? mu.target.parentElement : mu.target;
      if (!el?.classList?.contains('m-value') || seen.has(el)) continue;
      seen.add(el);
      if (shown.get(el)?.text === el.textContent) continue;
      roll(el, el.textContent);
    }
  }).observe(panel, { subtree: true, childList: true, characterData: true });
}

export function startPolish() {
  startReveal();
  startGlow();
  startCards();
  startCount();
}
