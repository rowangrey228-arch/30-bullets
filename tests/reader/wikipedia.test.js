import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readSource } from '../../server/reader/index.js';
import { readPage } from '../../server/reader/read-page.js';
import { fakeWeb } from './fake-web.js';

const article = readFileSync(new URL('../fixtures/wikipedia.html', import.meta.url), 'utf8');
const sentences = 'Der Leuchtturm steht an der Nordküste und wurde nach vielen Unglücken gebaut. '.repeat(3).trim();

/** A short article with these sections, each as [heading, HTML]. */
const page = (sections) => `<html><body><h1 id="firstHeading">Leuchtturm</h1><div id="mw-content-text"><div class="mw-parser-output"><p>${sentences}</p>${
  sections.map(([heading, html]) => `<div class="mw-heading mw-heading2"><h2>${heading}</h2></div>${html}`).join('')}</div></div></body></html>`;
const read = (sections) => {
  const url = 'https://de.wikipedia.org/wiki/Leuchtturm';
  return readPage({ html: page(sections), status: 200, url, askedUrl: url }).text;
};

const links = '<ul><li><a href="/wiki/A">Lampe</a></li><li><a href="/wiki/B">Küste</a></li></ul>';
const books = '<ul><li>Nora Vale: Lichter des Nordens. 1990, <a class="mw-magiclink-isbn" href="/wiki/Spezial:ISBN-Suche/1">ISBN 1-2345-6789-0</a>.</li></ul>';
const plainBooks = '<ul><li>Nora Vale: Lichter des Nordens. 1990, 136 Seiten.</li><li>Ada Lind: Türme. 2001, 90 Seiten.</li></ul>';
const outside = '<ul><li><a class="external text" href="https://example.com/">Offizielle Seite</a></li></ul>';
const references = '<ol class="references"><li>Quelle eins</li></ol>';

test('an article keeps its facts, tables and formulas, and loses notes, notices and link boxes', () => {
  const url = 'https://en.wikipedia.org/wiki/Marrow_Point_Light';
  const { title, text } = readPage({ html: article, status: 200, url, askedUrl: url });
  assert.equal(title, 'Marrow Point Light');
  assert.equal(text, `Marrow Point Light
The tower in 2019
Constructed | 1871
Height | 31 m (102 ft)
Keepers | Anna Moor (1871–1902), Paul Brandt (1959–1974)

Marrow Point Light is a lighthouse on the north coast. It was built in 1871, after 14 ships were lost there in ten years. Its light reaches 18 nautical miles.

History

The first keeper, Anna Moor, lived in the tower for 31 years with her sister and 40 hens.

Repairs

Costs
Year | Work | Cost
2024 | Roof | $88,000
2024 | Stairs | $41,500

Range

The distance to the horizon is d=3.57{\\sqrt {h}} kilometres for a light at height h in metres.`);
});

test('the lists at the end go in any language, because of what is in them', () => {
  const closing = [['Siehe auch', links], ['Literatur', books], ['Weblinks', outside], ['Einzelnachweise', references]];
  assert.equal(read(closing), sentences);
  assert.equal(read([['関連項目', links], ['参考文献', books], ['外部リンク', outside], ['脚注', references]]), sentences);
  // Nothing marks these books as sources but their place after the references.
  assert.equal(read([['Einzelnachweise', references], ['Bücher', plainBooks]]), sentences);
});

test('lists that are part of the article stay', () => {
  const text = read([
    ['Quellen am Berg', '<ul><li>Die kalte Quelle liefert 40 Liter in der Minute.</li><li>Die warme Quelle ist 31 Grad warm.</li></ul>'],
    ['Weblinks', outside],
  ]);
  assert.match(text, /Quellen am Berg\n\n- Die kalte Quelle liefert 40 Liter in der Minute\.\n- Die warme/);
  assert.doesNotMatch(text, /Weblinks|Offizielle Seite/);
  assert.match(read([['Werke', plainBooks], ['Einzelnachweise', references]]), /Werke\n\n- Nora Vale: Lichter des Nordens.*90 Seiten\.$/s);
  // Sources in the middle belong to the text around them.
  assert.match(read([['Literatur', books], ['Heute', `<p>${sentences}</p>`]]), /Literatur\n\n- Nora Vale.*\n\nHeute/s);
});

test('every kind of link to Wikipedia ends at the article', async () => {
  const web = fakeWeb({
    'https://w.wiki/abc': { status: 302, headers: { location: 'https://en.wikipedia.org/wiki/Marrow_Point_Light' } },
    'https://en.wikipedia.org/wiki/Marrow_Point_Light': article,
    'https://en.m.wikipedia.org/wiki/Marrow_Point_Light': article,
    'https://en.wikipedia.org/w/index.php?title=Marrow_Point_Light&oldid=5': article,
    'https://wiki.example.org/wiki/Marrow_Point_Light': article,
  });
  const kindOf = async (link) => {
    const { kind, title, url } = await readSource(link, { dispatcher: web.dispatcher });
    assert.equal(title, 'Marrow Point Light');
    return [kind, url];
  };
  assert.deepEqual(await kindOf('https://w.wiki/abc'), ['wikipedia', 'https://en.wikipedia.org/wiki/Marrow_Point_Light']);
  assert.deepEqual(await kindOf('en.m.wikipedia.org/wiki/Marrow_Point_Light'), ['wikipedia', 'https://en.m.wikipedia.org/wiki/Marrow_Point_Light']);
  assert.equal((await kindOf('https://en.wikipedia.org/w/index.php?title=Marrow_Point_Light&oldid=5'))[0], 'wikipedia');
  // The same software runs many other wikis.
  assert.equal((await kindOf('https://wiki.example.org/wiki/Marrow_Point_Light'))[0], 'article');
});
