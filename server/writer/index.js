import settings from '../../settings.js';
import { askClaude } from './claude.js';
import { problem } from './problems.js';
import { readAnswer } from './read-answer.js';

const WANTED = 30;

/**
 * Turns one source into 30 bullets. PLAN.md describes what goes in and comes out.
 * If the number of bullets is wrong, Claude gets one more try.
 */
export async function writeSummary(source, { onStage = () => {}, signal } = {}) {
  onStage('writing');
  const first = await tryOnce(source, { signal });
  if (isRight(first)) return toSummary(first, source);

  onStage('checking');
  let second = null;
  try {
    second = await tryOnce(source, { signal, reminder: reminderAbout(first) });
  } catch (error) {
    error.billed = true; // the first try was paid for
    // A near miss from the first try is still more useful than an error, also when
    // time runs out. A visitor who pressed Stop or left doesn't need it.
    const stopped = signal?.aborted && signal.reason?.name !== 'TimeoutError';
    if (stopped || first.bullets.length === 0) throw error;
  }
  if (second && isRight(second)) return toSummary(second, source);

  const usable = [second, first].filter((answer) => answer?.bullets.length > 0);
  if (usable.length === 0) throw problem('claude_failed', { billed: true });
  usable.sort((a, b) => distance(a) - distance(b));
  return toSummary(usable[0], source);
}

/** An answer that was cut off is never shown, so it counts as one without bullets. */
async function tryOnce(source, options) {
  const { text, cutOff } = await askClaude(source, options);
  return cutOff ? { bullets: [], cutOff } : readAnswer(text);
}

function isRight({ bullets, note }) {
  return bullets.length === WANTED || (bullets.length > 0 && bullets.length < WANTED && Boolean(note));
}

function distance({ bullets }) {
  return Math.abs(WANTED - bullets.length);
}

function reminderAbout({ bullets, cutOff }) {
  const before = cutOff ? 'got too long and was cut off' : `had ${bullets.length} separate points`;
  return `Reminder: an earlier answer to this ${before}. Count the points this time. There must be exactly ${WANTED}, `
    + 'or fewer with a last line starting "Note:" if the source has no more.';
}

function toSummary(answer, source) {
  return {
    title: answer.title || source.title || (source.url ? new URL(source.url).hostname : settings.words.pastedText),
    bullets: answer.bullets,
    note: answer.note,
    complete: isRight(answer),
  };
}
