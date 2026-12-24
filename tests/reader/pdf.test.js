import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { getDocumentProxy } from 'unpdf';
import { readPdf } from '../../shared/pdf-lines.js';
import { readSource } from '../../server/reader/index.js';
import { readPdfFile } from '../../server/reader/read-pdf.js';
import { fakeWeb } from './fake-web.js';
import { lines, makePdf } from './make-pdf.js';

const read = (pages, options) => readPdfFile({ bytes: makePdf(pages, options) });
const small = (text, x, y) => ({ text, x, y, size: 9 });

const report = [
  [
    small('The Bee Report 2026', 72, 40),
    { text: 'How bees find home', x: 72, y: 90, size: 22, font: 'bold' },
    ...lines([
      'Bees leave the hive at sunrise and may fly five kilometres to',
      'find a field in flower. On the way back they carry a third of',
      'their own weight, so they take the shortest way they can. Sci-',
      'entists followed 214 bees with small radio tags in 2024.',
    ], { y: 130 }),
    { text: 'What the tags showed', x: 72, y: 210, size: 14, font: 'bold' },
    ...lines([
      'Most bees flew straight home, even after they had been taken',
      'to a place they had never seen. Those that got lost made wide',
      'loops until they found a landmark. A well-known hill was',
    ], { y: 235 }),
    small('1', 300, 760),
  ],
  [
    small('The Bee Report 2026', 72, 40),
    ...lines(['enough for nine out of ten. The well-', 'known hill helped less at night.'], { y: 100 }),
    ...lines(['1. Sun', '2. Landmarks', '3. Smell'], { y: 150 }),
    small('2', 300, 760),
  ],
  [small('The Bee Report 2026', 72, 40), ...lines(['A third page says one more thing about the bees.'], { y: 100 }), small('3', 300, 760)],
];

test('lines become paragraphs, across broken words and pages, without page numbers', async () => {
  const { title, text, skippedPages } = await read(report);
  assert.equal(title, 'How bees find home');
  assert.equal(skippedPages, 0);
  assert.equal(text, `The Bee Report 2026

How bees find home

Bees leave the hive at sunrise and may fly five kilometres to find a field in flower. On the way back they carry a third of their own weight, so they take the shortest way they can. Scientists followed 214 bees with small radio tags in 2024.

What the tags showed

Most bees flew straight home, even after they had been taken to a place they had never seen. Those that got lost made wide loops until they found a landmark. A well-known hill was enough for nine out of ten. The well-known hill helped less at night.

1. Sun
2. Landmarks
3. Smell

A third page says one more thing about the bees.`);
});

test('the page in the browser gets the same text as the server', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const opened = await getDocument({ data: new Uint8Array(makePdf(report)), verbosity: 0 }).promise;
  assert.deepEqual(await readPdf(opened), await read(report));
});

test('page numbers go in short files too, and other numbers stay', async () => {
  const one = await read([[...lines(['In 2024 the hive held 30,000 bees and 40 kg of honey.'], { y: 100 }), ...lines(['1984'], { y: 200 }), small('Page 1 of 1', 280, 760)]]);
  assert.equal(one.text, 'In 2024 the hive held 30,000 bees and 40 kg of honey.\n\n1984');
  const two = await read([
    [...lines(['The first page is about bees.'], { y: 100 }), small('- 1 -', 290, 760)],
    [...lines(['The second page is about honey.'], { y: 100 }), small('- 2 -', 290, 760)],
  ]);
  assert.equal(two.text, 'The first page is about bees.\n\nThe second page is about honey.');
});

test('two columns are read one after the other', async () => {
  const { text } = await read([[
    { text: 'Two columns of bees', x: 72, y: 60, size: 18, font: 'bold' },
    ...lines(['Bees leave the hive at sunrise', 'and may fly far to find some', 'flowers. They come home by the', 'sun, and on cloudy days by the'], { x: 72, y: 100, size: 10 }),
    ...lines(['shape of the hills around them.', 'At night they stay in the hive', 'and keep each other warm until', 'the next morning.'], { x: 320, y: 100, size: 10 }),
  ]]);
  assert.equal(text, 'Two columns of bees\n\nBees leave the hive at sunrise and may fly far to find some flowers. They come home by the sun, and on cloudy days by the shape of the hills around them. At night they stay in the hive and keep each other warm until the next morning.');
});

test('a table keeps its rows, and its head only once', async () => {
  const row = (cells, y) => cells.map((text, index) => ({ text, x: 72 + index * 130, y, size: 10 }));
  const { text, title } = await read([0, 1, 2].map((page) => [
    ...row(['Year', 'Hives', 'Honey'], 60),
    ...row([String(2020 + page * 2), '40', `${page}10 kg`], 80),
    ...row([String(2021 + page * 2), '55', `${page}15 kg`], 94),
  ]));
  assert.equal(text.replace(/\n+/g, '\n'), 'Year | Hives | Honey\n2020 | 40 | 010 kg\n2021 | 55 | 015 kg\n2022 | 40 | 110 kg\n2023 | 55 | 115 kg\n2024 | 40 | 210 kg\n2025 | 55 | 215 kg');
  assert.equal(title, null, 'the head of a table is no title');
});

test('raised numbers are powers or footnotes, and never part of the number before', async () => {
  const { text } = await read([[
    { text: 'The meadow is 40 km', x: 72, y: 100 }, { text: '2', x: 198, y: 96, size: 7 }, { text: ' wide.', x: 203, y: 100 },
    { text: 'Bees see it from above.', x: 72, y: 140 }, { text: '3', x: 224, y: 136, size: 7 },
  ]]);
  assert.match(text, /40 km\^2 wide\./);
  assert.match(text, /from above\.$/);
});

test('a title inside the file is used only when it is a real one', async () => {
  const page = [{ text: 'The dance of the bees', x: 72, y: 80, size: 20 }, ...lines(['Bees tell each other where the flowers are by dancing.'], { y: 120 })];
  assert.equal((await read([page], { title: 'The dance of the bees' })).title, 'The dance of the bees');
  for (const junk of ['Microsoft Word - draft3.doc', 'untitled', '', '201-635.job']) {
    assert.equal((await read([page], { title: junk })).title, 'The dance of the bees', junk);
  }
});

test('pages that are pictures are counted, and empty ones are not', async () => {
  const page = lines(['Bees tell each other where the flowers are by dancing.']);
  assert.equal((await read([page, 'picture', [], page])).skippedPages, 1);
  await assert.rejects(read(['picture', 'picture']), { code: 'scanned_pdf' });
  // A library's cover sheet is not the document behind it.
  await assert.rejects(read([page, 'picture', 'picture', 'picture']), { code: 'scanned_pdf' });
});

test('a scan stays a scan when a line is printed on every page', async () => {
  const stamp = (number) => small(`Case 1:26-cv-00123 Document 4 Filed 05/01/26 Page ${number} of 5`, 72, 30);
  const scan = (number) => ['picture', stamp(number)];
  const page = (words, number) => [stamp(number), ...lines([words])];
  await assert.rejects(read([1, 2, 3, 4, 5].map(scan)), { code: 'scanned_pdf' });
  // The fourth page is empty apart from the line.
  const { text, skippedPages } = await read([
    scan(1), page('Bees tell each other where the flowers are by dancing.', 2), scan(3), [stamp(4)], page('They find home by looking at the sun.', 5),
  ]);
  assert.match(text, /by dancing\.[\s\S]*They find/);
  assert.equal(skippedPages, 2);
});

test('a report with many scanned pages is not held up by them', async () => {
  const page = lines(Array(40).fill('Bees tell each other where the flowers are by dancing.'));
  const opened = await getDocumentProxy(new Uint8Array(makePdf([...Array(30).fill(page), ...Array(50).fill('picture')])));
  let looks = 0;
  for (let number = 1; number <= opened.numPages; number += 1) {
    const one = await opened.getPage(number);
    const look = one.getOperatorList.bind(one);
    one.getOperatorList = () => { looks += 1; return look(); };
  }
  assert.equal((await readPdf(opened)).skippedPages, 50);
  assert.equal(looks, 10);
});

test('locked and damaged files are explained', async () => {
  await assert.rejects(readPdfFile({ bytes: readFileSync(new URL('../fixtures/locked.pdf', import.meta.url)) }), { code: 'locked_pdf' });
  await assert.rejects(readPdfFile({ bytes: Buffer.from('%PDF-1.7\nthis is not really a PDF') }), { code: 'broken_pdf' });
  await assert.rejects(readPdfFile({ bytes: makePdf(report).subarray(0, 900) }), { code: 'broken_pdf' });
});

test('Japanese works even when the file does not bring its letters along', async () => {
  // 蜂は太陽を見て帰る。 (Bees find home by looking at the sun.)
  const words = Buffer.from('964982cd91be977a82f08ca982c48b4182e98142', 'hex');
  assert.equal((await read([[{ text: words, x: 72, y: 100, font: 'japanese' }]])).text, '蜂は太陽を見て帰る。');
});

test('a link to a PDF is read as one, whatever the site calls it', async () => {
  const body = makePdf(report);
  for (const type of ['application/pdf', 'application/octet-stream', 'application/x-download', 'text/html', 'text/plain', '']) {
    const web = fakeWeb({ 'https://example.com/report': { type, body } });
    const { kind, title, url, skippedPages } = await readSource('https://example.com/report', { dispatcher: web.dispatcher });
    assert.deepEqual([kind, title, url, skippedPages], ['pdf', 'How bees find home', 'https://example.com/report', 0], type);
  }
});

test('a PDF that fills the memory is stopped, and the other visitors do not notice', async (t) => {
  let huge;
  t.mock.method(Worker.prototype, 'getHeapStatistics', async function used() {
    huge ??= this;
    return { total_heap_size: 0, external_memory: this === huge ? 2 ** 30 : 0 };
  });
  // Long enough that every thread is still busy when the server first looks at its memory.
  const web = fakeWeb({ 'https://example.com/bees.pdf': { type: 'application/pdf', body: makePdf(Array(100).fill(report).flat()) } });
  const ask = () => readSource('https://example.com/bees.pdf', { dispatcher: web.dispatcher }).then(({ title }) => title, ({ code }) => code);
  assert.deepEqual((await Promise.all([ask(), ask(), ask()])).sort(), ['How bees find home', 'How bees find home', 'too_big']);
});

test('many visitors at once take turns', async (t) => {
  let running = 0;
  let most = 0;
  const count = (worker) => {
    running += 1;
    most = Math.max(most, running);
    worker.once('exit', () => { running -= 1; });
  };
  process.on('worker', count);
  t.after(() => process.off('worker', count));
  const web = fakeWeb({ 'https://example.com/bees.pdf': { type: 'application/pdf', body: makePdf(report) } });
  const ask = (signal) => readSource('https://example.com/bees.pdf', { dispatcher: web.dispatcher, signal });
  const reading = Array.from({ length: 7 }, () => ask());
  // Someone who leaves while waiting doesn't stand in the way.
  await assert.rejects(ask(AbortSignal.timeout(50)), { name: 'TimeoutError' });
  for (const { title } of await Promise.all(reading)) assert.equal(title, 'How bees find home');
  assert.equal(most, 2);
});
