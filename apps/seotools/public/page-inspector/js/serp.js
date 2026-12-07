// Search result snippet preview. Google cuts titles and descriptions by pixel width, not by
// character count, so "60 characters" is only a rough rule. This measures real text width.
//
// The widths below are commonly cited approximations for desktop results (title ~600px at 20px
// Arial, description ~920px at 14px). Google does not publish them and changes layouts, so the
// preview is an estimate.

export const TITLE = { maxPx: 600, font: '20px Arial, sans-serif' };
export const DESC = { maxPx: 920, font: '14px Arial, sans-serif' };

/**
 * Cut text to fit maxPx, ending on a word with an ellipsis, using a measure(text) => px function.
 * Returns { text, cut, px }. Binary search over word boundaries keeps it fast on long strings.
 */
export function fitText(text, maxPx, measure) {
  const full = measure(text);
  if (full <= maxPx) return { text, cut: false, px: full };
  const words = text.split(' ');
  let lo = 0;
  let hi = words.length; // largest word count known to fit is lo
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(words.slice(0, mid).join(' ') + ' …') <= maxPx) lo = mid; else hi = mid - 1;
  }
  const out = lo === 0 ? '…' : words.slice(0, lo).join(' ') + ' …';
  return { text: out, cut: true, px: full };
}

/** A measure function backed by a canvas. Browser only. */
export function canvasMeasurer(font) {
  const ctx = (canvasMeasurer.canvas ??= document.createElement('canvas')).getContext('2d');
  return (text) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
}

/** Breadcrumb-style URL the way results show it: example.com › services › roofing */
export function displayUrl(href) {
  try {
    const u = new URL(href);
    const parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    return [u.hostname.replace(/^www\./, ''), ...parts].join(' › ');
  } catch {
    return href;
  }
}
