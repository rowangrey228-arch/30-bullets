import assert from 'node:assert/strict';
import { test } from 'node:test';
import settings from '../../settings.js';
import { readSource } from '../../server/reader/index.js';
import { fakeWeb } from './fake-web.js';

const part = (number, next = '', count = 10) => `<title>Bees</title><meta property="og:type" content="article">
  <article><h1>Bees</h1><p>Part ${number} begins. ${`Fact ${number} about bees and how they find their way home. `.repeat(count)}</p></article>
  <div class="pagination">${next && `<a href="${next}">Next</a>`} <a href="/wasps">Next story: wasps</a></div>`;
const read = (pages, link = Object.keys(pages)[0]) => {
  const web = fakeWeb(pages);
  return { web, reading: readSource(link, { dispatcher: web.dispatcher }) };
};
const partsIn = (text) => [...text.matchAll(/Part (\d+) begins/g)].map(([, number]) => Number(number));

test('an article split over numbered pages is read whole, in every usual form', async () => {
  for (const [first, second, third] of [
    ['https://example.com/bees', '/bees/2', '/bees/3'],
    ['https://example.com/bees/', '/bees/page/2/', '/bees/page/3/'],
    ['https://example.com/bees?id=7', '/bees?id=7&page=2', '/bees?id=7&page=3'],
    ['https://example.com/bees.html', '/bees-2.html', '/bees-3.html'],
    ['https://example.com/bees.html', 'bees,2.html', 'bees,3.html'],
  ]) {
    const at = (link) => new URL(link, first).href;
    const { web, reading } = read({ [first]: part(1, second), [at(second)]: part(2, third), [at(third)]: part(3) });
    const { text, url, title } = await reading;
    assert.deepEqual(partsIn(text), [1, 2, 3], second);
    assert.equal(url, first);
    assert.equal(title, 'Bees');
    assert.equal(web.opened.length, 3, 'the next story is left alone');
  }
});

test('a site that repeats the first page does not fill the text with copies', async () => {
  const { reading } = read({ 'https://example.com/bees': part(1, '/bees?page=2'), 'https://example.com/bees?page=2': part(1, '/bees?page=3') });
  assert.deepEqual(partsIn((await reading).text), [1]);
});

test('an article is never cut short when one of its pages is missing', async () => {
  const { reading } = read({ 'https://example.com/bees': part(1, '/bees/2') });
  await assert.rejects(reading, { code: 'broken_link' });
});

test('an article that never ends is given up', async (t) => {
  // Here only the number of parts counts, so a slow computer gets all the time it needs.
  t.mock.method(AbortSignal, 'timeout', () => new AbortController().signal);
  const pages = Object.fromEntries(Array.from({ length: 99 }, (_, index) => [
    `https://example.com/bees${index ? `/${index + 1}` : ''}`, part(index + 1, `/bees/${index + 2}`),
  ]));
  const { web, reading } = read(pages);
  await assert.rejects(reading, { code: 'too_big' });
  assert.equal(web.opened.length, 60);
});

test('an article that gets too long stops the reading', async () => {
  const count = Math.ceil(settings.summarizer.longestText / 50 / 3);
  const pages = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [
    `https://example.com/bees${index ? `/${index + 1}` : ''}`, part(index + 1, `/bees/${index + 2}`, count),
  ]));
  const { web, reading } = read(pages);
  await assert.rejects(reading, { code: 'too_long' });
  assert.ok(web.opened.length < 6, 'and the other pages are not even opened');
});
