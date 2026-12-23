import settings from '../settings.js';

// Problems a visitor can fix by pasting the text themselves.
const PASTE_INSTEAD = new Set([
  'too_long', 'too_big', 'broken_link', 'private_address', 'paywalled', 'needs_login', 'blocked',
  'no_text', 'wrong_type', 'scanned_pdf', 'locked_pdf', 'broken_pdf', 'video_unreadable',
  'video_too_long', 'video_busy', 'video_off', 'timeout',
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
 */
export class SiteError extends Error {
  constructor(code, { values = {}, cause } = {}) {
    super(code, { cause });
    this.name = 'SiteError';
    this.code = code;
    this.values = values;
  }

  get status() {
    return STATUS[this.code] ?? 500;
  }

  /** The line sent to the page. It never includes the technical cause. */
  toLine() {
    const { errors } = settings.words;
    const code = Object.hasOwn(errors, this.code) ? this.code : 'unknown';
    return {
      type: 'error',
      code,
      message: fill(errors[code], this.values),
      pasteInstead: PASTE_INSTEAD.has(code),
    };
  }
}

/** Puts values into words such as 'The limit is {limit}.' */
export function fill(words, values = {}) {
  return words.replace(/\{(\w+)\}/g, (whole, name) => {
    const value = values[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
  });
}
