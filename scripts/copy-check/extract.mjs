// Pulls the words a visitor can read out of an HTML file: body text, the page title, the
// meta and share-card descriptions, and alt/aria-label/title/placeholder text. Skips scripts,
// styles and comments. No HTML parser dependency, so this is regex-based and only has to be
// good enough for our own hand-written pages.
//
// Text inside inline tags stays joined ("<em>not</em> fast" is one sentence), and block tags
// (p, li, h2...) start a new chunk, so a pattern can't match across two separate paragraphs.

const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'br', 'button', 'caption', 'dd', 'details',
  'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2',
  'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr', 'html', 'label', 'legend', 'li', 'main', 'nav',
  'ol', 'option', 'p', 'pre', 'section', 'select', 'summary', 'table', 'td', 'textarea', 'th',
  'title', 'tr', 'ul',
]);

// The meta tags whose content shows up in search results or link previews.
const META_KEYS = /^(?:description|og:title|og:description|twitter:title|twitter:description)$/i;
const TEXT_ATTRS = ['alt', 'aria-label', 'title', 'placeholder'];

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
  hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', middot: '·',
  times: '×', copy: '©', rarr: '→', larr: '←', thinsp: ' ',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return NAMED[code.toLowerCase()] ?? whole;
  });
}

/** Swap a match for spaces, keeping newlines, so later offsets still map to the right line. */
const blank = (s) => s.replace(/[^\n]/g, ' ');

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[2] ?? m[3]) : undefined;
}

/**
 * Readable text in an HTML string, as chunks: [{ text, line, where }].
 * `where` says what kind of text it is ("text", "meta description", "alt", ...).
 */
export function extractText(html) {
  const src = html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, blank);

  const lineAt = (offset) => src.slice(0, offset).split('\n').length;
  const chunks = [];
  let buf = '';
  let bufStart = -1;

  const flush = () => {
    const text = decodeEntities(buf).replace(/\s+/g, ' ').trim();
    if (text) chunks.push({ text, line: lineAt(bufStart), where: 'text' });
    buf = '';
    bufStart = -1;
  };

  for (const m of src.matchAll(/<[^>]*>|[^<]+/g)) {
    const token = m[0];
    if (token[0] !== '<') {
      if (bufStart < 0 && token.trim()) bufStart = m.index + token.search(/\S/);
      buf += token;
      continue;
    }

    const name = token.match(/^<\/?\s*([a-z0-9-]+)/i)?.[1]?.toLowerCase();
    if (!name) continue;

    if (BLOCK_TAGS.has(name)) flush(); // inline tags (em, a, span) keep the sentence together

    if (token[1] === '/') continue;

    if (name === 'meta') {
      const key = attr(token, 'name') ?? attr(token, 'property');
      const content = attr(token, 'content');
      if (key && content && META_KEYS.test(key)) {
        chunks.push({ text: decodeEntities(content), line: lineAt(m.index), where: `meta ${key}` });
      }
      continue;
    }
    for (const a of TEXT_ATTRS) {
      const value = attr(token, a);
      if (value && value.trim()) chunks.push({ text: decodeEntities(value), line: lineAt(m.index), where: a });
    }
  }
  flush();
  return chunks;
}
