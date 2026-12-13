// Docs site script: loads the components and adds a few docs-only helpers.
import '../components/index.js';
import './docs.css';

// "Copy" button on every code block. Added by script because it does nothing without script.
// The code block already leaves room for it at the top, so adding it doesn't shift the page.
for (const pre of document.querySelectorAll('pre.code')) {
  if (!navigator.clipboard) break;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy';
  button.textContent = 'Copy';
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(pre.querySelector('code').textContent);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1500);
  });
  pre.before(button);
}

// Event log under a demo: shows the events a component fires, so you can see what's happening.
// <ol data-event-log="rw-toggle"> under a .demo logs that event from the demo above it.
for (const log of document.querySelectorAll('[data-event-log]')) {
  const demo = log.closest('.demo-wrap')?.querySelector('.demo');
  demo?.addEventListener(log.dataset.eventLog, (e) => {
    const d = e.detail;
    const what = d.button ? `"${d.button.textContent.trim()}" ${d.open ? 'opened' : 'closed'}` : `"${d.tab.textContent.trim()}" selected`;
    const item = document.createElement('li');
    item.textContent = `${e.type}: ${what}`;
    log.prepend(item);
    while (log.children.length > 4) log.lastElementChild.remove();
  });
}
