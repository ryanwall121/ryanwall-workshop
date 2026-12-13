// Runs the WordPress block's save() outside WordPress, to get the HTML it would store in a post.
// WordPress isn't available in tests, so the few wp.* functions editor.js calls are replaced with
// small stand-ins that build plain objects, and a tiny serializer turns those into HTML.
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const editorJs = join(dirname(fileURLToPath(import.meta.url)), '..', 'wp-block', 'rww-accordion', 'editor.js');

const createElement = (type, props, ...children) => ({ type, props: props || {}, children: children.flat() });
const RichText = () => null;
RichText.Content = ({ tagName, value, ...props }) => createElement(tagName, props, { raw: value });
const useBlockProps = (p = {}) => p;
useBlockProps.save = (p = {}) => ({ ...p, className: 'wp-block-rww-accordion' });

/** Load editor.js and return the settings it passed to registerBlockType. */
export async function loadBlock() {
  let registered;
  const wp = {
    blocks: { registerBlockType: (name, settings) => { registered = { name, ...settings }; } },
    element: { createElement, Fragment: 'fragment' },
    blockEditor: { useBlockProps, RichText, InspectorControls: 'inspector' },
    components: {},
    i18n: { __: (s) => s },
  };
  vm.runInNewContext(await readFile(editorJs, 'utf8'), { window: { wp } });
  return registered;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Turn the element tree into HTML the way WordPress's serializer would for this markup. */
export function toHtml(node) {
  if (node == null || node === false) return '';
  if (Array.isArray(node)) return node.map(toHtml).join('');
  if (node.raw !== undefined) return node.raw; // RichText values are already HTML
  if (typeof node.type === 'function') return toHtml(node.type({ ...node.props }));
  const attrs = Object.entries(node.props)
    .filter(([k, v]) => k !== 'key' && v !== undefined && v !== false)
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k === 'className' ? 'class' : k}="${esc(v)}"`))
    .join('');
  return `<${node.type}${attrs}>${toHtml(node.children)}</${node.type}>`;
}

export async function savedHtml(attributes) {
  const block = await loadBlock();
  return toHtml(block.save({ attributes }));
}
