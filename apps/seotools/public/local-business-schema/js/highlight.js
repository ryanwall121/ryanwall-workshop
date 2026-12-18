// A tiny JSON syntax highlighter. It returns tokens, and the UI turns each one into a <span>
// with textContent, so nothing typed into the form is ever parsed as HTML.

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],])|(\s+)|(.)/g;

/** text -> [[kind, text]], where kind is key, string, number, literal, punct or '' (whitespace). */
export function tokens(text) {
  const out = [];
  for (const m of String(text).matchAll(TOKEN)) {
    if (m[1] !== undefined) {
      out.push([m[2] !== undefined ? 'key' : 'string', m[1]]);
      if (m[2]) out.push(['punct', m[2]]);
    } else if (m[3] !== undefined) out.push(['number', m[3]]);
    else if (m[4] !== undefined) out.push(['literal', m[4]]);
    else if (m[5] !== undefined) out.push(['punct', m[5]]);
    else out.push(['', m[0]]);
  }
  return out;
}
