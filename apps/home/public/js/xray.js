// Accessibility X-ray: draws what assistive technology gets from this page right on top of it.
// Landmarks (dashed boxes), heading levels (blue tags), tab order (numbered dots joined by a
// line) and, in a side panel, the role and name a screen reader announces at each tab stop.
// It also runs three checks: controls with no accessible name, headings that skip a level, and
// targets smaller than 24 by 24 CSS pixels (WCAG 2.2, success criterion 2.5.8).
// Everything is measured from the live DOM each time, so it can't drift from the real page.
// "Plant a bug" breaks two things on purpose, to show the checks catching them.

// ---------- pure helpers (unit tested) ----------

/** Messages for headings that jump more than one level down. Input: [{ level, text }] in page order. */
export function headingIssues(headings) {
  const out = [];
  let prev = 0;
  for (const h of headings) {
    if (prev && h.level > prev + 1) out.push(`Heading jumps from H${prev} to H${h.level} ("${h.text}")`);
    prev = h.level;
  }
  if (headings.length && headings[0].level !== 1) out.unshift(`The first heading is H${headings[0].level}, not H1`);
  return out;
}

/** WCAG 2.2 2.5.8: a target under 24x24 fails, unless it is a link inside a sentence. */
export function isSmallTarget({ width, height }, inSentence = false) {
  return !inSentence && (width < 24 || height < 24);
}

// ---------- reading the DOM ----------

const LANDMARK = { HEADER: 'banner', NAV: 'navigation', MAIN: 'main', FOOTER: 'contentinfo', ASIDE: 'complementary' };

export function roleOf(el) {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit;
  if (el.tagName === 'A') return 'link';
  if (el.tagName === 'SECTION') return 'region';
  if (/^H[1-6]$/.test(el.tagName)) return 'heading';
  if (el.tagName === 'INPUT') return el.type === 'checkbox' ? 'checkbox' : 'textbox';
  return LANDMARK[el.tagName] || el.tagName.toLowerCase();
}

/** A simplified accessible-name calculation: aria-labelledby, aria-label, then text and alt text. */
export function nameOf(el) {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
  const label = el.getAttribute('aria-label');
  if (label?.trim()) return label.trim();
  if (el.matches('header, nav, main, footer, aside, section')) return '';
  let text = '';
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) text += c.textContent;
      else if (c.nodeType === 1 && c.getAttribute('aria-hidden') !== 'true' && !c.matches('template, [popover]')) {
        if (c.tagName === 'IMG') text += c.getAttribute('alt') || '';
        else walk(c);
      }
    }
  };
  walk(el);
  return text.replace(/\s+/g, ' ').trim();
}

const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('dialog:not([open]), [popover]:not(:popover-open), [data-xray-ui]');

function scanPage() {
  const landmarks = [...document.querySelectorAll('body > header, nav, main, body > footer, aside, section[aria-labelledby], section[aria-label]')]
    .filter(visible).map((el) => ({ el, role: roleOf(el), name: nameOf(el) }));
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(visible)
    .map((el) => ({ el, level: +el.tagName[1], text: el.textContent.trim() }));
  const stops = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter((el) => !el.disabled && el.tabIndex >= 0 && visible(el))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const inSentence = el.tagName === 'A' && getComputedStyle(el).display === 'inline'
        && !!el.closest('p, dd') && el.closest('p, dd').textContent.trim().length > el.textContent.trim().length;
      return { el, role: roleOf(el), name: nameOf(el), small: isSmallTarget(r, inSentence) };
    });
  const issues = [
    ...stops.filter((s) => !s.name).map((s) => `A ${s.role} has no name, so a screen reader just says "${s.role}"`),
    ...headingIssues(headings),
    ...stops.filter((s) => s.small).map((s) => `"${s.name || s.role}" is smaller than 24 by 24 pixels`),
  ];
  return { landmarks, headings, stops, issues };
}

// ---------- drawing ----------

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const pos = (n, x, y, w, h) => {
  n.style.setProperty('left', x + 'px'); n.style.setProperty('top', y + 'px');
  if (w != null) { n.style.setProperty('width', w + 'px'); n.style.setProperty('height', h + 'px'); }
};
const pageBox = (node) => { const r = node.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };

export function startXray({ toggles = [], onChange } = {}) {
  const root = document.documentElement;
  let layer = null, panel = null, bugs = null, ro = null, queued = false;

  function draw() {
    queued = false;
    if (!layer) return;
    const { landmarks, headings, stops, issues } = scanPage();
    layer.replaceChildren();
    pos(layer, 0, 0, root.scrollWidth, root.scrollHeight);
    for (const l of landmarks) {
      const b = pageBox(l.el), box = el('div', 'xr-land');
      pos(box, b.x, b.y, b.w, b.h);
      box.append(el('span', null, l.name ? `${l.role}: ${l.name}` : l.role));
      layer.append(box);
    }
    const bad = new Set(headingIssues(headings).map((m) => m.match(/\("(.*)"\)$/)?.[1]));
    for (const h of headings) {
      const b = pageBox(h.el), tag = el('span', 'xr-h' + (bad.has(h.text) ? ' xr-bad' : ''), 'H' + h.level);
      pos(tag, b.x, b.y + 2);
      layer.append(tag);
    }
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), line = document.createElementNS(ns, 'polyline');
    const pts = [];
    stops.forEach((s, i) => {
      const b = pageBox(s.el);
      if (b.x + b.w < 0) return; // the skip link waits off screen until focused
      pts.push(`${b.x + b.w / 2},${b.y + b.h / 2}`);
      const dot = el('span', 'xr-stop' + (!s.name || s.small ? ' xr-bad' : ''), String(i + 1));
      pos(dot, b.x, b.y);
      layer.append(dot);
    });
    line.setAttribute('points', pts.join(' '));
    svg.append(line);
    layer.prepend(svg);

    const list = panel.querySelector('ol');
    list.replaceChildren(...stops.map((s) => el('li', s.name ? '' : 'xr-bad', `${s.role}, ${s.name || '(no name)'}`)));
    const out = panel.querySelector('[data-issues]');
    out.className = 'xr-issues ' + (issues.length ? 'xr-err' : 'xr-ok');
    out.replaceChildren(...(issues.length ? issues.map((m) => el('p', null, m))
      : [el('p', null, `No problems found: ${stops.length} tab stops all have names, headings don't skip levels, every target is at least 24 by 24 pixels.`)]));
    panel.querySelector('[data-count]').textContent = `${landmarks.length} landmarks, ${headings.length} headings, ${stops.length} tab stops`;
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  function buildPanel() {
    panel = el('aside', 'xr-panel');
    panel.dataset.xrayUi = '';
    panel.setAttribute('aria-label', 'Accessibility X-ray');
    const head = el('div', 'xr-head');
    head.append(el('h2', null, 'Accessibility X-ray'));
    const close = el('button', 'xr-btn', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => set(false));
    head.append(close);
    const plant = el('button', 'xr-btn', 'Plant a bug');
    plant.type = 'button';
    plant.setAttribute('aria-pressed', 'false');
    plant.addEventListener('click', () => { togglePlant(); plant.setAttribute('aria-pressed', String(!!bugs)); plant.textContent = bugs ? 'Fix the bug' : 'Plant a bug'; });
    const now = el('p', 'xr-now', 'Press Tab to walk the page. Each stop shows here as a screen reader names it.');
    now.dataset.now = '';
    panel.append(head, el('p', 'xr-count'), el('div'), plant, now, el('h3', null, 'Tab order, as announced'), el('ol'));
    panel.querySelector('.xr-count').dataset.count = '';
    panel.children[2].dataset.issues = '';
    document.body.append(panel);
  }

  function onFocus(e) {
    const t = e.target;
    if (!panel || t.closest('[data-xray-ui]')) return;
    const n = nameOf(t);
    panel.querySelector('[data-now]').textContent = n ? `Now on: ${roleOf(t)}, "${n}"` : `Now on: ${roleOf(t)} with no name. A screen reader user can't tell what it does.`;
  }

  /** Two deliberate mistakes: the theme button loses its name, and the "Tools" heading becomes an H5.
   *  H5, not H4: the heading just before it is the featured card's H3, and H3 to H4 is a legal step. */
  function togglePlant() {
    if (bugs) {
      bugs.btn?.setAttribute('aria-label', bugs.label);
      bugs.h4?.replaceWith(bugs.h2);
      bugs = null;
    } else {
      const btn = document.getElementById('theme-toggle');
      const h2 = document.getElementById('tools-title');
      bugs = { btn, label: btn?.getAttribute('aria-label'), h2 };
      btn?.removeAttribute('aria-label');
      if (h2) {
        const h4 = document.createElement('h5');
        h4.id = h2.id;
        h4.className = 'xr-planted';
        h4.append(...[...h2.childNodes].map((n) => n.cloneNode(true)));
        h2.replaceWith(h4);
        bugs.h4 = h4;
      }
    }
    redraw();
  }

  function set(on) {
    if (on === !!layer) return;
    if (on) {
      root.classList.add('xray-on');
      layer = el('div', 'xr-layer');
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
      buildPanel();
      ro = new ResizeObserver(redraw);
      ro.observe(document.body);
      addEventListener('resize', redraw);
      document.addEventListener('focusin', onFocus);
      draw();
    } else {
      if (bugs) togglePlant();
      root.classList.remove('xray-on');
      layer.remove(); panel.remove(); ro.disconnect();
      layer = panel = ro = null;
      removeEventListener('resize', redraw);
      document.removeEventListener('focusin', onFocus);
    }
    for (const t of toggles) { t.setAttribute('aria-pressed', String(on)); t.textContent = on ? 'Turn off the X-ray' : 'Turn on the X-ray'; }
    onChange?.(on);
  }

  for (const t of toggles) { t.addEventListener('click', () => set(!layer)); t.hidden = false; }
  return { set, isOn: () => !!layer, redraw };
}
