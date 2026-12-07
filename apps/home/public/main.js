// Ryan Wall Workshop: small progressive enhancements. The page works without this file.
(() => {
  // Keep the copyright year current.
  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  // Hide each "nothing here yet" note once its list has items.
  for (const note of document.querySelectorAll('[data-empty-for]')) {
    const list = document.getElementById(note.dataset.emptyFor);
    if (list && list.children.length > 0) note.hidden = true;
  }
})();
