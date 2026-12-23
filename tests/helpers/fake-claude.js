// A stand-in for Claude that runs on this computer, so tests cost nothing and need no internet.
//
//   const claude = await startFakeClaude();
//   process.env.CLAUDE_API_URL = claude.url;
//   process.env.ANTHROPIC_API_KEY = 'test-key';
//
//   claude.setReplies(['honey-bees-27', 'honey-bees']);  // one per request, and the last one repeats
//   claude.setReplies(['coffee'], 'Kaldi');              // for sources that mention Kaldi
//   claude.requests;                                     // what was asked so far
//   await claude.close();
//
// A reply is the name of a file in tests/replies/claude/, or an object like the ones in its .json
// files. Without setReplies, every answer is 'honey-bees'.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const REPLIES = new URL('../replies/claude/', import.meta.url);

// If the code ever forgets the fake address, this stops the test from calling the real Claude.
const realFetch = globalThis.fetch;
globalThis.fetch = async (address, options) => {
  const { hostname } = new URL(address.url ?? address);
  if (!['127.0.0.1', 'localhost'].includes(hostname)) throw new Error(`A test tried to reach ${hostname}`);
  return realFetch(address, options);
};

/** The text of a saved answer, such as 'honey-bees'. */
export function savedAnswer(name) {
  return readFileSync(new URL(`${name}.txt`, REPLIES), 'utf8').trimEnd();
}

/**
 * A reply with this text. `more` can change how it ends, for example
 * { stop_reason: 'max_tokens' }, { ending: 'dropped' } or { ending: 'silent' }.
 */
export function answerWith(text, more) {
  return { content: [THINKING, { type: 'text', text }], ...more };
}

// Claude always thinks first, and sends that part empty.
const THINKING = { type: 'thinking', thinking: '', signature: 'EqQBCgIYAhIM1gbcDa9GJwZA2b3hGgxBdjrkzLoky3dl1pkiMOYds' };

export async function startFakeClaude() {
  const requests = [];
  const replies = new Map();

  function setReplies(list, phrase = '') {
    replies.set(phrase, list.map(loadReply));
  }
  setReplies(['honey-bees']);

  function nextReply(source) {
    const phrase = [...replies.keys()].find((each) => each && source.includes(each)) ?? '';
    const list = replies.get(phrase);
    return list.length > 1 ? list.shift() : list[0];
  }

  const server = createServer(async (req, res) => {
    const { pathname: path } = new URL(req.url, 'http://localhost');
    const request = { path, headers: req.headers, body: await readJson(req), hungUp: false };
    requests.push(request);
    res.on('close', () => { request.hungUp = !res.writableEnded; });

    if (path.startsWith('/v1/models/')) {
      return sendJson(res, 200, { type: 'model', id: path.split('/').at(-1), max_input_tokens: 1_000_000, max_tokens: 128_000 });
    }
    const source = request.body?.messages[0].content;
    // English text has roughly one token for every three characters.
    const tokens = Math.ceil((source?.length ?? 0) / 3);
    if (path === '/v1/messages/count_tokens') return sendJson(res, 200, { input_tokens: tokens });
    if (path !== '/v1/messages') return sendJson(res, 404, notFound(path));

    const reply = nextReply(source);
    if (reply.status) return sendJson(res, reply.status, reply.body, reply.headers);
    return sendStream(res, reply, request.body.model, tokens);
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    setReplies,
    close: () => new Promise((done) => {
      server.close(done);
      server.closeAllConnections();
    }),
  };
}

function loadReply(reply) {
  if (typeof reply !== 'string') return reply;
  if (existsSync(new URL(`${reply}.txt`, REPLIES))) return answerWith(savedAnswer(reply));
  return JSON.parse(readFileSync(new URL(`${reply}.json`, REPLIES), 'utf8'));
}

async function readJson(req) {
  const parts = [];
  for await (const part of req) parts.push(part);
  return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : null;
}

function sendJson(res, status, body, headers) {
  res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'req_fake', ...headers });
  res.end(JSON.stringify(body));
}

function notFound(path) {
  return { type: 'error', error: { type: 'not_found_error', message: `The fake Claude has nothing at ${path}` } };
}

/** Sends the same kinds of events as the real service: https://platform.claude.com/docs/en/build-with-claude/streaming */
function sendStream(res, reply, model, tokens) {
  const { content, stop_reason = 'end_turn', stop_details = null, error, ending } = reply;
  const send = (event, whenSent) => res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`, whenSent);

  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'request-id': 'req_fake' });
  send({
    type: 'message_start',
    message: {
      id: 'msg_fake', type: 'message', role: 'assistant', model, content: [],
      stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: tokens, output_tokens: 1 },
    },
  });
  for (const [index, block] of content.entries()) {
    const deltas = deltasOf(block);
    send({ type: 'content_block_start', index, content_block: { ...block, ...EMPTY[block.type] } });
    for (const delta of deltas) send({ type: 'content_block_delta', index, delta });
    send({ type: 'content_block_stop', index });
  }

  if (ending === 'silent') return send({ type: 'ping' });
  if (ending === 'dropped') return send({ type: 'ping' }, () => res.destroy());
  if (error) {
    send({ type: 'error', error });
  } else {
    send({ type: 'message_delta', delta: { stop_reason, stop_sequence: null, stop_details }, usage: { output_tokens: 900 } });
    send({ type: 'message_stop' });
  }
  return res.end();
}

// Blocks start empty and fill up with the events that follow.
const EMPTY = { text: { text: '' }, thinking: { thinking: '', signature: '' } };

function deltasOf({ type, text, signature }) {
  if (type === 'thinking') return [{ type: 'thinking_delta', thinking: '' }, { type: 'signature_delta', signature }];
  // Real pieces also stop in the middle of words and lines.
  return (text?.match(/.{1,25}/gsu) ?? []).map((piece) => ({ type: 'text_delta', text: piece }));
}
