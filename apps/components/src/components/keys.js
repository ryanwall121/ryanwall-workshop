// Keyboard helpers shared by the accordion and tabs. Pure functions, so they have unit tests.

/**
 * Where focus goes when an arrow, Home or End key is pressed in a list of `count` items.
 * Arrows wrap around at the ends. Returns null for keys that don't move focus.
 * `prev` and `next` name the keys for the list's direction (ArrowUp/ArrowDown or ArrowLeft/ArrowRight).
 */
export function nextIndex(key, current, count, { prev, next }) {
  if (count === 0) return null;
  switch (key) {
    case prev: return (current - 1 + count) % count;
    case next: return (current + 1) % count;
    case 'Home': return 0;
    case 'End': return count - 1;
    default: return null;
  }
}
