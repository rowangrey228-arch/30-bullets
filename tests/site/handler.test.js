import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { SiteError } from '../../server/errors.js';
import { createHandler } from '../../server/handler.js';
import { createLimits } from '../../server/limits.js';
import settings from '../../settings.js';

const memoryOnly = { get: async () => null, set: async () => {} };
const source = { kind: 'article', title: 'A title', text: 'Some text.', url: 'https://example.com/a', skippedPages: 0 };
const summary = { title: 'A title', bullets: Array.from({ length: 30 }, (_, i) => `Fact ${i + 1}`), note: null, complete: true };

let keyBefore;
beforeEach(() => {
  keyBefore = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'dummy';
});
afterEach(() => {
  if (keyBefore === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = keyBefore;
});

function site({ read = async () => source, write = async () => summary } = {}) {
  const handle = createHandler({ read, write, limits: createLimits({ cache: memoryOnly }) });
  return async (body, { signal, headers } = {}) => {
    const response = await handle(new Request('http://site.example/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.5', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal,
    }));
    const text = await response.text();
    return { status: response.status, lines: text.split('\n').filter(Boolean).map((line) => JSON.parse(line)) };
  };
}

test('a summary arrives with its stages, source and how many are left', async () => {
  const ask = site({
    read: async () => source,
    write: async (given, { onStage }) => { onStage('writing'); assert.equal(given.text, source.text); return summary; },
  });
  const { status, lines } = await ask({ input: 'https://example.com/a' });
  assert.equal(status, 200);
  assert.deepEqual(lines.slice(0, -1).map((line) => line.stage), ['reading', 'writing']);
  assert.deepEqual(lines.at(-1), {
    type: 'result',
    ...summary,
    skippedPages: 0,
    source: { kind: 'article', url: 'https://example.com/a', name: null },
    left: settings.summarizer.perVisitorPerDay - 1,
  });
});

test('a problem while reading is explained and costs no summary', async () => {
  let broken = true;
  const ask = site({ read: async () => { if (broken) throw new SiteError('paywalled'); return source; } });
  const { lines } = await ask({ input: 'https://example.com/a' });
  assert.deepEqual(lines.at(-1), {
    type: 'error', code: 'paywalled', message: settings.words.errors.paywalled, pasteInstead: true,
  });
  broken = false;
  assert.equal((await ask({ input: 'https://example.com/a' })).lines.at(-1).left, settings.summarizer.perVisitorPerDay - 1);
});

test('a failed summary is given back only when it cost nothing', async () => {
  const fail = (billed) => Object.assign(new SiteError('claude_busy'), { billed });
  let next = fail(false);
  const ask = site({ write: async () => { if (next) throw next; return summary; } });
  await ask({ input: 'x' });
  next = fail(true);
  await ask({ input: 'x' });
  next = null;
  assert.equal((await ask({ input: 'x' })).lines.at(-1).left, settings.summarizer.perVisitorPerDay - 2);
});

test('surprises are logged for the owner and never shown to the visitor', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { lines } = await site({ read: async () => { throw new Error('secret detail'); } })({ input: 'x' });
  assert.equal(lines.at(-1).code, 'unknown');
  assert.doesNotMatch(JSON.stringify(lines), /secret detail/);
  assert.equal(log.mock.callCount(), 1);
});

test('without a Claude key it says so', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const { status, lines } = await site()({ input: 'x' });
  assert.equal(status, 503);
  assert.equal(lines[0].code, 'not_set_up');
});

test('only the owner\'s private preview says what is wrong', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.after(() => { delete process.env.VERCEL_ENV; delete process.env.CLAUDE_KEY; });
  const broken = site({ read: async () => { throw new TypeError('secret detail'); } });
  const lastLine = async (ask) => (await ask({ input: 'x' })).lines.at(-1);

  process.env.VERCEL_ENV = 'production';
  assert.equal((await lastLine(broken)).forOwner, undefined);
  process.env.VERCEL_ENV = 'preview';
  assert.equal((await lastLine(broken)).forOwner, 'TypeError · secret detail');

  delete process.env.ANTHROPIC_API_KEY;
  assert.match((await lastLine(site())).forOwner, /Preview is ticked/);
  process.env.CLAUDE_KEY = 'x';
  assert.match((await lastLine(site())).forOwner, /under the name CLAUDE_KEY/);
  process.env.VERCEL_ENV = 'production';
  assert.equal((await lastLine(site())).forOwner, undefined);
});

test('requests that make no sense are refused', async () => {
  const ask = site();
  assert.equal((await ask({ input: '  ' })).lines[0].code, 'empty');
  assert.equal((await ask({ input: 5 })).lines[0].code, 'empty');
  assert.equal((await ask('null')).lines[0].code, 'empty');
  assert.equal((await ask({})).lines[0].code, 'empty');
  assert.equal((await ask('{"input": "x')).status, 500);
  assert.equal((await ask({ input: 'x' }, { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await ask({ input: 'x'.repeat(5_000_000) })).lines[0].code, 'too_big');
  const handle = createHandler({ limits: createLimits({ cache: memoryOnly }) });
  assert.equal((await handle(new Request('http://site.example/api/summarize'))).status, 405);
});

test('the text of a chosen PDF is never treated as a link', async () => {
  const ask = site({
    read: async () => assert.fail('opened a link'),
    write: async (given) => { assert.match(given.text, /169\.254/); return summary; },
  });
  const { lines } = await ask({
    input: 'http://169.254.169.254/latest/meta-data/ is an address in this report.',
    file: { name: 'report.pdf', title: 'Report', skippedPages: 2 },
  });
  assert.deepEqual(lines.at(-1).source, { kind: 'pdf', url: null, name: 'report.pdf' });
  assert.equal(lines.at(-1).skippedPages, 2);
});

test('when the visitor leaves, the work stops', async () => {
  const leave = new AbortController();
  let stopped = false;
  const handle = createHandler({
    limits: createLimits({ cache: memoryOnly }),
    read: (input, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => { stopped = true; reject(signal.reason); });
    }),
  });
  const response = await handle(new Request('http://site.example/api/summarize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"input":"x"}', signal: leave.signal,
  }));
  const reader = response.body.getReader();
  await reader.read();
  leave.abort();
  await reader.read().catch(() => {});
  assert.ok(stopped);
});
