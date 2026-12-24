import { isUtf8 } from 'node:buffer';
import { SiteError } from '../errors.js';

// How a file can start. The last two are the "<" of a page that uses two bytes for every letter.
const MARKS = [
  { bytes: [0xEF, 0xBB, 0xBF], name: 'utf-8' },
  { bytes: [0xFE, 0xFF], name: 'utf-16be' },
  { bytes: [0xFF, 0xFE], name: 'utf-16le' },
  { bytes: [0x00, 0x3C], name: 'utf-16be' },
  { bytes: [0x3C, 0x00], name: 'utf-16le' },
];

// The letters and signs that the old Western alphabet has beyond plain English.
const WESTERN_SIGNS = /[\u0080-\u009F\u00A1-\u00FF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]{4,}/g;

/** Turns the bytes of a page into text, using the alphabet the page was written in. */
export function decodeText(bytes, contentType = '') {
  const mark = findMark(bytes);
  if (mark) return new TextDecoder(mark.name).decode(bytes);

  // Some pages name the wrong alphabet. Bytes that form proper UTF-8 letters are
  // never anything else, so that beats whatever the page says.
  if (bytes.some((byte) => byte > 127)) {
    const text = new TextDecoder().decode(bytes);
    if (isUtf8(bytes) || isNearlyUtf8(text)) return text;
  }

  // Many servers call every page Western without looking. If that gives nonsense, the page itself may know better.
  const start = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
  const names = [
    /charset\s*=\s*["']?([\w:-]+)/i.exec(contentType),
    /<meta[^>]+charset\s*=\s*["']?([\w:-]+)/i.exec(start),
    /^\s*<\?xml[^>]+encoding\s*=\s*["']([\w:-]+)/i.exec(start),
  ].map((found) => found?.[1]);
  for (const name of [...names.filter(Boolean), 'windows-1252']) {
    const text = decodeAs(name, bytes);
    if (text !== null && !isNonsense(text)) return text;
  }
  throw new SiteError('no_text');
}

/** Files from old Windows programs use two bytes for every letter. */
export function isUtf16(bytes, contentType) {
  return /utf-16/i.test(findMark(bytes)?.name ?? contentType);
}

function findMark(bytes) {
  return MARKS.find((one) => one.bytes.every((byte, index) => bytes[index] === byte));
}

/**
 * Some sites cut a text in the middle of a letter, which leaves a "\uFFFD". The rest of the page is still UTF-8.
 * A page in another alphabet has many more of these signs than proper letters.
 */
function isNearlyUtf8(text) {
  let letters = 0;
  let broken = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === 0xFFFD) broken += 1;
    else if (code > 127) letters += 1;
  }
  return letters > 5 * broken;
}

function decodeAs(name, bytes) {
  try {
    return new TextDecoder(name).decode(bytes);
  } catch {
    return null; // Not the name of an alphabet.
  }
}

/**
 * Russian or Chinese read as Western letters looks like "Ïðèâåò": word after word of nothing but accents.
 * Real Western pages have few of them, such as a list of all accented letters in a script.
 */
function isNonsense(text) {
  const oldJapanese = text.includes('\x1B$');
  const runs = (text.match(WESTERN_SIGNS) ?? []).filter((run) => new Set(run).size > 2);
  return oldJapanese || runs.join('').length >= 200;
}
