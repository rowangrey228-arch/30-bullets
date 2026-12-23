// Sends the visitor's text or link to the server and follows the answer, which
// arrives as one JSON object per line. PLAN.md lists the kinds of line.
import settings from '../settings.js';
import { fill } from './words.js';

const { errors } = settings.words;
const MOST = settings.summarizer.longestText;

/**
 * Something the visitor should read about. `pasteInstead` means pasting the text would help.
 * `forOwner` says what to fix. The server only sends it in the owner's private preview.
 * When the host itself fails, it holds the host's error code, wherever that happens.
 */
export class Problem extends Error {
  constructor(code, { message = errors[code], pasteInstead = false, forOwner = '' } = {}) {
    super(message);
    this.code = code;
    this.pasteInstead = pasteInstead;
    this.forOwner = forOwner;
  }
}

/** For when something didn't arrive: the problem `code`, or simply that the visitor is offline. */
export function notArrived(code) {
  return new Problem(navigator.onLine ? code : 'offline');
}

export async function askForSummary(request, { signal, onStage }) {
  const { length } = request.input;
  if (!request.input.trim()) throw new Problem('empty');
  if (length > MOST) {
    throw new Problem('too_long', { message: fill(errors.too_long, { length, most: MOST }) });
  }

  try {
    const response = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });
    // The host's own error pages don't come as lines.
    if (!response.headers.get('content-type')?.includes('ndjson')) {
      const reason = `${response.status} ${response.headers.get('x-vercel-error') ?? ''}`;
      throw new Problem({ 413: 'too_big', 504: 'timeout' }[response.status] ?? 'unknown', { forOwner: reason });
    }
    for await (const line of readLines(response.body)) {
      if (line.type === 'stage') onStage(line.stage);
      if (line.type === 'error') throw new Problem(line.code, line);
      if (line.type === 'result') return line;
    }
  } catch (error) {
    if (error instanceof Problem || error.name === 'AbortError') throw error;
    throw notArrived('unknown');
  }
  throw notArrived('unknown');
}

async function* readLines(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  while (true) {
    const { value, done } = await reader.read();
    const lines = (rest + (value ?? '')).split('\n');
    rest = done ? '' : lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
    if (done) return;
  }
}
