import { checkText } from './clean-text.js';
import { findLink } from './find-link.js';
import { readLink } from './read-link.js';

export { checkText };

/**
 * Turns whatever the visitor pasted into plain text. PLAN.md describes the
 * result. Anything that can't be read completely throws a SiteError.
 */
export async function readSource(input, { signal, dispatcher } = {}) {
  const link = findLink(input);
  if (!link) {
    return { kind: 'text', title: null, author: null, published: null, text: checkText(input), url: null, skippedPages: 0 };
  }

  const isGuess = !input.includes('://');
  const source = await readLink(link, { isGuess, signal, dispatcher });
  // Only articles can say who wrote them and when.
  const { author = null, published = null } = source;
  return { ...source, author, published, text: checkText(source.text) };
}
