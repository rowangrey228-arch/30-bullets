import { formulaText } from './formulas.js';
import { toText } from './html-to-text.js';
import { measure } from './tidy-page.js';

// Boxes around the article itself: reference numbers and lists, edit links,
// notices, link boxes between related pages, and pointers to sister projects.
const NOT_THE_ARTICLE = [
  'style', 'script', 'noscript', '.mw-editsection', '.mw-editsection-like', 'sup.reference', '.mw-ref', 'ol.references',
  '.references', '.reflist', '.reflist-wrap', '.listaref', '.reference-cadre', '.mw-references-wrap', '.refbegin', '.mw-cite-backlink',
  '#toc', '.toc', '.noprint', '.navbox', '.navbox-styles', '.navbox-container', '.navigation-box', '.vertical-navbox',
  '.sidebar', '[role="navigation"]', '.ambox', '.mbox-small', '.metadata', '.hatnote', '.rellink', '.dablink',
  '.navigation-not-searchable',
  '.sistersitebox', '.sisterproject', '.side-box', '.autres-projets', '.bandeau-portail', '.portal', '.portalbox',
  '.portal-bar', '.authority-control', '.mw-authority-control', '.normdaten-typ-s', '.catlinks', '.printfooter',
  '.mw-empty-elt', '.mw-jump-link', '.shortdescription', '#coordinates', '.geo-nondefault', '.geo-multi-punct',
  '.ext-phonos', '.listen', '.Inline-Template', '.mw-kartographer-container', '.mw-indicators',
].join(',');

// "See also" is a plain list of links in every language, so only its name tells it apart.
const SEE_ALSO = new Set([
  'see also', 'siehe auch', 'voir aussi', 'articles connexes', 'véase también', 'ver também', 'vedi anche',
  'voci correlate', 'zie ook', 'zobacz też', 'se även', 'se også', 'katso myös', 'viz též', 'související články',
  'lásd még', 'vezi și', 'ayrıca bakınız', 'xem thêm', 'lihat pula', 'см. также', 'див. також', 'вижте също',
  'δείτε επίσης', 'ראו גם', 'انظر أيضًا', 'انظر أيضا', 'جستارهای وابسته', 'इन्हें भी देखें', '関連項目',
  '参见', '參見', '参看', '另见', '另見', '相關條目', '相关条目', '같이 보기', 'ดูเพิ่ม',
]);

const REFERENCES = 'ol.references, .references, .reflist, .listaref, .mw-references-wrap';
const HEADINGS = 'h2, h3, h4, h5, h6, .mw-heading';
const SOURCES = 'a.external, cite, .citation, .mw-magiclink, a[href*="BookSources"], a[href*="ISBN"]';

/** The article part of a page made with MediaWiki, the software behind Wikipedia. */
export function findWikiArticle(document) {
  return document.querySelector('#mw-content-text .mw-parser-output') ?? document.querySelector('#bodyContent .mw-parser-output');
}

/** A wiki article with its fact box, tables and sections, but without its references. */
export function readWikiArticle(article, document) {
  for (const formula of article.querySelectorAll('.mwe-math-element')) {
    formula.replaceWith(document.createTextNode(` ${formulaText(formula)} `));
  }
  const withReferences = new Set(sectionsOf(article).filter(hasReferences).map(([heading]) => heading));
  for (const node of article.querySelectorAll(NOT_THE_ARTICLE)) node.remove();
  for (const section of closingSections(article, withReferences)) for (const node of section) node.remove();
  const title = document.querySelector('#firstHeading, h1')?.textContent.replace(/\s+/g, ' ').trim();
  return { title: title || null, text: toText(article) };
}

/** The lists of sources and links after the last section with real text in it. */
function closingSections(article, withReferences) {
  const sections = sectionsOf(article);
  const sizes = measure(article);
  const closing = [];
  while (sections.length && (isAppendix(sections.at(-1)) || !hasContent(sections.at(-1)))) closing.unshift(sections.pop());
  // Whatever stands after the list of references is about sources too, such as a plain list of books.
  const first = closing.findIndex(([heading]) => withReferences.has(heading));
  return closing.filter((section, index) => isAppendix(section) || (first >= 0 && index > first));

  function hasContent([, ...parts]) {
    return parts.some((part) => part.matches('table') || part.querySelector('table')
      || [part, ...part.querySelectorAll('p')].some((one) => one.localName === 'p' && sizes.get(one).letters > 150));
  }
}

/** The article cut at its main headings. Each section starts with its heading. */
function sectionsOf(article) {
  const sections = [];
  for (const node of partsOf(article)) {
    if (node.localName === 'h2' || node.matches('.mw-heading2')) sections.push([node]);
    else sections.at(-1)?.push(node);
  }
  return sections;
}

function hasReferences(section) {
  return section.some((node) => node.matches(REFERENCES) || node.querySelector(REFERENCES));
}

/** The headings and blocks of an article, even where a skin wraps every section in a box. */
function partsOf(root) {
  return [...root.children].flatMap((node) => (node.localName === 'section' ? partsOf(node) : [node]));
}

function isAppendix([heading, ...parts]) {
  if (SEE_ALSO.has(heading.textContent.trim().toLowerCase())) return true;
  // Nothing left but headings: the section held only references.
  if (!parts.some((part) => !part.matches(HEADINGS) && part.textContent.trim())) return true;
  const items = parts.flatMap((part) => [...part.querySelectorAll('li')]);
  return items.length > 0 && items.filter((item) => item.querySelector(SOURCES)).length > items.length / 2;
}
