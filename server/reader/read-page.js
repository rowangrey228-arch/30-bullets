import { SiteError } from '../errors.js';
import { amountOf } from './amounts.js';
import { isElsewhere } from './elsewhere.js';
import { toText } from './html-to-text.js';
import { findNextPage } from './next-page.js';
import { openPage } from './open-page.js';
import { findByline } from './page-byline.js';
import { readNotes } from './page-notes.js';
import { findTitle } from './page-title.js';
import { isSample } from './paywalls.js';
import { pickArticle } from './pick-article.js';
import { findWall, problemWith } from './walls.js';
import { findWikiArticle, readWikiArticle } from './wikipedia.js';

/**
 * Reads one web page. Returns its title, author, date and text, with the address
 * of the next part if the article goes on there, or { goTo } when the page only
 * points to another address. Anything that isn't the real page throws.
 */
export function readPage({ html, status, url: address, askedUrl, seen = [], first = address, number = 1 }) {
  const url = new URL(address);
  const document = openPage(html);
  // Everything on the page, menus and notices included, before anything is taken out.
  const wholePage = toText(document.body);

  const goTo = pointsTo(document, url, wholePage);
  if (goTo && !seen.includes(goTo)) return { goTo };
  const problem = problemWith(status, html, `${document.title}\n${wholePage}`);
  if (problem) throw problem;

  const wikiArticle = findWikiArticle(document);
  if (wikiArticle) return { ...readWikiArticle(wikiArticle, document), nextPage: null };

  const notes = readNotes(document, url);
  if (notes.isPaid) throw new SiteError('paywalled');
  const title = findTitle(document, url, notes.headline);
  const isOneArticle = notes.isArticle || document.querySelectorAll('article').length === 1;
  const nextPage = isOneArticle ? findNextPage(document, new URL(first), number) : null;
  const byline = isOneArticle ? findByline(document, url, notes.works) : {};
  const heading = document.querySelector('h1')?.textContent ?? '';
  const asksPassword = document.querySelector('input[type="password"]') !== null;
  const asksEmail = document.querySelector('input[type="email"], input[name*="email" i], input[name*="user" i]') !== null;

  // From here on the document loses everything around the article.
  const picked = pickArticle(document, html);
  if (isSample(picked, wholePage, notes)) throw new SiteError('paywalled');

  // Some pages show their text only after running scripts, but carry a full copy for search engines.
  const copy = /<\w+[^>]*>/.test(notes.body) ? toText(openPage(notes.body).body) : notes.body;
  const text = copy.length > picked.length * 1.3 ? copy : picked;
  const titles = `${title}\n${heading}`;
  const wall = findWall({
    text, wholePage, html, title: titles, isOneArticle, asksPassword, asksEmail, url, askedUrl: new URL(askedUrl), number,
  });
  if (wall) throw new SiteError(wall);
  if (number === 1 && isElsewhere(seen, { title: titles, isArticle: isOneArticle })) throw new SiteError('broken_link');
  return { title, ...byline, text, nextPage };
}

/** Where a page sends its visitors by itself: an instant refresh, or the full version of a short AMP page. */
function pointsTo(document, url, wholePage) {
  const refresh = document.querySelector('meta[http-equiv="refresh" i]');
  const [, seconds, target] = /^\s*(\d+)[^;,]*[;,]\s*(?:url\s*=\s*)?["']?([^"']+)/i.exec(refresh?.getAttribute('content') ?? '') ?? [];
  // Inside <noscript> it is only meant for browsers that would see an empty page otherwise.
  if (target && Number(seconds) <= 3 && (!refresh.closest('noscript') || amountOf(wholePage) < 200)) {
    return otherPage(target, url);
  }
  const { documentElement: root } = document;
  if (root.hasAttribute('amp') || root.hasAttribute('⚡')) {
    return otherPage(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), url);
  }
  return null;
}

function otherPage(link, url) {
  const target = link && URL.parse(link.trim(), url);
  if (!target) return null;
  target.hash = '';
  return target.href === url.href ? null : target.href;
}
