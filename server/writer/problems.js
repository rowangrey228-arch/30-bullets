import settings from '../../settings.js';
import { SiteError } from '../errors.js';

/** A SiteError that also says whether money was probably spent. */
export function problem(code, { billed = false, ...details } = {}) {
  return Object.assign(new SiteError(code, details), { billed });
}

/** Only the owner can solve these, so one line in the host's log says how. */
export function ownerFix(advice, cause) {
  console.error(`The site can't make summaries. ${advice}`.replace(/\s+/g, ' '));
  return problem('owner_fix', { cause });
}

export const KEY_ADVICE = 'Claude doesn\'t accept the key. Make a new one at '
  + 'https://platform.claude.com/keys/api-keys, save it as ANTHROPIC_API_KEY where the site is hosted, '
  + 'and deploy the site again.';

// Most of these arrive without a code. The words are the ones in Anthropic's documentation.
const MONEY_WORDS = /^You have reached your .*API usage limits|credit balance/i;

/** The owner's own spending limit, prepaid credit that ran out, or Anthropic's monthly cap. */
export function isAboutMoney({ status, errorCode, apiMessage }) {
  return status === 402 || /spend_limit_reached$/.test(errorCode) || MONEY_WORDS.test(apiMessage);
}

/** Turns an error from Claude's library into one the site can explain. */
export function explainProblem(error, { billed }) {
  const { status, type, apiMessage } = error;
  if (isAboutMoney(error)) return problem('out_of_budget', { cause: error });
  // Besides refusing, Claude has filters that stop a source or an answer with an error. If the
  // answer had already started, which is when there is no status, the request itself was fine.
  if (type === 'invalid_request_error' && (!status || /content filter/i.test(apiMessage))) {
    return problem('claude_declined', { cause: error, billed });
  }
  // Too many requests, overload or a lost connection: these pass by themselves.
  if (!status || status >= 500 || [408, 409, 429].includes(status)) {
    return problem('claude_busy', { cause: error, billed });
  }
  return ownerFix(`${adviceFor(status)} Claude's answer: ${apiMessage ?? status}`, error);
}

function adviceFor(status) {
  const { claudeModel } = settings.summarizer;
  if (status === 401) return KEY_ADVICE;
  if (status === 403) return `The key isn't allowed to use '${claudeModel}'. Check your account at https://platform.claude.com.`;
  if (status === 404) return `There is no Claude model called '${claudeModel}'. Correct claudeModel in settings.js.`;
  return 'Claude doesn\'t accept the request. Check claudeModel and effort in settings.js.';
}
