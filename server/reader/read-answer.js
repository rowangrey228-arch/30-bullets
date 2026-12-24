import settings from '../../settings.js';
import { SiteError } from '../errors.js';
import { checkText } from './clean-text.js';
import { decodeText, isUtf16 } from './decode.js';
import { firstLine } from '../../shared/pdf-lines.js';
import { inWorker } from './in-worker.js';
import { problemWith } from './walls.js';

const LARGEST_PAGE = 10_000_000;
const LARGEST_PDF = 40_000_000;
const MOST_PARTS = 60; // Far more than real articles have. A page made to waste time can always name a next one.

const HTML = /^(?:text\/html|application\/xhtml\+xml)$/;
const PLAIN_TEXT = /^text\/(?:plain|markdown|x-markdown)$/;
// Servers that don't know their own files send these names, or none at all.
const MAYBE_PDF = /^$|pdf|octet-stream|download/;

const startOf = (bytes) => bytes.subarray(0, 1024).toString('latin1');
const isPdf = (bytes) => startOf(bytes).includes('%PDF-');
const isHtml = (bytes) => /<(?:!doctype html|html|head|body)[\s>]/i.test(startOf(bytes));

/**
 * Turns what a site sent into text, by its own type. Returns { goTo } instead
 * when a page only points to another address.
 */
export async function readAnswer(response, { askedUrl, seen, visit, signal }) {
  const contentType = response.headers.get('content-type') ?? '';
  // Some servers write a comma where a semicolon belongs, or send the type twice.
  const type = contentType.split(/[;,]/)[0].trim().toLowerCase();
  const readHtml = (bytes) => readPages(bytes, response, { askedUrl, seen, visit, signal });

  if (HTML.test(type)) {
    const bytes = await response.read(LARGEST_PAGE);
    return isPdf(bytes) ? readPdf(bytes, signal) : readHtml(bytes);
  }
  if (response.status < 200 || response.status > 299) {
    await response.close();
    throw problemWith(response.status, '', '');
  }
  if (PLAIN_TEXT.test(type)) {
    const bytes = await response.read(LARGEST_PAGE, (start) => isPdf(start) || !start.includes(0) || isUtf16(start, contentType));
    return isPdf(bytes) ? readPdf(bytes, signal) : readPlainText(bytes, response);
  }
  if (MAYBE_PDF.test(type)) {
    const bytes = await response.read(LARGEST_PDF, (start) => isPdf(start) || (!type && isHtml(start)));
    return isPdf(bytes) ? readPdf(bytes, signal) : readHtml(bytes);
  }
  // Old pages can carry a general XML name. Feeds and data files do too, but aren't pages.
  if (/\bxml$/.test(type) && !/rss|atom/.test(type)) return readHtml(await response.read(LARGEST_PAGE, isHtml));
  await response.close();
  throw new SiteError('wrong_type');
}

export async function readPdf(bytes, signal) {
  return { kind: 'pdf', ...await inWorker('pdf', { bytes }, signal) };
}

function readPlainText(bytes, response) {
  const text = decodeText(bytes, response.headers.get('content-type'))
    .replace(/^[ \t]*[*•●○■] +/gm, '- ')
    .replace(/^[_=*-]{5,}[ \t]*$/gm, '');
  return { kind: 'document', title: firstLine(text.replace(/^#+ /, '')), text, skippedPages: 0 };
}

/** Reads a page, and the pages after it when the article is split over several. */
async function readPages(bytes, response, { askedUrl, seen, visit, signal }) {
  const first = response.url.href;
  const readOne = (part, answer, number) => inWorker('page', {
    html: decodeText(part, answer.headers.get('content-type')),
    status: answer.status,
    url: answer.url.href,
    askedUrl,
    seen,
    first,
    number,
  }, signal);

  const page = await readOne(bytes, response, 1);
  if (page.goTo) return page;
  let { text, nextPage } = page;
  for (let number = 2; nextPage; number += 1) {
    if (number > MOST_PARTS) throw new SiteError('too_big');
    const answer = await visit.follow(nextPage);
    if (answer.url.href === first) break;
    const part = await readOne(await answer.read(LARGEST_PAGE), answer, number);
    // Some sites ignore the number and send the first page again.
    if (!part.text || text.includes(part.text.slice(0, 500))) break;
    text += `\n\n${part.text}`;
    if (text.length > settings.summarizer.longestText) checkText(text);
    nextPage = part.nextPage;
  }
  const kind = /(?:^|\.)wikipedia\.org$/.test(response.url.hostname) ? 'wikipedia' : 'article';
  return { kind, title: page.title, author: page.author, published: page.published, text, skippedPages: 0 };
}
