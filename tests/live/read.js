// Tries the reader on real addresses. Run it by hand: npm test never does.
//   node tests/live/read.js https://en.wikipedia.org/wiki/Bee
//   node tests/live/read.js --save folder https://…    also saves the text there
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ProxyAgent } from 'undici';
import { SiteError } from '../../server/errors.js';
import { readSource } from '../../server/reader/index.js';

const { values: { save }, positionals } = parseArgs({ options: { save: { type: 'string' } }, allowPositionals: true });
// Some networks only let programs out through a proxy.
const proxy = process.env.HTTPS_PROXY;
const dispatcher = proxy ? new ProxyAgent(proxy) : undefined;

for (const input of positionals) {
  const started = Date.now();
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  console.log(`\n── ${input}`);
  try {
    const { kind, title, author, published, text, url, skippedPages } = await readSource(input, { dispatcher });
    console.log(`${kind} · ${text.length} characters · ${seconds()}${skippedPages ? ` · ${skippedPages} pages skipped` : ''}`);
    console.log(`title: ${title}\nby:    ${author} · ${published}\nurl:   ${url}`);
    console.log(`start: ${text.slice(0, 300).replace(/\s+/g, ' ')}\nend:   ${text.slice(-200).replace(/\s+/g, ' ')}`);
    if (save) {
      await mkdir(save, { recursive: true });
      const name = (title ?? kind).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60);
      await writeFile(join(save, `${name}.txt`), `${title ?? ''}\n${url ?? ''}\n\n${text}\n`);
    }
  } catch (error) {
    if (!(error instanceof SiteError)) throw error;
    console.log(`${error.code} · ${seconds()}\n${error.toLine().message}`);
    if (error.cause) console.log(`cause: ${error.cause.cause?.message ?? error.cause.message}`);
  }
}
await dispatcher?.close();
