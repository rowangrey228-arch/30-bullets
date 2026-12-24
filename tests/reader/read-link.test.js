import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { readSource } from '../../server/reader/index.js';
import { fakeWeb } from './fake-web.js';

const words = 'Bees find their way home by the sun and by landmarks. '.repeat(12).trim();
const story = (head = '') => `<html><head><title>Bees</title>${head}</head><body><article><h1>Bees</h1><p>${words}</p></article></body></html>`;
const to = (location, status = 302) => ({ status, headers: { location } });
const read = async (link, pages) => {
  const web = fakeWeb(pages);
  const source = await readSource(link, { dispatcher: web.dispatcher });
  return { ...source, opened: web.opened };
};

test('pasted text is used as it is and opens nothing', async () => {
  const { opened, ...source } = await read(` ${words}\r\n`, {});
  assert.deepEqual(source, { kind: 'text', title: null, author: null, published: null, text: words, url: null, skippedPages: 0 });
  assert.deepEqual(opened, []);
});

test('the source is the last real address, without tracking', async () => {
  const { url, kind, skippedPages } = await read('https://short.example/x1', {
    'https://short.example/x1': to('https://example.com/bees?utm_source=mail&id=7&fbclid=abc#comments', 301),
    'https://example.com/bees?utm_source=mail&id=7&fbclid=abc': story(),
  });
  assert.equal(url, 'https://example.com/bees?id=7');
  assert.equal(kind, 'article');
  assert.equal(skippedPages, 0);

  // Addresses that need nothing removed stay exactly as they were.
  const odd = 'https://example.com/bees?q=a+b%20c&empty=';
  assert.equal((await read(`${odd}#top`, { [odd]: story() })).url, odd);
});

test('an address that only works for a few minutes is not shown as the source', async () => {
  const signed = 'https://files.example.net/1.html?X-Amz-Signature=abc&X-Amz-Expires=300';
  const { url } = await read('https://example.com/download/1', { 'https://example.com/download/1': to(signed), [signed]: story() });
  assert.equal(url, 'https://example.com/download/1');
});

test('a name typed without https:// may turn out to need http://', async () => {
  const web = fakeWeb({ 'http://old.example/bees': story() });
  const { dispatch } = web.dispatcher;
  mock.method(web.dispatcher, 'dispatch', function refuseSafeConnections(options, handler) {
    if (String(options.origin).startsWith('https:')) throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });
    return dispatch.call(this, options, handler);
  });
  assert.equal((await readSource('old.example/bees', { dispatcher: web.dispatcher })).url, 'http://old.example/bees');
  // Someone who typed https:// asked for a safe connection, so they get that or nothing.
  await assert.rejects(readSource('https://old.example/bees', { dispatcher: web.dispatcher }), { code: 'broken_link' });
});

test('an instant forward inside a page is followed, a slow one is not', async () => {
  const forward = (seconds) => ({
    'https://example.com/old': story(`<meta http-equiv="Refresh" content="${seconds}; URL='/new'">`),
    'https://example.com/new': story().replaceAll('Bees', 'New bees'),
  });
  assert.equal((await read('https://example.com/old', forward(0))).title, 'New bees');
  assert.equal((await read('https://example.com/old', forward(300))).title, 'Bees');
  // Two pages that point at each other don't go on for ever.
  const { opened } = await read('https://example.com/a', {
    'https://example.com/a': story('<meta http-equiv="refresh" content="0;url=/b">'),
    'https://example.com/b': story('<meta http-equiv="refresh" content="0;url=/a">'),
  });
  assert.equal(opened.length, 2);
});

test('a short phone version leads to the full page', async () => {
  const { url, title } = await read('https://www.google.com/amp/s/example.com/amp/bees', {
    'https://example.com/amp/bees': `<html ⚡><head><link rel="canonical" href="https://example.com/bees"></head><body><p>${words}</p></body></html>`,
    'https://example.com/bees': story(),
  });
  assert.equal(url, 'https://example.com/bees');
  assert.equal(title, 'Bees');
});

test('a public Google Doc is read, and a private one needs a login', async () => {
  const id = '1f2kYWDXwhzYnq8ebVtuk9CqQqz7ScqxhSIx';
  const copy = `https://docs.google.com/document/d/${id}/export?format=txt`;
  const { kind, title, text, url } = await read(`https://docs.google.com/document/d/${id}/edit?usp=sharing&ouid=1234567890`, {
    [copy]: to('https://doc-0s.googleusercontent.com/export/abc'),
    'https://doc-0s.googleusercontent.com/export/abc': {
      type: 'text/plain; charset=utf-8',
      headers: { 'content-disposition': `attachment; filename="Beenotes.txt"; filename*=UTF-8''Bee%20notes.txt` },
      body: `\uFEFFNotes\r\n\r\n* ${words}`,
    },
  });
  assert.equal(kind, 'document');
  assert.equal(title, 'Bee notes');
  assert.equal(text, `Notes\n\n- ${words}`);
  // The number after "ouid" belongs to the person who shared the link.
  assert.equal(url, `https://docs.google.com/document/d/${id}/edit`);

  for (const answer of [{ status: 401 }, to('https://accounts.google.com/v3/signin/identifier?continue=x')]) {
    await assert.rejects(read(`https://docs.google.com/document/d/${id}/edit`, {
      [copy]: answer, 'https://accounts.google.com/v3/signin/identifier?continue=x': story(),
    }), { code: 'needs_login' });
  }
  await assert.rejects(read(`https://docs.google.com/document/d/${id}/edit`, { [copy]: { status: 410 } }), { code: 'broken_link' });
});

test('a story at Google News is read at its real address', async () => {
  // Old codes contain the address. New ones have to be asked for.
  const old = Buffer.from('\b\x13"\x1chttps://news.example/old-bees\xd2\x01\0', 'latin1').toString('base64url');
  assert.equal((await read(`https://news.google.com/rss/articles/${old}?oc=5`, { 'https://news.example/old-bees': story() })).url, 'https://news.example/old-bees');

  const answers = ['[["wrb.fr","Fbv4je",null]]', `)]}'\n\n${JSON.stringify([['wrb.fr', 'Fbv4je', JSON.stringify(['garturlres', 'https://news.example/new-bees', 1])]])}`];
  const web = fakeWeb({
    'https://news.google.com/rss/articles/CBMiNEW': '<c-wiz><div data-n-a-ts="1700000000" data-n-a-sg="AbCd_12"></div></c-wiz>',
    // Google sometimes has no answer the first time.
    'https://news.google.com/_/DotsSplashUi/data/batchexecute': () => ({ type: 'application/json', body: answers.shift() }),
    'https://news.example/new-bees': story(),
  });
  const { url, title } = await readSource('https://news.google.com/articles/CBMiNEW?hl=en', { dispatcher: web.dispatcher });
  assert.equal(url, 'https://news.example/new-bees');
  assert.equal(title, 'Bees');
  const question = decodeURIComponent(web.requests.find(({ method }) => method === 'POST').body);
  assert.match(question, /garturlreq.*CBMiNEW.*1700000000.*AbCd_12/);
});

test('a story whose real address Google does not give is blocked, not guessed', async () => {
  await assert.rejects(read('https://news.google.com/articles/CBMiNEW', {
    'https://news.google.com/rss/articles/CBMiNEW': '<p>Google News</p>',
  }), { code: 'blocked' });
});
