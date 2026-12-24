import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readSource } from '../../server/reader/index.js';
import { readPage } from '../../server/reader/read-page.js';
import { fakeWeb } from './fake-web.js';

const read = (html, url = 'https://example.com/bees') => readPage({ html, status: 200, url, askedUrl: url });
const words = (count) => 'Bees find their way home by the sun and by landmarks. '.repeat(count).trim();

test('an article keeps everything it says and loses everything around it', () => {
  const { title, text, nextPage } = read(readFileSync(new URL('../fixtures/article.html', import.meta.url), 'utf8'));
  assert.equal(title, 'Marrow Point lighthouse gets its light back');
  assert.equal(nextPage, null);
  assert.equal(text, `Marrow Point lighthouse gets its light back

By Nora Vale 14 March 2026

After eleven years in the dark, the lighthouse at Marrow Point shone over the bay again on Friday night. About 400 people came to watch, says Ilse Brandt, who leads the volunteers.

The tower was built in 1871. Photo: Ada Lind

The old lamp used 1,000 watts. The new one uses 60 watts and can be seen from 18 nautical miles (33 km) away.

What the repair cost

The volunteers raised the money in three ways:

- Gifts from 2,140 people
- Two public funds:
- the county, $120,000
- the Coast Fund, $75,000
- A calendar that sold out twice

Costs by year
Year | Work | Cost
2024 | Roof | $88,000
2024 | Stairs | $41,500
2025 | Lamp and wiring | $102,300

“I proposed to my wife up there in 1968,” said Tom Reyes, 81. “Now my grandson wants to do the same.”

What comes next

The tower opens to visitors on 2 May. Not everyone is happy. The birdwatching club fears that the light, which turns once every 12 seconds, will confuse birds on their way north, and it has asked for a break in April.

The county will decide on 9 April.`);
});

test('an article is found on pages that mark nothing', () => {
  const { text } = read(`<title>Bees</title><table><tr><td width=150><a href=/>Home</a><br><a href=/list>All essays</a></td>
    <td><font size=2>March 2026<br><br>${words(12)} <font color=gray>[<a href="#f1n">1</a>]</font><br><br>${words(9)}<br><br>
    <b>Notes</b><br><br>[<a name="f1n"><font color=black>1</font></a>] A note about bees, which is long enough to be a sentence.<br><br>
    <font color=gray><b>Thanks</b> to everyone who read a draft of this and told me what was wrong with it.</font></font></td></tr></table>`);
  assert.match(text, /^March 2026\n\nBees find/);
  assert.match(text, /\n\n\[1\] A note about bees, which is long enough to be a sentence\.\n\nThanks to everyone/);
});

test('menus, teasers for other pages, small players and heading signs go', () => {
  const teaser = (thing) => `<div><a href="/${thing}">The best ${thing} of the year</a><p>After months of testing we know which ${thing} is worth your money.</p></div>`;
  const { text } = read(`<article><div id="articleNav"><a href="/text">Text</a> <a href="/figures">Figures</a></div>
    <h1>Bees<a href="#bees">¶</a></h1><div class="audio-module"><h2>Bees on the radio</h2><a href="/bees.mp3">Download</a></div><p>${words(10)}</p>
    <div class="recirc-list"><h2>More from Shopping</h2>${teaser('phone')}${teaser('kettle')}${teaser('lamp')}</div></article>`);
  assert.equal(text, `Bees\n\n${words(10)}`);
});

test('words in the middle of a sentence stay, whatever their class is called', () => {
  const { text } = read(`<article><h1>Bees</h1><p>${words(10)}</p>
    <p>The hive belongs to <a class="tags related" href="/x">Ilse Brandt</a> and uses <a class="cookie-link" href="/y">no cookies at all</a>, she says.</p></article>`);
  assert.match(text, /belongs to Ilse Brandt and uses no cookies at all, she says\./);
});

test('answers that only open on a click are read, and hidden leftovers are not', () => {
  const { text } = read(`<main><h1>Questions about bees</h1><p>${words(8)}</p>
    <h3><button>Do bees sleep?</button></h3><div class="accordion-panel" aria-hidden="true"><p>Yes, for five to eight hours a day.</p></div>
    <p aria-hidden="true">An old copy of the text</p><p hidden>A template</p></main>`);
  assert.match(text, /Do bees sleep\?\n\nYes, for five to eight hours a day\./);
  assert.doesNotMatch(text, /old copy|template/);
});

test('a page that needs scripts is read from the copy it carries for search engines', () => {
  const note = { '@type': 'NewsArticle', headline: 'Bees', articleBody: `${words(10)}\n\nThe last sentence.` };
  const shell = (data) => `<title>Bees</title><div id="root"></div><script type="application/ld+json">${JSON.stringify(data)}</script>`;
  assert.match(read(shell(note)).text, /^Bees find.*\n\nThe last sentence\.$/s);
  assert.match(read(shell({ '@graph': [{ '@type': 'WebPage' }, { ...note, articleBody: `<p>${words(10)}</p><p>The last sentence.</p>` }] })).text, /\n\nThe last sentence\.$/);
  // Without that copy there is nothing to read.
  assert.throws(() => read(shell({ '@type': 'NewsArticle' })), { code: 'no_text' });
});

test('numbers keep their meaning', () => {
  const { text } = read(`<article><h1>Numbers</h1><p>${words(8)}</p>
    <p>The hall is 40 m<sup>2</sup> and holds 10<sup>6</sup> bees.<sup>3</sup> Water is H<sub>2</sub>O.</p>
    <p>It costs <del>$20</del> <ins>$15</ins> today.</p>
    <p>So <math alttext="x^{2}+1"><mi>x</mi></math> and <math><mfrac><mn>1</mn><mn>2</mn></mfrac></math> of it.</p></article>`);
  assert.match(text, /40 m\^2 and holds 10\^6 bees\. Water is H2O\./);
  assert.match(text, /It costs \$15 today\./);
  assert.match(text, /So x\^\{2\}\+1 and \(1\)\/\(2\) of it\./);
});

test('titles lose the name of the site, and nothing else', () => {
  const title = (tags, url) => read(`${tags}<article><h1>Heading</h1><p>${words(12)}</p></article>`, url).title;
  assert.equal(title('<title>Why bees dance - The Harbor Post</title><meta property="og:site_name" content="The Harbor Post">'), 'Why bees dance');
  assert.equal(title('<title>Why bees dance | BBC News</title>', 'https://www.bbc.co.uk/a'), 'Why bees dance');
  assert.equal(title('<title>Bees - the inside story</title>'), 'Bees - the inside story');
  assert.equal(title('<title>Mother | Daughter</title><meta property="og:site_name" content="Example">'), 'Mother | Daughter');
  assert.equal(title(''), 'Heading');
});

test('strange pages neither crash nor hang the reader', async () => {
  const story = `<p>${words(12)}</p>`;
  const web = fakeWeb({
    'https://example.com/deep': `${'<div>'.repeat(20_000)}${story}`,
    'https://example.com/list': `<ul>${'<li><ul>'.repeat(5_000)}${story}`,
    'https://example.com/table': `${'<table><tr><td>'.repeat(3_000)}${story}`,
    'https://example.com/broken': `</div></p><p>${words(12)}<b><i></b></i><td><a href="</article><!-- <p>`,
    // Too deep even to list, so this one gives up instead of crashing the site.
    'https://example.com/notes': `<script type="application/ld+json">${'['.repeat(500_000)}${']'.repeat(500_000)}</script>${story}`,
  });
  for (const page of ['deep', 'list', 'table', 'broken']) {
    const { text } = await readSource(`https://example.com/${page}`, { dispatcher: web.dispatcher });
    assert.match(text, /Bees find their way home/, page);
  }
  await assert.rejects(readSource('https://example.com/notes', { dispatcher: web.dispatcher }), { code: 'too_big' });
});
