/**
 * When an article is gone, many sites send visitors to a general page instead, and now and then a
 * stranger takes over the old address. Then hardly a word of the article's name is left in the last
 * address and in the title there. `addresses` are all the addresses on the way, the last one included.
 */
export function isElsewhere(addresses, { title = '', isArticle = false } = {}) {
  const urls = addresses.map((address) => new URL(address));
  const last = urls.pop();
  // A single step can be a short link, and an address inside another belongs to a service that passes visitors on.
  const real = urls.filter((url) => stepsOf(url).length > 1 && !/https?:|\bwww\./i.test(stepsOf(url).join('/')));
  // Newsletters count clicks with links made of codes. The address after such a link says more.
  const asked = real.find((url) => stepsOf(url).some(hasWords)) ?? real[0];
  if (!asked) return false;
  const [from, to] = [stepsOf(asked), stepsOf(last)];
  const [dropped, end = ''] = [from.at(-1), to.at(-1)];
  // The same page on another host, or the way back from a sign-in page.
  if (urls.slice(0, urls.indexOf(asked) + 1).some((url) => stepsOf(url).join() === to.join())) return false;

  const now = plain(`${to.join(' ')} ${title}`);
  const isLeft = (word) => now.includes(plain(word));
  const isKept = (words) => words.length > 0 && words.filter(isLeft).length >= words.length / 2;
  // Where a PDF was, there is at best a page about it now.
  if (/\.pdf$/i.test(asked.pathname)) return !isLeft(dropped);
  // Several words in one step, such as "why-bees-dance", are a name. An article can get a new one, but mostly it keeps its number.
  const name = from.map(wordsIn).findLast((words) => words.length > 1) ?? [];
  const number = LONG_NUMBER.exec(from.join(' '))?.[0];
  if ((number && last.href.includes(number)) || isKept(name) || isKept(allWordsIn(dropped))) return false;

  if (/^(?:page|error)?[-_]?not[-_]?found$/i.test(end)) return true;
  // A front page, or that of one language.
  if (to.every((step) => /^[a-z]{2}(?:[-_][a-z]{2})?$/i.test(step))) return from.some(saysSomething) || /\.s?html?$/i.test(asked.pathname);
  // Asked for /planets/venus, sent to /planets.
  if (from.slice(0, -1).some((step) => plain(step) === plain(end)) && (number || hasWords(dropped))) return true;
  if (name.length) return !isArticle || isSection(end) || /^\p{L}+$/u.test(end);
  // With no name to go by, only a page with a list of news is surely another one.
  return isSection(end) && (from.some(saysSomething) || (LONG_NUMBER.test(asked) && hostOf(asked) === hostOf(last)));
}

const LONG_NUMBER = /\d{5,}/;
// The names of sections and of parts of a page say nothing about a single article.
const SECTIONS = /^(?:news|newsroom|latest|press|releases?|media|events?|blogs?|articles?|story|stories|posts?|archives?|pages?|content|view|display|details?|list|search|print|read|more|comments?|feed|embed|attachment|photos?|gallery|video|overview|version|mobile|about|contact|register|login)$/i;
// Neither do the names that newsletters and other services give the links they count.
const SERVICES = /^(?:track|tracking|click|redir|redirect|links?|share|newsletters?|email|campaign)$/i;

const plain = (text) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\d]+/gu, '');
const hostOf = ({ hostname }) => hostname.replace(/^(?:www|m)\./, '');

/** The parts of an address between its slashes, without the ending of a file and the usual names for a first page. */
function stepsOf({ pathname }) {
  let path = pathname;
  try { path = decodeURIComponent(pathname); } catch { /* Not every address is well-formed. */ }
  const steps = path.split('/').filter(Boolean);
  const end = steps.pop()?.replace(/\.\w{2,5}$/, '');
  return !end || /^(?:index|default|home|welcome)$/i.test(end) ? steps : [...steps, end];
}

/** The words in one of these steps, without short ones and codes such as "a1B2c3". */
const allWordsIn = (step) => step.split(/[^\p{L}\d]+/u).filter((word) => /^(?:\p{L}\p{Ll}{3,}|\p{Lo}{2,})$/u.test(word) && !SERVICES.test(word));
const wordsIn = (step) => allWordsIn(step).filter((word) => !SECTIONS.test(word));
const hasWords = (step) => allWordsIn(step).length > 0;
const saysSomething = (step) => wordsIn(step).length > 0;
const isSection = (step) => hasWords(step) && !saysSomething(step) && !/\d/.test(step);
