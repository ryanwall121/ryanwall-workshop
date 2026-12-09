// Main-thread side of the hero animation: hands the canvas to a worker, then only
// forwards pointer positions, size changes and visibility. All drawing happens in
// field-worker.js. Purely decorative, so any failure just leaves the canvas blank.

export function startField(canvas, host, { onFps, onState } = {}) {
  if (!canvas || !('transferControlToOffscreen' in canvas) || typeof Worker === 'undefined') {
    canvas?.setAttribute('data-state', 'unsupported');
    onState?.('unsupported');
    return null;
  }

  let worker;
  try {
    worker = new Worker(new URL('./field-worker.js', import.meta.url), { type: 'module' });
  } catch {
    canvas.setAttribute('data-state', 'unsupported');
    onState?.('unsupported');
    return null;
  }

  const css = getComputedStyle(document.documentElement);
  const readColors = () => ({
    dot: css.getPropertyValue('--muted').trim() || '#888',
    hot: css.getPropertyValue('--accent').trim() || '#b4441f',
  });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');

  const offscreen = canvas.transferControlToOffscreen();
  const box = canvas.getBoundingClientRect();
  worker.postMessage({
    type: 'init', canvas: offscreen, width: box.width, height: box.height,
    dpr: Math.min(2, devicePixelRatio || 1), colors: readColors(), still: motion.matches,
    intro: document.documentElement.classList.contains('up-stage'), // the opening ripple
  }, [offscreen]);

  const setState = (state) => { canvas.setAttribute('data-state', state); onState?.(state); };
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') setState(motion.matches ? 'still' : 'running');
    if (data.type === 'fps') onFps?.(data.fps);
  };
  worker.onerror = () => setState('error');

  // Pointer: coordinates relative to the canvas. Sent at most once per frame.
  let pending = null, queued = false;
  const send = () => { queued = false; worker.postMessage({ type: 'pointer', ...pending }); };
  const queue = (p) => { pending = p; if (!queued) { queued = true; requestAnimationFrame(send); } };
  host.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return; // a finger on the hero is scrolling, not playing
    const r = canvas.getBoundingClientRect();
    queue({ x: e.clientX - r.left, y: e.clientY - r.top });
  }, { passive: true });
  host.addEventListener('pointerleave', () => queue({ x: null, y: null }), { passive: true });

  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    worker.postMessage({ type: 'resize', width, height, dpr: Math.min(2, devicePixelRatio || 1) });
  }).observe(canvas);

  // Don't burn battery drawing something nobody can see.
  let onScreen = true;
  const sync = () => worker.postMessage({ type: onScreen && !document.hidden ? 'play' : 'pause' });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);

  motion.addEventListener('change', () => {
    worker.postMessage({ type: 'still', still: motion.matches });
    setState(motion.matches ? 'still' : 'running');
  });
  const recolor = () => worker.postMessage({ type: 'colors', colors: readColors() });
  scheme.addEventListener('change', recolor);
  document.addEventListener('themechange', () => { recolor(); worker.postMessage({ type: 'wave' }); }); // theme switch (theme.js)

  return worker;
}
