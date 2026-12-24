import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findGoogleFile, nameOfFile } from '../../server/reader/google-files.js';
import { isGoogleNews, unwrapGoogle } from '../../server/reader/google-links.js';
import { plainAddress } from '../../server/reader/plain-address.js';

const unwrap = (link) => unwrapGoogle(new URL(link)).href;

test('every Google wrapper gives the address inside it', () => {
  const bees = 'https://example.com/bees?a=1&b=2';
  const inside = encodeURIComponent(bees);
  for (const link of [
    `https://www.google.com/url?q=${inside}&sa=U&ved=abc`,
    `https://www.google.co.uk/url?sa=t&url=${inside}&usg=abc`,
    `https://google.com.au/url?q=${inside}`,
    'https://www.google.com/amp/s/example.com/bees?a=1&b=2',
    'https://example-com.cdn.ampproject.org/c/s/example.com/bees?a=1&b=2',
    `https://www.google.com/imgres?imgurl=https://example.com/bee.jpg&imgrefurl=${inside}`,
    `https://translate.google.com/translate?sl=de&tl=en&u=${inside}`,
    'https://example-com.translate.goog/bees?a=1&b=2&_x_tr_sl=de&_x_tr_tl=en',
    `https://scholar.google.com/scholar_url?url=${inside}&hl=en`,
    `https://consent.google.com/ml?continue=${inside}&gl=DE`,
    // A consent page around a search link around the page.
    `https://consent.google.de/m?continue=${encodeURIComponent(`https://www.google.de/url?q=${inside}`)}`,
  ]) assert.equal(unwrap(link), bees, link);
});

test('dashes in a translated address are told apart from dots', () => {
  assert.equal(unwrap('https://my--shop-co-uk.translate.goog/a?_x_tr_sl=auto'), 'https://my-shop.co.uk/a');
  assert.equal(unwrap('https://en-m-wikipedia-org.translate.goog/wiki/Bee'), 'https://en.m.wikipedia.org/wiki/Bee');
  assert.equal(unwrap('https://example-com.translate.goog/a?_x_tr_sch=http'), 'http://example.com/a');
});

test('thousands of labels on an address do not hold up the server', () => {
  const labels = (start) => Array.from({ length: 20_000 }, (_, number) => `${start}${number}=x`).join('&');
  const begin = performance.now();
  assert.equal(plainAddress(`https://example.com/bees?a=1&${labels('utm_')}&b=2#top`), 'https://example.com/bees?a=1&b=2');
  assert.equal(unwrap(`https://example-com.translate.goog/bees?a=1&${labels('_x_tr_')}&b=2`), 'https://example.com/bees?a=1&b=2');
  assert.ok(performance.now() - begin < 1000, `took ${performance.now() - begin} ms`);
});

test('search results are refused, and so is the front page of Google News', () => {
  for (const link of [
    'https://www.google.com/search?q=bees', 'https://google.de/search?q=bienen&tbm=nws', 'https://www.google.com/',
    'https://scholar.google.com/scholar?q=bees', 'https://news.google.com/home?hl=en', 'https://news.google.com/search?q=bees',
  ]) assert.throws(() => unwrap(link), { code: 'google_search' }, link);
  assert.throws(() => unwrap('https://www.google.com/sorry/index?continue=x'), { code: 'blocked' });
  // A text typed into Google Translate isn't a page to read.
  assert.throws(() => unwrap('https://translate.google.com/?sl=de&tl=en&text=Bienen'), { code: 'no_text' });
});

test('other pages stay as they are, also when they only look like Google', () => {
  for (const link of [
    'https://example.com/url?q=https://example.org/', 'https://notgoogle.com/search?q=bees',
    'https://google.com.example.org/search?q=bees', 'https://blog.google/products/search/',
    'https://support.google.com/websearch/answer/134479', 'https://share.google/abc', 'https://g.co/abc',
  ]) assert.equal(unwrap(link), link);
});

test('one story at Google News is known by its code', () => {
  for (const path of ['articles/CBMiabc', 'rss/articles/CBMiabc?oc=5', 'read/CBMiabc?hl=en-US&gl=US']) {
    assert.ok(isGoogleNews(new URL(`https://news.google.com/${path}`)), path);
  }
  assert.ok(!isGoogleNews(new URL('https://news.google.com/topics/CAAqabc')));
});

test('Docs, Slides and Drive files are read from their plain copy', () => {
  const id = '1f2kYWDXwhzYnq8ebVtuk9CqQqz7ScqxhSIx';
  const find = (link) => findGoogleFile(new URL(link));

  const doc = { page: `https://docs.google.com/document/d/${id}/edit`, copy: `https://docs.google.com/document/d/${id}/export?format=txt` };
  assert.deepEqual(find(`https://docs.google.com/document/d/${id}/edit?usp=sharing#heading=h.1`), doc);
  assert.deepEqual(find(`https://docs.google.com/a/example.com/document/u/0/d/${id}/preview`), doc);
  assert.match(find(`https://docs.google.com/presentation/d/${id}/edit#slide=id.p`).copy, /\/export\/txt\?/);

  const file = find(`https://drive.google.com/file/d/${id}/view?usp=drivesdk`);
  assert.equal(file.page, `https://drive.google.com/file/d/${id}/view`);
  assert.match(file.copy, new RegExp(`download\\?id=${id}`));
  assert.deepEqual(find(`https://drive.google.com/uc?export=download&id=${id}`), file);

  // Without the second code, an older file would look private.
  const older = find(`https://docs.google.com/presentation/d/${id}/edit?usp=sharing&resourcekey=0-abc`);
  assert.match(older.copy, /&resourcekey=0-abc$/);
  assert.match(older.page, /\?resourcekey=0-abc$/);
});

test('Sheets, drawings and folders are the wrong type, and published pages are ordinary ones', () => {
  for (const link of [
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/edit',
    'https://docs.google.com/drawings/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs/edit',
    'https://drive.google.com/drive/folders/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs',
  ]) assert.throws(() => findGoogleFile(new URL(link)), { code: 'wrong_type' }, link);
  assert.equal(findGoogleFile(new URL('https://docs.google.com/document/d/e/2PACX-1vTabcdefghijklmnop/pub')), null);
  assert.equal(findGoogleFile(new URL('https://example.com/document/d/1f2kYWDXwhzYnq8ebVtuk9CqQqz7ScqxhSIx/edit')), null);
});

test('the name of a downloaded file becomes the title', () => {
  const name = (note) => nameOfFile(new Headers(note ? { 'content-disposition': note } : {}));
  assert.equal(name(`attachment; filename="Bees.txt"; filename*=UTF-8''Bees%20%26%20wasps.txt`), 'Bees & wasps');
  assert.equal(name('attachment; filename="Annual report.pdf"'), 'Annual report');
  assert.equal(name('inline; filename=notes.pdf'), 'notes');
  assert.equal(name(''), null);
});
