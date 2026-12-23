import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSource } from '../../server/reader/index.js';
import { readPage } from '../../server/reader/read-page.js';
import { fakeWeb } from './fake-web.js';
import { lines, makePdf } from './make-pdf.js';

const TEXT = `<p>${'Bees find their way home by the sun and by landmarks. '.repeat(20)}</p>`;
const page = (head, top = '', below = '') => `<meta property="og:site_name" content="The Harbor Post">${head}
  <main><article><h1>Bees</h1>${top}${TEXT}${below}</article></main>`;
const read = (...parts) => {
  const url = 'https://www.harborpost.com/bees';
  const { author, published } = readPage({ html: page(...parts), status: 200, url, askedUrl: url });
  return [author, published];
};
/** Data for search engines, as most news sites carry it. */
const data = (more) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'NewsArticle', headline: 'Bees', ...more })}</script>`;
const person = (name) => ({ '@type': 'Person', name });

test('author and day come from the data for search engines, the tags or the byline', () => {
  const expected = ['Nora Vale', '2026-03-14'];
  assert.deepEqual(read(data({ author: person(' Nora  Vale '), datePublished: '2026-03-14T23:30:00-05:00' })), expected);
  assert.deepEqual(read(data({ author: 'By Nora Vale', datePublished: '2026-03-14' })), expected);
  assert.deepEqual(read('<meta name="author" content="Nora Vale"><meta property="article:published_time" content="2026-03-14T08:00:00Z">'), expected);
  assert.deepEqual(read('<meta name="citation_author" content="Vale, Nora"><meta name="citation_date" content="2026/03/14">'), expected);
  assert.deepEqual(read('', '<a rel="author" href="/nora">Nora Vale</a> <p>Published <time datetime="2026-03-14T08:00">14 March</time></p>'), expected);
  assert.deepEqual(read('', '<span class="author vcard">Nora Vale</span> <time itemprop="datePublished" dateTime="2026-03-14">14 March</time>'), expected);
});

test('at most three authors are named', () => {
  const names = ['Nora Vale', 'Ada Lind', 'Tom Reyes', 'Ilse Brandt'];
  assert.equal(read(data({ author: names.slice(0, 2).map(person) }))[0], 'Nora Vale, Ada Lind');
  assert.equal(read(data({ author: names.slice(0, 3).map(person) }))[0], 'Nora Vale, Ada Lind, Tom Reyes');
  assert.equal(read(data({ author: names.map(person) }))[0], 'Nora Vale, Ada Lind, Tom Reyes and others');
  assert.equal(read(names.map((name) => `<meta name="author" content="${name}">`).join(''))[0], 'Nora Vale, Ada Lind, Tom Reyes and others');
  assert.equal(read('<meta name="author" content="Nora Vale, Ada Lind">')[0], 'Nora Vale, Ada Lind');
});

test('addresses, user names and the site itself are not authors', () => {
  for (const name of [
    'https://www.facebook.com/harborpost', 'nora@harborpost.com', '@noravale', 'noravale77', 'nvale', 'admin', 'Staff Writer',
    'The Harbor Post', 'Harbor Post Staff', 'HarborPost.com Editors', 'Harbor Post, Boston, USA', '{{author.name}}', '',
  ]) {
    assert.equal(read(data({ author: person(name) }))[0], null, name);
    assert.equal(read(`<meta name="author" content="${name}"><meta property="article:author" content="${name}">`)[0], null, name);
  }
  assert.equal(read(data({ author: { '@type': 'Organization', name: 'Vale Media' } }))[0], null);
  // The next place that names somebody counts.
  assert.equal(read(`${data({ author: person('Harbor Post Staff') })}<meta name="author" content="Nora Vale">`)[0], 'Nora Vale');
});

test('names and dates that contradict each other are left out', () => {
  const twoNames = data({ author: person('Nora Vale') }) + data({ author: person('Web Team') });
  assert.equal(read(twoNames)[0], null);
  assert.equal(read(twoNames, '<p class="article-author-name">Nora Vale</p>')[0], 'Nora Vale');
  // Written in 2021, rewritten in 2023: "last September" could mean either year.
  assert.equal(read(data({ datePublished: '2021-04-12' }), '<time datetime="2023-02-24">24 February 2023</time>')[1], null);
  assert.equal(read(data({ datePublished: '2021-04-12', dateModified: '2023-02-24' }))[1], null);
  assert.equal(read(data({ datePublished: '2021-04-12', dateModified: '2021-04-14' }))[1], '2021-04-12');
  assert.equal(read(data({ datePublished: '2021-04-12', dateModified: '2023-02-24' }), '<time datetime="2021-04-12">12 April 2021</time>')[1], '2021-04-12');
});

test('a day is only given when it is a whole and possible one', () => {
  for (const date of ['1970-01-01T00:00:00Z', '0001-01-01', '2999-01-01', '2026-02-31', '2026/03', 'March 14', '20261', '']) {
    assert.equal(read(data({ datePublished: date }))[1], null, date);
  }
  // The 24th, written down as midnight in London and then turned into New York time.
  const evening = data({ datePublished: '1946-08-23T20:00:00.000-04:00' });
  assert.equal(read(evening)[1], null);
  assert.equal(read(evening, '<time class="published" datetime="1946-08-24T06:00:00-04:00">August 24, 1946</time>')[1], '1946-08-24');
  // The shown date is in the writer's own time.
  assert.equal(read(data({ datePublished: '2026-03-15T02:00:00Z' }), '<time datetime="2026-03-14T22:00:00-04:00">14 March</time>')[1], '2026-03-14');
});

test('names and dates in other places are not about the article', () => {
  const comment = '<div><a rel="author">Seagull Pete</a> <time class="published" datetime="2026-04-01">1 April</time></div>';
  assert.deepEqual(read('', '', TEXT + comment), [null, null]);
  // It could be the day of the last change.
  assert.deepEqual(read('', '<time datetime="2026-04-01">1 April</time>'), [null, null]);
  assert.deepEqual(read('', '<p>Updated <time class="published" datetime="2026-04-01">1 April</time></p>'), [null, null]);
  const sentence = '<p>The hive was found on <time class="published" datetime="2019-05-04">4 May 2019</time> by two walkers, who first took it for an old hat and nearly put it on.</p>';
  assert.deepEqual(read('', sentence), [null, null]);
});

test('only articles have an author and a day', async () => {
  const about = data({ author: person('Nora Vale'), datePublished: '2026-03-14' });
  const web = fakeWeb({
    'https://harborpost.com/bees': page(about),
    'https://harborpost.com/': `<main>${`<article><h2>A story</h2>${TEXT}<a rel="author">Nora Vale</a><time class="published" datetime="2026-03-14"></time></article>`.repeat(3)}</main>`,
    'https://en.wikipedia.org/wiki/Bee': `${about}<h1 id="firstHeading">Bee</h1><div id="mw-content-text"><div class="mw-parser-output">${TEXT}</div></div>`,
    'https://example.com/bees.pdf': { type: 'application/pdf', body: makePdf([lines(['By Nora Vale, 14 March 2026. Bees find their way home.'])]) },
    'https://docs.google.com/document/d/1234567890abcdefghij/export?format=txt': { type: 'text/plain', body: 'By Nora Vale, 14 March 2026. Bees find their way home.' },
  });
  const origin = async (input) => {
    const { kind, author, published } = await readSource(input, { dispatcher: web.dispatcher });
    return [kind, author, published];
  };
  assert.deepEqual(await origin('https://harborpost.com/bees'), ['article', 'Nora Vale', '2026-03-14']);
  assert.deepEqual(await origin('https://harborpost.com/'), ['article', null, null]);
  assert.deepEqual(await origin('https://en.wikipedia.org/wiki/Bee'), ['wikipedia', null, null]);
  assert.deepEqual(await origin('https://example.com/bees.pdf'), ['pdf', null, null]);
  assert.deepEqual(await origin('https://docs.google.com/document/d/1234567890abcdefghij/edit'), ['document', null, null]);
  assert.deepEqual(await origin('By Nora Vale, 14 March 2026. Bees find their way home.'), ['text', null, null]);
});
