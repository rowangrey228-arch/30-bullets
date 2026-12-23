// Runs the finished site from dist/ on this computer, the way the host would:
// same pages, same security headers, same summaries.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHandler } from '../server/handler.js';
import { toNodeHandler } from '../server/node-adapter.js';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

export async function startSite({ port = 0, handle = createHandler() } = {}) {
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  const sameAsHost = Object.fromEntries(headers.flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])));
  const summarize = toNodeHandler(handle);

  const server = createServer(async (req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return res.writeHead(404, sameAsHost).end('Not found'); // Such as /50%, which is no address.
    }
    if (pathname === '/api/summarize') return summarize(req, res);
    const file = join(DIST, normalize(pathname === '/' ? '/index.html' : pathname));
    try {
      if (!file.startsWith(DIST + sep)) throw new Error('outside the site');
      const content = await readFile(file);
      res.writeHead(200, { ...sameAsHost, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(content);
    } catch {
      res.writeHead(404, sameAsHost).end('Not found');
    }
  });
  await new Promise((ready) => server.listen(port, ready));
  return {
    url: `http://localhost:${server.address().port}`,
    close: () => new Promise((done) => {
      server.close(done);
      server.closeAllConnections();
    }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { url } = await startSite({ port: Number(process.env.PORT) || 3000 });
  console.log(`The site is running at ${url}`);
}
