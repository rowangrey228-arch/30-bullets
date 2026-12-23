import { parentPort, workerData } from 'node:worker_threads';
import { SiteError } from '../errors.js';

// Each job loads only what it needs, because the PDF reader is large.
const jobs = {
  page: async (input) => (await import('./read-page.js')).readPage(input),
  pdf: async (input) => (await import('./read-pdf.js')).readPdfFile(input),
};

try {
  parentPort.postMessage({ result: await jobs[workerData.job](workerData.input) });
} catch (error) {
  if (!(error instanceof SiteError)) throw error;
  parentPort.postMessage({ problem: { code: error.code, values: error.values } });
}
