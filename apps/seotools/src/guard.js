// URL checks for the fetch proxy. The Worker will fetch any URL a visitor types,
// so this is the part that keeps it from being used to reach things it shouldn't.
// Cloudflare already refuses to connect Workers to private networks; these checks
// are a second layer and give the visitor a clear error instead of a vague failure.

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.onion'];
const OWN_DOMAIN = 'ryanwallworkshop.com';

/** Parse a dotted IPv4 string into 4 numbers, or null if it isn't one. */
export function parseIPv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n <= 255) ? parts : null;
}

/** True for IPv4 addresses that are not on the public internet. */
export function isPrivateIPv4([a, b]) {
  return (
    a === 0 ||                          // "this network"
    a === 10 ||                         // private
    a === 127 ||                        // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) ||         // link-local, includes cloud metadata 169.254.169.254
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 168) ||         // private
    (a === 192 && b === 0) ||           // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224                            // multicast and reserved
  );
}

/**
 * Decide whether the proxy may fetch this URL.
 * Returns { ok: true, url } with a normalized URL object, or { ok: false, reason }.
 */
export function checkTarget(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return { ok: false, reason: 'That is not a valid URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: 'Only http and https URLs can be inspected.' };
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'URLs with a username or password are not allowed.' };
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    return { ok: false, reason: 'Only the standard ports (80 and 443) are allowed.' };
  }

  // URL() already lowercases the host and turns odd IPv4 spellings (0x7f.1, 2130706433) into dotted form.
  const host = url.hostname.replace(/\.$/, '');
  if (host.startsWith('[')) {
    return { ok: false, reason: 'IPv6 addresses are not allowed. Use the domain name.' };
  }
  const ip = parseIPv4(host);
  if (ip) {
    if (isPrivateIPv4(ip)) return { ok: false, reason: 'Private and local network addresses are not allowed.' };
    return { ok: false, reason: 'Raw IP addresses are not allowed. Use the domain name.' };
  }
  if (!host.includes('.') || host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, reason: 'That host is not on the public internet.' };
  }
  if (host === OWN_DOMAIN || host.endsWith('.' + OWN_DOMAIN)) {
    return { ok: false, reason: 'The inspector does not inspect itself. Nice try though.' };
  }
  url.hash = '';
  return { ok: true, url };
}
