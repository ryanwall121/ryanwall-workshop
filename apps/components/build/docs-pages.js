// A small Vite plugin for the docs pages. It runs on each page's HTML at build time (and in the
// dev server), so the finished pages are plain HTML with nothing left for the browser to assemble.
//
//   <!--#include header-->           replaced by partials/header.html: the workshop's shared header
//                                    (filled in from scripts/site-header.mjs) and this site's own nav
//   <!--demo:accordion-->...<!--/demo:accordion-->
//                                    a live example; the markup between the markers is real
//   <!--code:accordion-->            replaced by that example's markup as a code block
//
// The code samples are copied from the live demos, so a sample can't say one thing while the
// demo above it does another.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stampShared } from '../../../scripts/site-header.mjs';

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Remove the indent every line shares, plus blank lines at the start and end. */
export function dedent(text) {
  const lines = text.replace(/^\s*\n|\n\s*$/g, '').split('\n');
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(indent)).join('\n');
}

/** Light syntax coloring for HTML: tag names, attribute names and quoted values get a class. */
export function highlight(html) {
  return escape(html).replace(/&lt;(\/?)([a-z][a-z0-9-]*)([^]*?)(\/?)&gt;/g, (_, slash, tag, attrs, self) => {
    const a = attrs.replace(/([a-z-:]+)(="[^"]*")?/g, (m, name, value) =>
      `<span class="t-attr">${name}</span>${value ? `=<span class="t-str">${value.slice(1)}</span>` : ''}`);
    return `<span class="t-tag">&lt;${slash}${tag}</span>${a}<span class="t-tag">${self}&gt;</span>`;
  });
}

// tabindex="0" lets keyboard users scroll a code block that's wider than the screen.
const codeBlock = (code) => `<div class="code-wrap"><pre class="code" tabindex="0"><code>${highlight(code)}</code></pre></div>`;

export function renderPage(html, { partials, path }) {
  html = html.replace(/<!--#include ([a-z-]+)-->/g, (_, name) => readFileSync(join(partials, `${name}.html`), 'utf8').trim());
  // The workshop's shared header and footer (scripts/site-header.mjs), the same ones every other site uses.
  html = stampShared(html, { root: false, path });

  // Mark the nav link for this page, so screen readers say "current page" and CSS can style it.
  html = html.replace(new RegExp(`(<a class="docs-nav__link" href="${path}")`), '$1 aria-current="page"');

  // <template data-snippet>...</template> becomes a code block too, for code that isn't a live demo.
  html = html.replace(/<template data-snippet>([\s\S]*?)<\/template>/g, (_, code) => codeBlock(dedent(code)));

  const demos = {};
  for (const m of html.matchAll(/<!--demo:([a-z-]+)-->([\s\S]*?)<!--\/demo:\1-->/g)) demos[m[1]] = dedent(m[2]);
  return html.replace(/<!--code:([a-z-]+)-->/g, (_, name) => {
    if (!(name in demos)) throw new Error(`<!--code:${name}--> has no matching demo on ${path}`);
    return codeBlock(demos[name]);
  });
}

export function docsPages({ partials }) {
  return {
    name: 'docs-pages',
    transformIndexHtml: {
      order: 'pre', // before Vite reads the page's <script> and <link> tags
      handler(html, ctx) {
        const path = ctx.path.replace(/index\.html$/, '');
        return renderPage(html, { partials, path });
      },
    },
  };
}
