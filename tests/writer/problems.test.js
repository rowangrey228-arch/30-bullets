import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { writeSummary } from '../../server/writer/index.js';
import settings from '../../settings.js';
import { answerWith, savedAnswer, startFakeClaude } from '../helpers/fake-claude.js';

const source = { title: 'Bees', text: 'A private text about bees.' };
const answer = savedAnswer('honey-bees');
const half = answer.slice(0, 1000);

let claude;
before(async () => {
  claude = await startFakeClaude();
  process.env.CLAUDE_API_URL = claude.url;
});
beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  claude.requests.length = 0;
});
after(() => claude.close());

function summarize(...replies) {
  claude.setReplies(replies);
  return writeSummary(source);
}

/** Does the work, checks how it fails and returns the lines written to the host's log. */
async function fails(t, work, expected) {
  const log = t.mock.method(console, 'error', () => {});
  await assert.rejects(work, { name: 'SiteError', ...expected });
  const lines = log.mock.calls.map((call) => call.arguments.join(' '));
  log.mock.restore();
  return lines;
}

test('problems only the owner can fix put one line in the log', async (t) => {
  for (const [reply, advice] of [
    ['error-bad-key', /ANTHROPIC_API_KEY/],
    ['error-no-permission', /isn't allowed to use/],
    ['error-unknown-model', new RegExp(`'${settings.summarizer.claudeModel}'.*settings\\.js`)],
    ['error-bad-setting', /effort in settings\.js.*Input should be/],
    [{ status: 403, body: { type: 'error', error: { type: 'permission_error', message: 'Not\nyou.' } } }, /Not you\.$/],
    [{ status: 403, body: 'a page from something in between' }, /answer: 403$/],
  ]) {
    const lines = await fails(t, () => summarize(reply), { code: 'owner_fix', billed: false });
    assert.equal(lines.length, 1);
    assert.match(lines[0], advice);
    assert.doesNotMatch(lines[0], /test-key|private text|\n/);
  }
});

test('a rejected key gets the likely reason, and is never shown', async (t) => {
  for (const [key, reason] of [
    ['sk-ant-api03-R2D2abcd...igAA', /shortened one/],
    ['sk-ant-api03-R2D2abcd…igAA', /shortened one/],
    ['sk-ant-api03-R2D2 abcd', /strange character/],
    ['sk-ant-admin01-R2D2abcd', /Admin key/],
    ['R2D2abcd', /start with sk-ant-/],
    ['sk-ant-api03-R2D2abcd', /deleted, has expired, or a part is missing/],
  ]) {
    process.env.ANTHROPIC_API_KEY = key;
    const [line] = await fails(t, () => summarize('error-bad-key'), { code: 'owner_fix', billed: false });
    assert.match(line, reason);
    assert.doesNotMatch(line, /R2D2|abcd|igAA/);
  }
  const noWorkspace = { type: 'invalid_request_error', message: 'anthropic-workspace-id header is required.' };
  const [line] = await fails(t, () => summarize({ status: 400, body: { type: 'error', error: noWorkspace } }), { code: 'owner_fix' });
  assert.match(line, /Default workspace/);
});

test('every way of running out of money is recognised', async (t) => {
  for (const reply of [
    'error-own-limit', 'error-no-credit', 'error-monthly-cap',
    { status: 402, body: { type: 'error', error: { type: 'billing_error', message: 'Check your payment details.' } } },
  ]) {
    assert.deepEqual(await fails(t, () => summarize(reply), { code: 'out_of_budget', billed: false }), []);
  }
  claude.requests.length = 0;
  await fails(t, () => summarize('error-own-limit'), { code: 'out_of_budget' });
  assert.equal(claude.requests.length, 1, 'asking again would be pointless');
});

test('a busy Claude is asked three times', async (t) => {
  for (const reply of ['error-too-many-requests', 'error-overloaded', 'error-server']) {
    claude.requests.length = 0;
    await fails(t, () => summarize(reply), { code: 'claude_busy', billed: false });
    assert.equal(claude.requests.length, 3, reply);
  }
  assert.equal((await summarize('error-overloaded', 'honey-bees')).complete, true);
});

test('a visitor never waits long for a busy Claude', async (t) => {
  const error = { type: 'rate_limit_error', message: 'Slow down.' };
  const comeBackLater = { status: 429, headers: { 'retry-after': '40' }, body: { type: 'error', error } };
  await fails(t, () => summarize(comeBackLater), { code: 'claude_busy', billed: false });
  assert.equal(claude.requests.length, 1);
});

test('a connection that drops halfway probably cost money', async (t) => {
  await fails(t, () => summarize(answerWith(half, { ending: 'dropped' })), { code: 'claude_busy', billed: true });
  assert.equal(claude.requests.length, 1);
});

test('Anthropic does not charge for an answer that fails on its side', async (t) => {
  const overloaded = answerWith(half, { error: { type: 'overloaded_error', message: 'Overloaded' } });
  await fails(t, () => summarize(overloaded), { code: 'claude_busy', billed: false });
});

test('an answer stopped by a content filter counts as declined', async (t) => {
  const error = { type: 'invalid_request_error', message: 'Output blocked by content filtering policy' };
  await fails(t, () => summarize(answerWith(half, { error })), { code: 'claude_declined' });
  assert.deepEqual(await fails(t, () => summarize({ status: 400, body: { type: 'error', error } }), { code: 'claude_declined' }), []);
});

test('a refusal is explained, and says when it cost money', async (t) => {
  const refusal = (category, text) => ({
    content: text ? [{ type: 'text', text }] : [],
    stop_reason: 'refusal',
    stop_details: { type: 'refusal', category, explanation: null },
  });
  for (const [reply, billed] of [
    ['declined', false], [refusal('cyber'), false], [refusal(null), false], [refusal('bio'), true], [refusal('cyber', half), true],
  ]) {
    await fails(t, () => summarize(reply), { code: 'claude_declined', billed });
  }
  assert.equal(claude.requests.length, 5, 'a refusal is final');
});

test('when another model takes over halfway, both halves make one answer', async () => {
  const takeOver = {
    type: 'fallback',
    from: { model: 'claude-sonnet-5-6' },
    to: { model: 'claude-sonnet-5-5' },
    trigger: { type: 'refusal', category: 'bio' },
  };
  const { content: [thinking] } = answerWith('');
  const { bullets, title } = await summarize({
    content: [thinking, { type: 'text', text: half }, takeOver, thinking, { type: 'text', text: answer.slice(1000) }],
  });
  assert.equal([title, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'), answer);
  assert.equal(claude.requests.length, 1);
});

test('if the fallback setting is withdrawn, summaries still work without it', async () => {
  assert.equal((await summarize('error-no-fallbacks', 'honey-bees')).complete, true);
  const [first, second] = claude.requests;
  const { fallbacks, ...rest } = first.body;
  assert.equal(fallbacks, 'default');
  assert.deepEqual(Object.keys(second.body), Object.keys(rest));
  assert.equal(second.headers['anthropic-beta'], undefined);
});

test('a text that is too long for the model says how much fits', async (t) => {
  claude.setReplies(['error-too-long']);
  const text = 'x'.repeat(3_300_000);
  await fails(t, () => writeSummary({ title: null, text }), {
    code: 'too_long', billed: false, values: { length: 3_300_000, limit: 2_999_000 },
  });
});

test('without a usable key, nothing is sent', async (t) => {
  for (const key of [undefined, '', '  ']) {
    if (key === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = key;
    assert.deepEqual(await fails(t, () => writeSummary(source), { code: 'not_set_up', billed: false }), []);
  }
  process.env.ANTHROPIC_API_KEY = 'sk-half…a-key';
  const [line] = await fails(t, () => writeSummary(source), { code: 'owner_fix', billed: false });
  assert.match(line, /ANTHROPIC_API_KEY/);
  assert.doesNotMatch(line, /sk-half/);
  assert.equal(claude.requests.length, 0);
});

test('slips while pasting the key do no harm', async () => {
  for (const pasted of [' test-key\n', '"test-key"', 'ANTHROPIC_API_KEY=test-key', "ANTHROPIC_API_KEY = 'test-key'"]) {
    process.env.ANTHROPIC_API_KEY = pasted;
    await summarize('honey-bees');
    assert.equal(claude.requests.at(-1).headers.authorization, 'Bearer test-key');
  }
});

async function until(ready) {
  for (let tries = 0; !ready(); tries += 1) {
    assert.ok(tries < 400, 'waited two seconds for nothing');
    await wait(5);
  }
}

test('stopping halfway ends the request at once and lets the abort error through', async () => {
  const stop = new AbortController();
  const stages = [];
  claude.setReplies([answerWith(half, { ending: 'silent' })]);
  const work = writeSummary(source, { signal: stop.signal, onStage: (stage) => stages.push(stage) });
  work.catch(() => {});
  await until(() => claude.requests.length === 1);
  await wait(30);
  stop.abort();
  await assert.rejects(work, { name: 'APIUserAbortError', billed: true });
  await until(() => claude.requests[0].hungUp);
  assert.deepEqual(stages, ['writing']);
  assert.equal(claude.requests.length, 1);
});

test('stopping during the second try does not bring back the first answer', async () => {
  const stop = new AbortController();
  claude.setReplies(['honey-bees-27', answerWith(half, { ending: 'silent' })]);
  const work = writeSummary(source, { signal: stop.signal });
  work.catch(() => {});
  await until(() => claude.requests.length === 2);
  stop.abort();
  await assert.rejects(work, { name: 'APIUserAbortError', billed: true });
});

test('when time runs out during the second try, the near miss from the first is shown', async () => {
  const time = new AbortController();
  claude.setReplies(['honey-bees-27', answerWith(half, { ending: 'silent' })]);
  const work = writeSummary(source, { signal: time.signal });
  await until(() => claude.requests.length === 2);
  time.abort(new DOMException('Time is up', 'TimeoutError'));
  const { bullets, complete } = await work;
  assert.equal(bullets.length, 27);
  assert.equal(complete, false);
});

test('stopping before the start costs nothing', async () => {
  await assert.rejects(writeSummary(source, { signal: AbortSignal.abort() }), { name: 'APIUserAbortError', billed: false });
  assert.equal(claude.requests.length, 0);
});
