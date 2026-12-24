// Reads a PDF on the visitor's own device. Only its text is sent to the server.
// The "legacy" build is the same reader made to work on older phones too.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { readPdf } from '../shared/pdf-lines.js';
import { notArrived, Problem } from './ask.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const LARGEST = 100_000_000;

/** `signal` tells that the visitor has pressed "Stop". */
export async function readPdfFile(file, signal) {
  if (file.size > LARGEST) throw new Problem('too_big', { pasteInstead: true });
  const start = await file.slice(0, 1024).text();
  if (!start.includes('%PDF-')) throw new Problem('wrong_type', { pasteInstead: true });

  // If pdf.js can't load its helper once, it refuses every PDF after that. So first see that the helper is here.
  if (!await load(workerUrl)) throw notArrived('not_loaded');

  // Without one of these tables, pdf.js leaves out letters and says nothing.
  let hasAllTables = true;
  class Tables {
    async fetch({ kind, filename }) {
      const table = kind === 'cMapUrl' ? await load(`/cmaps/${filename}`) : null;
      if (kind === 'cMapUrl' && !table) hasAllTables = false;
      if (!table) throw new Error(`${filename} is not here.`);
      return table;
    }
  }

  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  // The hard work is done beside the page by a helper. When it goes, nothing is left running.
  const worker = new pdfjs.PDFWorker();
  signal.addEventListener('abort', () => worker.destroy());
  const opening = pdfjs.getDocument({ data, worker, cMapUrl: '/cmaps/', cMapPacked: true, BinaryDataFactory: Tables });
  try {
    const result = await readPdf(await opening.promise);
    if (!hasAllTables) throw notArrived('not_loaded');
    if (!result.text.trim()) throw new Problem('scanned_pdf', { pasteInstead: true });
    return result;
  } catch (error) {
    if (error instanceof Problem || signal.aborted) throw error;
    console.error(error);
    throw new Problem(error.name === 'PasswordException' ? 'locked_pdf' : 'broken_pdf', { pasteInstead: true });
  } finally {
    worker.destroy();
  }
}

/** A file of this site, or null when it can't be loaded. */
async function load(address) {
  const answer = await fetch(address).catch(() => null);
  return answer?.ok ? answer.arrayBuffer().then((bytes) => new Uint8Array(bytes), () => null) : null;
}
