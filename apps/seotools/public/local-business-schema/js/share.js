// Share links: the whole form, compressed into the URL fragment. The fragment never reaches
// a server, so a shared link sends nothing anywhere until the person who opens it copies the output.
// Uses the browser's built-in CompressionStream (also in Node 18+, which the tests use).

const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** state -> "s=..." fragment text */
export async function encodeState(state) {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  return 's=' + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

/** "#s=..." or "s=..." -> state, or null if it's missing or damaged. */
export async function decodeState(hash) {
  const m = /(?:^|[#&])s=([A-Za-z0-9_-]+)/.exec(String(hash ?? ''));
  if (!m) return null;
  try {
    const bytes = await pipe(fromBase64Url(m[1]), new DecompressionStream('deflate-raw'));
    const state = JSON.parse(new TextDecoder().decode(bytes));
    return state && typeof state === 'object' ? state : null;
  } catch {
    return null;
  }
}
