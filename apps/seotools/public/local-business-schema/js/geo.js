// Coordinates from whatever people paste. Pure function.
// Accepts "38.83390, -104.82136" (Google Maps right-click copies this form) and map URLs that
// carry "@38.83390,-104.82136" or "?q=38.83390,-104.82136". Keeps the digits exactly as given.
export function parseCoords(text) {
  const s = String(text ?? '').trim();
  const m = /@(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(s)
    ?? /[?&](?:q|ll|query)=(-?\d{1,3}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i.exec(s)
    ?? /^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/.exec(s);
  if (!m) return null;
  const [lat, lng] = [m[1], m[2]];
  if (Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) return null;
  return { lat, lng };
}
