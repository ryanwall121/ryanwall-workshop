// Light / dark theme on every workshop page. A plain blocking script in <head>, kept small on purpose.
//
// 1. Before the page paints: apply the visitor's saved choice, so the page never flashes the wrong
//    theme first. With no saved choice the CSS follows the system setting.
// 2. Once the page is parsed: wire up any [data-theme-toggle] button in the shared header.
//
// The choice lives in a cookie on ryanwallworkshop.com, which every subdomain can read, so a pick
// made on the home page carries over to the tools. (localStorage is separate for each subdomain.)
// It holds "light" or "dark" and nothing else; it's never read on a server.
//
// The home page's own switch (js/theme.js, with the circle wipe) writes the same cookie.
// scripts/site-header.mjs copies this file into every site; edit it here, in apps/home/public.
(() => {
  const KEY = 'theme';
  const root = document.documentElement;
  const valid = (t) => (t === 'light' || t === 'dark' ? t : null);

  function read() {
    const m = document.cookie.match(/(?:^|;\s*)theme=(light|dark)(?:;|$)/);
    if (m) return m[1];
    try { return valid(localStorage.getItem(KEY)); } catch { return null; } // choices saved before the cookie
  }

  function save(choice) {
    const host = location.hostname;
    const domain = host === 'ryanwallworkshop.com' || host.endsWith('.ryanwallworkshop.com') ? '; domain=ryanwallworkshop.com' : '';
    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = choice
      ? `${KEY}=${choice}; path=/; max-age=31536000; samesite=lax${domain}${secure}`
      : `${KEY}=; path=/; max-age=0; samesite=lax${domain}${secure}`;
    try { choice ? localStorage.setItem(KEY, choice) : localStorage.removeItem(KEY); } catch { /* cookie is enough */ }
  }

  const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const shown = () => read() || (systemDark() ? 'dark' : 'light');

  function apply(choice) {
    if (choice) root.dataset.theme = choice; else delete root.dataset.theme;
  }

  apply(read());

  function wire() {
    for (const btn of document.querySelectorAll('[data-theme-toggle]')) {
      const sync = () => {
        const next = shown() === 'dark' ? 'light' : 'dark';
        btn.setAttribute('aria-label', `Switch to ${next} theme`);
        btn.dataset.next = next;
      };
      sync();
      btn.addEventListener('click', () => {
        save(btn.dataset.next);
        apply(btn.dataset.next);
        sync();
      });
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync);
      btn.hidden = false;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
