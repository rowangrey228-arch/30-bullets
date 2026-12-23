import { checkText } from './clean-text.js';
import { findLink } from './find-link.js';
import { readLink } from './read-link.js';

export { checkText };

/**
 * Turns whatever the visitor pasted into plain text. PLAN.md describes the
 * result. Anything that can't be read completely throws a SiteError.
 */
export async function readSource(input, { onStage = () => {}, signal, dispatcher } = {}) {
  const link = findLink(input);
  if (!link) return { kind: 'text', title: null, text: checkText(input), url: null, skippedPages: 0 };

  const isGuess = !/https?:\/\//i.test(input);
  const source = await readLink(link, { isGuess, onStage, signal, dispatcher });
  return { ...source, text: checkText(source.text) };
}
