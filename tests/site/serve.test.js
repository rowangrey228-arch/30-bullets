import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';
import { startSite } from '../../scripts/serve.js';

// fetch() would tidy up an address before sending it, and these are untidy on purpose.
const get = (site, path) => new Promise((done, fail) => {
  request(site.url, { path, signal: AbortSignal.timeout(3000) }, (res) => { res.resume(); done(res.statusCode); }).on('error', fail).end();
});

test('an address that makes no sense gets an answer and stops nothing', async () => {
  const site = await startSite();
  try {
    for (const path of ['/50%', '/%E0%A4%A', '//', '/%2e%2e/package.json', '/no-such-page']) {
      assert.equal(await get(site, path), 404, path);
    }
    assert.equal(await get(site, '/api/summarize'), 405);
  } finally {
    await site.close();
  }
});
