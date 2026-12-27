// The fix library. Each fix is a function from an item's numbers to new numbers, plus what it
// costs and what it says. Requests list which fixes make sense for them.
//
// cost:    sprint points (1 config change, 2 code change, 3 needs another team)
// hint:    the one-line clue everyone sees once full descriptions are hidden
// desc:    what it really does
// visible: the change is visible to whoever owns the thing (stakeholders may notice)
// debt:    tech debt a quick hack adds (only counts when the tech debt system is on)
// fake:    sounds right, does little or harm (only offered when fake fixes are on)
// trap:    when the description warns that this fix backfires on this item

const scale = (s, k, r) => ({ ...s, [k]: Math.round((s[k] || 0) * r) });
const images = (s, r) => ({ ...s, imgKb: Math.round(s.imgKb * r), eagerKb: Math.round(s.eagerKb * r), hero: s.hero == null ? null : Math.round(s.hero * r) });

export const FIXES = {
  // Largest Contentful Paint
  preload: { name: 'Preload the hero image', cost: 1, hint: 'Affects LCP', desc: 'The browser finds the hero image right away instead of after the CSS.', apply: (s) => ({ ...s, discovery: 0 }) },
  cdnCache: { name: 'Cache the page at the edge', cost: 2, hint: 'Affects LCP', desc: 'The HTML comes from a server near the visitor. Time to first byte drops to 250 ms.', apply: (s) => ({ ...s, ttfb: Math.min(s.ttfb, 250) }) },
  defer: { name: 'Defer the script', cost: 1, hint: 'Affects LCP', visible: true, desc: 'Stops it from blocking the first paint. Anything that needed it early now runs late.',
    apply: (s) => ({ ...s, blockingMs: 0, ...(s.deferShift ? { lcpDelay: 0, shift: s.shift + s.deferShift } : {}) }) },
  criticalCss: { name: 'Inline the critical CSS', cost: 2, hint: 'Affects LCP', desc: 'The styles for the first screen ship in the HTML, so less blocks the paint.', apply: (s) => scale(s, 'blockingMs', 0.4) },
  compress: { name: 'Resize and compress', cost: 1, hint: 'Affects weight and LCP', visible: true, desc: 'Images sized for the screen and compressed. Someone may say it looks soft.', apply: (s) => images(s, s.compressTo ?? 0.375) },
  imageCdn: { name: 'Resize on an image CDN', cost: 2, hint: 'Affects weight and LCP', visible: true, desc: 'An image service sends each device a copy at its own size. Takes some setup.', apply: (s) => images(s, s.compressTo ? s.compressTo * 1.6 : 0.5) },
  modern: { name: 'Serve WebP or AVIF', cost: 1, hint: 'Affects weight and LCP', desc: 'The same pictures in a newer format, about 30% smaller.', apply: (s) => images(s, 0.7) },
  lazy: { name: 'Lazy-load the images', cost: 1, hint: 'Affects weight and LCP', visible: true, desc: 'Images off the first screen wait until they scroll into view. On the hero image itself, this makes LCP worse.',
    apply: (s) => (s.eagerKb ? { ...s, imgKb: s.imgKb - s.eagerKb, eagerKb: 0 } : { ...s, lazyHero: true }),
    trap: (s) => !s.eagerKb && s.hero != null },
  fetchPriority: { name: 'Mark the hero as high priority', cost: 1, hint: 'Affects LCP', desc: 'fetchpriority="high" on the hero, so the browser asks for it first and finds it sooner. Other images wait a little.',
    apply: (s) => ({ ...s, discovery: Math.round(s.discovery * 0.3), eagerKb: Math.round(s.eagerKb * 0.6) }) },
  edge: { name: 'Decide it on the server', cost: 3, hint: 'Affects LCP and CLS', desc: 'The server picks the version before the page is sent, so nothing waits or swaps in the browser.', apply: (s) => ({ ...s, lcpDelay: 0, shift: 0, mainThread: 0, scriptKb: 0 }) },

  // Cumulative Layout Shift
  reserve: { name: 'Reserve its space', cost: 1, hint: 'Affects CLS', desc: 'A width and height, or an aspect ratio, so the page doesn\'t move when it loads.', apply: (s) => ({ ...s, shift: s.reserveTo ?? 0 }) },
  overlay: { name: 'Float it over the page', cost: 1, hint: 'Affects CLS', visible: true, desc: 'It sits on top of the page instead of pushing it down. Only works for banners and pop-ups.', apply: (s) => (s.overlayable ? { ...s, shift: 0 } : s) },
  fontMetrics: { name: 'Match the fallback font', cost: 1, hint: 'Affects CLS', desc: 'The fallback font is sized to match the web font, so text doesn\'t jump when it swaps.', apply: (s) => ({ ...s, shift: Math.max(0, s.shift - (s.fontShift || 0)) }) },

  // Interaction to Next Paint
  split: { name: 'Split the long task', cost: 2, hint: 'Affects INP', desc: 'Big chunks of work broken up, so taps get answered between them.', apply: (s) => ({ ...scale(s, 'inp', 0.25), mainThread: Math.round(s.mainThread * 0.5) }) },
  later: { name: 'Load it after the first tap', cost: 1, hint: 'Affects INP', visible: true, desc: 'It waits for the first interaction. Whoever owns it loses a little early data.', apply: (s) => ({ ...s, mainThread: 0, inp: Math.min(s.inp, 20) }) },
  worker: { name: 'Move it to a web worker', cost: 2, hint: 'Affects INP', desc: 'The heavy work runs off the main thread.', apply: (s) => ({ ...scale(s, 'mainThread', 0.2), inp: Math.round(s.inp * 0.5) }) },
  debounce: { name: 'Debounce the handler', cost: 1, hint: 'Affects INP', desc: 'It runs once per burst of input instead of on every keystroke.', apply: (s) => scale(s, 'inp', 0.6) },

  // Weight and everything
  facade: { name: 'Click to load', cost: 2, hint: 'Affects weight and INP', visible: true, desc: 'A picture with a play button. The real thing loads when someone presses it.', apply: (s) => ({ ...s, scriptKb: 30, imgKb: 0, eagerKb: 0, mainThread: 0, inp: 0 }) },
  smallerLib: { name: 'Swap in a smaller library', cost: 2, hint: 'Affects weight and INP', desc: 'Same feature, a fraction of the JavaScript.', apply: (s) => ({ ...scale(s, 'scriptKb', 0.4), mainThread: Math.round(s.mainThread * 0.6), inp: Math.round(s.inp * 0.7) }) },
  modernBuild: { name: 'Ship modern code to modern browsers', cost: 2, hint: 'Affects weight and INP', desc: 'Two builds: old browsers get the polyfills, everyone else gets the small one.',
    apply: (s) => ({ ...scale(s, 'scriptKb', 0.35), mainThread: Math.round(s.mainThread * 0.4), blockingMs: Math.round(s.blockingMs * 0.3) }) },
  svgIcons: { name: 'Swap the icon font for SVG icons', cost: 1, hint: 'Affects LCP and CLS', visible: true, desc: 'The few icons the page uses, inline as SVG. No font to download, nothing to swap in.',
    apply: (s) => ({ ...s, imgKb: 0, eagerKb: 0, blockingMs: 0, shift: 0 }) },
  deadCode: { name: 'Remove the dead code', cost: 2, hint: 'Affects weight', desc: 'The parts nobody calls anymore come out.', apply: (s) => ({ ...scale(s, 'scriptKb', 0.7), mainThread: Math.round(s.mainThread * 0.8) }) },
  removeVendor: { name: 'Remove it entirely', cost: 3, hint: 'Affects everything', visible: true, desc: 'Gone. The vendor contract and whoever signed it may have feelings.', apply: (s) => ({ ...s, removed: true }), anyPage: true },
  pushBack: { name: 'Push back', cost: 1, hint: 'Costs goodwill', visible: true, desc: 'You talk them out of it. It never ships, and they remember.', apply: (s) => ({ ...s, removed: true }), anyPage: true },

  // Only offered once the Accessibility Specialist's audit finds a problem
  a11yFix: { name: 'Fix the accessibility problem', cost: 1, hint: 'Needed for the review', desc: 'Labels, a pause button, keyboard focus: whatever the audit found. The vitals don\'t move.', apply: (s) => s },

  // Quick hacks: they work now and cost later
  hackTimeout: { name: 'Wrap it in a setTimeout', cost: 1, hint: 'Affects INP', debt: 2, desc: 'Pushes the work a little later. Taps get faster, and it adds tech debt and a small shift.', apply: (s) => ({ ...s, mainThread: Math.round(s.mainThread * 0.3), inp: Math.round(s.inp * 0.5), shift: s.shift + 0.03 }) },
  hackHide: { name: 'Hide it until it\'s ready', cost: 1, hint: 'Affects CLS', debt: 1, desc: 'Nothing moves because nothing shows. LCP waits a little, and it adds tech debt.', apply: (s) => ({ ...s, shift: 0, lcpDelay: (s.lcpDelay || 0) + 250 }) },
  hackImportant: { name: 'Hard-code the size with !important', cost: 1, hint: 'Affects CLS', debt: 1, desc: 'Most of the shift goes away. Adds tech debt.', apply: (s) => ({ ...s, shift: Math.round(s.shift * 20) / 100 }) },

  // Fake fixes
  preloadFonts: { name: 'Preload every font', cost: 1, hint: 'Affects LCP', fake: true, desc: 'Every weight of every font fights the hero image for the connection. LCP gets worse.', apply: (s) => ({ ...s, eagerKb: (s.eagerKb || 0) + 40 }) },
  asyncAsync: { name: 'Add async to its script tag', cost: 1, hint: 'Affects LCP', fake: true, desc: 'It\'s already async. Nothing changes.', apply: (s) => s },
  spinner: { name: 'Add a loading spinner', cost: 1, hint: 'Affects LCP', fake: true, desc: 'The spinner shows first and the content waits behind it. LCP gets worse.', apply: (s) => ({ ...s, lcpDelay: (s.lcpDelay || 0) + 200 }) },
  minify: { name: 'Minify the HTML', cost: 1, hint: 'Affects weight', fake: true, desc: 'Saves about 2 KB. Technically a fix.', apply: (s) => ({ ...s, scriptKb: Math.max(0, s.scriptKb - 2) }) },
  willChange: { name: 'Add will-change: transform', cost: 1, hint: 'Affects CLS', fake: true, desc: 'Layout shift isn\'t a paint problem. It adds a little main thread work and fixes nothing.', apply: (s) => ({ ...s, mainThread: s.mainThread + 20 }) },
  prefetch: { name: 'Prefetch the next page', cost: 1, hint: 'Affects INP', fake: true, desc: 'Helps the next page, not this one. Adds a little weight.', apply: (s) => ({ ...s, scriptKb: s.scriptKb + 10 }) },
};

export const FAKES = Object.keys(FIXES).filter((k) => FIXES[k].fake);
