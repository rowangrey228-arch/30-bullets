import { walk } from './walk.js';

// Never part of an article, whatever the page calls them.
const NEVER_CONTENT = [
  'script', 'style', 'noscript', 'template', 'iframe', 'svg', 'nav', 'dialog', '[role="navigation"]',
  '[role="banner"]', '[role="search"]', '[role="dialog"]', '[role="alertdialog"]', '[role="contentinfo"]',
  '[aria-modal="true"]',
].join(',');

// Where sites write what a box is for. Some keep a readable name only for their own tests.
const NAMES = ['id', 'class', 'data-component', 'data-block', 'data-testid'];

// Boxes that sites put in or around an article, by the words in their names.
// `most` is the largest such a box can be: something bigger only shares the
// name, like the article itself inside a "page-with-comments".
const BOXES = [
  { name: /cookies?|consent|gdpr|onetrust|didomi/, most: 5000 },
  { name: /newsletters?|signup|sign-up|subscribe|subscription|mailing-list/, most: 1500 },
  { name: /ads?|adverts?|advertisement|sponsored|promos?|promotion|coupons?|donate|donation/, most: 800 },
  { name: /entry-footer|post-footer|article-footer/, most: 2000 },
  { name: /share|sharing|social|follow-us|sharedaddy|addtoany/, most: 500 },
  { name: /(?:audio|video|media)-player|audio-module|video-?js|vjs|jwplayer/, most: 400 },
];
const LINK_BOXES = /related|recommended|recommendations?|recirc|trending|popular|most-read|read-next|read-more|more-on|more-from|also-like|links-block|breadcrumbs?|pagination|pager|menu|nav|navbar|navigation|sidebar|toc|table-of-contents|tags|tag-?(?:list|links|cloud)|topic-(?:list|cards)|outbrain|taboola/;
// These always hold teasers for other pages, even when there are more words around the links.
const TEASERS = /recirc|more-from|most-read|read-next|also-like|outbrain|taboola/;
const HEADINGS = 'h1, h2, h3, h4, h5, h6';
const COMMENTS = /comments|comment-list|commentlist|comments-area|disqus_thread|respond|livefyre|fb-comments/;
const FOR_SCREEN_READERS = /sr-only|visually-hidden|visuallyhidden|screen-reader-text|skip-link/;
const FOLDED = /accordion|collapse|collapsible|collapsed|expand|expandable|faq|answer|tab|tabs|tabpanel|panel|toggle/;

/** Whole words only, so that "ad" is found in "top-ad" but not in "header". */
const named = (words) => new RegExp(`(?:^|[\\s_-])(?:${words.source})(?:$|[\\s_-])`);
const isLinkBox = named(LINK_BOXES);
const isTeasers = named(TEASERS);
const isComments = named(COMMENTS);
const isForScreenReaders = named(FOR_SCREEN_READERS);
const isFolded = named(FOLDED);
for (const box of BOXES) box.name = named(box.name);

/** Takes the menus, adverts, comments and small boxes out of a page. */
export function tidyPage(root) {
  for (const node of root.querySelectorAll(NEVER_CONTENT)) node.remove();
  for (const node of root.querySelectorAll('header, footer')) {
    if (!node.closest('article, main, [role="main"], blockquote')) node.remove();
  }

  const sizes = measure(root);
  let left = sizes.get(root).letters;
  let paragraphs = 0;
  const junk = [];
  walk(root, (node) => {
    if (node.nodeType !== 1) return false;
    const size = sizes.get(node);
    if (!isJunk(node, size, left, paragraphs > 0)) {
      if (node.localName === 'p') paragraphs += 1;
      return true;
    }
    left -= size.letters;
    junk.push(node, headingOver(node, sizes));
    return false;
  }, (node) => {
    if (node.localName === 'p') paragraphs -= 1;
  });
  for (const node of junk) node?.remove();
}

/** A heading such as "Share" or "Related terms" that has nothing under it once this box is gone. */
function headingOver(box, sizes) {
  const lettersOf = (node) => sizes.get(node)?.letters ?? 0;
  let spot = box;
  while (sizes.has(spot.parentNode) && lettersOf(spot.parentNode) === lettersOf(box)) spot = spot.parentNode;
  for (let next = spot.nextElementSibling; next; next = next.nextElementSibling) if (lettersOf(next)) return null;
  const before = spot.previousElementSibling;
  const heading = before?.matches(HEADINGS) ? before : before?.querySelector(HEADINGS);
  return heading && lettersOf(heading) === lettersOf(before) ? before : null;
}

function isJunk(node, { letters, linked, links }, left, isInSentence) {
  const name = NAMES.map((attribute) => node.getAttribute(attribute) ?? '').join(' ')
    .replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  // Readers' comments can be longer than the article, so only check that one remains.
  if (isComments.test(name)) return left - letters > 500;
  if (letters > left / 2) return false;
  if (isHidden(node)) return !isFolded.test(name) && !/^(?:tabpanel|region)$/.test(node.getAttribute('role'));

  // Labels such as "opens in a new window".
  if (letters < 200 && isForScreenReaders.test(name)) return true;
  // A link in the middle of a sentence is part of it, whatever it is called.
  if (isInSentence) return false;

  const mostlyLinks = linked > letters * 0.4;
  const isAside = node.localName === 'aside' || node.getAttribute('role') === 'complementary';
  if (mostlyLinks && (isAside || isLinkBox.test(name))) return true;
  if (links > 2 && linked > letters * 0.15 && isTeasers.test(name)) return true;
  // A list of nothing but headlines points to other pages, whatever it is called.
  if (['ul', 'ol'].includes(node.localName) && links > 2 && linked > letters * 0.85 && linked / links > 25) return true;
  return BOXES.some((box) => letters < box.most && box.name.test(name));
}

/** Text a visitor can't see is either a duplicate, a leftover or a trick. */
function isHidden(node) {
  return node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true'
    || /display:\s*none|visibility:\s*hidden/i.test(node.getAttribute('style') ?? '');
}

/** Counts, for every element, its letters, its links and the letters inside those links. */
export function measure(root) {
  const sizes = new Map();
  const open = [{ letters: 0, linked: 0, links: 0 }];
  let insideLinks = 0;
  walk(root, (node) => {
    if (node.nodeType === 3) {
      const letters = node.data.replace(/\s+/g, ' ').trim().length;
      open.at(-1).letters += letters;
      if (insideLinks) open.at(-1).linked += letters;
      return false;
    }
    if (node.nodeType !== 1) return false;
    if (node.localName === 'a') insideLinks += 1;
    open.push({ letters: 0, linked: 0, links: node.localName === 'a' ? 1 : 0 });
    return true;
  }, (node) => {
    if (node.localName === 'a') insideLinks -= 1;
    const size = open.pop();
    open.at(-1).letters += size.letters;
    open.at(-1).linked += size.linked;
    open.at(-1).links += size.links;
    sizes.set(node, size);
  });
  sizes.set(root, open[0]);
  return sizes;
}
