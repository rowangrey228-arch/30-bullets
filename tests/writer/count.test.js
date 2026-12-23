import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { writeSummary } from '../../server/writer/index.js';
import settings from '../../settings.js';
import { answerWith, savedAnswer, startFakeClaude } from '../helpers/fake-claude.js';

const source = { title: 'The dance of the bees', text: 'A long article about bees.' };

let claude;
before(async () => {
  claude = await startFakeClaude();
  process.env.CLAUDE_API_URL = claude.url;
  process.env.ANTHROPIC_API_KEY = 'test-key';
});
beforeEach(() => { claude.requests.length = 0; });
after(() => claude.close());

async function summarize(...replies) {
  claude.setReplies(replies);
  const stages = [];
  const summary = await writeSummary(source, { onStage: (stage) => stages.push(stage) });
  return { ...summary, count: summary.bullets.length, stages };
}

const once = ['writing'];
const twice = ['writing', 'checking'];
const reminderIn = (request) => request.body.messages[0].content.match(/Reminder: .*/)?.[0];

test('30 bullets are right the first time', async () => {
  const { title, bullets, note, complete, stages } = await summarize('honey-bees');
  assert.equal(title, 'How honey bees tell each other where to find food');
  assert.equal(bullets.length, 30);
  assert.equal(bullets[8], '1973 was the year von Frisch shared the Nobel Prize in Physiology or Medicine with Konrad Lorenz and Nikolaas Tinbergen.');
  assert.deepEqual({ note, complete, stages }, { note: null, complete: true, stages: once });
  assert.equal(claude.requests.length, 1);
  assert.equal(reminderIn(claude.requests[0]), undefined);
});

test('12 bullets with a note are right too', async () => {
  const { count, note, complete, stages } = await summarize('library-hours');
  assert.deepEqual({ count, complete, stages }, { count: 12, complete: true, stages: once });
  assert.match(note, /^The notice has only 12/);
});

test('27 bullets get one more try with a reminder', async () => {
  const { count, complete, stages } = await summarize('honey-bees-27', 'honey-bees');
  assert.deepEqual({ count, complete, stages }, { count: 30, complete: true, stages: twice });
  const [first, second] = claude.requests;
  assert.match(reminderIn(second), /had 27 separate points/);
  assert.deepEqual(second.body.system, first.body.system);
});

test('33 bullets get one more try too', async () => {
  const { count, complete } = await summarize('honey-bees-33', 'honey-bees');
  assert.deepEqual({ count, complete }, { count: 30, complete: true });
});

test('a note only excuses fewer than 30', async () => {
  const { count, stages } = await summarize(answerWith(`${savedAnswer('honey-bees-33')}\n\nNote: There was more.`), 'honey-bees');
  assert.deepEqual({ count, stages }, { count: 30, stages: twice });
});

test('there is never a third try, and a near miss says so', async () => {
  const { count, note, complete, stages } = await summarize('honey-bees-27');
  assert.deepEqual({ count, note, complete, stages }, { count: 27, note: null, complete: false, stages: twice });
  assert.equal(claude.requests.length, 2);
});

test('after two near misses the closest one wins', async () => {
  const twenty = answerWith(savedAnswer('honey-bees').split('\n').slice(0, 22).join('\n'));
  assert.equal((await summarize('honey-bees-27', twenty)).count, 27);
  assert.equal((await summarize(twenty, 'honey-bees-33')).count, 33);
  assert.equal((await summarize('no-bullets', twenty)).count, 20);
});

test('a second try with fewer bullets and a note is right, even if the first was closer', async () => {
  const { count, complete } = await summarize('honey-bees-27', 'library-hours');
  assert.deepEqual({ count, complete }, { count: 12, complete: true });
});

test('repeated bullets do not count towards 30', async () => {
  const lines = savedAnswer('honey-bees').split('\n');
  const repeats = answerWith([...lines.slice(0, 30), lines[2], lines[3]].join('\n'));
  const { count, complete } = await summarize(repeats, 'honey-bees');
  assert.deepEqual({ count, complete }, { count: 30, complete: true });
  assert.match(reminderIn(claude.requests[1]), /had 28 separate points/);
  assert.equal((await summarize(repeats)).count, 28);
});

test('no bullets twice is a failure that cost money', async () => {
  await assert.rejects(summarize('no-bullets'), { code: 'claude_failed', billed: true });
  assert.equal(claude.requests.length, 2);
});

test('an answer that was cut off is never shown', async () => {
  for (const stop_reason of ['max_tokens', 'model_context_window_exceeded']) {
    const cutOff = answerWith(savedAnswer('honey-bees'), { stop_reason });
    claude.requests.length = 0;
    assert.equal((await summarize(cutOff, 'honey-bees-27')).count, 27);
    assert.match(reminderIn(claude.requests[1]), /was cut off/);
    assert.equal((await summarize('honey-bees-27', cutOff)).count, 27);
    await assert.rejects(summarize(cutOff), { code: 'claude_failed', billed: true });
  }
});

test('if the second try fails, a near miss from the first is still shown', async () => {
  const { count, complete } = await summarize('honey-bees-27', 'error-overloaded');
  assert.deepEqual({ count, complete }, { count: 27, complete: false });
  assert.equal((await summarize('honey-bees-33', 'declined')).count, 33);
});

test('if the second try fails and the first was useless, the first still cost money', async () => {
  await assert.rejects(summarize('no-bullets', 'error-overloaded'), { code: 'claude_busy', billed: true });
});

test('an answer without a title gets the one of the source', async () => {
  const bullets = savedAnswer('honey-bees').split('\n').slice(2).join('\n');
  assert.equal((await summarize(answerWith(bullets))).title, 'The dance of the bees');
  assert.equal((await writeSummary({ title: null, text: 'Bees.' })).title, settings.words.pastedText);
  assert.equal((await writeSummary({ title: null, text: 'Bees.', url: 'https://bees.example/a' })).title, 'bees.example');
});

test('one fake Claude can answer several sources', async () => {
  claude.setReplies(['honey-bees']);
  claude.setReplies(['coffee'], 'Kaldi');
  claude.setReplies(['library-hours'], 'Mill Street');
  const [coffee, library, bees] = await Promise.all([
    writeSummary({ title: null, text: 'A goatherd named Kaldi saw his goats dance.' }),
    writeSummary({ title: 'Mill Street', text: 'New opening hours.' }),
    writeSummary(source),
  ]);
  assert.match(coffee.title, /coffee/);
  assert.match(library.title, /Library/);
  assert.match(bees.title, /honey bees/);
});
