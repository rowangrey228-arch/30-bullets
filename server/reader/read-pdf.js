import { fileURLToPath } from 'node:url';
import { getDocumentProxy } from 'unpdf';
import { readPdf } from '../../shared/pdf-lines.js';
import { SiteError } from '../errors.js';

// Some Chinese, Japanese and Korean files need these tables to turn their codes into letters.
const CHARACTER_MAPS = fileURLToPath(new URL('../../node_modules/pdfjs-dist/cmaps/', import.meta.url));

/** Reads a PDF file on the server. */
export async function readPdfFile({ bytes }) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), { cMapUrl: CHARACTER_MAPS, cMapPacked: true, verbosity: 0 });
    const source = await readPdf(pdf);
    if (!source.text.trim()) throw new SiteError('scanned_pdf');
    return source;
  } catch (error) {
    if (error instanceof SiteError) throw error;
    throw new SiteError(error.name === 'PasswordException' ? 'locked_pdf' : 'broken_pdf', { cause: error });
  }
}
