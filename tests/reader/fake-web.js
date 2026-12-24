// A pretend internet for tests. Nothing here leaves this computer.
//
//   const web = fakeWeb({
//     'https://example.com/a': '<h1>A page</h1>…',
//     'https://example.com/b': { status: 302, headers: { location: '/a' } },
//     'https://example.com/c.pdf': { type: 'application/pdf', body: bytes },
//   });
//   await readSource('https://example.com/b', { dispatcher: web.dispatcher });
//   web.opened;    // ['https://example.com/b', 'https://example.com/a']
//   web.requests;  // the same, with method, headers and body
//
// An address that isn't listed answers 404. A function gets the request and returns the answer.
import { MockAgent } from 'undici';

export function fakeWeb(pages) {
  const requests = [];
  const agent = new MockAgent();
  agent.disableNetConnect();
  agent.get(() => true).intercept({ path: () => true, method: () => true }).reply(({ origin, path, method, headers, body }) => {
    const address = new URL(path, origin).href;
    const request = { address, method, headers: new Headers(headers), body };
    requests.push(request);

    let page = pages[address] ?? { status: 404, body: '<h1>404 Not Found</h1>' };
    if (typeof page === 'function') page = page(request);
    if (typeof page === 'string' || Buffer.isBuffer(page)) page = { body: page };
    const { status = 200, type = 'text/html; charset=utf-8', headers: more = {}, body: data = '' } = page;
    return { statusCode: status, data, responseOptions: { headers: { 'content-type': type, ...more } } };
  }).persist();

  return {
    dispatcher: agent,
    requests,
    get opened() { return requests.map(({ address }) => address); },
  };
}
