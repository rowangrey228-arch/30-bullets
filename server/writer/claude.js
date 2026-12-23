import Anthropic from '@anthropic-ai/sdk';
import settings from '../../settings.js';
import { explainProblem, isAboutMoney, KEY_ADVICE, ownerFix, problem } from './problems.js';
import { systemPrompt, userMessage } from './prompt.js';

// While Claude thinks it sends a sign of life about once a second, so after a minute of silence
// something is wrong. Three tries that end this way still fit in the time a visitor's request has.
const LONGEST_SILENCE = 60_000;

// Claude can ask us to come back later. If that is more seconds than this, the visitor hears that it's busy.
const LONGEST_WAIT = 10;

// When Claude's safety check stops an answer, another Claude model may take over.
const WITH_FALLBACKS = { fallbacks: 'default', betas: ['server-side-fallback-2026-07-01'] };

// Anthropic charges for these refusals even if nothing was written yet:
// https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/pricing
const BILLED_REFUSALS = ['bio', 'frontier_llm', 'reasoning_extraction'];

/** Sends one source to Claude and returns { text, cutOff }. */
export async function askClaude(source, { reminder, signal }) {
  const client = connect();
  const { claudeModel, effort } = settings.summarizer;
  const request = {
    model: claudeModel,
    max_tokens: 16_000, // includes the thinking
    system: await systemPrompt(),
    messages: [{ role: 'user', content: userMessage(source, reminder) }],
    output_config: { effort },
  };

  let begun = false;
  const send = (extras) => client.beta.messages.stream({ ...request, ...extras }, { signal })
    .on('connect', () => { begun = true; })
    .finalMessage();

  const stoppedBefore = signal?.aborted;
  let answer;
  try {
    answer = await send(WITH_FALLBACKS).catch((error) => {
      if (error.status !== 400 || isAboutMoney(error)) throw error;
      return send(); // The fallback setting is a trial version that may be withdrawn one day.
    });
  } catch (error) {
    // Anthropic charges for a request that we stop or lose halfway, but not for one that fails on its side.
    if (signal?.aborted) throw Object.assign(error, { billed: !stoppedBefore });
    const lostHalfway = error instanceof Anthropic.APIConnectionTimeoutError || (begun && !error.type);
    const tooLong = await checkLength(client, request, source.text, error);
    throw tooLong ?? explainProblem(error, { billed: lostHalfway });
  }
  if (answer.stop_reason === 'refusal') throw problem('claude_declined', { billed: wasBilled(answer) });
  return {
    // The model that takes over goes on exactly where the text stopped, so all pieces belong together.
    text: answer.content.filter((block) => block.type === 'text').map((block) => block.text).join(''),
    cutOff: answer.stop_reason !== 'end_turn',
  };
}

/** Claude's library fills in whatever is missing from ANTHROPIC_... variables, so everything is set here. */
function connect() {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw problem('not_set_up');
  if (/[^\x21-\x7e]/.test(apiKey)) throw ownerFix(KEY_ADVICE);
  return new Anthropic({
    apiKey,
    authToken: null,
    baseURL: process.env.CLAUDE_API_URL || 'https://api.anthropic.com',
    timeout: LONGEST_SILENCE,
    streamIdleTimeout: LONGEST_SILENCE,
    maxRetries: 2,
    middleware: [refuseLongWaits],
    logLevel: 'off', // its logs could show the visitor's text
    openTelemetry: false,
  });
}

async function refuseLongWaits(request, next) {
  const response = await next(request);
  if (Number(response.headers.get('retry-after')) <= LONGEST_WAIT) return response;
  const headers = new Headers(response.headers);
  headers.set('x-should-retry', 'false');
  return new Response(response.body, { status: response.status, headers });
}

/**
 * Claude measures text in tokens, not characters, and its error doesn't reliably
 * say that a text was too long. Asking it for both numbers is free.
 */
async function checkLength(client, { model, system, messages }, text, error) {
  if (![400, 413].includes(error.status) || isAboutMoney(error)) return null;
  try {
    const { input_tokens: tokens } = await client.messages.countTokens({ model, system, messages });
    const { max_input_tokens: most } = await client.models.retrieve(model);
    if (!most || tokens <= most) return null;
    const limit = Math.floor((text.length * most) / tokens / 1000) * 1000;
    return problem('too_long', { cause: error, values: { length: text.length, limit } });
  } catch {
    return null;
  }
}

/** Anything written before a refusal is charged for, and so are some kinds of refusal without any text. */
function wasBilled({ content, stop_details: details }) {
  const refusals = [details?.category, ...content.map((block) => block.trigger?.category)];
  return content.some((block) => block.type !== 'fallback')
    || refusals.some((category) => BILLED_REFUSALS.includes(category));
}
