// The nine tests from part 4 of BUILD.md, in a real browser and with real pages from the internet.
// Run `npm run build` first, then: node tests/live/nine.js [folder for screenshots] [quality of the sky]
// The quality is high, medium or low. Low is the quickest where there is no graphics card.
//
// Claude is a stand-in that sends saved answers, because the real one needs a key and costs money.
// Everything else is real. The answers in tests/replies/claude/live/ were written by Claude from
// the same sources, following SUMMARIZER.md.
//
// It is one visit on a phone: from the sky to the galaxy, and there from one test to the next. A list
// of bullets makes two screenshots, one of its start and one of its end with the copy button and the source.
import assert from 'node:assert/strict';
import diagnostics from 'node:diagnostics_channel';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fetch, ProxyAgent } from 'undici';
import { startSite } from '../../scripts/serve.js';
import { createHandler } from '../../server/handler.js';
import { readSource } from '../../server/reader/index.js';
import settings from '../../settings.js';
import { savedAnswer, startFakeClaude } from '../helpers/fake-claude.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const { words } = settings;
const PDF = 'https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf';
const pasted = (name) => readFileSync(new URL(`pasted/${name}.txt`, import.meta.url), 'utf8');

const [folder, quality = 'medium'] = process.argv.slice(2);
if (folder) mkdirSync(folder, { recursive: true });

// Some networks only let programs out through a proxy.
const dispatcher = process.env.HTTPS_PROXY ? new ProxyAgent(process.env.HTTPS_PROXY) : undefined;
const claude = await startFakeClaude();
process.env.CLAUDE_API_URL = claude.url;
process.env.ANTHROPIC_API_KEY = 'test-key';
const site = await startSite({
  handle: createHandler({ read: (input, options) => readSource(input, { ...options, dispatcher }) }),
});

// What the websites answered, to tell a failure of theirs from one of ours. For example, 429 means "too many visits".
const answers = [];
diagnostics.subscribe('undici:request:headers', ({ request, response }) => {
  const { hostname } = new URL(request.origin);
  if (request.method !== 'CONNECT' && !['127.0.0.1', 'localhost'].includes(hostname)) answers.push(`${response.statusCode} from ${hostname}`);
});

// With these, the processor draws the galaxy where there is no graphics card. It is slow, but the picture is the real one.
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await context.newPage();
const box = page.getByLabel(words.boxLabel);

const tests = [
  {
    name: '1. A long Wikipedia page',
    input: 'https://en.wikipedia.org/wiki/Apollo_11',
    reply: 'live/wikipedia',
    source: 'https://en.wikipedia.org/wiki/Apollo_11',
    reached: ['Tranquility Base', 'Michael Collins', '50th anniversary'],
    atLeast: 80_000,
  },
  {
    name: '2. A news article',
    input: 'https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/',
    reply: 'live/news',
    source: 'https://www.nasa.gov/news-release/nasa-releases-first-images-from-nancy-grace-roman-space-telescope/',
    reached: ['Seven new views', 'Fornax A', 'BAE Systems'],
  },
  {
    name: '3. A PDF from a link',
    input: PDF,
    reply: 'live/pdf',
    source: PDF,
    reached: ['Cybersecurity Framework', 'GOVERN', 'Appendix C'],
    atLeast: 60_000,
  },
  {
    name: '3. A PDF from the device',
    file: PDF,
    reply: 'live/pdf',
    shown: 'NIST.CSWP.29.pdf',
    reached: ['Cybersecurity Framework', 'GOVERN', 'Appendix C'],
    atLeast: 60_000,
  },
  {
    name: '4. A Google link',
    input: 'https://www.google.com/url?sa=t&source=web&rct=j&url=https://paulgraham.com/greatwork.html&ved=2ahUKEwi',
    reply: 'live/google-link',
    source: 'https://paulgraham.com/greatwork.html',
    reached: ['The first step is to decide what to work on', 'Curiosity is the best guide', 'Thanks'],
    atLeast: 60_000,
  },
  {
    name: '5. Pasted text',
    input: pasted('meeting'),
    reply: 'live/pasted',
    shown: words.pastedText,
    reached: ['Saltmarsh Hall', '97 for Plan B', 'The slides are at the library'],
  },
  // The owner decided not to use YouTube, so the site asks for the text instead.
  { name: '6. A YouTube link', input: 'https://youtu.be/WZyRbnpGyzQ?si=abc', problem: words.errors.blocked },
  {
    name: '7. A 3-sentence text',
    input: pasted('three-sentences'),
    reply: 'live/three-sentences',
    shown: words.pastedText,
    reached: ['The Lindholm library', '30 new study places'],
    bullets: 7,
  },
  { name: '8. A paywalled page', input: 'https://www.nature.com/articles/s41586-026-11349-y', problem: words.errors.paywalled },
  { name: '9. A broken link', input: 'https://en.wikipedia.org/wiki/This_page_does_not_exist_30b', problem: words.errors.broken_link },
  { name: '9. A site that does not exist', input: 'https://this-site-does-not-exist-30b.com/article', problem: words.errors.broken_link },
];

/** Opens the page and flies to the tool, as the Tab key does. */
async function openTool() {
  await page.goto(`${site.url}/?quality=${quality}`);
  await fullyVisible('scene');
  await box.focus();
  await fullyVisible('tool');
}

const fullyVisible = (id) => page.waitForFunction((name) => getComputedStyle(document.getElementById(name)).opacity === '1', id, { timeout: 180_000 });

/** Waits for the stars to calm down, so that no screenshot shows the page halfway through a movement. */
const calmDown = () => page.evaluate(() => new Promise((done) => {
  const start = performance.now();
  let frames = 0;
  const look = () => {
    frames += 1;
    if (frames > 25 && performance.now() - start > 3000) done();
    else requestAnimationFrame(look);
  };
  look();
}));

async function screenshot(test, part = '') {
  if (!folder) return;
  await calmDown();
  await page.screenshot({ path: `${folder}/${`${test.name}${part}`.replace(/\W+/g, '-').toLowerCase()}.png` });
}

/** The whole answer has to be on the page and on the clipboard, word for word. */
async function checkAnswer(test) {
  const lines = savedAnswer(test.reply).split('\n').filter(Boolean);
  const title = lines[0];
  const bullets = lines.filter((line) => line.startsWith('- '));
  const note = lines.find((line) => line.startsWith('Note:'))?.slice(5).trim();
  assert.equal(await page.locator('#summary-title').textContent(), title);
  assert.ok((await page.locator('#summary-title').boundingBox()).y > 0, 'the list does not open at its title');
  assert.deepEqual((await page.locator('#bullets li:visible').allTextContents()).map((bullet) => `- ${bullet}`), bullets);
  assert.equal(bullets.length, test.bullets ?? 30);
  assert.equal(await page.locator('#note').textContent(), note ?? '');
  assert.equal(Boolean(note), Boolean(test.bullets), 'only a short list needs a note');
  await screenshot(test, ' start');

  const source = page.locator('#source');
  if (test.source) assert.equal(await source.locator('a').getAttribute('href'), test.source);
  else assert.equal(await source.textContent(), test.shown);
  await source.scrollIntoViewIfNeeded();
  await screenshot(test, ' end');

  await page.getByRole('button', { name: words.copy, exact: true }).tap();
  await page.getByRole('button', { name: words.copied }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const from = test.source ?? (test.file && test.shown);
  assert.equal(copied, [title, bullets.join('\n'), note, from].filter(Boolean).join('\n\n'));
  return `${bullets.length} bullets, titled "${title}"${note ? `\n      ${note}` : ''}`;
}

let failed = 0;
await openTool();
for (const test of tests) {
  const asked = claude.requests.length;
  answers.length = 0;
  await page.waitForTimeout(700); // The page takes a tap right after the last one for a double tap.
  try {
    if (test.reply) claude.setReplies([test.reply]);
    if (test.file) {
      const answer = await fetch(test.file, { dispatcher });
      const buffer = Buffer.from(await answer.arrayBuffer());
      await page.locator('#pdf').setInputFiles({ name: test.file.split('/').pop(), mimeType: 'application/pdf', buffer });
    } else {
      await box.fill(test.input);
    }
    const started = Date.now();
    await page.getByRole('button', { name: words.button }).tap();
    await page.waitForFunction(() => document.querySelector('#problem').textContent || document.querySelector('#summary:not([hidden])'), null, { timeout: 90_000 });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const problem = await page.locator('#problem').textContent();

    if (test.problem) {
      assert.equal(problem, test.problem);
      assert.equal(claude.requests.length, asked, 'Claude was asked, which costs money');
      // Whatever is pasted next takes the place of the link.
      assert.equal(await page.evaluate(() => getSelection().toString()), test.input);
      await screenshot(test);
      console.log(`pass  ${test.name}\n      says "${problem}" after ${seconds} s, and Claude was never asked\n      The web answered: ${answers.join(', ') || 'nothing, because no page was opened'}`);
    } else {
      assert.equal(problem, '');
      const sent = claude.requests.at(-1).body.messages[0].content;
      for (const phrase of test.reached) assert.ok(sent.includes(phrase), `"${phrase}" never reached Claude`);
      assert.ok(sent.length >= (test.atLeast ?? 0), `only ${sent.length} characters reached Claude`);
      const seen = await checkAnswer(test);
      console.log(`pass  ${test.name}\n      ${seen}\n      ${sent.length} characters read, ${seconds} s, source: ${test.source ?? test.shown}, and all of it copied`);
      await page.getByRole('button', { name: words.another }).tap();
    }
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${test.name}\n      ${error.message.split('\n').slice(0, 6).join('\n      ')}\n      The web answered: ${answers.join(', ') || 'nothing'}`);
    await screenshot(test, ' failed');
    await openTool();
  }
}

await browser.close();
await Promise.all([site, claude, dispatcher].map((each) => each?.close()));
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
