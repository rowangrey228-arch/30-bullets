import assert from 'node:assert/strict';
import { after, beforeEach, mock, test } from 'node:test';
import settings from '../../settings.js';
import { readSource } from '../../server/reader/index.js';
import { watchVideo } from '../../server/reader/watch-video.js';
import { startFakeGemini } from '../helpers/fake-gemini.js';

const VIDEO = 'https://www.youtube.com/watch?v=WZyRbnpGyzQ';
const gemini = await startFakeGemini();
process.env.GEMINI_API_URL = gemini.url;
after(() => gemini.close());

let log;
beforeEach(() => {
  process.env.GEMINI_API_KEY = 'secret-test-key';
  gemini.setReplies(['moon-speech']);
  gemini.requests.length = 0;
  mock.restoreAll();
  log = mock.method(console, 'error', () => {});
});

const watch = (options) => watchVideo(VIDEO, { onStage: () => {}, pace: { waits: [1], giveUp: 5000 }, ...options });
const logged = () => log.mock.calls.map(({ arguments: [line] }) => line).join('\n');

test('a YouTube link becomes notes, and only the link goes to Google', async () => {
  const stages = [];
  const source = await readSource('https://youtu.be/WZyRbnpGyzQ?si=abc123&t=42', { onStage: (stage) => stages.push(stage) });
  assert.equal(source.kind, 'youtube');
  assert.equal(source.title, "President Kennedy's Speech at Rice University");
  assert.equal(source.url, VIDEO);
  assert.match(source.text, /^President Kennedy says/);
  assert.match(source.text, /because it is there/i);
  assert.deepEqual(stages, ['watching']);

  const [{ path, headers, body }] = gemini.requests;
  assert.equal(path, '/v1beta/interactions');
  assert.equal(headers['x-goog-api-key'], 'secret-test-key');
  assert.equal(body.model, settings.summarizer.geminiModel);
  assert.equal(body.background, true);
  assert.deepEqual(body.input[0], { type: 'video', uri: VIDEO, processing: 'auto' });
  assert.match(body.input[1].text, /detailed notes/);
});

test('every form of a YouTube link leads to the same video', async () => {
  for (const link of [
    'https://m.youtube.com/watch?feature=share&v=WZyRbnpGyzQ',
    'youtube.com/shorts/WZyRbnpGyzQ',
    'https://www.youtube.com/live/WZyRbnpGyzQ?feature=share',
    'https://www.youtube-nocookie.com/embed/WZyRbnpGyzQ',
    'https://www.google.com/url?q=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DWZyRbnpGyzQ&sa=D',
  ]) {
    process.env.GEMINI_API_KEY = '';
    // Without a key it stops right before the call, which is enough to see the link was understood.
    await assert.rejects(readSource(link), { code: 'video_off' }, link);
  }
});

test('channels, playlists and broken video links are explained', async () => {
  for (const [link, code] of [
    ['https://www.youtube.com/@NASA', 'not_a_video'],
    ['https://www.youtube.com/playlist?list=PL12345', 'not_a_video'],
    ['https://www.youtube.com/', 'not_a_video'],
    ['https://youtu.be/tooshort', 'broken_link'],
  ]) await assert.rejects(readSource(link), { code }, link);
  assert.equal(gemini.requests.length, 0);
});

test('notes on a long video, which Gemini looks through in parts, count as watched', async () => {
  gemini.setReplies(['long-video']);
  const { title, text } = await watch();
  assert.equal(title, 'How to sharpen a kitchen knife');
  assert.match(text, /15 degrees/);
});

test('notes that Gemini wrote without watching are refused', async () => {
  for (const reply of ['never-watched', 'cannot-watch']) {
    gemini.setReplies([reply]);
    await assert.rejects(watch(), { code: 'video_unreadable' }, reply);
  }
});

test('notes that were cut off are never used', async () => {
  gemini.setReplies(['cut-off']);
  await assert.rejects(watch(), { code: 'video_too_long' });
});

test('a private video is not blamed on the owner of the site', async () => {
  for (const reply of ['error-private-video', 'failed-private-video']) {
    gemini.setReplies([reply]);
    await assert.rejects(watch(), { code: 'video_unreadable' }, reply);
  }
});

test('a used-up free limit says to try later, without trying again', async () => {
  for (const [reply, requests] of [['failed-quota', 3], ['error-too-many-requests', 1]]) {
    gemini.setReplies([reply]);
    gemini.requests.length = 0;
    await assert.rejects(watch(), { code: 'video_busy' }, reply);
    assert.equal(gemini.requests.length, requests, reply);
  }
});

test('a hiccup at Google is tried again', async () => {
  for (const reply of ['error-server', 'failed-for-a-moment']) {
    gemini.setReplies([reply, 'moon-speech']);
    assert.match((await watch()).title, /Rice University/, reply);
  }
  gemini.setReplies(['error-server']);
  await assert.rejects(watch(), { code: 'video_busy' });
});

test('what only the owner can fix is explained in the log, without the key', async () => {
  for (const [reply, advice] of [
    ['error-bad-key', /make a new key at https:\/\/aistudio\.google\.com\/apikey/],
    ['error-not-verified', /scan the code there with your phone, which costs nothing.*verify\?project=/],
    ['error-unknown-model', /correct geminiModel in settings\.js/],
  ]) {
    gemini.setReplies([reply]);
    await assert.rejects(watch(), { code: 'owner_fix' }, reply);
    assert.match(logged(), advice);
  }
  assert.doesNotMatch(logged(), /secret-test-key/);
});

test('work stops at Google when the visitor stops or it takes too long', async () => {
  gemini.setReplies(['never-done']);
  const visitor = new AbortController();
  setTimeout(() => visitor.abort(), 50);
  await assert.rejects(watch({ signal: visitor.signal }), { name: 'AbortError' });
  assert.match(gemini.requests.at(-1).path, /\/cancel$/);

  gemini.requests.length = 0;
  await assert.rejects(watch({ pace: { waits: [1], giveUp: 50 } }), { code: 'video_too_long' });
  assert.match(gemini.requests.at(-1).path, /\/cancel$/);
});
