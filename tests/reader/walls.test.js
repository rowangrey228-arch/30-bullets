import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSource } from '../../server/reader/index.js';
import { readPage } from '../../server/reader/read-page.js';
import { fakeWeb } from './fake-web.js';

const words = (count) => 'Bees find their way home by the sun and by landmarks. '.repeat(count).trim();
const story = (count = 20) => `<title>Bees</title><article><h1>Bees</h1><p>${words(count)}</p></article>`;
const read = (html, { status = 200, url = 'https://example.com/bees', askedUrl = url } = {}) => readPage({ html, status, url, askedUrl });
const refuses = (html, code, options) => assert.throws(() => read(html, options), { code }, html.slice(0, 200));

test('each kind of failure gets its own explanation', async () => {
  const codes = {
    404: 'broken_link', 410: 'broken_link', 400: 'broken_link', 500: 'broken_link', 503: 'broken_link',
    401: 'needs_login', 402: 'paywalled',
    403: 'blocked', 429: 'blocked', 451: 'blocked', 999: 'blocked',
  };
  for (const [status, code] of Object.entries(codes)) {
    const web = fakeWeb({ 'https://example.com/': { status: Number(status), body: `<h1>Sorry</h1><p>${words(1)}</p>` } });
    await assert.rejects(readSource('https://example.com/', { dispatcher: web.dispatcher }), { code }, status);
  }
});

test('a check for robots is recognized, whatever its number', () => {
  const checks = [
    '<title>Just a moment...</title><div id="cf-content"></div><script>window._cf_chl_opt = {}</script>',
    '<title>Example</title><h1>Are you a robot?</h1><p>To continue, please click the box below to let us know you\'re not a robot.</p>',
    '<title>Access denied</title><p>You don\'t have permission to access this page on this server.</p>',
    '<title>example.com</title><script src="https://geo.captcha-delivery.com/captcha/"></script><p>Please enable JS and disable any ad blocker</p>',
    '<title></title><p>Our systems have detected unusual traffic from your computer network.</p>',
    `<title>Browser verification</title><h1>Checking your browser</h1><p>Please wait a few seconds. We are performing an automatic check. JavaScript and cookies must be enabled in your browser to complete the verification.</p>
      <p>The verification could not be completed. Make sure JavaScript and cookies are enabled, then refresh the page.</p>`,
    `<title>Client Challenge</title><link href="/_fs-ch-1T1wmsGaOgGaSxcX/assets/styles.css" rel="stylesheet"><noscript><p>Please enable JavaScript to proceed.</p></noscript>
      <div role="alert">A required part of this site couldn’t load. This may be due to a browser extension, network issues, or browser settings. Please check your connection, disable any ad blockers, or try using a different browser.</div>`,
    '<title>Bees</title><h1>Automated bot check in progress</h1><p>This should only take a few seconds. If you have issues, please do contact us, we want to learn about any problems.</p>',
    '<title>Bees</title><p>example.com needs to review the security of your connection before proceeding.</p>',
    '<title>Verifying Device</title><p>Verifying your device, please wait</p>',
    `<title>Are you a robot?</title><p>${words(8)}</p>`,
  ];
  for (const html of checks) for (const status of [200, 403, 503]) refuses(html, 'blocked', { status });
  // Some sites answer 402 to programs that didn't buy a license, even for free articles.
  refuses('<title>Payment required</title><p>For content licensing, please contact our sales team.</p>', 'blocked', { status: 402 });
  // This one explains itself at length.
  refuses(`<title>One moment</title><main><h1>One moment</h1><p>${words(20)}</p></main><script id="anubis_challenge" type="application/json">{}</script>`, 'blocked');
  // An article about such checks is still an article, even a short one.
  for (const count of [40, 7]) {
    assert.ok(read(`<article><h1>Are you a robot?</h1><p>${words(count)} The captcha asks: are you a robot? Then it says access denied.</p></article>`).text);
  }
});

test('a page that is gone says so, also on a site that checks for robots', () => {
  const gone = '<title>Page not found | Bees</title><h1>Page not found</h1><p>That page doesn\'t exist here.</p>';
  for (const extra of ['<script src="/_Incapsula_Resource?x=1"></script>', '<form><input type="email"><div class="g-recaptcha"></div></form>']) {
    for (const status of [404, 410]) refuses(gone + extra, 'broken_link', { status });
  }
  refuses('<title>Just a moment...</title><script>window._cf_chl_opt = {}</script>', 'blocked', { status: 404 });
});

test('a login page is never taken for the page behind it', async () => {
  const form = '<title>Example</title><form><input name="user"><input type="password"><p>Welcome back. Log in to see posts from your friends.</p></form>';
  refuses(form, 'needs_login');

  const web = fakeWeb({
    'https://example.com/private': { status: 302, headers: { location: 'https://accounts.example.com/login?next=/private' } },
    'https://accounts.example.com/login?next=/private': story(8),
    'https://example.com/how-to-login': story(8),
  });
  const onlyEmail = `<title>Log in</title><form><input type="email"></form><p>${'By continuing you agree to our terms of service and privacy policy. '.repeat(7)}</p>`;
  refuses(onlyEmail, 'needs_login');
  // A short article about logging in, next to a newsletter form, is not a login page.
  assert.ok(read(`<title>Log in with a fingerprint</title><article><p>${words(8)}</p></article><form><input type="email"></form>`).text);
  await assert.rejects(readSource('https://example.com/private', { dispatcher: web.dispatcher }), { code: 'needs_login' });
  // A page about logging in that was asked for is fine.
  assert.ok(await readSource('https://example.com/how-to-login', { dispatcher: web.dispatcher }));
});

test('a cookie wall is never taken for the page behind it', () => {
  const wall = `<title>Example</title><main><h1>We value your privacy</h1>
    <p>We and our 842 partners store cookies on your device and process personal data such as your IP address, for the purposes of advertising.</p>
    <p>With your consent, we and our partners may use tracking and precise location data. You can change your preferences at any time.</p></main>`;
  refuses(wall, 'blocked');
  refuses(story(8), 'blocked', { url: 'https://consent.example.com/collect?id=1', askedUrl: 'https://example.com/bees' });
  // A policy and an article about cookies use the same words, but there the visitor asked for them.
  const about = (title, count) => `<title>${title}</title><main><h1>${title}</h1><p>${'We store cookies only with your consent. '.repeat(count)}</p></main>`;
  assert.ok(read(about('Privacy policy', 30), { url: 'https://example.com/privacy' }).text);
  refuses(about('Privacy policy', 30), 'blocked');
  for (const page of [about('Bees', 30), about('We value your privacy', 30), about('Privacy policy', 20)]) refuses(page, 'blocked', { url: 'https://example.com/privacy' });
  // A cookie notice next to an article doesn't matter.
  const { text } = read(`<div class="cookie-banner"><p>We use cookies and process personal data. You can change your consent at any time.</p></div>${story()}`);
  assert.doesNotMatch(text, /cookies/);
});

test('pages with nothing to read say so', () => {
  refuses('<title>App</title><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript>', 'no_text');
  refuses('<title>Photos</title><main><h1>Photos</h1><img src="1.jpg"><img src="2.jpg"><a href="/next">Next</a></main>', 'no_text');
  const notice = 'This website requires JavaScript to show its content. Please enable JavaScript in your browser and load the page again. ';
  refuses(`<title>Bees</title><p>${notice.repeat(3)}</p>`, 'no_text');
  assert.ok(read(`<article><h1>JavaScript turns 30</h1><p>JavaScript turns 30 this year. ${words(8)}</p></article>`).text);
  // Web programs such as online notice boards don't know this reader, and say so in whole sentences.
  refuses(`<title>Example</title><main><p>We are no longer supporting this browser, so you'll need to switch to one of our supported browsers to keep using Example.
    We know this can be a pain, and we're sorry for asking you to do it. You can read more about why we no longer support some browsers in our FAQ.</p><p>Learn more</p></main>`, 'no_text');
  refuses(`<title>Example</title><main><p>Your browser was unable to load all of Example's resources. They may have been blocked by your firewall, proxy or browser configuration.</p>
    <p>Press Ctrl+F5 or Ctrl+Shift+R to have your browser try again and if that doesn't work, check out our troubleshooting guide.</p></main>`, 'no_text');
  assert.ok(read(`<article><h1>A browser turns 30</h1><p>The makers of this browser stopped their updates for old computers on Friday. ${words(5)}</p></article>`).text);
  // The page of a scanned book: only the names and sizes of its files.
  const files = Array.from({ length: 80 }, (_, i) => `<p>19033-h/images/i${i}.jpg</p><p>${i}.3K</p>`).join('');
  refuses(`<title>Old book</title><main><h1>Old book</h1><p>by Nora Vale</p>${files}<p>80 files</p></main>`, 'no_text');
  // The start of a longer text is not the text.
  refuses(`<article><h1>Bees</h1><p>${words(4)}</p><p>${words(3).slice(0, -1)}…</p></article>`, 'no_text');
});

test('a page that is gone says so, also when the site pretends that all is well', async () => {
  for (const title of ['404', '404 Not Found', 'Error 404 (Not Found)!!1', 'HTTP 404', '404 – Article not found', 'Example | 404', 'Oops! 404 error', 'Erreur 404', 'Ошибка 404', 'Job not found']) {
    refuses(`<title>${title}</title><article><p>${words(8)}</p></article>`, 'broken_link');
  }
  for (const title of ['Highway 404 closed until Monday', '404 people fined for speeding', 'Bees are back - 404 Media']) {
    assert.ok(read(`<title>${title}</title><article><p>${words(8)}</p></article>`).text, title);
  }
  refuses('<title>Page not found - Example</title><h1>Oops!</h1><p>The page you were looking for has flown away. Try the search or go back to our front page to find something else to read.</p>', 'broken_link');
  const web = fakeWeb({
    'https://example.com/2019/05/an-article-that-is-gone': { status: 301, headers: { location: 'https://www.example.com/' } },
    'https://www.example.com/': story(),
    'https://example.com/en': { status: 302, headers: { location: 'https://www.example.com/' } },
  });
  await assert.rejects(readSource('https://example.com/2019/05/an-article-that-is-gone', { dispatcher: web.dispatcher }), { code: 'broken_link' });
  assert.ok(await readSource('https://example.com/en', { dispatcher: web.dispatcher }));
});

test('files that are not text are the wrong type, whatever they claim to be', async () => {
  const picture = Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'.padEnd(5000, '\0'), 'latin1');
  const web = fakeWeb({
    'https://example.com/photo.png': { type: 'image/png', body: picture },
    'https://example.com/clip.mp4': { type: 'video/mp4', body: picture },
    'https://example.com/song.mp3': { type: 'audio/mpeg', body: picture },
    'https://example.com/files.zip': { type: 'application/zip', body: picture },
    'https://example.com/letter.docx': { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', body: picture },
    'https://example.com/feed': { type: 'application/rss+xml', body: '<rss><channel><title>Bees</title></channel></rss>' },
    'https://example.com/feed.xml': { type: 'text/xml', body: '<?xml version="1.0"?><rss><channel><title>Bees</title></channel></rss>' },
    'https://example.com/data.json': { type: 'application/json', body: '{"bees":30000}' },
    'https://example.com/table.csv': { type: 'text/csv', body: 'bees,30000' },
    'https://example.com/unknown': { type: 'application/octet-stream', body: picture },
    'https://example.com/nameless': { type: '', body: picture },
    'https://example.com/lie.txt': { type: 'text/plain', body: picture },
  });
  for (const address of ['photo.png', 'clip.mp4', 'song.mp3', 'files.zip', 'letter.docx', 'feed', 'feed.xml', 'data.json', 'table.csv', 'unknown', 'nameless', 'lie.txt']) {
    await assert.rejects(readSource(`https://example.com/${address}`, { dispatcher: web.dispatcher }), { code: 'wrong_type' }, address);
  }
});

test('a page with a slip in its type is read all the same', async () => {
  for (const type of ['text/html, charset=iso-8859-1', 'text/html, text/html; charset=iso-8859-1', 'TEXT/HTML;charset=iso-8859-1']) {
    const web = fakeWeb({ 'https://example.com/': { type, body: Buffer.from(story().replaceAll('Bees', 'Bienenstöcke'), 'latin1') } });
    assert.equal((await readSource('https://example.com/', { dispatcher: web.dispatcher })).title, 'Bienenstöcke', type);
  }
});

test('plain text files are read as they are', async () => {
  const web = fakeWeb({
    'https://example.com/bees.txt': { type: 'text/plain', body: `ALL ABOUT BEES\r\n=====\r\n\r\n${words(3)}\r\n\r\n* They fly.\r\n* They dance.` },
    'https://example.com/bees.md': { type: 'text/markdown; charset=utf-8', body: `# All about bees\n\n${words(3)}` },
  });
  const plain = await readSource('https://example.com/bees.txt', { dispatcher: web.dispatcher });
  assert.equal(plain.kind, 'document');
  assert.equal(plain.title, 'ALL ABOUT BEES');
  assert.match(plain.text, /landmarks\.\n\n- They fly\.\n- They dance\.$/);
  assert.equal((await readSource('https://example.com/bees.md', { dispatcher: web.dispatcher })).title, 'All about bees');
});
