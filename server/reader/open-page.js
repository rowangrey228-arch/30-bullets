import { parseHTML } from 'linkedom';

const FOR_THE_HEAD = new Set(['title', 'meta', 'link', 'base', 'style', 'script']);

/**
 * Turns HTML into a document. Pages may leave out <html> or <body>, or put text
 * after the end, and browsers quietly repair that. linkedom doesn't, so do it here.
 */
export function openPage(html) {
  const { document } = parseHTML(/<html[\s>]/i.test(html) ? html : `<html>${html}</html>`);
  const root = document.documentElement;
  const find = (name) => [...root.children].find(({ localName }) => localName === name);
  const head = find('head') ?? root.insertBefore(document.createElement('head'), root.firstChild);
  const body = find('body') ?? root.appendChild(document.createElement('body'));

  const top = body.firstChild;
  let isBefore = true;
  for (const node of [...root.childNodes, ...document.childNodes]) {
    if (node === body) isBefore = false;
    if (node === root || node === head || node === body || ![1, 3].includes(node.nodeType)) continue;
    if (isBefore && FOR_THE_HEAD.has(node.localName)) head.appendChild(node);
    else if (isBefore) body.insertBefore(node, top);
    else body.appendChild(node);
  }
  return document;
}
