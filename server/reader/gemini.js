import { setTimeout as wait } from 'node:timers/promises';
import settings from '../../settings.js';
import { SiteError } from '../errors.js';

const MOST_TRIES = 3;

/**
 * Gives Gemini something to do and waits for the finished answer. The work runs
 * in the background at Google, because a long video takes minutes. `waits` are
 * the pauses, in milliseconds, before asking again whether it is done.
 */
export async function askGemini(input, { signal, waits }) {
  for (let tries = 1; ; tries += 1) {
    try {
      const answer = await runOnce(input, { signal, waits });
      if (answer.status === 'failed') throw explain(answer.errors ?? []);
      return answer;
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof SiteError) throw error;
      // Anything else is a hiccup on the line or at Google, and those often pass.
      if (tries === MOST_TRIES) throw new SiteError('video_busy', { cause: error });
      await wait(waits.at(-1), null, { signal });
    }
  }
}

async function runOnce(input, { signal, waits }) {
  let answer = await send('POST', '', { signal, body: { model: settings.summarizer.geminiModel, input, background: true } });
  const path = `/${encodeURIComponent(answer.id)}`;
  try {
    for (let turn = 0; answer.status === 'in_progress'; turn += 1) {
      await wait(waits[Math.min(turn, waits.length - 1)], null, { signal });
      // If one look fails, the work itself still goes on, so look again later.
      answer = await send('GET', path, { signal }).catch(() => answer);
    }
    return answer;
  } catch (error) {
    // Nobody is waiting for the answer any more, so stop paying for it.
    await send('POST', `${path}/cancel`, { signal: AbortSignal.timeout(3000) }).catch(() => {});
    throw error;
  }
}

async function send(method, path, { signal, body }) {
  const base = (process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
  const response = await fetch(`${base}/v1beta/interactions${path}`, {
    method,
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY.trim(), 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal,
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw explain([answer.error ?? {}], response.status);
  return answer;
}

/** Turns Google's explanation into one of ours. A plain Error means: worth another try. */
function explain(errors, status = 0) {
  const reason = errors.map(({ code, message }) => `${code}: ${message}`).join(' ')
    .replaceAll(process.env.GEMINI_API_KEY.trim(), '(the key)');
  if (status === 429 || /RESOURCE_EXHAUSTED|rate_limit|quota|too_many_requests/i.test(reason)) return new SiteError('video_busy');
  if (status >= 500 || /UNAVAILABLE|INTERNAL|DEADLINE_EXCEEDED|api_error/i.test(reason)) return new Error(reason);

  const fix = whatToFix(reason, status);
  if (!fix) {
    console.error(`Google couldn't watch a video. Its answer was "${reason}"`);
    return new SiteError('video_unreadable');
  }
  console.error(`YouTube links don't work on this site. To fix it: ${fix}. Google's answer was "${reason}"`);
  return new SiteError('owner_fix');
}

/**
 * What the owner has to do, or null when the trouble is the video itself. A 403
 * that doesn't mention the key or the project is Google's answer to a private video.
 */
function whatToFix(reason, status) {
  if (/model_not_found|\bmodel\b.{0,60}\b(?:not found|not supported|not exist)/i.test(reason)) {
    return `correct geminiModel in settings.js, because Google has no model named ${settings.summarizer.geminiModel}`;
  }
  // This answer also offers billing, but the check with a phone is free.
  if (/must be verified|\bverify\b|verification/i.test(reason)) {
    return "open the verify link in Google's answer and scan the code there with your phone, which costs nothing";
  }
  if (status === 402 || /payment_required|failed_precondition|billing/i.test(reason)) {
    return 'open https://aistudio.google.com and look at the billing page';
  }
  if (status === 401 || /api.?key|authentication|\bproject\b/i.test(reason)) {
    return 'make a new key at https://aistudio.google.com/apikey and save it at your host as GEMINI_API_KEY';
  }
  return null;
}
