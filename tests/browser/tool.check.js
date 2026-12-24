// Opens the finished page in a real browser and uses it like a visitor would.
// Run `npm run build` first, then: node tests/browser/tool.check.js
// It needs Playwright, which is not part of this project, so `npm test` skips it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHandler } from '../../server/handler.js';
import { startSite } from '../../scripts/serve.js';
import settings from '../../settings.js';
import { answerWith, startFakeClaude } from '../helpers/fake-claude.js';
import { lines, makePdf } from '../reader/make-pdf.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const { words, summarizer } = settings;
const TEXT = 'Honey bees visit about two million flowers to make one pound of honey. '.repeat(8);
const PDF = { name: 'bees.pdf', mimeType: 'application/pdf', buffer: makePdf([lines(Array(8).fill(TEXT.slice(0, 71)))]) };

const claude = await startFakeClaude();
process.env.CLAUDE_API_URL = claude.url;
process.env.ANTHROPIC_API_KEY = 'test-key';

const site = await startSite({ handle: createHandler() });
const browser = await chromium.launch();

let failed = 0;
async function check(name, work, { width = 390, height = 844, allow = /^$/ } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const complaints = [];
  page.on('console', (message) => { if (message.type() === 'error' && !allow.test(message.text())) complaints.push(message.text()); });
  page.on('pageerror', (error) => complaints.push(error.message));
  claude.setReplies(['honey-bees']);
  try {
    await page.clock.install();
    await page.goto(site.url);
    await work(page);
    assert.deepEqual(complaints, []);
    console.log(`pass  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 8).join('\n      ')}\n      ${complaints.join('\n      ')}`);
  } finally {
    await context.close();
  }
}

const go = (page) => page.getByRole('button', { name: words.button }).click();
/** Skips the moment in which a second tap doesn't count. */
const pause = (page) => page.clock.fastForward(1000);
/** These visits have the calm page, which scrolls as a whole. This makes the panels scroll, as they do over the moving galaxy. */
const letPanelsScroll = (page) => page.evaluate(() => {
  document.documentElement.dataset.mode = 'journey';
  document.getElementById('tool').style.setProperty('--here', 1);
});
const problem = (page) => page.getByRole('alert').textContent();

await check('pasted text becomes a title, 30 bullets and a source', async (page) => {
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  assert.equal(await page.locator('#bullets li').count(), 30);
  assert.ok((await page.locator('#summary-title').textContent()).length > 3);
  assert.equal(await page.locator('#source').textContent(), words.pastedText);
  assert.equal(await page.locator('#status').textContent(), '');
});

/** Makes a summary, presses "Copy" and tells what can be pasted then. */
async function copyList(page, answer = words.copied) {
  await go(page);
  await page.getByRole('button', { name: words.copy, exact: true }).click();
  await page.getByRole('button', { name: answer }).waitFor();
  return page.evaluate(() => navigator.clipboard.readText());
}
const shownTexts = (page, parts) => page.locator(parts).allTextContents();

await check('Copy puts the title, every bullet and nothing else on the clipboard', async (page) => {
  await page.getByLabel(words.boxLabel).fill(TEXT);
  const copied = await copyList(page);
  const [title, ...bullets] = await shownTexts(page, '#summary-title, #bullets li');
  assert.equal(bullets.length, 30);
  assert.equal(copied, [title, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'));
});

await check('Copy takes the note and the name of the PDF along', async (page) => {
  claude.setReplies(['honey-bees-27']);
  await page.locator('#pdf').setInputFiles(PDF);
  const copied = await copyList(page);
  assert.deepEqual(copied.split('\n').slice(-4), ['', words.wrongCount.replace('{count}', 27), '', PDF.name]);
});

const refuse = (page) => page.evaluate(() => {
  navigator.clipboard.writeText = async () => { throw new Error('no'); };
});

await check('Copy also works in a browser that only knows the old way', async (page) => {
  await refuse(page);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  const copied = await copyList(page);
  assert.deepEqual(copied.split('\n').filter(Boolean), await shownTexts(page, '#summary-title, #bullets li'));
});

await check('if copying is not allowed at all, it says what to do and marks the text', async (page) => {
  await refuse(page);
  await page.evaluate(() => { document.execCommand = () => false; });
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await copyList(page, words.copyFailed);
  const marked = await page.evaluate(() => getSelection().toString());
  assert.deepEqual(marked.split('\n').filter(Boolean), await shownTexts(page, '#summary-title, #bullets li'));
});

await check('text copied by hand comes without the light colors of the page', async (page) => {
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.locator('#bullets li').first().click({ clickCount: 3 });
  await page.keyboard.press('ControlOrMeta+C');
  const [kinds, copied] = await page.evaluate(async () => [
    (await navigator.clipboard.read()).flatMap((item) => item.types), await navigator.clipboard.readText(),
  ]);
  assert.deepEqual(kinds, ['text/plain']);
  assert.equal(copied.trim(), (await shownTexts(page, '#bullets li'))[0]);
  // With nothing marked, the last copy stays.
  await page.evaluate(() => getSelection().removeAllRanges());
  await page.keyboard.press('ControlOrMeta+C');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), copied);
});

await check('a problem that pasting solves selects what is in the box', async (page) => {
  await page.getByLabel(words.boxLabel).fill('http://192.168.1.1/admin');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#problem').textContent);
  assert.equal(await problem(page), words.errors.private_address);
  const box = await page.evaluate(() => {
    const { activeElement: el } = document;
    return { id: el.id, all: el.selectionStart === 0 && el.selectionEnd === el.value.length };
  });
  assert.deepEqual(box, { id: 'input', all: true });
});

for (const [place, prepare] of [['on the calm page', () => {}], ['over the moving galaxy', letPanelsScroll]]) {
  for (const [width, height] of [[320, 568], [360, 640], [375, 667]]) {
    await check(`a whole error message is in view ${place} at ${width} pixels`, async (page) => {
      await prepare(page);
      const body = `${JSON.stringify({ type: 'error', code: 'paywalled', message: words.errors.paywalled })}\n`;
      await page.route('**/api/summarize', (route) => route.fulfill({ contentType: 'application/x-ndjson', body }));
      await page.getByLabel(words.boxLabel).fill('https://example.com/article');
      await go(page);
      await page.waitForFunction(() => document.querySelector('#problem').textContent);
      const [end, edge] = await page.evaluate(() => (
        ['#problem', '#ask'].map((part) => document.querySelector(part).getBoundingClientRect().bottom)
      ));
      assert.ok(end < Math.min(edge, height), `it ends at ${end}, the panel at ${edge} and the screen at ${height}`);
    }, { width, height });
  }
}

await check('Stop ends the work and the box is ready again', async (page) => {
  claude.setReplies([{ content: [], ending: 'silent' }]);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.getByText(words.writing).waitFor();
  const before = claude.requests.at(-1);
  await pause(page);
  await page.getByRole('button', { name: words.stop }).click();
  await page.getByRole('button', { name: words.button }).waitFor();
  assert.equal(await problem(page), '');
  assert.equal(await page.getByLabel(words.boxLabel).inputValue(), TEXT);
  for (let i = 0; i < 50 && !before.hungUp; i += 1) await new Promise((next) => setTimeout(next, 40));
  assert.ok(before.hungUp, 'the request to Claude went on');
});

await check('Stop works at once while a PDF is read, and the next try works', async (page) => {
  let isSlow = true;
  await page.route(/pdf\.worker/, (route) => (isSlow ? null : route.continue())); // At first, its reader never arrives.
  await page.locator('#pdf').setInputFiles(PDF);
  await go(page);
  await page.getByText(words.reading).waitFor();
  await pause(page);
  await page.getByRole('button', { name: words.stop }).click();
  await page.getByRole('button', { name: words.button }).waitFor({ timeout: 2000 });
  assert.equal(await problem(page), '');
  isSlow = false;
  await pause(page);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  assert.equal(await page.locator('#source').textContent(), PDF.name);
});

await check('right after "Stop", the PDF can be removed', async (page) => {
  await page.route(/pdf\.worker/, () => {}); // Its reader never arrives.
  await page.locator('#pdf').setInputFiles(PDF);
  await go(page);
  await pause(page);
  await page.getByRole('button', { name: words.stop }).click();
  await page.getByRole('button', { name: words.pdfRemove }).click();
  assert.ok(await page.getByLabel(words.boxLabel).isVisible());
});

await check('an empty box and a text that is too long are explained at once', async (page) => {
  const asked = claude.requests.length;
  await go(page);
  assert.equal(await problem(page), words.errors.empty);
  await pause(page);
  await page.getByLabel(words.boxLabel).fill('a '.repeat(summarizer.longestText));
  await go(page);
  assert.match(await problem(page), /600,000 characters/);
  assert.equal(claude.requests.length, asked);
});

await check('a PDF that is too long brings the box back, for the part that is needed', async (page) => {
  const paper = lines(Array(50).fill(TEXT.slice(0, 71)));
  await page.locator('#pdf').setInputFiles({ ...PDF, buffer: makePdf(Array(120).fill(paper)) });
  await go(page);
  await page.waitForFunction(() => document.querySelector('#problem').textContent);
  assert.match(await problem(page), /3\d\d,\d{3} characters/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'input');
  assert.ok(await page.locator('#pick').isVisible());
});

await check('a link can be dragged into the box, and a PDF anywhere on the panel', async (page) => {
  const devtools = await page.context().newCDPSession(page);
  const drag = async (target, data) => {
    const { x, y } = await page.locator(target).boundingBox();
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await devtools.send('Input.dispatchDragEvent', { type, x: x + 9, y: y + 9, data: { items: [], dragOperationsMask: 1, ...data } });
    }
  };
  await drag('#input', { items: [{ mimeType: 'text/plain', data: 'https://example.com/article' }] });
  assert.equal(await page.getByLabel(words.boxLabel).inputValue(), 'https://example.com/article');
  await drag('.intro', { files: [fileURLToPath(import.meta.url)] });
  assert.match(await page.locator('#chosen-name').textContent(), /\.check\.js/);
});

await check('a PDF that is dropped while the work goes on changes nothing', async (page) => {
  claude.setReplies([{ content: [], ending: 'silent' }]);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.getByText(words.writing).waitFor();
  const isLeftToTheBrowser = await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['%PDF'], 'late.pdf'));
    return document.querySelector('#input').dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  });
  assert.equal(isLeftToTheBrowser, false);
  assert.ok(await page.getByText(words.writing).isVisible());
  assert.ok(await page.locator('#chosen').isHidden());
});

await check('a double tap counts once', async (page) => {
  await letPanelsScroll(page);
  const doubleTap = async (button) => {
    const { x, y, width, height } = await page.locator(button).boundingBox();
    for (let i = 0; i < 2; i += 1) await page.mouse.click(x + width / 2, y + height / 2);
    await pause(page);
  };
  const state = () => page.evaluate(() => document.documentElement.dataset.tool);
  let choosers = 0;
  page.on('filechooser', () => { choosers += 1; });

  claude.setReplies([{ content: [], ending: 'silent' }]);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await doubleTap('#go');
  assert.equal(await state(), 'working');
  await doubleTap('#go');
  assert.equal(await state(), 'idle');

  claude.setReplies(['honey-bees']);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  await page.locator('#again').scrollIntoViewIfNeeded();
  await doubleTap('#again');
  assert.equal(await problem(page), '');
  assert.equal(choosers, 0, 'the second tap opened the list of files');
}, { width: 360, height: 640 });

await check('Enter counts once, twice in a row or held down', async (page) => {
  let asked = 0;
  await page.route('**/api/summarize', () => { asked += 1; }); // This request never gets an answer.
  const box = page.getByLabel(words.boxLabel);
  await box.fill('https://example.com/article');
  await box.focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 3; i += 1) {
    await pause(page);
    await page.keyboard.down('Enter');
  }
  await page.keyboard.up('Enter');
  assert.equal(asked, 1);
  await page.getByRole('button', { name: words.stop }).click();

  await pause(page);
  await page.getByRole('button', { name: words.button }).focus();
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.down('Enter');
    await pause(page);
  }
  await page.keyboard.up('Enter');
  assert.equal(asked, 2);
  assert.ok(await page.getByRole('button', { name: words.stop }).isVisible());
});

await check('Enter starts a new line in a text, and Ctrl+Enter sends it', async (page) => {
  const box = page.getByLabel(words.boxLabel);
  await box.fill(TEXT);
  await box.press('End');
  await box.press('Enter');
  assert.ok((await box.inputValue()).includes('\n'));
  await box.press('Control+Enter');
  await page.locator('#bullets li').first().waitFor();
});

await check('"Summarize something else" empties the box and stays with the tool', async (page) => {
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.getByRole('button', { name: words.another }).click();
  assert.equal(await page.getByLabel(words.boxLabel).inputValue(), '');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'input');
  assert.ok(await page.locator('#summary').isHidden());
  assert.ok(await page.getByLabel(words.boxLabel).isVisible());
});

for (const [place, prepare] of [['on the calm page', () => {}], ['over the moving galaxy', letPanelsScroll]]) {
  await check(`every list opens at its title ${place}`, async (page) => {
    await prepare(page);
    // Safari doesn't move the view along when something above it disappears.
    await page.addStyleTag({ content: '* { overflow-anchor: none; }' });
    for (const list of ['first', 'second']) {
      await page.getByLabel(words.boxLabel).fill(TEXT);
      await go(page);
      await page.locator('#bullets li').first().waitFor();
      const { y } = await page.locator('#summary-title').boundingBox();
      assert.ok(y >= 0 && y < 200, `the title of the ${list} list is at ${y}`);
      // This button is at the end of the list, so the list is scrolled now.
      await page.getByRole('button', { name: words.another }).click();
      await pause(page);
    }
  });
}

await check('near misses and notes are shown honestly', async (page) => {
  claude.setReplies(['honey-bees-27']);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  assert.equal(await page.locator('#note').textContent(), 'Claude gave 27 points this time, not 30.');
  await page.getByRole('button', { name: words.another }).click();
  await pause(page);
  claude.setReplies(['library-hours']);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  assert.ok((await page.locator('#note').textContent()).length > 10);
});

await check('HTML in an answer is shown as plain text', async (page) => {
  const bad = '<img src=x onerror="document.title=\'hacked\'">';
  claude.setReplies([{ content: [{ type: 'text', text: `${bad}\n${Array.from({ length: 30 }, (_, i) => `- ${i} ${bad}`).join('\n')}` }] }]);
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.locator('#bullets li').first().waitFor();
  assert.equal(await page.locator('#summary img').count(), 0);
  assert.ok((await page.locator('#bullets li').first().textContent()).includes(bad));
  assert.notEqual(await page.title(), 'hacked');
});

await check('when the connection is lost, it says so', async (page) => {
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await page.context().setOffline(true);
  await go(page);
  await page.waitForFunction(() => document.querySelector('#problem').textContent);
  assert.equal(await problem(page), words.errors.offline);
}, { allow: /ERR_INTERNET_DISCONNECTED/ });

await check('after choosing a PDF, the keyboard goes on to the next button', async (page) => {
  const next = () => page.evaluate(() => {
    const { activeElement: button } = document;
    return {
      id: button.id,
      says: document.getElementById(button.getAttribute('aria-describedby'))?.textContent,
      hasFrame: getComputedStyle(button).outlineStyle !== 'none',
    };
  });
  const says = words.pdfReady.replace('{name}', PDF.name);
  await page.locator('#pdf').focus();
  let [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Space')]);
  await chooser.setFiles(PDF);
  assert.deepEqual(await next(), { id: 'go', says, hasFrame: true });

  // With the mouse, no frame appears around the button.
  await page.getByRole('button', { name: words.pdfRemove }).click();
  [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByText(words.pdfButton, { exact: true }).click()]);
  await chooser.setFiles(PDF);
  assert.deepEqual(await next(), { id: 'go', says, hasFrame: false });
});

await check('a connection that goes silent is given up, but not because the device slept', async (page) => {
  await page.route('**/api/summarize', () => {}); // This request never gets an answer.
  await page.getByLabel(words.boxLabel).fill(TEXT);
  await go(page);
  await page.clock.fastForward('02:00:00'); // Like the lid of a laptop, this only lets every timer ring once.
  assert.ok(await page.getByText(words.reading).isVisible());
  await page.clock.runFor('02:00');
  await page.waitForFunction(() => document.querySelector('#problem').textContent);
  assert.equal(await problem(page), words.errors.timeout);
});

await check('offline, a PDF says so as well', async (page) => {
  await page.locator('#pdf').setInputFiles(PDF);
  await page.context().setOffline(true);
  await go(page);
  await page.waitForFunction(() => document.querySelector('#problem').textContent);
  assert.equal(await problem(page), words.errors.offline);
}, { allow: /ERR_INTERNET_DISCONNECTED/ });

for (const [part, address] of [['its reader', /pdf\.worker/], ['a table of letters', /\/cmaps\//]]) {
  await check(`a PDF says so when ${part} can't be loaded, and works at the next try`, async (page) => {
    let isDown = true;
    await page.route(address, (route) => (isDown ? route.abort() : route.continue()));
    // The last line says "日本語の文章です。" in a font that needs such a table.
    const japanese = { text: Buffer.from('93fa967b8cea82cc95b68fcd82c582b78142', 'hex'), font: 'japanese', x: 72, y: 300 };
    await page.locator('#pdf').setInputFiles({ ...PDF, buffer: makePdf([[...lines(Array(8).fill(TEXT.slice(0, 71))), japanese]]) });
    await go(page);
    await page.waitForFunction(() => document.querySelector('#problem').textContent);
    assert.equal(await problem(page), words.errors.not_loaded);
    isDown = false;
    await pause(page);
    await go(page);
    await page.locator('#bullets li').first().waitFor();
    assert.ok(claude.requests.at(-1).body.messages[0].content.includes('日本語の文章です。'));
  }, { allow: /ERR_FAILED/ });
}

// Older browsers skip what they don't know, so here the page gets a style sheet with words that nobody knows.
for (const [year, forget] of [
  [2023, (css) => css.replace(/\) ?text(?=[;})])/g, ') unknown')],
  [2022, (css) => css.replaceAll('color-mix(', 'unknown(')],
]) {
  await check(`a browser from ${year} shows headlines, a dark panel and a gold button`, async (page) => {
    await page.route('**/*.css', async (route) => {
      const response = await route.fetch();
      const css = await response.text();
      assert.notEqual(forget(css), css);
      await route.fulfill({ response, body: forget(css) });
    });
    await page.reload();
    const parts = await page.evaluate(() => ['.panel', '.panel h2', '.main'].map((part) => {
      const { color, backgroundColor, backgroundImage } = getComputedStyle(document.querySelector(part));
      const isClear = 'rgba(0, 0, 0, 0)';
      return { part, hasWords: color !== isClear, hasBackground: backgroundColor !== isClear || backgroundImage !== 'none' };
    }));
    assert.deepEqual(parts, [
      { part: '.panel', hasWords: true, hasBackground: true },
      { part: '.panel h2', hasWords: true, hasBackground: false },
      { part: '.main', hasWords: true, hasBackground: true },
    ]);
  });
}

await check('a visitor can make one summary after another', async (page) => {
  for (let i = 0; i < 25; i += 1) {
    await page.getByLabel(words.boxLabel).fill(TEXT);
    await go(page);
    await page.locator('#bullets li').first().waitFor();
    assert.equal(await page.locator('#bullets li').count(), 30);
    assert.doesNotMatch(await page.locator('body').innerText(), /limit|left today|tomorrow/i);
    await page.getByRole('button', { name: words.another }).click();
    await pause(page);
  }
});

for (const width of [320, 390, 768, 1440]) {
  await check(`nothing sticks out sideways at ${width} pixels, not even a long word`, async (page) => {
    const name = 'Quarterly_Report_2025_Final_Version_reviewed_by_finance_v7.pdf';
    claude.setReplies([answerWith([name, ...Array(30).fill(`- ${name}`)].join('\n'))]);
    await page.locator('#pdf').setInputFiles({ ...PDF, name });
    await go(page);
    await page.locator('#bullets li').first().waitFor();
    const extra = await page.evaluate(() => (
      ['html', '#summary'].map((part) => document.querySelector(part)).map((part) => part.scrollWidth - part.clientWidth)
    ));
    assert.deepEqual(extra, [0, 0]);
  }, { width });
}

await browser.close();
await site.close();
await claude.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exitCode = failed ? 1 : 0;
