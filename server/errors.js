import settings from '../settings.js';

// Problems a visitor can fix by pasting the text themselves.
const PASTE_INSTEAD = new Set([
  'too_long', 'too_big', 'broken_link', 'private_address', 'paywalled', 'needs_login', 'blocked',
  'no_text', 'wrong_type', 'scanned_pdf', 'locked_pdf', 'broken_pdf', 'timeout',
]);

// Problems that happen before any work starts get a matching HTTP status.
const STATUS = {
  empty: 400, too_short: 400, too_long: 413,
  visitor_limit: 429, site_limit: 429, too_many_tries: 429,
  not_set_up: 503,
};

/**
 * A problem we understand and can explain to the visitor. `code` must be one of
 * the names under words.errors in settings.js; the words shown come from there.
 * `advice` is for the owner only.
 */
export class SiteError extends Error {
  constructor(code, { values = {}, cause, advice } = {}) {
    super(code, { cause });
    this.name = 'SiteError';
    this.code = code;
    this.values = values;
    this.advice = advice;
  }

  get status() {
    return STATUS[this.code] ?? 500;
  }

  /** The line sent to the page. Visitors never get the technical cause. */
  toLine() {
    const { errors } = settings.words;
    const code = Object.hasOwn(errors, this.code) ? this.code : 'unknown';
    // On Vercel, only the owner can open a preview. It says what is wrong right on
    // the page, because a beginner won't find it in the host's log.
    const forOwner = process.env.VERCEL_ENV === 'preview' ? this.advice ?? describe(this.cause) : undefined;
    return {
      type: 'error',
      code,
      message: fill(errors[code], this.values),
      pasteInstead: PASTE_INSTEAD.has(code),
      ...(forOwner && { forOwner }),
    };
  }
}

function describe(cause) {
  if (!cause) return undefined;
  return [cause.status, cause.name, cause.apiMessage ?? cause.message].filter(Boolean).join(' · ').slice(0, 500);
}

/** Puts values into words such as 'The limit is {limit}.' */
export function fill(words, values = {}) {
  return words.replace(/\{(\w+)\}/g, (whole, name) => {
    const value = values[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
  });
}
