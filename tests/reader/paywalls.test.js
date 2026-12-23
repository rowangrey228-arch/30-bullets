import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPage } from '../../server/reader/read-page.js';

const url = 'https://example.com/bees';
const read = (html) => readPage({ html, status: 200, url, askedUrl: url });
const isPaid = (html, about) => assert.throws(() => read(html), { code: 'paywalled' }, about ?? html.slice(0, 200));

const words = (count) => 'Bees find their way home by the sun and by landmarks. '.repeat(count).trim();
const story = (count, after = '') => `<title>Bees</title><article><h1>Bees</h1><p>${words(count)}</p>${after}</article>`;
const note = (data) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle', headline: 'Bees', url, ...data })}</script>`;

test('a page that says it is not free is refused, even with its full text inside', () => {
  isPaid(note({ isAccessibleForFree: false }) + story(200));
  isPaid(note({ isAccessibleForFree: 'False' }) + story(200));
  isPaid(note({ isAccessibleForFree: 'http://schema.org/False' }) + story(200));
  isPaid(note({ isAccessibleForFree: true, hasPart: { '@type': 'WebPageElement', isAccessibleForFree: 'False', cssSelector: '.paid' } }) + story(200));
  isPaid(note({ isAccessibleForFree: false, articleBody: words(200) }) + story(3));
  isPaid(`<script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, { '@type': 'Article', isAccessibleForFree: false }] })}</script>${story(200)}`);
  isPaid(`<meta property="article:content_tier" content="locked">${story(200)}`);
  isPaid(`<div itemscope><meta itemprop="isAccessibleForFree" content="false">${story(200)}</div>`);
});

test('notes about other pages do not count', () => {
  const other = (headline) => ({ '@type': 'NewsArticle', headline, url: `https://example.com/${headline}`, isAccessibleForFree: false });
  const list = `<script type="application/ld+json">${JSON.stringify([other('wasps'), other('ants'), { '@type': 'NewsArticle', headline: 'Bees', url, isAccessibleForFree: true }])}</script>`;
  assert.ok(read(list + story(30)).text);
});

test('a free article of a paid newspaper is read', () => {
  const free = '<meta property="article:content_tier" content="free">';
  assert.ok(read(note({ isAccessibleForFree: false }) + free + story(60)).text);
  assert.ok(read(note({ isAccessibleForFree: true }) + story(60, '<div class="offer"><p>Subscribe today for $1 a week and support our work.</p></div>')).text);
});

test('the first lines in front of a paywall are recognized in many languages', () => {
  for (const notice of [
    'Subscribe to continue reading', 'Already a subscriber? Log in to keep reading.', 'This article is for subscribers only.',
    'Create a free account to read the full story.', "You've reached your limit of free articles.",
    'Keep reading with a 7-day free trial', 'To continue reading, please log in or register.', 'Keep reading for $1. Subscribe today.',
    'Registered users can read the full article', 'Become a member to read this story', 'To read the full text of this article, purchase access.',
    'This episode is only available to paid subscribers of The Daily Bee', 'This post is for paid subscribers', 'Become a supporter to unlock the rest of this piece.', 'Get full access to this article', 'This is a preview of subscription content',
    'Nur für Abonnenten', 'Jetzt anmelden und weiterlesen', 'Um diesen Artikel zu lesen, brauchen Sie ein Abo.',
    'Cet article est réservé aux abonnés', 'Il vous reste 72.5% de cet article à lire', 'Abonnez-vous pour lire la suite',
    'Contenido exclusivo para suscriptores', 'Suscríbete para seguir leyendo', 'Conteúdo exclusivo para assinantes',
    'Contenuto riservato agli abbonati', 'Alleen voor abonnees', 'Kun for abonnenter', 'Tylko dla prenumeratorów',
    'この記事は会員限定です', '残り 1,234文字', '订阅后可继续阅读', '구독자 전용 콘텐츠입니다',
  ]) isPaid(story(12, `<div class="wall"><p>${notice}</p></div>`), notice);
});

test('the notice may stand outside the article', () => {
  isPaid(`${story(12)}<div class="modal"><h2>Keep reading for $1</h2><p>Subscribe to continue reading this story.</p></div>`);
});

test('an open article that only advertises a subscription is read', () => {
  for (const advert of [
    'Subscribe to our newsletter', 'Subscribe for $1 a week', 'Support independent journalism. Become a member.',
    'Sign up for free', 'Members of the club met on Friday to talk about the new hives.',
    'Our supporters keep this site free. Help us unlock the secrets of the hive.',
  ]) assert.ok(read(story(12, `<div class="offer"><p>${advert}</p></div>`)).text, advert);
  // Even the exact words are fine at the end of a long text, as some sites leave them in.
  assert.ok(read(story(120, '<div class="offer"><p>Subscribe to continue reading</p></div>')).text);
});

test('sentences that ask for nothing are not taken for a notice', () => {
  for (const sentence of [
    'Read this article before you buy a hive.', 'If you want to buy a good lock, keep reading.', 'Keep reading to find out how to sign up for the race.',
    'They removed the subscription prompt. All three of these fixes let them continue reading.', 'Keep reading for a full account of that night.',
    'Read the full report of the clinical trial in The Lancet.', 'Read the full story of how one family member after another joined the team.',
    'You can read the full story in our May issue. A new law makes sellers pay a deposit.', 'A member of the crew stayed up to read the full report.',
    'Read the full text of the law and take into account what the towns asked for.', 'Members of parliament had one night to read the full report.',
  ]) assert.ok(read(story(12, `<p>${sentence}</p>`)).text, sentence);
});

test('when a page says how long the article is, that settles it', () => {
  const notice = '<p>Subscribe to continue reading.</p>';
  isPaid(note({ wordCount: 4000 }) + story(120, notice));
  assert.ok(read(note({ wordCount: 200 }) + story(20, notice)).text);
});
