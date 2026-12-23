import settings from '../../settings.js';
import { SiteError } from '../errors.js';

/** A SiteError that also says whether money was probably spent. */
export function problem(code, { billed = false, ...details } = {}) {
  return Object.assign(new SiteError(code, details), { billed });
}

/** Only the owner can solve these, so one line in the host's log says how. */
export function ownerFix(advice, cause) {
  console.error(`The site can't make summaries. ${advice}`.replace(/\s+/g, ' '));
  return problem('owner_fix', { cause, advice });
}

export const KEY_ADVICE = 'Claude doesn\'t accept the key. Make a new one at '
  + 'https://platform.claude.com/keys/api-keys, save it as ANTHROPIC_API_KEY where the site is hosted, '
  + 'and deploy the site again.';

const MONEY_ADVICE = 'Add credit at https://platform.claude.com/settings/billing, or raise your limit at '
  + 'https://platform.claude.com/spending/spend-limits.';

/** The key, without the slips that happen while pasting: spaces, quote marks, or its name in front. */
export function findKey() {
  const key = (process.env.ANTHROPIC_API_KEY ?? '').trim()
    .replace(/^ANTHROPIC_API_KEY\s*=\s*/, '').replace(/^["'`]+|["'`]+$/g, '').trim();
  if (key) return key;

  const similar = Object.keys(process.env).find((name) => name !== 'ANTHROPIC_API_KEY'
    && /^(?:(?:vite|next_public|my)_)?(?:anthropic|claude)[\s_-]*(?:api)?[\s_-]*key$/i.test(name));
  throw problem('not_set_up', {
    advice: similar
      ? `The key is saved under the name ${similar}. Rename it to ANTHROPIC_API_KEY, then deploy the site again.`
      : 'This version of the site has no Claude key. Check three things under Environment Variables in Vercel: the '
        + 'name is exactly ANTHROPIC_API_KEY, Preview is ticked, and you saved it before this version was made. '
        + 'Then deploy the site again.',
  });
}

// Most of these arrive without a code. The words are the ones in Anthropic's documentation.
const MONEY_WORDS = /^You have reached your .*API usage limits|credit balance/i;

/** The owner's own spending limit, prepaid credit that ran out, or Anthropic's monthly cap. */
export function isAboutMoney({ status, errorCode, apiMessage }) {
  return status === 402 || /spend_limit_reached$/.test(errorCode) || MONEY_WORDS.test(apiMessage);
}

/** Turns an error from Claude's library into one the site can explain. */
export function explainProblem(error, { billed }) {
  const { status, type, apiMessage } = error;
  if (isAboutMoney(error)) return problem('out_of_budget', { cause: error, advice: `${MONEY_ADVICE} Claude's answer: ${apiMessage ?? status}` });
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
