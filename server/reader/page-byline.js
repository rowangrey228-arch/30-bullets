import { contentOf } from './page-notes.js';
import { siteNameCheck } from './page-title.js';

const MOST_AUTHORS = 3;
const ONE_DAY = 24 * 60 * 60 * 1000;
// Names and dates further down belong to comments or to other stories.
const LETTERS_ABOVE = 1000;

const AUTHOR_TAGS = ['author', 'article:author', 'parsely-author', 'citation_author'];
const DATE_TAGS = [
  'article:published_time', 'parsely-pub-date', 'citation_publication_date', 'citation_online_date', 'citation_date',
];
const BYLINES = [
  '[rel~="author"]', '[itemprop~="author"]', '.author.vcard', '.p-author', '.author-name', '.byline-name',
  '.byline__name', '.article-author-name',
].join(',');

const NOT_A_PERSON = /^(?:admin(?:istrator)?|editors?|editorial(?: team| staff| board)?|staff(?: writers?| reporters?)?|guest(?: author| writer)?|author|unknown|anonymous|webmaster|newsroom|redaktion|redacci[oó]n|r[ée]daction|redazione|null|undefined|none)$/i;
const PUBLISHED = /publi|pubdate|posted|entry-date/i;
const CHANGED = /updat|modif|review|edit|aktualis|actuali|mis à jour|aggiorn|更新/i;

/**
 * Who wrote an article and on which day it came out. Only what the page itself
 * says clearly counts, so both are often null: a wrong name or date is worse than none.
 */
export function findByline(document, url, works) {
  const { names, time } = aboveTheText(document);
  return { author: findAuthor(document, url, works, names), published: findDay(document, works, time) };
}

function findAuthor(document, url, works, bylines) {
  const isSite = siteNameCheck(contentOf(document, 'og:site_name'), url);
  // Some pages name the writer in one note for search engines and their web editor in another.
  const stated = works.map(({ author }) => peopleIn(author)).filter((names) => names.length);
  const agreed = new Set(stated.map(String)).size === 1 ? stated[0] : [];
  const tags = AUTHOR_TAGS.map((name) => [...document.querySelectorAll(`meta[name="${name}"], meta[property="${name}"]`)]
    .map((tag) => tag.getAttribute('content') ?? '')
    // Science journals write "Vale, Nora".
    .map((author) => (name === 'citation_author' ? author.replace(/^([^,]+),\s*([^,]+)$/, '$2 $1') : author)));

  for (const list of [agreed, ...tags, bylines]) {
    const names = [...new Set(list.flatMap((text) => text.split(/[,;]/)).map(plainName).filter(isName))];
    if (names.length && !isSite(names[0])) {
      return names.slice(0, MOST_AUTHORS).join(', ') + (names.length > MOST_AUTHORS ? ' and others' : '');
    }
  }
  return null;
}

/** The people in a note for search engines. An organization there is usually the site itself. */
function peopleIn(author) {
  return [author ?? []].flat()
    .map((one) => (/Organization/.test(one?.['@type']) ? null : one?.name ?? one))
    .filter((name) => typeof name === 'string');
}

const plainName = (text) => text.replace(/\s+/g, ' ').trim().replace(/^(?:by|and):? /i, '');

/** Refuses web addresses, user names, leftovers of code and words such as "admin". */
function isName(name) {
  return name.length > 1 && name.length <= 60 && name.split(' ').length <= 6 && /\p{L}/u.test(name)
    && !/[\d@/\\_<>{}|=:]|&\w+;|\.[a-z]{2,}|^[a-z]\S*$/.test(name) && !NOT_A_PERSON.test(name);
}

function findDay(document, works, time) {
  const work = works.find(({ datePublished }) => dayOf(datePublished));
  const stated = [work?.datePublished, ...DATE_TAGS.map((name) => contentOf(document, name))].map(dayOf).find(Boolean);
  const changed = dayOf(work?.dateModified) ?? dayOf(contentOf(document, 'article:modified_time'));
  // Some sites write the attribute with a capital T, and the page reader keeps it that way.
  const shown = dayOf(time?.getAttribute('datetime') ?? time?.getAttribute('dateTime'));
  const daysFrom = (day) => Math.abs(new Date(stated) - new Date(day)) / ONE_DAY;

  if (!stated) return shown && PUBLISHED.test(marksOf(time)) ? shown : null;
  // The data is often in London time, while the page shows the day where it was written.
  if (shown) return daysFrom(shown) <= 1 ? shown : null;
  // Rewritten long after it came out: its "last week" could mean either time.
  return changed && daysFrom(changed) > 30 ? null : stated;
}

/** The day in a date such as 2026-03-14T08:00:00+01:00, the way the page writes it. */
function dayOf(date) {
  const [, year, month, day] = /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})(?!\d)/.exec(date ?? '') ?? [];
  const start = new Date(`${year}-${month}-${day}T00:00:00Z`);
  // Not February 31, not the future, and not the 1970 that computers show for "no date".
  const isPossible = start.getUTCDate() === Number(day) && year >= 1800 && start.valueOf() !== 0 && start < Date.now() + ONE_DAY;
  // An evening in America that is midnight in London often stands for the next day, without a time.
  const isUnclear = /-\d\d:?\d\d$/.test(date) && new Date(date) % ONE_DAY === 0;
  return isPossible && !isUnclear ? `${year}-${month}-${day}` : null;
}

/** The names and the first date that a page marks between the title and the text. */
function aboveTheText(document) {
  const whole = 'article, main, [role="main"]';
  const article = document.querySelector('h1')?.closest(whole) ?? document.querySelector(whole) ?? document.body;
  const names = [];
  let time = null;
  let letters = 0;
  for (const node of article.querySelectorAll(`p, time, ${BYLINES}`)) {
    if (node.matches(BYLINES)) names.push((node.querySelector('[itemprop~="name"]') ?? node).textContent);
    else if (node.localName !== 'time') letters += node.textContent.trim().length;
    // A date inside a sentence belongs to the story.
    else if (!CHANGED.test(marksOf(node)) && !(node.closest('p')?.textContent.length > 100)) time ??= node;
    if (letters > LETTERS_ABOVE) break;
  }
  return { names, time };
}

/** What a page says about a date: in the tag itself and in a few words beside it. */
function marksOf(time) {
  const beside = time.parentNode.textContent;
  return [
    ...['class', 'itemprop', 'data-testid'].map((name) => time.getAttribute(name)),
    time.hasAttribute('pubdate') && 'published',
    beside.length < 80 && beside,
  ].join(' ');
}
