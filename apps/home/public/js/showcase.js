// The hero's stack of tools, and the "zoom into the screen" on the way out.
// - Pointing at a shelf link (or focusing it) lights the matching slab, and the other way round.
// - Clicking a slab, a shelf link or a tool card grows that tool's screenshot to fill the window,
//   then the browser goes to the tool. The tools live on other subdomains, so a cross-document
//   View Transition can't do this (those only work on the same origin). It's an animation, then
//   a normal navigation.
// - New tab, modifier keys, a middle click or reduced motion: the link just works as a link.

/** Should this click get the zoom, or be left to the browser? Pure, so it's unit-tested. */
export function shouldZoom(event, { reducedMotion = false, href = '' } = {}) {
  if (reducedMotion) return false;
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  return /^https?:\/\//.test(href);
}

// 400 ms: long enough to read as "going into the screen", short enough not to feel like a wait.
// It was 650 ms; the click timer (npm run bench:click) showed the zoom was most of the click.
const DURATION = 400;
const ISO = 'rotateX(58deg) rotateZ(-45deg)';

export function startShowcase(doc = document) {
  const stack = doc.querySelector('.stack');
  const shelf = doc.querySelector('.shelf');
  if (!stack || !shelf) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const light = (key) => {
    for (const el of doc.querySelectorAll('.stack [data-piece], .shelf [data-piece]')) {
      el.classList.toggle('on', el.dataset.piece === key);
    }
  };
  const pick = (e) => e.target.closest?.('[data-piece]');
  shelf.addEventListener('pointerover', (e) => { const a = pick(e); if (a) light(a.dataset.piece); });
  shelf.addEventListener('focusin', (e) => { const a = pick(e); if (a) light(a.dataset.piece); });
  stack.addEventListener('pointerover', (e) => { const s = pick(e); if (s) light(s.dataset.piece); });
  light('map');

  const linkFor = (key) => shelf.querySelector(`a[data-piece="${key}"]`);

  // A slab is a picture of a shelf link: clicking it follows that link.
  stack.addEventListener('click', (e) => {
    const slab = e.target.closest('.slab');
    if (!slab) return;
    const a = linkFor(slab.dataset.piece);
    if (!a) return;
    if (shouldZoom(e, { reducedMotion: still.matches, href: a.getAttribute('href') })) {
      zoom(slab.querySelector('img'), a.href, true);
    } else if (e.metaKey || e.ctrlKey || e.button === 1) {
      open(a.href, '_blank', 'noopener');
    } else {
      location.assign(a.href);
    }
  });

  // Shelf links and tool cards zoom from their picture.
  doc.addEventListener('click', (e) => {
    const a = e.target.closest('.shelf a[data-piece], .card-link[data-piece]');
    if (!a || !shouldZoom(e, { reducedMotion: still.matches, href: a.getAttribute('href') })) return;
    const card = a.closest('.card');
    const fromCard = card?.querySelector('.card-shot');
    const slabImg = stack.querySelector(`.slab[data-piece="${a.dataset.piece}"] img`);
    const from = fromCard || slabImg;
    if (!from) return;
    e.preventDefault();
    zoom(from, a.href, !fromCard);
  });

  // Coming back with the Back button can restore this page from the back/forward cache with the
  // zoomed copy still on top. Clear it.
  addEventListener('pageshow', () => { for (const z of doc.querySelectorAll('.zoom-shot')) z.remove(); });

  function zoom(img, url, tilted) {
    const r = img.getBoundingClientRect();
    const z = doc.createElement('div');
    z.className = 'zoom-shot';
    const copy = img.cloneNode();
    copy.removeAttribute('loading');
    z.append(copy);
    // A tilted slab: start the copy at the slab's own size and tilt, centred on it. A flat card:
    // start exactly over the card's picture.
    const w = tilted ? img.offsetWidth : r.width;
    const h = tilted ? img.offsetHeight : r.height;
    const from = {
      left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, width: `${w}px`, height: `${h}px`,
      transform: `translate(-50%, -50%) ${tilted ? ISO : 'rotateX(0deg) rotateZ(0deg)'}`, borderRadius: '10px',
    };
    const to = { left: '50%', top: '50%', width: '100vw', height: '100vh', transform: 'translate(-50%, -50%) rotateX(0deg) rotateZ(0deg)', borderRadius: '0px' };
    Object.assign(z.style, from);
    doc.body.append(z);
    let gone = false;
    const go = () => { if (!gone) { gone = true; location.assign(url); } };
    z.animate([from, to], { duration: DURATION, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished.then(go, go);
    setTimeout(go, DURATION + 300); // a backgrounded tab can stall the animation; don't strand the click
  }
}
