// Main-thread side of the hero animation: hands the canvas to a worker, then only
// forwards pointer positions, size changes and visibility. All drawing happens in
// field-worker.js. Purely decorative, so any failure just leaves the canvas blank.

export function startField(canvas, host, { onFps, asciiToggle } = {}) {
  if (!canvas || !('transferControlToOffscreen' in canvas) || typeof Worker === 'undefined') {
    canvas?.setAttribute('data-state', 'unsupported');
    return null;
  }

  let worker;
  try {
    worker = new Worker(new URL('./field-worker.js', import.meta.url), { type: 'module' });
  } catch {
    canvas.setAttribute('data-state', 'unsupported');
    return null;
  }

  const css = getComputedStyle(document.documentElement);
  const readColors = () => ({
    dot: css.getPropertyValue('--muted').trim() || '#888',
    hot: css.getPropertyValue('--accent').trim() || '#b4441f',
    ink: css.getPropertyValue('--text').trim() || '#1d1f24',
  });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const asciiOn = () => asciiToggle?.getAttribute('aria-pressed') === 'true';

  const offscreen = canvas.transferControlToOffscreen();
  const box = canvas.getBoundingClientRect();
  worker.postMessage({
    type: 'init', canvas: offscreen, width: box.width, height: box.height,
    dpr: Math.min(2, devicePixelRatio || 1), colors: readColors(), still: motion.matches,
    dark: scheme.matches, portrait: canvas.dataset.portrait || null, ascii: asciiOn(),
  }, [offscreen]);

  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') canvas.setAttribute('data-state', motion.matches ? 'still' : 'running');
    if (data.type === 'fps') onFps?.(data.fps);
    if (data.type === 'unrest') canvas.dataset.unrest = data.value.toFixed(1);
    if (data.type === 'portrait') { canvas.dataset.portraitKind = data.kind; canvas.dataset.particles = data.count; }
    if (data.type === 'warn') console.warn(`[workshop] ${data.message}`);
  };
  worker.onerror = () => canvas.setAttribute('data-state', 'error');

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

  // Click (or tap) on empty hero space: explode the portrait. Links, buttons and text are left alone.
  host.addEventListener('click', (e) => {
    if (e.target.closest('a, button, p, h1') || getSelection()?.toString()) return;
    const r = canvas.getBoundingClientRect();
    worker.postMessage({ type: 'burst', x: e.clientX - r.left, y: e.clientY - r.top });
  });

  asciiToggle?.addEventListener('click', () => {
    const on = !asciiOn();
    asciiToggle.setAttribute('aria-pressed', String(on));
    canvas.dataset.mode = on ? 'ascii' : 'dots';
    worker.postMessage({ type: 'ascii', on });
  });
  if (asciiToggle) { asciiToggle.hidden = false; canvas.dataset.mode = asciiOn() ? 'ascii' : 'dots'; }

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
    canvas.setAttribute('data-state', motion.matches ? 'still' : 'running');
  });
  scheme.addEventListener('change', () => worker.postMessage({ type: 'colors', colors: readColors(), dark: scheme.matches }));

  return worker;
}
