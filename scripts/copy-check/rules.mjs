// The patterns the copy check looks for. Each one comes from the no-ai-tropes writing rules:
// things that make page text read like a chatbot wrote it. A rule is a regex plus a short tip.
//
// Keep these narrow. A check that cries wolf gets ignored, so a pattern only goes in if a hit
// is almost always a real problem. Anything that needs judgment (rhythm, threes, vague claims)
// stays with a human reviewer.

/** Turns a word list into one case-insensitive, whole-word regex. */
const words = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`, 'gi');

export const RULES = [
  {
    id: 'em-dash',
    label: 'Em dash',
    pattern: /—/g,
    tip: 'Use a period, comma, colon or parentheses.',
  },
  {
    // A spaced en dash is an em dash in disguise. "2019–2022" (no spaces) is a range and fine.
    id: 'en-dash-as-em-dash',
    label: 'En dash used as a dash',
    pattern: /\s–\s/g,
    tip: 'Use a period, comma, colon or parentheses. En dashes are fine in number ranges.',
  },
  {
    id: 'banned-word',
    label: 'Banned word',
    pattern: words([
      'delv(?:e|es|ed|ing)',
      'leverag(?:e|es|ed|ing)',
      'robust(?:ly|ness)?',
      'harness(?:es|ed|ing)?',
      'testament',
      'tapestr(?:y|ies)',
      'beacons?',
      'landscapes?',
      'realms?',
      'paradigms?',
      'seamless(?:ly)?',
      'streamlin(?:e|es|ed|ing)',
      'utiliz(?:e|es|ed|ing|ation)',
      'elevat(?:e|es|ed|ing)',
      'empower(?:s|ed|ing|ment)?',
      'unlock(?:s|ed|ing)?',
      'navigat(?:e|es|ed|ing)',
      'foster(?:s|ed|ing)?',
      'underscor(?:e|es|ed|ing)',
      'multifaceted',
      'game[- ]changers?',
      'serves as',
      'stands as',
      'load[- ]bearing',
    ]),
    tip: 'Say the plain thing. The no-ai-tropes skill lists these as AI tells.',
  },
  {
    // "critical" is left out on purpose: on a speed site it's usually literal ("critical CSS").
    // Same for "vital" after "Web": Core Web Vitals is the name of Google's metrics.
    id: 'inflated-word',
    label: 'Inflated adjective or adverb',
    pattern: words([
      'crucial(?:ly)?',
      'pivotal',
      'fundamental(?:ly)?',
      'essential(?:ly)?',
      '(?<!web )vital(?:ly)?',
      'quietly',
      'deeply',
      'truly',
      'incredibly',
    ]),
    tip: 'If it matters, show why with a fact.',
  },
  {
    id: 'not-x-its-y',
    label: '"Not X, it\'s Y" construction',
    pattern: /\b(?:(?:it|this|that)(?:'s| is|'s not| is not| isn't)|isn't|wasn't|aren't) (?:not )?(?:just|only|merely|simply|about) [^.!?]{1,60}?[,;:.] ?(?:it's|it is|it was|this is|they're|but)\b/gi,
    tip: 'State the positive claim directly.',
  },
  {
    id: 'not-just-but',
    label: '"Not just X, but Y"',
    pattern: /\bnot (?:just|only|merely) [^.!?]{1,60}?,? but (?:also )?\b/gi,
    tip: 'Say the main point. Drop the setup.',
  },
  {
    // A short setup question answered right away: "The result? A faster site." "Why? Because..."
    // Limited to the usual openers so a real call to action ("Got a slow page? Paste the URL.") passes.
    id: 'self-answered-question',
    label: 'Self-answered question',
    pattern: /(?<=^|[.!:] )(?:The|What|Why|How|So|And|But)(?: [\w']+){0,3}\?(?= [A-Z])/g,
    tip: 'Drop the question and state the answer.',
  },
  {
    id: 'staging-phrase',
    label: 'Staging phrase',
    pattern: new RegExp(
      [
        "here's the (?:thing|catch|twist|kicker|deal)",
        'here is the (?:thing|catch|twist|kicker|deal)',
        "but here's where it gets",
        'the (?:real|actual) (?:problem|fix|story|issue|answer|takeaway|question|lesson)',
        'the part that matters',
        'what (?:the data|this) actually (?:shows|means)',
        "(?:it's|it is) worth noting",
        "let's be honest",
        "let's break (?:this|it) down",
        'in summary',
        'key takeaways?',
        'for the first time ever',
        'in order to',
        'due to the fact that',
        'has the ability to',
        'i hope this helps',
        "let me know if you'd like",
      ].map((p) => `\\b${p}\\b`).join('|'),
      'gi',
    ),
    tip: 'Delete the staging and keep the content.',
  },
];

/** Straight quotes and plain spaces, so the patterns don't have to list every apostrophe. */
export function normalize(text) {
  return text
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u00A0\u2009\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every rule hit in one piece of text: [{ rule, match, excerpt }]. */
export function findHits(text) {
  const t = normalize(text);
  const hits = [];
  for (const rule of RULES) {
    for (const m of t.matchAll(rule.pattern)) {
      const start = Math.max(0, m.index - 40);
      const end = Math.min(t.length, m.index + m[0].length + 40);
      const excerpt = (start > 0 ? '...' : '') + t.slice(start, end).trim().replace(start > 0 ? /^[.,;:\s]+/ : /^$/, '') + (end < t.length ? '...' : '');
      hits.push({ rule: rule.id, label: rule.label, match: m[0].trim(), excerpt, tip: rule.tip });
    }
  }
  return hits;
}
