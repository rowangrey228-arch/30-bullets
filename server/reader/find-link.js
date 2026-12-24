import { SiteError } from '../errors.js';
import { cleanText } from './clean-text.js';

// A note around a link, such as the title a phone adds when sharing a page.
const LONGEST_NOTE_WORDS = 40;
const LONGEST_NOTE_LETTERS = 600;
const SHORTEST_TEXT = 25;
// No real address is this long. Looking for one in a huge text could hold up the whole server.
const LONGEST_LINK = 20_000;

// Inside a sentence, an address needs https:// or www. in front, or something
// after a slash. Otherwise "Amazon.com opened in 1994" would count as a link.
const START = '[Hh][Tt][Tt][Pp][Ss]?://|(?<![\\w@./-])(?:[Ww]{3}\\.|(?:[a-z\\d-]+\\.)+[a-z]{2,}(?=/[^\\s/]))';
const REST = '[^\\s<>"“”«»，。、；！？（）【】「」『』《》]+';
const LINKS = new RegExp(`(?:${START})${REST}`, 'g');

// On its own, a name with a dot in it is enough, and so is a numeric address.
const LONE_LINK = /^(?:(?:[\p{L}\p{N}_-]+\.)+(?:\p{L}{2,}|xn--[a-z\d-]+)|\d{1,3}(?:\.\d{1,3}){3}|localhost|\[[\da-f:.]+\])\.?(?::\d+)?(?:[/?#]\S*)?$/iu;

const HAS_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;

// Slips that happen while copying: https//site.com, https:/site.com, //site.com and https://https://site.com
const SLIP = /(?<![^\s<("'“‘])(?:https?:\/\/)?(https?)(?::\/{0,2}|\/\/)(?=[\p{L}\p{N}-]+\.[^\s.])|^\/\/(?=[^\s/.]+\.\S+$)/giu;

// Copied on its own, a title such as "Mamma Mia!", "君の名は。" or "Washington D. C." really ends that way.
// In an address full of codes such as %E3 the last sign would be a code too, so there it isn't part of the title.
const WIKI_TITLE = /^\/wiki\/(?:[^\s?#]+[!！]|[^\s?#%]+[。？…）」』》]|[^\s?#]*\p{Lu}\._?\p{Lu}\.)$/u;

/**
 * Decides what the visitor pasted. Returns the link as a URL, or null when it is
 * a text to summarize.
 */
export function findLink(input) {
  const pasted = cleanText(input);
  if (!pasted) throw new SiteError('empty');
  if (pasted.length > LONGEST_LINK) return null;
  const text = pasted.replace(SLIP, (_, scheme = 'https') => `${scheme}://`);

  const lone = WIKI_TITLE.test(text.slice(text.indexOf('/wiki/'))) ? text : trimEnds(text);
  const isLone = LONE_LINK.test(lone) || (HAS_SCHEME.test(lone) && !/\s/.test(lone));
  // A PDF open in a browser add-on has the real address inside the add-on's own.
  if (isLone && !lone.startsWith('chrome-extension:')) return toUrl(lone);

  const links = new Set([...text.matchAll(LINKS)].map(([link]) => toUrl(trimEnds(link)).href));
  const note = text.replace(LINKS, ' ').trim();
  if (links.size === 1 && isShortNote(note)) return new URL([...links][0]);
  if (links.size > 1 && note.length < SHORTEST_TEXT) throw new SiteError('too_short');
  return null;
}

function toUrl(link) {
  const url = URL.parse(HAS_SCHEME.test(link) ? link : `https://${link}`);
  if (!url) throw new SiteError('broken_link');
  return url;
}

/** Takes off quotes and punctuation that belong to the sentence, not to the link. */
function trimEnds(found) {
  const link = found.replace(/^[<("'“‘]+/, '');
  let spareBrackets = link.split(')').length - link.split('(').length;
  let end = link.length;
  while (/[.,;:!?'"”’>\])}*…，。、；：！？）】」』》]/.test(link.charAt(end - 1))) {
    if (link[end - 1] === ')') {
      // Wikipedia addresses can really end in a bracket: /wiki/Bee_(disambiguation)
      if (spareBrackets <= 0) break;
      spareBrackets -= 1;
    }
    end -= 1;
  }
  return link.slice(0, end);
}

function isShortNote(note) {
  if (note.length > LONGEST_NOTE_LETTERS) return false;
  // Chinese and Japanese have no spaces to count words by, so let the language rules do it.
  const words = [...new Intl.Segmenter('en', { granularity: 'word' }).segment(note)];
  return words.filter(({ isWordLike }) => isWordLike).length < LONGEST_NOTE_WORDS;
}
