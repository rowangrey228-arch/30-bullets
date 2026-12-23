// A stand-in for Google's Gemini that runs on this computer, so tests cost nothing and need no internet.
//
//   const gemini = await startFakeGemini();
//   process.env.GEMINI_API_URL = gemini.url;
//   process.env.GEMINI_API_KEY = 'test-key';
//
//   gemini.setReplies(['error-server', 'moon-speech']);  // one per video, and the last one repeats
//   gemini.requests;                                     // what was asked so far
//   await gemini.close();
//
// A reply is the name of a file in tests/replies/gemini/, or 'never-done'. Without setReplies, every
// answer is 'moon-speech'. As at Google, work goes on in the background and is done at the second look.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const WORK = '/v1beta/interactions';

export async function startFakeGemini() {
  const requests = [];
  const running = new Map();
  let replies;

  function setReplies(names) {
    replies = names.map((name) => (name === 'never-done' ? { status: 'in_progress' }
      : JSON.parse(readFileSync(new URL(`../replies/gemini/${name}.json`, import.meta.url), 'utf8'))));
  }
  setReplies(['moon-speech']);

  const server = createServer(async (req, res) => {
    const { pathname: path } = new URL(req.url, 'http://localhost');
    const { method, headers } = req;
    requests.push({ method, path, headers, body: await readJson(req) });
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (method === 'POST' && path === WORK) {
      const { http, error, ...reply } = replies.length > 1 ? replies.shift() : replies[0];
      if (http) return send(http, { error });
      const id = `v1_fake${running.size}`;
      running.set(id, { reply, looks: 0 });
      return send(200, { object: 'interaction', id, status: 'in_progress' });
    }
    const [, id, action] = /^\/v1beta\/interactions\/([^/]+)(\/cancel)?$/.exec(path) ?? [];
    const work = running.get(id);
    if (!work) return send(404, { error: { code: 'not_found', message: `The fake Gemini has nothing at ${path}` } });
    if (action) work.reply = { status: 'cancelled' };
    else work.looks += 1;
    return send(200, { object: 'interaction', id, status: 'in_progress', ...(work.looks > 1 || action ? work.reply : {}) });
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

async function readJson(req) {
  const parts = [];
  for await (const part of req) parts.push(part);
  return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : null;
}
