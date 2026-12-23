// Reads a PDF on the visitor's own device. Only its text is sent to the server.
// The "legacy" build is the same reader made to work on older phones too.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { readPdf } from '../shared/pdf-lines.js';
import { Problem } from './ask.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const LARGEST = 100_000_000;

export async function readPdfFile(file) {
  if (file.size > LARGEST) throw new Problem('too_big', { pasteInstead: true });
  const start = await file.slice(0, 1024).text();
  if (!start.includes('%PDF-')) throw new Problem('wrong_type', { pasteInstead: true });

  const opening = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: '/cmaps/',
    cMapPacked: true,
  });
  try {
    const result = await readPdf(await opening.promise);
    if (!result.text.trim()) throw new Problem('scanned_pdf', { pasteInstead: true });
    return result;
  } catch (error) {
    if (error instanceof Problem) throw error;
    console.error(error);
    throw new Problem(error.name === 'PasswordException' ? 'locked_pdf' : 'broken_pdf', { pasteInstead: true });
  } finally {
    opening.destroy();
  }
}
