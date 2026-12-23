import settings from '../../settings.js';
import { SiteError } from '../errors.js';

const SHORTEST_TEXT = 25;

/**
 * Tidies plain text without shortening it: one kind of line break, one kind of
 * space, and no characters that nobody can see.
 */
export function cleanText(text) {
  return String(text ?? '')
    .toWellFormed()
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n')
    .replace(/[^\S\n\t]+/g, ' ')
    // Persian and Hindi spelling needs the two joiners, so they stay after those letters.
    .replace(/(?<!(?!\p{Script=Latin})[\p{L}\p{M}])[\u200C\u200D]/gu, '')
    // Invisible characters can hide words from the visitor that an AI would still read.
    .replace(/(?![\u200C\u200D])\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/(?![\n\t])\p{Cc}|\p{Co}/gu, '')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Cleans text that is ready to summarize, or explains why it can't be used. */
export function checkText(text) {
  const clean = cleanText(text);
  if (!clean) throw new SiteError('no_text');
  if (clean.length < SHORTEST_TEXT) throw new SiteError('too_short');

  const limit = settings.summarizer.longestText;
  if (clean.length > limit) {
    throw new SiteError('too_long', { values: { length: clean.length, limit } });
  }
  return clean;
}
