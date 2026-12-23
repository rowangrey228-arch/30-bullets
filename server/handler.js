import { SiteError } from './errors.js';
import { createLimits } from './limits.js';
import { checkText, readSource } from './reader/index.js';
import { writeSummary } from './writer/index.js';
import { findKey } from './writer/problems.js';

// The host stops everything at 300 seconds. Stopping first leaves time to say why.
const TIME_LIMIT = 285_000;
const PING_EVERY = 10_000;
const LARGEST_REQUEST = 4_500_000;

/**
 * Answers POST /api/summarize. The answer is one JSON object per line, sent as
 * the work goes on. PLAN.md lists the kinds of line.
 */
export function createHandler({ read = readSource, write = writeSummary, limits = createLimits() } = {}) {
  return async function handle(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
    // Other websites can't send this type from a visitor's browser without permission.
    if (!request.headers.get('content-type')?.startsWith('application/json')) {
      return new Response(null, { status: 415 });
    }
    try {
      const { input, file } = await readRequest(request);
      findKey(); // Without one there is no point in reading anything.
      const visitor = limits.forVisitor(request);
      await visitor.startTry();

      return streamLines(request.signal, async (send, signal) => {
        const onStage = (stage) => send({ type: 'stage', stage });
        onStage('reading');
        const source = file ? fromChosenFile(input, file) : await read(input, { signal });
        const left = await visitor.takeSummary();
        try {
          const summary = await write(source, { onStage, signal });
          send({
            type: 'result',
            ...summary,
            skippedPages: source.skippedPages ?? 0,
            source: { kind: source.kind, url: source.url, name: file?.name ?? null },
            left,
          });
        } catch (error) {
          if (error.billed === false) await visitor.giveBack();
          throw error;
        }
      });
    } catch (error) {
      const known = explain(error);
      return new Response(`${JSON.stringify(known.toLine())}\n`, { status: known.status, headers: HEADERS });
    }
  };
}

const HEADERS = {
  'content-type': 'application/x-ndjson; charset=utf-8',
  'cache-control': 'no-store',
};

function streamLines(visitorLeft, work) {
  const closed = new AbortController();
  const tooLong = AbortSignal.timeout(TIME_LIMIT);
  const signal = AbortSignal.any([visitorLeft, closed.signal, tooLong]);
  const encoder = new TextEncoder();

  const body = new ReadableStream({
    async start(stream) {
      const send = (line) => {
        if (!closed.signal.aborted) stream.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      };
      const pings = setInterval(send, PING_EVERY, { type: 'ping' });
      try {
        await work(send, signal);
      } catch (error) {
        const problem = tooLong.aborted ? new SiteError('timeout', { cause: error }) : error;
        if (!visitorLeft.aborted) send(explain(problem).toLine());
      } finally {
        clearInterval(pings);
        if (!closed.signal.aborted) stream.close();
      }
    },
    cancel() {
      closed.abort();
    },
  });
  return new Response(body, { headers: HEADERS });
}

/** Anything we didn't expect goes to the host's log, and the visitor sees a plain message. */
function explain(error) {
  if (error instanceof SiteError) return error;
  console.error('Unexpected problem:', error);
  return new SiteError('unknown', { cause: error });
}

async function readRequest(request) {
  const body = await readUpTo(request, LARGEST_REQUEST);
  let sent;
  try {
    sent = JSON.parse(body);
  } catch (error) {
    throw new SiteError('unknown', { cause: error });
  }
  const { input, file } = sent ?? {};
  if (typeof input !== 'string' || !input.trim()) throw new SiteError('empty');
  return { input, file: file && typeof file === 'object' ? file : null };
}

async function readUpTo(request, most) {
  const parts = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > most) throw new SiteError('too_big');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** The browser already read this PDF. Its text is never treated as a link. */
function fromChosenFile(input, file) {
  const short = (value) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 300) : null);
  file.name = short(file.name);
  return {
    kind: 'pdf',
    title: short(file.title) ?? file.name,
    text: checkText(input),
    url: null,
    skippedPages: Number.isInteger(file.skippedPages) && file.skippedPages > 0 ? file.skippedPages : 0,
  };
}
