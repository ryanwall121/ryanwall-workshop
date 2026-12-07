// Small DOM and formatting helpers.

/**
 * Create an element. Children can be strings, nodes, arrays, or falsy (skipped).
 * Strings always go in as text, never as HTML, so page content can't inject markup here.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== '' && c !== null && c !== undefined && c !== false).map((c) => (typeof c === 'number' ? String(c) : c)));
  return el;
}

/** Accept what people actually type: "example.com", "www.example.com/page", " https://x.com ". */
export function normalizeInput(value) {
  let v = String(value ?? '').trim();
  if (!v) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  try {
    const u = new URL(v);
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}

/** Plain Markdown report, for pasting into an email, a ticket or a client doc. */
export function toMarkdown({ url, facts, result, data }) {
  const lines = [
    `# Page check: ${facts.title || url}`,
    '',
    `- URL: ${data.finalUrl}`,
    `- Score: ${result.score}/100`,
    `- HTTP ${data.status}, ${Math.round(data.bytes / 1024)} KB, ${data.chain.length - 1} redirect(s)`,
    `- Checked: ${new Date().toISOString().slice(0, 10)} with https://seotools.ryanwallworkshop.com/page-inspector/`,
    '',
  ];
  for (const sev of ['fail', 'warn']) {
    const items = result.findings.filter((f) => f.severity === sev);
    if (!items.length) continue;
    lines.push(`## ${sev === 'fail' ? 'Fix first' : 'Worth a look'}`, '');
    for (const f of items) lines.push(`- **${f.category}:** ${f.message}`);
    lines.push('');
  }
  return lines.join('\n');
}
