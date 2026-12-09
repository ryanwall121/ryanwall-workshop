// Scroll story in "Under the hood": as each step scrolls past the middle of the screen, its
// part of the diagram lights up. An IntersectionObserver with a thin band at mid-screen picks
// the step, so there is no scroll listener at all. The progress bar is a CSS scroll-driven
// animation (view-timeline in features.css) and needs no script. With JavaScript off, every
// step shows at full strength and the diagram is fully drawn.

/** Which diagram parts light up for each step. Exported so the test can check every id exists. */
export const PARTS = {
  1: ['st-main'],
  2: ['st-main', 'st-w1', 'st-worker'],
  3: ['st-worker', 'st-w2', 'st-canvas'],
  4: ['st-canvas', 'st-w3', 'st-main'],
};

export function startStory(story) {
  if (!story) return;
  const steps = [...story.querySelectorAll('[data-step]')];
  const fig = story.querySelector('.story-fig');
  const packet = story.querySelector('#st-packet');
  const mainSub = story.querySelector('#st-main-sub');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let current = null;

  function show(n) {
    if (n === current) return;
    current = n;
    for (const s of steps) s.classList.toggle('on', s.dataset.step === n);
    for (const p of fig.querySelectorAll('.lit')) p.classList.remove('lit');
    for (const id of PARTS[n] || []) fig.querySelector('#' + id)?.classList.add('lit');
    if (mainSub) mainSub.textContent = n === '4' ? 'free for your clicks' : 'clicks and keys';
    for (const a of packet?.getAnimations() || []) a.cancel();
    if (n === '2' && packet && !reduce.matches) {
      // The message travelling to the worker. Transform and opacity only, so it never causes layout work.
      packet.animate(
        [{ opacity: 0, transform: 'translateY(0)' }, { opacity: 1, offset: 0.15 }, { opacity: 1, transform: 'translateY(50px)', offset: 0.85 }, { opacity: 0, transform: 'translateY(50px)' }],
        { duration: 1100, iterations: Infinity, easing: 'ease-in-out' },
      );
    }
  }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) show(e.target.dataset.step);
    // On phones the diagram sticks to the top of the screen, so the "reading line" sits lower.
}, { rootMargin: matchMedia('(max-width: 48rem)').matches ? '-60% 0px -30% 0px' : '-45% 0px -45% 0px' });
  for (const s of steps) io.observe(s);
  story.classList.add('story-live');
  show('1');
}
