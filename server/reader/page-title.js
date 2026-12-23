import { contentOf } from './page-notes.js';

const LONGEST_TITLE = 300;
const SEPARATOR = /\s+[-|–—·•:»/]\s+/;

/** The title of a page, without the name of the site behind or in front of it. */
export function findTitle(document, url, headline = '') {
  const given = [
    contentOf(document, 'og:title'), document.title, document.querySelector('h1')?.textContent, headline,
  ].map((title) => (title ?? '').replace(/\s+/g, ' ').trim()).find(Boolean);
  return given ? withoutSite(given, contentOf(document, 'og:site_name'), url).slice(0, LONGEST_TITLE) : null;
}

function withoutSite(title, siteName, url) {
  const squash = (words) => words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const site = squash(siteName);
  // The part of the address people know a site by: "bbc" in www.bbc.co.uk.
  const known = url.hostname.replace(/^www\./, '').split('.').map(squash).filter((part) => part.length > 2);
  const isSite = (part) => {
    const words = squash(part);
    if (!words) return false;
    return (site && (words === site || site.startsWith(words) || words.startsWith(site)))
      || known.slice(0, -1).some((name) => words === name || (words.includes(name) && words.length < name.length + 15));
  };

  let parts = title.split(SEPARATOR);
  while (parts.length > 1 && isSite(parts.at(-1))) {
    title = title.slice(0, title.lastIndexOf(parts.at(-1))).replace(/[\s|–—·•:»/-]+$/, '');
    parts = parts.slice(0, -1);
  }
  if (parts.length > 1 && isSite(parts[0]) && squash(parts[0]) === site) {
    title = title.slice(parts[0].length).replace(/^[\s|–—·•:»/-]+/, '');
  }
  return title;
}
