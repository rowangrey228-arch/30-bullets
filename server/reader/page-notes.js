const IS_WORK = /Article|Posting|Report|CreativeWork|WebPage|Review|Recipe|Book|Chapter|Dataset/;
const IS_ARTICLE = /Article|Posting|Report/;

/**
 * What a page says about itself in the notes it carries for search engines:
 * whether it is free to read, how long it is, and sometimes its full text.
 */
export function readNotes(document, url) {
  const works = aboutThisPage(
    [...document.querySelectorAll('script[type*="ld+json"]')].flatMap(({ textContent }) => worksIn(parse(textContent))),
    url,
  );
  const tier = contentOf(document, 'article:content_tier');
  const free = document.querySelector('[itemprop="isAccessibleForFree"]');
  const saysNo = works.some((work) => [work, ...list(work.hasPart)].some((part) => isNo(part?.isAccessibleForFree)))
    || isNo(free?.getAttribute('content') ?? free?.textContent);
  const longest = (name) => works.map((work) => work[name]).filter((value) => typeof value === 'string')
    .reduce((best, value) => (value.length > best.length ? value : best), '');

  return {
    // Some newspapers mark every article as paid, then name the free ones here.
    isPaid: tier === 'locked' || (saysNo && tier !== 'free'),
    isFree: tier === 'free' || works.some(({ isAccessibleForFree }) => /^(?:true|.*\/true)$/i.test(isAccessibleForFree)),
    isArticle: contentOf(document, 'og:type') === 'article' || works.some((work) => IS_ARTICLE.test(work['@type'])),
    words: Math.max(0, ...works.map((work) => Number(work.wordCount) || 0)),
    body: longest('articleBody'),
    headline: longest('headline'),
    works,
  };
}

/** The value of a <meta> tag, by its name or property. */
export function contentOf(document, name) {
  return document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content')?.trim() ?? '';
}

function parse(json) {
  try {
    // Line breaks inside strings and a semicolon at the end are common mistakes.
    return JSON.parse(json.replace(/\p{Cc}+/gu, ' ').replace(/^\s*(?:<!--|\/\/<!\[CDATA\[)|(?:-->|\/\/\]\]>|;)\s*$/g, ''));
  } catch {
    return null;
  }
}

function worksIn(note) {
  if (!note || typeof note !== 'object') return [];
  if (Array.isArray(note)) return note.flatMap(worksIn);
  const inside = [note['@graph'], note.mainEntity, note.mainEntityOfPage].flatMap(worksIn);
  return IS_WORK.test(note['@type']) ? [note, ...inside] : inside;
}

/** A page with many headlines can carry notes about each story. Those are about other pages. */
function aboutThisPage(works, url) {
  const isHere = (work) => list(work.mainEntityOfPage).concat(work.url ?? [], work['@id'] ?? [])
    .map((address) => URL.parse(address?.['@id'] ?? address, url))
    .some((address) => address && trimSlash(address.pathname) === trimSlash(url.pathname));
  const articles = works.filter((work) => IS_ARTICLE.test(work['@type']));
  if (new Set(articles.map(({ headline }) => headline)).size < 2) return works;
  return works.filter((work) => !IS_ARTICLE.test(work['@type']) || isHere(work));
}

const list = (value) => [value ?? []].flat();
const isNo = (value) => /^(?:false|.*\/false)$/i.test(value ?? '');
const trimSlash = (path) => path.replace(/\/+$/, '');
