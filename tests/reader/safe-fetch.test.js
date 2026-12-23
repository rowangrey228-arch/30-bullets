import assert from 'node:assert/strict';
import dns from 'node:dns';
import { afterEach, mock, test } from 'node:test';
import tls from 'node:tls';
import { gzipSync } from 'node:zlib';
import settings from '../../settings.js';
import { readSource } from '../../server/reader/index.js';
import { isPublicAddress } from '../../server/reader/public-address.js';
import { lookUpPublic, startVisit } from '../../server/reader/safe-fetch.js';
import { fakeWeb } from './fake-web.js';

const STORY = `<title>Bees</title><article><h1>Bees</h1><p>${'Bees find their way home by the sun and by landmarks. '.repeat(20)}</p></article>`;

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('only addresses on the open internet count as public', () => {
  for (const address of ['8.8.8.8', '1.1.1.1', '93.184.215.14', '172.15.0.1', '172.32.0.1', '192.167.1.1', '2606:4700::1111', '2a00:1450:4001::200e']) {
    assert.ok(isPublicAddress(address), address);
  }
  for (const address of [
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '127.8.9.1', '169.254.169.254', '172.16.0.1', '172.31.255.255',
    '192.0.0.8', '192.0.2.1', '192.168.1.1', '198.18.0.1', '198.51.100.7', '203.0.113.9', '224.0.0.1', '240.0.0.1',
    '255.255.255.255', '168.63.129.16',
    // The same in IPv6, and IPv4 addresses hidden inside IPv6 ones.
    '::', '::1', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '2001:db8::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8',
    '::7f00:1', '64:ff9b::a00:1', '64:ff9b:1::a00:1', '2002:7f00:1::', '2001:0:a00:1::', '100::1',
    'example.com', '',
  ]) assert.ok(!isPublicAddress(address), address);
});

test('links to private addresses are refused before anything is opened', async () => {
  const web = fakeWeb({});
  for (const link of [
    'http://localhost/', 'localhost:80', 'http://app.localhost/', 'http://printer.local/', 'http://db.internal/', 'http://nas.home.arpa/',
    'http://intranet/', 'http://localhost./', 'http://127.0.0.1/', '127.0.0.1', 'http://10.0.0.1/', 'http://192.168.1.1/admin',
    'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'http://[::ffff:169.254.169.254]/', 'http://[fd00:ec2::254]/',
    // Other ways to write 127.0.0.1.
    'http://2130706433/', 'http://0x7f000001/', 'http://0177.0.0.1/', 'http://127.1/', 'http://127.0.0.1./', 'http://①②⑦.⓪.⓪.①/',
    // Inside services listen on other ports, and names with passwords mislead people.
    'http://example.com:8080/', 'https://example.com:22/', 'https://user:password@example.com/', 'https://example.org@example.com/',
  ]) await assert.rejects(readSource(link, { dispatcher: web.dispatcher }), { code: 'private_address' }, link);
  assert.deepEqual(web.opened, []);
});

test('other kinds of addresses are broken links', async () => {
  const web = fakeWeb({});
  for (const link of ['ftp://example.com/file', 'file:///etc/passwd', 'gopher://example.com/']) {
    await assert.rejects(readSource(link, { dispatcher: web.dispatcher }), { code: 'broken_link' }, link);
  }
  assert.deepEqual(web.opened, []);
});

test('no page can send the reader to a private address', async () => {
  const secret = 'http://169.254.169.254/latest/meta-data/';
  const web = fakeWeb({
    'https://example.com/redirect': { status: 302, headers: { location: secret } },
    'https://example.com/two-steps': { status: 301, headers: { location: '/redirect' } },
    'https://example.com/refresh': `<meta http-equiv="refresh" content="0; url=${secret}">`,
    'https://example.com/amp': `<html amp><link rel="canonical" href="${secret}"><body>${STORY}`,
    'https://example.com/port': { status: 302, headers: { location: 'http://example.com:6379/' } },
    'https://example.com/file': { status: 302, headers: { location: 'file:///etc/passwd' } },
    [secret]: STORY,
  });
  for (const page of ['redirect', 'two-steps', 'refresh', 'amp', 'port']) {
    await assert.rejects(readSource(`https://example.com/${page}`, { dispatcher: web.dispatcher }), { code: 'private_address' }, page);
  }
  await assert.rejects(readSource('https://example.com/file', { dispatcher: web.dispatcher }), { code: 'broken_link' });
  // Google's wrappers can hold any address too.
  await assert.rejects(readSource(`https://www.google.com/url?q=${secret}`, { dispatcher: web.dispatcher }), { code: 'private_address' });
  assert.ok(web.opened.every((address) => address.startsWith('https://example.com/')));
});

test('a name that points to a private address is refused while connecting', async () => {
  // Every name points into the private network here, or has one foot in it.
  for (const found of [
    [{ address: '127.0.0.1', family: 4 }],
    [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.7', family: 4 }],
    [{ address: '::ffff:192.168.0.1', family: 6 }],
  ]) {
    const lookup = mock.method(dns, 'lookup', (name, options, done) => done(null, found));
    // No dispatcher, so this is the real way out, and it stops before it connects.
    await assert.rejects(readSource('https://bees.example/'), { code: 'private_address' });
    assert.equal(lookup.mock.calls.length, 1);
    mock.restoreAll();
  }
});

test('the connection uses the very addresses that were checked', () => {
  let answer = [{ address: '8.8.8.8', family: 4 }, { address: '2606:4700::1111', family: 6 }];
  const lookup = mock.method(dns, 'lookup', (name, options, done) => done(null, answer));
  const ask = (options) => {
    let result;
    lookUpPublic('bees.example', options, (...given) => { result = given; });
    return result;
  };
  assert.deepEqual(ask({ all: true }), [null, answer]);
  assert.deepEqual(ask({}), [null, '8.8.8.8', 4]);
  assert.equal(lookup.mock.calls.length, 2);

  // The name starts to point somewhere else. There is no second question that could miss it.
  answer = [{ address: '127.0.0.1', family: 4 }];
  assert.equal(ask({ all: true })[0].code, 'private_address');
  answer = [];
  assert.equal(ask({ all: true })[0].code, 'private_address');
});

test('the real way out checks every name and keeps to HTTP/1.1', async () => {
  const connect = mock.method(tls, 'connect', () => { throw new Error('Tests never connect'); });
  await assert.rejects(readSource('https://bees.example/'), { code: 'broken_link' });
  const [{ lookup, ALPNProtocols, rejectUnauthorized }] = connect.mock.calls[0].arguments;
  assert.equal(lookup, lookUpPublic);
  assert.deepEqual(ALPNProtocols, ['http/1.1']);
  assert.notEqual(rejectUnauthorized, false);
});

test('a name nobody has is a broken link', async () => {
  mock.method(dns, 'lookup', (name, options, done) => done(Object.assign(new Error('not found'), { code: 'ENOTFOUND' })));
  await assert.rejects(readSource('https://no-such-name.example/'), { code: 'broken_link' });
});

test('the reader gives its own name and nothing about the owner', async () => {
  const web = fakeWeb({ 'https://example.com/': STORY });
  await readSource('https://example.com/', { dispatcher: web.dispatcher });
  const [{ headers, method }] = web.requests;
  assert.equal(method, 'GET');
  assert.equal(headers.get('user-agent'), `Mozilla/5.0 (compatible; ${settings.summarizer.readerName})`);
  for (const name of ['cookie', 'referer', 'from', 'authorization', 'origin', 'x-forwarded-for']) assert.equal(headers.get(name), null, name);
});

test('cookies return to the site that set them, and to no other', async () => {
  const web = fakeWeb({
    'https://www.example.com/a': {
      status: 302,
      headers: { location: 'https://news.example.com/b', 'set-cookie': ['all=1; Domain=.example.com; Path=/; Secure', 'mine=2', 'trick=3; Domain=other.example', 'wide=4; Domain=com'] },
    },
    'https://news.example.com/b': { status: 302, headers: { location: 'https://other.example/c', 'set-cookie': 'all=; Max-Age=0; Domain=example.com' } },
    'https://other.example/c': { status: 302, headers: { location: 'https://www.example.com/d' } },
    'https://www.example.com/d': STORY,
  });
  await readSource('https://www.example.com/a', { dispatcher: web.dispatcher });
  // "wide" may not be shared with every .com address, so it stays with the site that set it.
  assert.deepEqual(web.requests.map(({ headers }) => headers.get('cookie')), [null, 'all=1', null, 'mine=2; trick=3; wide=4']);

  web.requests.length = 0;
  await readSource('https://www.example.com/d', { dispatcher: web.dispatcher });
  assert.equal(web.requests[0].headers.get('cookie'), null, 'cookies are forgotten after each link');
});

test('a site that sends visitors in circles is a broken link', async () => {
  let turn = 0;
  const web = fakeWeb({
    'https://example.com/a': { status: 302, headers: { location: '/a' } },
    'https://example.com/b': () => ({ status: 302, headers: { location: `/b?turn=${turn += 1}` } }),
  });
  await assert.rejects(readSource('https://example.com/a', { dispatcher: web.dispatcher }), { code: 'broken_link' });
  assert.ok(web.opened.length <= 12, `${web.opened.length} requests`);
});

test('a page that is too big is given up early, also when it was packed small', async () => {
  const packed = gzipSync(Buffer.alloc(60_000_000, 'bees '));
  assert.ok(packed.length < 100_000);
  const web = fakeWeb({
    'https://example.com/plain': Buffer.alloc(10_000_001, 'bees '),
    'https://example.com/packed': { body: packed, headers: { 'content-encoding': 'gzip' } },
    'https://example.com/packed.pdf': { type: 'application/pdf', body: gzipSync(Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(41_000_000)])), headers: { 'content-encoding': 'gzip' } },
  });
  for (const page of ['plain', 'packed', 'packed.pdf']) {
    await assert.rejects(readSource(`https://example.com/${page}`, { dispatcher: web.dispatcher }), { code: 'too_big' }, page);
  }
});

test('a busy site that asks for a few seconds gets them, once', async () => {
  const busy = (seconds) => ({ status: 429, body: 'Too many requests', headers: seconds === undefined ? {} : { 'retry-after': seconds } });
  let visits = 0;
  const web = fakeWeb({
    'https://example.com/for-a-moment': () => ((visits += 1) === 1 ? busy('0') : STORY),
    'https://example.com/all-day': busy('0'),
    'https://example.com/try-in-an-hour': busy('3600'),
    'https://example.com/try-on-friday': busy('Fri, 01 Jan 2027 00:00:00 GMT'),
    'https://example.com/go-away': busy(),
    'https://example.com/patient': busy('5'),
  });
  const { text } = await readSource('https://example.com/for-a-moment', { dispatcher: web.dispatcher });
  assert.match(text, /Bees find their way home/);
  assert.equal(visits, 2);

  for (const [page, expected] of [['all-day', 2], ['try-in-an-hour', 1], ['try-on-friday', 1], ['go-away', 1]]) {
    web.requests.length = 0;
    await assert.rejects(readSource(`https://example.com/${page}`, { dispatcher: web.dispatcher }), { code: 'blocked' }, page);
    assert.equal(web.opened.length, expected, page);
  }

  // A visitor who leaves during the pause isn't kept waiting.
  const visitor = new AbortController();
  const reason = new Error('The visitor left');
  setTimeout(() => visitor.abort(reason), 50);
  await assert.rejects(readSource('https://example.com/patient', { dispatcher: web.dispatcher, signal: visitor.signal }), reason);
});

test('a site that never answers is given up after 20 seconds', async () => {
  const web = fakeWeb({});
  mock.method(web.dispatcher, 'dispatch', () => true);
  mock.timers.enable({ apis: ['setTimeout'] });
  const reading = assert.rejects(readSource('https://example.com/', { dispatcher: web.dispatcher }), { code: 'timeout' });
  mock.timers.tick(20_000);
  await reading;
});

test('all the pages behind one link together get 45 seconds', { timeout: 10_000 }, async () => {
  const web = fakeWeb({ 'https://example.com/bees': { status: 302, headers: { location: '/slow' } } });
  const { dispatch } = web.dispatcher;
  const clock = new AbortController();
  const timeout = mock.method(AbortSignal, 'timeout', () => clock.signal);
  mock.timers.enable({ apis: ['setTimeout'] }); // The 20 seconds for a single answer never pass here.
  mock.method(web.dispatcher, 'dispatch', function hang(options, handler) {
    if (options.path !== '/slow') return dispatch.call(this, options, handler);
    setImmediate(() => clock.abort());
    return true;
  });
  await assert.rejects(readSource('https://example.com/bees', { dispatcher: web.dispatcher }), { code: 'timeout' });
  assert.deepEqual(timeout.mock.calls.map((call) => call.arguments), [[45_000]], 'one clock for both pages');
});

test('when the visitor leaves, the reading stops with their reason', async () => {
  const web = fakeWeb({});
  mock.method(web.dispatcher, 'dispatch', () => true);
  const visitor = new AbortController();
  const reading = readSource('https://example.com/', { dispatcher: web.dispatcher, signal: visitor.signal });
  const reason = new Error('The visitor left');
  setTimeout(() => visitor.abort(reason), 20);
  await assert.rejects(reading, reason);

  const { open } = startVisit({ dispatcher: web.dispatcher, signal: visitor.signal });
  await assert.rejects(open('https://example.com/'), reason);
});
