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

/** Tells whether some words are only the name of the site, by its own name and its address. */
export function siteNameCheck(siteName, url) {
  const site = squash(siteName);
  // The part of the address people know a site by: "bbc" in www.bbc.co.uk.
  const known = url.hostname.replace(/^www\./, '').split('.').slice(0, -1).map(squash).filter((part) => part.length > 2);
  return (part) => {
    const words = squash(part);
    if (!words) return false;
    return (site && (words === site || site.startsWith(words) || words.startsWith(site)))
      || known.some((name) => words === name || (words.includes(name) && words.length < name.length + 15));
  };
}

/** Only the letters and numbers, without accents: "El País" and elpais.com are the same. */
function squash(words) {
  return words.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function withoutSite(title, siteName, url) {
  const isSite = siteNameCheck(siteName, url);
  let parts = title.split(SEPARATOR);
  while (parts.length > 1 && isSite(parts.at(-1))) {
    title = title.slice(0, title.lastIndexOf(parts.at(-1))).replace(/[\s|–—·•:»/-]+$/, '');
    parts = parts.slice(0, -1);
  }
  if (parts.length > 1 && squash(parts[0]) && squash(parts[0]) === squash(siteName)) {
    title = title.slice(parts[0].length).replace(/^[\s|–—·•:»/-]+/, '');
  }
  return title;
}
