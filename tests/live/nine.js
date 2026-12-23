// The nine tests from part 4 of BUILD.md, in a real browser and with real pages from the internet.
// Run `npm run build` first, then: node tests/live/nine.js [folder for screenshots]
//
// Claude and Gemini are stand-ins that send saved answers, because the real ones need keys and
// cost money. Everything else is real. The answers in tests/replies/claude/live/ were written by
// Claude from the same sources, following SUMMARIZER.md. The notes on the video were written from
// the speech's transcript, following the instructions in server/reader/watch-video.js.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fetch, ProxyAgent } from 'undici';
import { startSite } from '../../scripts/serve.js';
import { createHandler } from '../../server/handler.js';
import { createLimits } from '../../server/limits.js';
import { readSource } from '../../server/reader/index.js';
import settings from '../../settings.js';
import { startFakeClaude } from '../helpers/fake-claude.js';
import { startFakeGemini } from '../helpers/fake-gemini.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const { words } = settings;
const PDF = 'https://nvlpubs.nist.gov/nistpubs/CSWP/NIST.CSWP.29.pdf';
const pasted = (name) => readFileSync(new URL(`pasted/${name}.txt`, import.meta.url), 'utf8');

const [folder] = process.argv.slice(2);
if (folder) mkdirSync(folder, { recursive: true });

// Some networks only let programs out through a proxy.
const dispatcher = process.env.HTTPS_PROXY ? new ProxyAgent(process.env.HTTPS_PROXY) : undefined;
const claude = await startFakeClaude();
const gemini = await startFakeGemini();
Object.assign(process.env, {
  CLAUDE_API_URL: claude.url, ANTHROPIC_API_KEY: 'test-key', GEMINI_API_URL: gemini.url, GEMINI_API_KEY: 'test-key',
});
const site = await startSite({
  handle: createHandler({
    read: (input, options) => readSource(input, { ...options, dispatcher }),
    limits: createLimits({ cache: { get: async () => null, set: async () => {} } }),
  }),
});
const browser = await chromium.launch();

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
  {
    name: '6. A YouTube link',
    input: 'https://youtu.be/WZyRbnpGyzQ?si=abc',
    reply: 'live/video',
    source: 'https://www.youtube.com/watch?v=WZyRbnpGyzQ',
    reached: ['50,000 years', 'William Bradford', 'George Mallory'],
  },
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

let failed = 0;
for (const test of tests) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const asked = claude.requests.length;
  let started;
  try {
    if (test.reply) claude.setReplies([test.reply]);
    await page.goto(site.url);
    if (test.file) {
      const answer = await fetch(test.file, { dispatcher });
      const buffer = Buffer.from(await answer.arrayBuffer());
      await page.locator('#pdf').setInputFiles({ name: test.file.split('/').pop(), mimeType: 'application/pdf', buffer });
    } else {
      await page.getByLabel(words.boxLabel).fill(test.input);
    }
    started = Date.now();
    await page.getByRole('button', { name: words.button }).click();
    await page.waitForFunction(() => document.querySelector('#problem').textContent || document.querySelectorAll('#bullets li').length, null, { timeout: 90_000 });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const problem = await page.locator('#problem').textContent();

    if (test.problem) {
      assert.equal(problem, test.problem);
      assert.equal(claude.requests.length, asked, 'Claude was asked, which costs money');
      console.log(`pass  ${test.name}\n      says "${problem}" after ${seconds} s, and Claude was never asked`);
    } else {
      assert.equal(problem, '');
      const sent = claude.requests.at(-1).body.messages[0].content;
      for (const phrase of test.reached) assert.ok(sent.includes(phrase), `"${phrase}" never reached Claude`);
      assert.ok(sent.length >= (test.atLeast ?? 0), `only ${sent.length} characters reached Claude`);
      const count = await page.locator('#bullets li').count();
      assert.equal(count, test.bullets ?? 30);
      const note = await page.locator('#note').textContent();
      if (test.bullets) assert.match(note, /^Note:|fewer than 30/);
      const source = page.locator('#source');
      if (test.source) assert.equal(await source.locator('a').getAttribute('href'), test.source);
      else assert.equal(await source.textContent(), test.shown);
      console.log(`pass  ${test.name}\n      ${count} bullets, titled "${await page.locator('#summary-title').textContent()}"`
        + `\n      ${sent.length} characters read, ${seconds} s, source: ${test.source ?? test.shown}${note ? `\n      ${note}` : ''}`);
    }
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${test.name}\n      ${error.message.split('\n').slice(0, 6).join('\n      ')}`);
  }
  if (folder) await page.screenshot({ path: `${folder}/${test.name.replace(/\W+/g, '-').toLowerCase()}.png` });
  await context.close();
}

await browser.close();
await Promise.all([site, claude, gemini, dispatcher].map((each) => each?.close()));
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
