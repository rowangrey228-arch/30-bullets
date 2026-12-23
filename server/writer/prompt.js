import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ownerFix } from './problems.js';

/** The owner's instructions to Claude: SUMMARIZER.md, word for word. */
export async function systemPrompt() {
  try {
    return await readFile(new URL('../../SUMMARIZER.md', import.meta.url), 'utf8');
  } catch {
    // The host may pack the server into one file, which moves this one. The working folder stays the same.
    return readFile('SUMMARIZER.md', 'utf8').catch((error) => {
      throw ownerFix('SUMMARIZER.md is missing. Put it back in the main folder, next to settings.js.', error);
    });
  }
}

/**
 * The title and text come from strangers, who may write something that looks like
 * the end of the source and then give Claude orders. They can't know the random
 * code in the marks, so they can't write the real one.
 */
export function userMessage({ text, ...facts }, reminder) {
  const mark = `source-${randomUUID()}`;
  const about = aboutSource(facts);
  const message = [
    `The source is everything between <${mark}> and </${mark}>.`,
    `<${mark}>`,
    ...(about.length ? [...about, ''] : []),
    text,
    `</${mark}>`,
    ...(reminder ? ['', reminder] : []),
  ].join('\n');
  // Claude refuses a message with half an emoji in it, which some pages contain.
  return message.toWellFormed();
}

/**
 * What stands around a text rather than in it. Without it, Claude can't say whose
 * opinion an essay is, or which day an article means by "on Monday".
 */
function aboutSource({ title, author, published, url }) {
  const day = published && new Date(published).toLocaleDateString('en-US', { dateStyle: 'full', timeZone: 'UTC' });
  const address = url && new URL(url);
  return [
    title && `Title: ${title}`,
    author && `Author: ${author}`,
    day && `Published: ${day}`,
    address && `Address: ${address.origin}${address.pathname}`,
  ].filter(Boolean);
}
