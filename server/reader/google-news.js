import { setTimeout as wait } from 'node:timers/promises';
import { SiteError } from '../errors.js';

const LARGEST_ANSWER = 5_000_000;

/**
 * The real address of a story at Google News. Its links hold only a code, and
 * the page behind them asks Google for the address, so this does the same.
 */
export async function findStoryAddress(url, visit) {
  const code = url.pathname.split('/').pop();
  // Older codes simply contain the address.
  const [address] = /https?:\/\/[\x21-\x7e]+/.exec(Buffer.from(code, 'base64url').toString('latin1')) ?? [];
  if (address) return new URL(address);

  const found = await askGoogle(code, visit);
  if (found) return found;
  // Now and then Google has no answer the first time.
  await wait(1000);
  const secondAnswer = await askGoogle(code, visit);
  if (!secondAnswer) throw new SiteError('blocked');
  return secondAnswer;
}

async function askGoogle(code, visit) {
  const page = await visit.follow(`https://news.google.com/rss/articles/${code}`);
  const html = (await page.read(LARGEST_ANSWER)).toString();
  const [, signature] = /data-n-a-sg="([^"]+)"/.exec(html) ?? [];
  const [, time] = /data-n-a-ts="(\d+)"/.exec(html) ?? [];
  if (!signature || !time) return null;

  const locale = ['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1];
  const question = ['garturlreq', [locale, 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], code, Number(time), signature];
  const answer = await visit.follow('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({ 'f.req': JSON.stringify([[['Fbv4je', JSON.stringify(question)]]]) }).toString(),
  });
  return addressIn((await answer.read(LARGEST_ANSWER)).toString());
}

/** The answer is JSON inside JSON, after a line that keeps other sites from running it. */
function addressIn(text) {
  try {
    const parts = JSON.parse(text.split('\n').find((line) => line.startsWith('[[')));
    const [, , inner] = parts.find(([, name]) => name === 'Fbv4je');
    const [kind, address] = JSON.parse(inner);
    return kind === 'garturlres' ? URL.parse(address) : null;
  } catch {
    return null;
  }
}
