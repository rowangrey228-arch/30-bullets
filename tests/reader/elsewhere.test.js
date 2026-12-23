import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isElsewhere } from '../../server/reader/elsewhere.js';
import { readSource } from '../../server/reader/index.js';
import { fakeWeb } from './fake-web.js';

test('a dead link that leads to a general page is not taken for the article behind it', async () => {
  const text = 'Bees find their way home by the sun and by landmarks. '.repeat(20);
  const general = `<title>All about bees</title><h1>All about bees</h1><p>${text}</p>`;
  const article = `<title>Why bees dance</title><article><h1>Why bees dance</h1><p>${text}</p></article>`;
  const follow = async (from, to, page) => {
    const web = fakeWeb({ [from]: { status: 301, headers: { location: to } }, [to]: page });
    return (await readSource(from, { dispatcher: web.dispatcher })).url;
  };
  await assert.rejects(follow('https://old.example/2011/06/how-ants-build/', 'https://new.example/', article), { code: 'broken_link' });
  await assert.rejects(follow('https://example.com/facts/what-is-a-queen', 'https://example.com/facts', general), { code: 'broken_link' });
  assert.equal(await follow('https://example.com/2011/why-bees-dance.html', 'https://example.com/story/77', article), 'https://example.com/story/77');
});

test('a page is another one when nothing of the name in the link is left', () => {
  for (const [from, to, title, isArticle = false] of [
    // Front pages, also of other sites and in one language.
    ['https://example.com/2011/06/why-bees-dance', 'https://example.com/?from=old', 'Example'],
    ['https://example.com/news/world/bees.html', 'https://example.net/us/en/', 'Example', true],
    ['https://example.com/print/9574663/detail.html', 'https://example.net/', 'Local news and weather'],
    // The section an article stood in, whether it had a name or only a number.
    ['https://example.com/planets/venus', 'https://science.example.com/solar-system/planets/', 'About our neighbors', true],
    ['https://example.com/oldthings/20031002-00', 'https://blog.example.com/oldthings/', 'Old things'],
    // Lists of other stories.
    ['https://example.com/press/bees-find-a-new-home', 'https://example.net/2026/all-we-do', 'Our work'],
    ['https://example.com/press/bees-find-a-new-home', 'https://example.net/en/latest-news', 'Our work', true],
    ['https://example.com/movie/21044/The-Queen-of-Bees/awards', 'https://www.example.com/reviews/movies', 'Movie reviews', true],
    ['https://example.com/hurricane/lnv_letter.asp', 'https://www.example.com/news', 'News and information'],
    ['https://www.example.com/news/showArticle.jhtml?articleID=207601672', 'https://example.com/latest-news', 'News'],
    // A page that says itself that something is missing.
    ['https://example.com/gametime/recap.asp?id=2721', 'https://example.net/errors/not-found', 'Example'],
    // A PDF doesn't turn into a page, only into a page about it.
    ['https://example.com/publ/bees239.pdf', 'https://example.com/publications/201301-principles-for-keeping-bees', 'Principles for keeping bees', true],
  ]) assert.equal(isElsewhere(['https://short.example/x', from, to], { title, isArticle }), true, `${from} → ${to}`);
});

test('a page that moved, and a link that only passes visitors on, are followed', () => {
  const story = 'https://example.com/2026/05/why-bees-dance';
  const tool = 'https://tool.example/';
  const code = 'eyJlIjoiZGVlcCIsInMiOiJwbGF0Zm9ybWVyIn0_aB3dE-fGh1jKlMn';
  for (const [from, to, title = 'Why bees dance', isArticle = false] of [
    ['https://old.example/2011/06/why-bees-dance.html', 'https://new.example/why-bees-dance-7', ''],
    ['https://example.com/2011/06/why-bees-dance', 'https://example.com/?p=77'],
    ['https://example.com/politique/2012/l-election-presidentielle', 'https://example.com/a/77', 'L’élection présidentielle'],
    ['https://example.com/post/gunman-shot-by-police/1526728/', 'https://example.com/post/what-we-know-so-far/1526728/', 'What we know so far'],
    ['https://example.com/2011/06/why-bees-dance', 'https://example.com/a-new-name', 'A new name', true],
    ['https://example.com/story/why-bees-dance/901806', 'https://example.com/stories/why-bees-dance', ''],
    ['https://example.com/node/12345', 'https://example.com/honey', 'Honey'], ['https://example.com/projects/beetool', tool, 'BeeTool'],
    ['https://example.com/guides/getting-started/installation', 'https://example.com/v2/installation', 'Installation'],
    ['https://example.com/hurricane/letter.asp', 'https://example.com/article-1213891', ''], ['https://example.com/hurricane/letter.asp', 'https://example.com/s/AbCdEfG', ''],
    [`${story}/print/`, story], [`${story}/amp`, story], ['https://example.com/en/home.html', 'https://example.com/', 'Example'],
    ['https://example.com/files/Bee%20Report%202011.pdf', 'https://example.com/reports/bee-report-2011', 'Our report'],
    ['https://example.com/a/b/%E0%A4%A', 'https://example.com/a/b', 'Bees'], ['https://short.example/bees-dance', 'https://example.com/company', 'Us'],
    // Links in newsletters and search results.
    ...['https://mail.example.net/track/click?u=4f52385712c0&id=9912345678', `https://mail.example.net/f/newsletter/${code}~~/RgRoaBcDeFg`, 'https://mail.example.net/view/12345678']
      .flatMap((link) => [[link, story], [link, tool, 'A calendar for beekeepers'], [link, 'https://example.com/blog', 'Our blog']]),
    [`https://mail.example.net/CL0/https:%2F%2Ftool.example%2F/1/${code}`, tool, 'A calendar for beekeepers'],
  ]) assert.equal(isElsewhere([from, to], { title, isArticle }), false, `${from} → ${to}`);

  const signIn = 'https://account.example.com/realms/readers/silent-sign-in';
  assert.equal(isElsewhere(['https://example.com/bees', signIn, 'https://example.com/bees']), false);
  assert.equal(isElsewhere([`https://mail.example.net/c/${code}`, story, tool]), true, 'the address after a link made of codes counts');
});
