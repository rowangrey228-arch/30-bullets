import { Readability } from '@mozilla/readability';
import { toText } from './html-to-text.js';
import { openPage } from './open-page.js';
import { measure, tidyPage } from './tidy-page.js';
import { walk } from './walk.js';

const MAIN_PARTS = 'article, main, [role="main"], [itemprop="articleBody"]';
// Readability needs many seconds for pages nested deeper than this.
const DEEPEST_READABLE = 200;
const LONG_LINE = 80;

/**
 * The text of a page without the menus and boxes around it. Two ways of finding
 * it are compared: the part the page itself marks as its main one, and what
 * Mozilla's Readability picks. Readability is tidy but sometimes drops half an
 * article, so it only wins when nothing is missing from it.
 */
export function pickArticle(document, html) {
  const readable = depthOf(document.body) < DEEPEST_READABLE ? readabilityText(html) : '';
  tidyPage(document.body);
  const sizes = measure(document.body);
  const lettersOf = (node) => sizes.get(node)?.letters ?? 0;
  const biggest = (nodes) => nodes.reduce((best, node) => (lettersOf(node) > lettersOf(best) ? node : best), null);

  const main = biggest([...document.body.querySelectorAll(MAIN_PARTS)]);
  const text = toText(main && isEnough(main, document.body) ? trimmed(main) : document.body);
  if (!readable) return text;
  if (main) return missingFrom(text, readable) > 0.3 ? readable : text;
  return missingFrom(readable, text) > 0.15 ? text : readable;

  function isEnough(part, whole) {
    return lettersOf(part) > lettersOf(whole) * 0.3;
  }

  /** Drops the pointers to other stories that follow an article inside the main part. */
  function trimmed(part) {
    const article = biggest([...part.querySelectorAll('article')]);
    if (!article || lettersOf(article) < lettersOf(part) * 0.6) return part;
    for (let node = article; node !== part; node = node.parentNode) {
      for (let next = node.nextElementSibling; next; next = next.nextElementSibling) {
        const { letters, linked } = sizes.get(next);
        if (linked > letters * 0.2) next.textContent = '';
      }
    }
    return part;
  }
}

/** How much of the real sentences in `whole` can't be found in `part`, from 0 to 1. */
function missingFrom(part, whole) {
  const plain = (line) => line.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const found = plain(part);
  let all = 0;
  let missing = 0;
  for (const line of whole.split('\n')) {
    if (line.length < LONG_LINE) continue;
    all += line.length;
    if (!found.includes(plain(line).slice(0, 60))) missing += line.length;
  }
  return all ? missing / all : 0;
}

function readabilityText(html) {
  try {
    // Readability changes the page it reads, so it gets a copy of its own. The old
    // <font> makes it split a paragraph in two, so that becomes a <span> first.
    const copy = openPage(html.replace(/<(\/?)font\b/gi, '<$1span'));
    const result = new Readability(copy, { serializer: (part) => part }).parse();
    return result?.content ? toText(result.content) : '';
  } catch {
    return ''; // It gives up on some broken pages. The other way still works there.
  }
}

function depthOf(root) {
  let depth = 0;
  let deepest = 0;
  walk(root, (node) => {
    if (node.nodeType !== 1) return false;
    depth += 1;
    deepest = Math.max(deepest, depth);
    return true;
  }, () => { depth -= 1; });
  return deepest;
}
