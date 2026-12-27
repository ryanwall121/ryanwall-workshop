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
// a11y:   an accessibility problem the Accessibility Specialist's audit finds
// hard:   a rare hard card, dealt outside the ramp
// freeze: a deadline that freezes how the page looks for some sprints (systems/freezes.js)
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
    a11y: 'the slides advance on their own with no pause button',
    label: 'Hero carousel', ask: 'Five slides in the hero, auto-advancing. The homepage needs more energy.',
    why: 'Every department wants to be on the homepage. Five slides means five departments are happy.',
    start: { ...BLANK, scriptKb: 90, imgKb: 1200, eagerKb: 960, hero: 240, mainThread: 120, inp: 40, shift: 0.09 },
    fixes: ['lazy', 'compress', 'imageCdn', 'modern', 'fetchPriority', 'reserve', 'split', 'smallerLib', 'pushBack'], pushCost: 35,
    hidden: [
      { fix: 'lazy', tier: 3, in: 2, by: 'cmo', theirs: 2, yours: 6, tell: 'Jordan is presenting the homepage to the board this quarter.', text: 'Jordan clicked to slide three in the board meeting and it loaded slowly' },
    ],
  },
  {
    id: 'cookies', page: 'home', owner: 'legal', level: 1, tags: ['consent'],
    a11y: 'the banner buttons have no labels a screen reader can read',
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
    a11y: 'the pop-up traps keyboard focus',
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
    a11y: 'the video has no captions',
    label: 'Video embed', ask: 'The new video, embedded above the fold. It\'s only four minutes.',
    why: 'The player loads its own scripts and a preview image before anyone presses play.',
    start: { ...BLANK, scriptKb: 800, imgKb: 100, eagerKb: 400, mainThread: 350, inp: 30 },
    fixes: ['facade', 'later', 'smallerLib', 'pushBack'], pushCost: 35,
    hidden: [
      { fix: 'facade', tier: 3, in: 1, by: 'comms', theirs: 2, yours: 3, tell: 'Sam is checking video views this week.', text: 'Video plays dropped, and Sam found out why' },
    ],
    notes: { facade: 'A picture of the video, with a play button. It loads when pressed.' },
  },

  // Donate page
  {
    id: 'donateWidget', page: 'donate', owner: 'fundraising', level: 1, tags: ['fundraising', 'donate'],
    a11y: 'the form fields have no labels',
    label: 'New donation form', ask: 'Swap our form for the vendor\'s donation widget. It does recurring gifts.',
    why: 'Recurring gifts are real money. The widget builds itself after the page loads.',
    start: { ...BLANK, scriptKb: 180, mainThread: 280, inp: 130, shift: 0.08 },
    fixes: ['reserve', 'split', 'worker', 'smallerLib', 'hackTimeout', 'pushBack'], pushCost: 40,
  },
  {
    id: 'matchBanner', page: 'donate', owner: 'fundraising', level: 1, tags: ['fundraising', 'campaign'],
    label: 'Gift match banner', ask: 'A banner that says gifts are matched this week, added once the page loads.',
    why: 'Matches raise more. The banner pushes the form down when it appears.',
    start: { ...BLANK, scriptKb: 15, shift: 0.15, overlayable: true },
    fixes: ['reserve', 'overlay', 'hackImportant', 'pushBack'], pushCost: 45,
  },
  {
    id: 'liveChat', page: 'donate', owner: 'comms', level: 1, tags: ['content'],
    label: 'Live chat bubble', ask: 'A live chat bubble on the donate page, in case donors have questions.',
    why: 'Nobody staffs it after 5 PM. It loads its whole app on every visit.',
    start: { ...BLANK, scriptKb: 350, mainThread: 310, inp: 70 },
    fixes: ['later', 'facade', 'smallerLib', 'pushBack'], pushCost: 25,
    notes: { facade: 'A chat icon. The chat app loads when someone presses it.' },
  },
  {
    id: 'sessionReplay', page: 'donate', owner: 'analytics', level: 2, tags: ['tracking'],
    label: 'Session recording', ask: 'A session recording script on the donate page, to see where donors drop off.',
    why: 'Watching people use the form helps. Recording every mouse move costs the people using it.',
    start: { ...BLANK, scriptKb: 120, mainThread: 420, inp: 110 },
    fixes: ['later', 'worker', 'split', 'removeVendor', 'hackTimeout', 'pushBack'], pushCost: 30,
    hidden: [
      { fix: 'later', tier: 2, in: 2, by: 'analytics', theirs: 2, yours: 3, tell: 'Avery is studying where donors drop off.', text: 'Avery found the recordings miss the first tap, which is where people drop off' },
    ],
  },
  {
    id: 'impactVideo', page: 'donate', owner: 'comms', level: 2, tags: ['video'],
    a11y: 'the video autoplays with no pause button',
    label: 'Impact video background', ask: 'A looping video of our programs behind the donate form. People give when they see it.',
    why: 'It is moving footage. It is also 2.4 MB that starts downloading before the form.',
    start: { ...BLANK, scriptKb: 200, imgKb: 2400, eagerKb: 3360, mainThread: 110 },
    fixes: ['facade', 'lazy', 'compress', 'pushBack'], pushCost: 35,
    notes: { lazy: 'The video waits until the form is ready.', compress: 'A shorter loop at a sane bitrate.' },
  },
  {
    id: 'brandFonts', page: 'donate', owner: 'marketing', level: 1, tags: ['brand'],
    label: 'New brand fonts', ask: 'The new brand fonts on the donate page. All four weights, and the italics.',
    why: 'The brand refresh was expensive. The text jumps when the fonts arrive.',
    start: { ...BLANK, imgKb: 160, eagerKb: 220, shift: 0.17, fontShift: 0.17 },
    fixes: ['fontMetrics', 'compress', 'hackImportant', 'pushBack'], pushCost: 30,
    notes: { compress: 'Subset to the letters the page uses, two weights only.' },
  },
  {
    id: 'suggestedAmounts', page: 'donate', owner: 'fundraising', level: 2, tags: ['fundraising'],
    label: 'Suggested amounts', ask: 'Suggested gift amounts fetched for each visitor before the form shows.',
    why: 'Tailored asks raise more. The form waits for the answer, then jumps.',
    start: { ...BLANK, lcpDelay: 2240, shift: 0.17, reserveTo: 0.02, mainThread: 60 },
    fixes: ['edge', 'reserve', 'hackHide', 'pushBack'], pushCost: 40,
    notes: { reserve: 'The form keeps its place. A little still moves when the amounts land.' },
  },
  {
    id: 'captcha', page: 'donate', owner: 'legal', level: 2, tags: ['security'],
    a11y: 'the puzzle has no audio option',
    label: 'Bot check on the form', ask: 'A bot check on the donate form. Someone is testing stolen cards on it.',
    why: 'That part is real and bad. The check loads half a megabyte up front.',
    start: { ...BLANK, scriptKb: 450, mainThread: 360, inp: 80 },
    fixes: ['later', 'smallerLib', 'worker', 'pushBack'], pushCost: 80,
    notes: { later: 'It loads when someone starts typing in the form.' },
  },
  {
    id: 'receipt', page: 'donate', owner: 'fundraising', level: 1, tags: ['fundraising'],
    label: 'Instant PDF receipt', ask: 'Build a PDF receipt in the browser the moment someone presses Give.',
    why: 'Donors like receipts. The Give button freezes while the PDF builds.',
    start: { ...BLANK, scriptKb: 60, inp: 530 },
    fixes: ['worker', 'split', 'debounce', 'hackTimeout', 'pushBack'], pushCost: 35,
  },
  {
    id: 'tribute', page: 'donate', owner: 'fundraising', level: 1, tags: ['fundraising'],
    label: 'Tribute gift fields', ask: 'Fields for gifts in someone\'s honor, with a nice date picker.',
    why: 'The date picker library is bigger than the rest of the form.',
    start: { ...BLANK, scriptKb: 140, mainThread: 130, inp: 100 },
    fixes: ['smallerLib', 'later', 'deadCode', 'pushBack'], pushCost: 25,
  },
  {
    id: 'testimonials', page: 'donate', owner: 'marketing', level: 2, tags: ['brand'],
    a11y: 'the stories advance on their own',
    label: 'Donor testimonials', ask: 'A carousel of donor stories, with photos, above the form.',
    why: 'Stories work. The photos load first and push the form down.',
    start: { ...BLANK, scriptKb: 120, imgKb: 500, eagerKb: 700, shift: 0.17, mainThread: 110 },
    fixes: ['lazy', 'reserve', 'compress', 'smallerLib', 'pushBack'], pushCost: 30,
  },
  // Homepage
  {
    id: 'ticker', page: 'home', owner: 'comms', level: 1, tags: ['content'],
    a11y: 'the ticker scrolls with no way to pause it',
    label: 'News ticker', ask: 'A scrolling news ticker at the top of the homepage.',
    why: 'The news is good. The ticker moves the whole page when it starts.',
    start: { ...BLANK, scriptKb: 20, mainThread: 210, inp: 80, shift: 0.07 },
    fixes: ['reserve', 'split', 'later', 'hackTimeout', 'pushBack'], pushCost: 20,
  },
  {
    id: 'eventMap', page: 'home', owner: 'content', level: 2, tags: ['content'],
    label: 'Events map', ask: 'An interactive map of every event this year, right on the homepage.',
    why: 'Maps are great. This one loads its whole library before anyone looks at it.',
    start: { ...BLANK, scriptKb: 600, imgKb: 300, mainThread: 700, inp: 60 },
    fixes: ['facade', 'smallerLib', 'later', 'pushBack'], pushCost: 30,
    notes: { facade: 'A picture of the map. The real one loads when someone presses it.' },
  },
  {
    id: 'socialFeed', page: 'home', owner: 'marketing', level: 2, tags: ['brand'],
    a11y: 'the photos have no alt text',
    label: 'Social feed', ask: 'Our latest posts in a live social feed on the homepage.',
    why: 'Fresh content for free. The embed loads nine photos and its own app.',
    start: { ...BLANK, scriptKb: 400, imgKb: 900, eagerKb: 1260, mainThread: 280, shift: 0.1 },
    fixes: ['facade', 'lazy', 'reserve', 'compress', 'pushBack'], pushCost: 25,
  },
  {
    id: 'chatbot', page: 'home', owner: 'personalization', level: 2, tags: ['personalization'],
    a11y: 'the chat can\'t be closed from the keyboard',
    label: 'Helper chatbot', ask: 'A helper chatbot on the homepage that answers questions about our programs.',
    why: 'The board saw a demo. It loads half a megabyte to say hello.',
    start: { ...BLANK, scriptKb: 500, mainThread: 630, inp: 80 },
    fixes: ['later', 'facade', 'smallerLib', 'removeVendor', 'pushBack'], pushCost: 40,
  },
  {
    id: 'heroVideo', page: 'home', owner: 'marketing', level: 3, tags: ['brand', 'video'],
    a11y: 'the video autoplays with no pause button',
    label: 'Hero video', ask: 'Replace the hero image with a full-screen video. The agency says it\'s the future.',
    why: 'The video is the biggest thing on the page, and the browser finds it late.',
    start: { ...BLANK, scriptKb: 60, imgKb: 1500, hero: 1500, discovery: 600, mainThread: 80, compressTo: 0.15 },
    fixes: ['compress', 'imageCdn', 'modern', 'preload', 'fetchPriority', 'pushBack'], pushCost: 45,
    notes: { compress: 'A 15 second loop at a sane bitrate, with a poster frame.', preload: 'The poster frame is found right away.' },
    hidden: [
      { fix: 'compress', tier: 3, in: 1, by: 'cmo', theirs: 2, yours: 4, tell: 'Jordan is showing the hero video at the gala.', text: 'Jordan played the hero video on the gala screen and it looked compressed' },
    ],
  },
  {
    id: 'megaMenu', page: 'home', owner: 'marketing', level: 1, tags: ['brand'],
    a11y: 'the menu only opens on hover',
    label: 'Mega menu', ask: 'A mega menu with every page on the site, opened on hover.',
    why: 'Every team wants a link. Every hover runs a lot of code.',
    start: { ...BLANK, scriptKb: 90, mainThread: 170, inp: 150 },
    fixes: ['split', 'debounce', 'smallerLib', 'deadCode', 'pushBack'], pushCost: 25,
  },
  {
    id: 'countdown', page: 'home', owner: 'fundraising', level: 1, tags: ['fundraising', 'campaign'],
    a11y: 'the countdown changes every second and a screen reader reads every change',
    label: 'Giving day countdown', ask: 'A countdown to giving day, above the hero.',
    why: 'Urgency works. The countdown appears late and shoves the hero down.',
    start: { ...BLANK, scriptKb: 10, mainThread: 40, shift: 0.18, overlayable: true },
    fixes: ['reserve', 'overlay', 'hackImportant', 'pushBack'], pushCost: 40,
  },
  {
    id: 'translate', page: 'home', owner: 'comms', level: 2, tags: ['content'],
    label: 'Translation widget', ask: 'A translation widget so the homepage works in five languages.',
    why: 'The audience is real. The widget rewrites the page after it loads.',
    start: { ...BLANK, scriptKb: 150, lcpDelay: 1540, shift: 0.15, mainThread: 250, inp: 40 },
    fixes: ['edge', 'later', 'reserve', 'hackHide', 'pushBack'], pushCost: 35,
    notes: { edge: 'The server sends each language ready-made.' },
  },
  {
    id: 'tagManager', page: 'home', owner: 'analytics', level: 3, tags: ['tracking'],
    label: 'Tag manager', ask: 'A tag manager in the head, so marketing can add tags without a developer.',
    why: 'It has fourteen tags in it already, and it blocks the first paint.',
    start: { ...BLANK, scriptKb: 500, blockingMs: 420, mainThread: 560, inp: 110 },
    fixes: ['defer', 'later', 'removeVendor', 'worker', 'split', 'pushBack'], pushCost: 35,
    hidden: [
      { fix: 'defer', tier: 2, in: 2, by: 'analytics', theirs: 2, yours: 3, tell: 'Avery is reconciling ad spend with the agency.', text: 'The agency\'s numbers came in low, and Avery traced it to the deferred tags' },
    ],
  },
  // Launch freezes and more homepage and donate page problems (phase 8)
  {
    id: 'galaLaunch', page: 'home', owner: 'marketing', level: 2, tags: ['brand', 'campaign'],
    freeze: { sprints: 2, text: 'Launch week for the gala campaign' },
    label: 'Gala campaign takeover', ask: 'The gala campaign takes over the homepage, and leadership presents it on Friday. Nobody touches the look until then.',
    why: 'The campaign image is big, and the browser finds it late.',
    start: { ...BLANK, scriptKb: 40, imgKb: 500, hero: 500, discovery: 400, shift: 0.05 },
    fixes: ['fetchPriority', 'preload', 'modern', 'compress', 'reserve', 'pushBack'], pushCost: 60,
    hidden: [
      { fix: 'compress', tier: 2, in: 1, by: 'marketing', theirs: 2, yours: 3, tell: 'Morgan is printing the campaign image for the gala.', text: 'Morgan pulled the campaign image off the site for the printer and found it compressed' },
    ],
  },
  {
    id: 'boardDemo', page: 'donate', owner: 'fundraising', level: 2, tags: ['fundraising'],
    freeze: { sprints: 2, text: 'The board sees the donate page on Thursday' },
    label: 'Giving thermometer', ask: 'A giving thermometer on the donate page. The board sees it Thursday, so nobody changes how the page looks before then.',
    why: 'It animates on every scroll and pushes the form down when it loads.',
    start: { ...BLANK, scriptKb: 160, mainThread: 260, inp: 70, shift: 0.07 },
    fixes: ['reserve', 'split', 'worker', 'smallerLib', 'later', 'pushBack'], pushCost: 50,
  },
  {
    id: 'tvSegment', page: 'home', owner: 'comms', level: 3, tags: ['content'],
    freeze: { sprints: 1, text: 'Comms froze the homepage until the TV segment airs' },
    label: 'TV segment tonight', ask: 'A TV segment mentions us tonight. Expect ten times the usual traffic, and don\'t change the homepage before it airs.',
    why: 'The server slows to a crawl under the load.',
    start: { ...BLANK, ttfb: 1400 },
    fixes: ['cdnCache', 'criticalCss', 'pushBack'], pushCost: 80,
    notes: { cdnCache: 'The homepage comes from servers near each visitor, so the spike never reaches yours.', pushBack: 'You ask the station to move the segment. They say no, then air it anyway.' },
  },
  {
    id: 'iconFont', page: 'home', owner: 'marketing', level: 1, tags: ['brand'],
    label: 'Icon font', ask: 'The new icon font, all 2,000 icons, for the twelve the homepage uses.',
    why: 'The font blocks the paint, and the icons pop in as squares first.',
    start: { ...BLANK, imgKb: 300, eagerKb: 300, blockingMs: 250, shift: 0.11, fontShift: 0.08 },
    fixes: ['svgIcons', 'fontMetrics', 'compress', 'pushBack'], pushCost: 25,
    notes: { compress: 'Subset to the twelve icons the page uses.' },
  },
  {
    id: 'polyfills', page: 'donate', owner: 'fundraising', level: 2, tags: ['fundraising'],
    label: 'Polyfill bundle', ask: 'The agency\'s new build adds polyfills for every browser back to 2012. For everyone.',
    why: 'Almost nobody needs them, and everybody downloads them first.',
    start: { ...BLANK, scriptKb: 320, blockingMs: 400, mainThread: 320, inp: 50 },
    fixes: ['modernBuild', 'defer', 'deadCode', 'pushBack'], pushCost: 30,
  },
  {
    id: 'storyPhotos', page: 'home', owner: 'content', level: 2, tags: ['photo', 'content'],
    label: 'Stories section', ask: 'A new stories section on the homepage, with photos pasted straight from staff phones.',
    why: 'The photos are 4,000 pixels wide and load before anything else.',
    start: { ...BLANK, imgKb: 3200, eagerKb: 3200, shift: 0.1 },
    fixes: ['lazy', 'compress', 'imageCdn', 'modern', 'reserve', 'pushBack'], pushCost: 25,
  },
  {
    id: 'searchBox', page: 'home', owner: 'comms', level: 1, tags: ['content'],
    label: 'Instant search', ask: 'Search results that update as you type, one request per keystroke.',
    why: 'Every keystroke redraws the whole result list.',
    start: { ...BLANK, scriptKb: 80, inp: 280, mainThread: 40 },
    fixes: ['debounce', 'worker', 'split', 'pushBack'], pushCost: 20,
  },
  {
    id: 'consentV2', page: 'home', owner: 'legal', level: 2, tags: ['consent'],
    label: 'Consent manager, version two', ask: 'Consent manager version two, now covering 40 vendors, loaded first.',
    why: 'Legal is right that it has to run first. It doesn\'t have to weigh this much.',
    start: { ...BLANK, scriptKb: 260, blockingMs: 500, mainThread: 200, shift: 0.11, overlayable: true },
    fixes: ['defer', 'overlay', 'smallerLib', 'later', 'pushBack'], pushCost: 70,
    hidden: [
      { fix: 'defer', tier: 2, in: 2, by: 'legal', revert: true, theirs: 3, yours: 3, tell: 'Lee is reviewing the consent logs for an audit.', text: 'Legal\'s audit found consent loading after two vendors and moved it back to the head' },
    ],
  },
  {
    id: 'mascot', page: 'home', owner: 'marketing', level: 2, tags: ['brand'],
    a11y: 'the mascot animates with no way to stop it',
    label: 'Animated mascot', ask: 'An animated mascot in the hero that waves at visitors.',
    why: 'The animation library runs on every frame, even before anyone sees it.',
    start: { ...BLANK, scriptKb: 250, mainThread: 380, inp: 60, lcpDelay: 400 },
    fixes: ['smallerLib', 'later', 'facade', 'worker', 'pushBack'], pushCost: 35,
    notes: { facade: 'A still frame. It waves once someone scrolls to it.' },
  },
  {
    id: 'geoRedirect', page: 'donate', owner: 'fundraising', level: 1, tags: ['fundraising'],
    label: 'Country redirect', ask: 'Send each visitor to their own country\'s donate page before it loads.',
    why: 'Every visit now makes an extra round trip before the page starts.',
    start: { ...BLANK, ttfb: 1100 },
    fixes: ['cdnCache', 'edge', 'pushBack'], pushCost: 30,
    notes: { cdnCache: 'The edge server picks the country and sends the right page in one trip.', edge: 'The page is rendered on the server now. The extra trip is still there.' },
  },
  // Rare hard cards, outside the ramp
  {
    id: 'nephew', page: 'home', owner: 'founder', level: 3, hard: true, tags: ['brand'],
    label: 'The page builder homepage', ask: 'The founder\'s nephew built a new homepage in a page builder, and it\'s live.',
    why: 'He meant well. It ships every widget the builder has, on every visit.',
    start: { ...BLANK, scriptKb: 900, imgKb: 1400, eagerKb: 1200, blockingMs: 500, mainThread: 450, inp: 100, shift: 0.16, reserveTo: 0.04 },
    fixes: ['deadCode', 'defer', 'compress', 'lazy', 'reserve', 'split', 'smallerLib', 'pushBack'], pushCost: 60,
    notes: { pushBack: 'You have a gentle talk with the founder about family and staging sites.' },
  },
  {
    id: 'spaRebuild', page: 'donate', owner: 'fundraising', level: 3, hard: true, tags: ['fundraising'],
    label: 'The single-page app', ask: 'The agency rebuilt the donate page as a single-page app. It launched an hour ago.',
    why: 'The page is blank until a megabyte of JavaScript runs.',
    start: { ...BLANK, scriptKb: 1000, blockingMs: 400, lcpDelay: 1600, mainThread: 420, inp: 120 },
    fixes: ['edge', 'defer', 'split', 'smallerLib', 'deadCode', 'worker', 'pushBack'], pushCost: 70,
    notes: { edge: 'The server renders the first screen, and the app takes over after.' },
  },
];

/** The first version's eight requests, in its order. Used when the shuffled deck is off. */
export const CLASSIC = ['carousel', 'cookies', 'popup', 'pixels', 'photo', 'headline', 'abtest', 'video'];

/** Who each owner is, for display. Companies with stakeholders add their own people on top. */
export const OWNERS = { marketing: 'Marketing', legal: 'Legal', fundraising: 'Fundraising', analytics: 'Analytics', content: 'Content', personalization: 'Personalization', optimization: 'Optimization', comms: 'Communications', founder: 'Leadership' };

export const byId = Object.fromEntries(REQUESTS.map((r) => [r.id, r]));
