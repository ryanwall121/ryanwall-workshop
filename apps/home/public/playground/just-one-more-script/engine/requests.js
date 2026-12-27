// The requests: what each department asks for, what it does to the page as asked, and which
// fixes make sense for it. The organization and the people are made up.
//
// page:   where it lands       owner:  the stakeholder who asked (see stakeholders.js)
// tags:   areas a directive or a watching stakeholder cares about
// level:  1 easy, 2 medium, 3 hard (the deck deals easy ones first)
// start:  its numbers as asked (see BLANK in vitals.js)
// fixes:  the fixes that apply to it; notes: what a fix says on this item
// hidden: fixes that come back later (systems/hidden.js). Each has a tell, shown on the request
//         at companies whose tier reaches it: in (sprints until it flips), by (who it upsets),
//         revert (the fix comes back out), theirs/yours (goodwill it costs), text (what happened)
import { BLANK } from './vitals.js';

/** The pages before anyone asks for anything. Their fixes work on the whole page. */
export const BASES = [
  { id: 'home-base', page: 'home', label: 'The homepage itself', base: true, fixes: ['preload', 'cdnCache', 'criticalCss'],
    start: { ...BLANK, scriptKb: 280, imgKb: 120, hero: 120, discovery: 300, ttfb: 600, mainThread: 60, blockingMs: 0 } },
  { id: 'donate-base', page: 'donate', label: 'The donate page itself', base: true, fixes: ['preload', 'cdnCache', 'criticalCss'],
    start: { ...BLANK, scriptKb: 220, imgKb: 40, hero: 40, discovery: 200, ttfb: 600, mainThread: 50, inp: 40 } },
];

export const REQUESTS = [
  {
    id: 'carousel', page: 'home', owner: 'marketing', level: 2, tags: ['brand'],
    label: 'Hero carousel', ask: 'Five slides in the hero, auto-advancing. The homepage needs more energy.',
    why: 'Every department wants to be on the homepage. Five slides means five departments are happy.',
    start: { ...BLANK, scriptKb: 90, imgKb: 1200, eagerKb: 960, hero: 240, mainThread: 120, inp: 40, shift: 0.09 },
    fixes: ['lazy', 'compress', 'imageCdn', 'modern', 'reserve', 'split', 'smallerLib', 'pushBack'], pushCost: 35,
    hidden: [
      { fix: 'lazy', tier: 3, in: 2, by: 'cmo', theirs: 2, yours: 6, tell: 'Jordan is presenting the homepage to the board this quarter.', text: 'Jordan clicked to slide three in the board meeting and it loaded slowly' },
    ],
  },
  {
    id: 'cookies', page: 'home', owner: 'legal', level: 1, tags: ['consent'],
    label: 'Cookie banner', ask: 'A cookie banner, loaded first thing in the head, pushing the page down so nobody misses it.',
    why: 'It has to show before any tracking runs. That part is real.',
    start: { ...BLANK, scriptKb: 40, blockingMs: 400, shift: 0.12, overlayable: true },
    fixes: ['defer', 'criticalCss', 'reserve', 'overlay', 'hackHide', 'pushBack'], pushCost: 60,
    hidden: [
      { fix: 'defer', tier: 2, in: 2, by: 'legal', revert: true, theirs: 3, yours: 3, tell: 'Lee mentioned an audit of the cookie banner this quarter.', text: 'Legal\'s audit found the banner loading late and put it back in the head' },
      { fix: 'hackHide', tier: 2, in: 1, by: 'legal', theirs: 2, yours: 3, tell: 'Lee mentioned an audit of the cookie banner this quarter.', text: 'Legal\'s audit found the banner hidden and wrote you a memo about it' },
    ],
    notes: { defer: 'Legal asked if it still shows before tracking runs. It does.', overlay: 'It sits over the bottom of the page now, so nothing moves.' },
  },
  {
    id: 'popup', page: 'home', owner: 'fundraising', level: 1, tags: ['fundraising'],
    label: 'Donation pop-up', ask: 'A donation pop-up after three seconds. Year-end giving is 30% of the budget.',
    why: 'The number is real. The pop-up builds its whole form in one go when it opens.',
    start: { ...BLANK, scriptKb: 30, mainThread: 80, inp: 130 },
    fixes: ['split', 'worker', 'debounce', 'hackTimeout', 'pushBack'], pushCost: 40,
  },
  {
    id: 'pixels', page: 'home', owner: 'analytics', level: 1, tags: ['tracking'],
    label: 'Three tracking pixels', ask: 'Three new tracking pixels. Two of them do the same thing, but different vendors.',
    why: 'Each vendor\'s dashboard only counts its own pixel.',
    start: { ...BLANK, scriptKb: 210, mainThread: 250, inp: 60 },
    fixes: ['later', 'split', 'worker', 'removeVendor', 'hackTimeout', 'pushBack'], pushCost: 30,
    hidden: [
      { fix: 'later', tier: 2, in: 2, by: 'analytics', theirs: 2, yours: 4, tell: 'Avery is building the quarterly traffic report.', text: 'Avery\'s report showed a dip in early sessions and traced it to you' },
      { fix: 'removeVendor', tier: 2, in: 1, by: 'analytics', theirs: 3, yours: 4, tell: 'Avery is building the quarterly traffic report.', text: 'Avery asked where the third vendor\'s numbers went' },
    ],
    notes: { later: 'Analytics says the first second of data was the important second.' },
  },
  {
    id: 'photo', page: 'home', owner: 'content', level: 2, tags: ['photo'],
    label: 'New hero photo', ask: 'A new hero photo, straight from the photographer. It\'s 6 MB, which means it\'s good.',
    why: 'It is a good photo.',
    start: { ...BLANK, imgKb: 6000, hero: 6000, compressTo: 0.025 },
    fixes: ['compress', 'imageCdn', 'modern', 'lazy', 'pushBack'], pushCost: 25,
    hidden: [
      { fix: 'compress', tier: 2, in: 1, by: 'marketing', theirs: 2, yours: 2, tell: 'Morgan is reviewing the homepage on a big monitor this week.', text: 'Morgan saw the new hero on a 32 inch monitor and called it blurry' },
      { fix: 'compress', tier: 3, in: 1, by: 'content', theirs: 2, yours: 2, tell: 'Casey is entering the photo in an award.', text: 'Casey pulled the photo from the site to check it and found it compressed' },
    ],
    notes: { compress: 'Content says it looks soft. It doesn\'t.', lazy: 'The hero now waits to be scrolled into view. It is already in view.', modern: 'Smaller, but a 4 MB WebP is still a 4 MB WebP.' },
  },
  {
    id: 'headline', page: 'home', owner: 'personalization', level: 2, tags: ['personalization'],
    label: 'Personalized headline', ask: 'Swap the headline for one that matches each visitor, once the page has loaded.',
    why: 'Returning donors see "Welcome back." Everyone else sees the old headline jump.',
    start: { ...BLANK, scriptKb: 50, lcpDelay: 900, shift: 0.14, fontShift: 0.04, mainThread: 60, reserveTo: 0.03 },
    fixes: ['edge', 'reserve', 'fontMetrics', 'hackHide', 'pushBack'], pushCost: 30,
    hidden: [
      { fix: 'hackHide', tier: 2, in: 2, revert: true, yours: 2, tell: 'Support has had a few emails about a blank headline.', text: 'A bug report: the hidden headline never showed on slow phones, so the hack came out' },
    ],
    notes: { edge: 'Two sprints, allegedly.', reserve: 'Headlines differ in length, so a little still moves.' },
  },
  {
    id: 'abtest', page: 'home', owner: 'optimization', level: 3, tags: ['optimization'],
    label: 'A/B test', ask: 'An A/B test on the button color. The page stays hidden until the test decides.',
    why: 'Hiding the page stops the flicker. It also stops the page.',
    start: { ...BLANK, scriptKb: 70, lcpDelay: 1500, mainThread: 40, deferShift: 0.08 },
    fixes: ['edge', 'defer', 'removeVendor', 'pushBack'], pushCost: 30,
    hidden: [
      { fix: 'removeVendor', tier: 2, in: 2, by: 'analytics', theirs: 3, yours: 3, tell: 'Avery wants this quarter\'s test results for a board slide.', text: 'Avery asked for the A/B test results, and there were none' },
    ],
    notes: { defer: 'Visitors now watch the button change color. Optimization calls this engagement.' },
  },
  {
    id: 'video', page: 'home', owner: 'comms', level: 2, tags: ['video'],
    label: 'Video embed', ask: 'The new video, embedded above the fold. It\'s only four minutes.',
    why: 'The player loads its own scripts and a preview image before anyone presses play.',
    start: { ...BLANK, scriptKb: 800, imgKb: 100, eagerKb: 400, mainThread: 350, inp: 30 },
    fixes: ['facade', 'later', 'smallerLib', 'pushBack'], pushCost: 35,
    hidden: [
      { fix: 'facade', tier: 3, in: 1, by: 'comms', theirs: 2, yours: 3, tell: 'Sam is checking video views this week.', text: 'Video plays dropped, and Sam found out why' },
    ],
    notes: { facade: 'A picture of the video, with a play button. It loads when pressed.' },
  },
];

/** The first version's eight requests, in its order. Used when the shuffled deck is off. */
export const CLASSIC = ['carousel', 'cookies', 'popup', 'pixels', 'photo', 'headline', 'abtest', 'video'];

/** Who each owner is, for display. Companies with stakeholders add their own people on top. */
export const OWNERS = { marketing: 'Marketing', legal: 'Legal', fundraising: 'Fundraising', analytics: 'Analytics', content: 'Content', personalization: 'Personalization', optimization: 'Optimization', comms: 'Communications' };

export const byId = Object.fromEntries(REQUESTS.map((r) => [r.id, r]));
