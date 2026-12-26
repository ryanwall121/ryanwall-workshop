// Which browser the browser tests run in. Chromium by default; CI's "Cross-browser" job runs the same
// tests in Firefox and WebKit (the engine behind Safari) with PW_BROWSER=firefox or PW_BROWSER=webkit.
//   PW_BROWSER=webkit npm run test:e2e:components
//   PW_CHANNEL=chrome   use an installed Chrome instead of Playwright's Chromium (Chromium only)
import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };
export const browserName = process.env.PW_BROWSER || 'chromium';
if (!engines[browserName]) throw new Error(`PW_BROWSER must be chromium, firefox or webkit, not "${browserName}"`);

export function launch() {
  const options = {};
  if (browserName === 'chromium' && process.env.PW_CHANNEL) options.channel = process.env.PW_CHANNEL;
  if (browserName === 'chromium' && process.env.PW_EXECUTABLE) Object.assign(options, { executablePath: process.env.PW_EXECUTABLE, args: ['--no-sandbox', '--headless=new', '--disable-gpu'] });
  return engines[browserName].launch(options);
}

/**
 * True when this check can't run in the current browser, and says why once in the log.
 * Use it for tests of APIs a browser doesn't have yet (like layout-shift entries outside Chromium),
 * never to hide a real failure.
 */
export function unsupported(name, browsers, reason) {
  if (!browsers.includes(browserName)) return false;
  console.log(`skip - ${name} (${browserName}: ${reason})`);
  return true;
}
