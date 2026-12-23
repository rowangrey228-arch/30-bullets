import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setImmediate as nextMoment } from 'node:timers/promises';
import settings from '../../settings.js';
import { askForSummary } from '../../src/ask.js';

const { errors } = settings.words;
const answer = { type: 'result', title: 'A title', bullets: ['A fact'] };

// Node has no internet connection to tell about.
beforeEach(() => Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }));

/** Asks for a summary over a pretended connection. `send` lets a line arrive, and `wait` lets seconds go by. */
async function ask(t) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let stream;
  t.mock.method(globalThis, 'fetch', async (address, { signal }) => {
    const body = new ReadableStream({ start: (controller) => { stream = controller; } });
    signal.addEventListener('abort', () => stream.error(signal.reason));
    return new Response(body, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8' } });
  });
  const stages = [];
  const visitor = new AbortController();
  const outcome = askForSummary({ input: 'Some text.' }, { signal: visitor.signal, onStage: (stage) => stages.push(stage) })
    .catch((error) => error);
  await nextMoment();
  return {
    outcome,
    stages,
    stop: () => visitor.abort(),
    send: async (line) => { stream.enqueue(new TextEncoder().encode(`${JSON.stringify(line)}\n`)); await nextMoment(); },
    wait: async (seconds) => { t.mock.timers.tick(seconds * 1000); await nextMoment(); },
  };
}

test('as long as the server sends a sign of life, the page waits', async (t) => {
  const { outcome, stages, send, wait } = await ask(t);
  await send({ type: 'stage', stage: 'writing' });
  for (let seconds = 0; seconds < 280; seconds += 10) {
    await wait(10);
    await send({ type: 'ping' });
  }
  await send(answer);
  assert.deepEqual(await outcome, answer);
  assert.deepEqual(stages, ['writing']);
});

test('a connection that goes silent is given up, before and after the first word', async (t) => {
  for (const isFirst of [true, false]) {
    const { outcome, send, wait } = await ask(t);
    if (!isFirst) await send({ type: 'stage', stage: 'writing' });
    await wait(85);
    if (!isFirst) await send({ type: 'ping' });
    await wait(isFirst ? 5 : 90);
    assert.equal((await outcome).message, errors.timeout);
    t.mock.reset();
  }
});

test('Stop is no problem to explain', async (t) => {
  const { outcome, stop } = await ask(t);
  stop();
  assert.equal((await outcome).name, 'AbortError');
});
