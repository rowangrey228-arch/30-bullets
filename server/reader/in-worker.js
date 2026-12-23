import { setTimeout as wait } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';
import { SiteError } from '../errors.js';

// The largest real pages took under a second here, and a report of 585 pages took
// four. A page made to waste time shouldn't get much more than that.
const TIME_LIMITS = { page: 15_000, pdf: 40_000 };

// In megabytes. A free server at Vercel has 2,048 for everything. The largest real files need
// 300, but a small PDF can unpack to gigabytes. With two jobs at once, not even several of
// those together fill the server. Everyone else waits until one of the two is done.
const MOST_MEMORY = 512;
const MOST_AT_ONCE = 2;
const LOOK_EVERY = 100;
let running = 0;

/**
 * Takes a page or PDF apart on a thread of its own. A file made to freeze or
 * crash the reader then only stops that thread, not the whole site.
 */
export async function inWorker(job, input, signal) {
  while (running >= MOST_AT_ONCE) await wait(LOOK_EVERY, null, { signal }).catch(() => signal.throwIfAborted());

  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('./worker.js', import.meta.url), {
      workerData: { job, input },
      resourceLimits: { maxOldGenerationSizeMb: MOST_MEMORY },
    });
    running += 1;
    worker.once('exit', () => { running -= 1; });
    const timer = setTimeout(() => finish(reject, new SiteError('timeout')), TIME_LIMITS[job]);
    // The limit above doesn't count what a PDF unpacks. Asking this thread only, and not the
    // whole server, keeps one huge file from ending what other visitors are reading.
    const watch = setInterval(async () => {
      const used = await worker.getHeapStatistics().catch(() => null);
      if (used?.total_heap_size + used?.external_memory > MOST_MEMORY * 2 ** 20) finish(reject, new SiteError('too_big'));
    }, LOOK_EVERY);
    const onLeave = () => finish(reject, signal.reason);
    signal?.addEventListener('abort', onLeave, { once: true });

    function finish(settle, value) {
      clearTimeout(timer);
      clearInterval(watch);
      signal?.removeEventListener('abort', onLeave);
      worker.terminate();
      settle(value);
    }
    worker.once('message', ({ result, problem }) => {
      if (problem) finish(reject, new SiteError(problem.code, { values: problem.values }));
      else finish(resolve, result);
    });
    worker.once('error', (error) => {
      // Out of memory, or nested so deeply that even listing it fails.
      const isTooMuch = error.code === 'ERR_WORKER_OUT_OF_MEMORY' || error instanceof RangeError;
      finish(reject, isTooMuch ? new SiteError('too_big', { cause: error }) : error);
    });
  });
}
