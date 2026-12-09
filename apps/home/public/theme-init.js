// Runs before the page paints (a plain blocking script in <head>, kept tiny on purpose).
// If the visitor picked light or dark on an earlier visit, set it now so the page never
// flashes the wrong theme first. With no saved choice the CSS follows the system setting.
try {
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch { /* storage blocked: fall back to the system setting */ }
