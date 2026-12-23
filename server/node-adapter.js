import { once } from 'node:events';
import { Readable } from 'node:stream';

/**
 * Lets the same handler run on a computer (npm run dev, npm start, tests) as on
 * Vercel, by turning Node's own requests and answers into web standard ones.
 */
export function toNodeHandler(handle) {
  return async (req, res) => {
    const left = new AbortController();
    res.on('close', () => left.abort());

    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
    headers.delete('x-forwarded-for');
    headers.set('x-real-ip', req.socket.remoteAddress ?? 'unknown');

    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const response = await handle(new Request(new URL(req.originalUrl ?? req.url, 'http://localhost'), {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: 'half',
      signal: left.signal,
    }));

    res.writeHead(response.status, Object.fromEntries(response.headers));
    try {
      for await (const chunk of response.body ?? []) {
        if (!res.write(chunk)) await once(res, 'drain', { signal: left.signal });
      }
    } catch (error) {
      if (!left.signal.aborted) throw error;
    }
    res.end();
  };
}
