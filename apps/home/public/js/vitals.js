// Core Web Vitals math. Pure functions, no DOM and no PerformanceObserver,
// so every rule here is covered by test/vitals.test.js.
//
// Thresholds are Google's published "good" / "poor" boundaries:
// https://web.dev/articles/vitals  (LCP, CLS, INP)  and  /articles/fcp, /articles/ttfb

export const THRESHOLDS = {
  LCP: [2500, 4000],  // ms
  INP: [200, 500],    // ms
  CLS: [0.1, 0.25],   // unitless
  FCP: [1800, 3000],  // ms
  TTFB: [800, 1800],  // ms
  // Total Blocking Time, Lighthouse's lab line for main-thread work past 50 ms.
  TBT: [200, 600],   // ms
};

/** 'good' | 'needs-improvement' | 'poor', or null when there is no value yet. */
export function rate(metric, value) {
  const t = THRESHOLDS[metric];
  if (!t) throw new Error(`Unknown metric: ${metric}`);
  if (value == null || Number.isNaN(value)) return null;
  if (value <= t[0]) return 'good';
  if (value <= t[1]) return 'needs-improvement';
  return 'poor';
}

/**
 * Cumulative Layout Shift, the way Chrome defines it since 2021: shifts are grouped into
 * "session windows" (a new window starts after a 1 s gap, or once a window spans 5 s), and
 * CLS is the largest window, not the lifetime total. Shifts right after user input don't count.
 * @param {{value:number,startTime:number,hadRecentInput?:boolean}[]} shifts in time order
 */
export function clsFromShifts(shifts) {
  let best = 0, current = 0, first = -Infinity, last = -Infinity;
  for (const s of shifts) {
    if (s.hadRecentInput) continue;
    if (s.startTime - last > 1000 || s.startTime - first > 5000) {
      current = 0;
      first = s.startTime;
    }
    current += s.value;
    last = s.startTime;
    best = Math.max(best, current);
  }
  return best;
}

/**
 * Interaction to Next Paint from Event Timing entries.
 * One interaction (a click is pointerdown + pointerup + click) shares an interactionId,
 * so it counts once, at its slowest entry. INP is then the worst interaction, except that
 * one outlier is ignored for every 50 interactions (a high percentile on busy pages).
 * Returns null until there has been an interaction.
 * @param {{interactionId?:number,duration:number}[]} entries
 */
export function inpFromEvents(entries) {
  const worst = new Map();
  for (const e of entries) {
    if (!e.interactionId) continue;
    worst.set(e.interactionId, Math.max(worst.get(e.interactionId) ?? 0, e.duration));
  }
  if (worst.size === 0) return null;
  const sorted = [...worst.values()].sort((a, b) => b - a);
  return sorted[Math.min(sorted.length - 1, Math.floor(worst.size / 50))];
}

/**
 * Total Blocking Time from Long Task entries. Each task blocks for the part past 50 ms.
 * @param {{duration:number}[]} entries
 */
export function tbtFromTasks(entries) {
  let total = 0;
  for (const e of entries) total += Math.max(0, e.duration - 50);
  return total;
}

/** Display string for a metric value. */
export function format(metric, value) {
  if (value == null) return '–';
  if (metric === 'CLS') return value.toFixed(value < 0.001 ? 0 : 3);
  return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;
}

/**
 * Where a value sits on a 0..1 track drawn as three equal bands (good | needs work | poor).
 * Each band is scaled on its own so "good" isn't a sliver next to a long "poor" tail.
 */
export function position(metric, value) {
  if (value == null) return 0;
  const [g, p] = THRESHOLDS[metric];
  if (value <= g) return (value / g) / 3;
  if (value <= p) return 1 / 3 + ((value - g) / (p - g)) / 3;
  return Math.min(1, 2 / 3 + ((value - p) / p) / 3);
}

/** Human-readable byte count. */
export function bytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
