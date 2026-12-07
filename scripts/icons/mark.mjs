// The "RW" mark as plain SVG shapes, shared by every favicon, app icon and share image.
// The letters are outlines of Inter ExtraBold (SIL Open Font License), traced once so the icon
// looks the same on every device instead of depending on whatever system font is installed.
// Units are the font's own (1490 = cap height, baseline at y=0, y grows downward).

export const R = { d: 'M116 0H469V-513H661L934 0H1321L1010 -569C1175 -643 1269 -789 1269 -995C1269 -1299 1062 -1490 726 -1490H116ZM469 -792V-1204H651C817 -1204 903 -1134 903 -995C903 -856 817 -792 652 -792Z', left: 116, advance: 1356 };
export const W = { d: 'M445 0H846L1020 -688C1048 -801 1065 -923 1083 -1047C1102 -921 1121 -798 1149 -688L1323 0H1723L2121 -1490H1730L1583 -831C1553 -693 1529 -525 1506 -367C1480 -525 1454 -693 1421 -831L1264 -1490H905L747 -831C714 -691 688 -522 662 -363C638 -522 614 -691 585 -831L438 -1490H47Z', right: 2121 };
export const CAP = 1490;
const KERN = -40; // pull the W in a touch so the pair reads as one mark

export const PALETTE = {
  rust: '#b4441f',     // --accent on the light theme
  rustLight: '#f0875f',// --accent on the dark theme
  ink: '#1d1f24',      // --text on the light theme
  night: '#16181d',    // --bg on the dark theme
  paper: '#f6f3ee',    // --bg on the light theme
  white: '#ffffff',
};

// One accent per site, used only by the "bench" style's bottom bar. Home keeps the house rust.
export const SITES = {
  home: { bar: null },
  seotools: { bar: '#2f7fa8' },
  realestate: { bar: '#3f8f55' },
};

/** Width of the letter pair in font units, from the left edge of R to the right edge of W. */
export function pairWidth() { return R.advance + KERN + W.right - R.left; }

/**
 * Letters as one <g>, fitted so the pair is `width` wide and centered at (cx, cy) on the cap height.
 * Two fills let a style color R and W differently.
 */
export function letters({ cx, cy, width, fillR, fillW = fillR }) {
  const s = width / pairWidth();
  const x = cx - width / 2 - R.left * s;
  const y = cy + (CAP * s) / 2;
  const n = (v) => +v.toFixed(4);
  const wx = R.advance + KERN;
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">`
    + `<path fill="${fillR}" d="${R.d}"/>`
    + `<path fill="${fillW}" transform="translate(${wx} 0)" d="${W.d}"/></g>`;
}
