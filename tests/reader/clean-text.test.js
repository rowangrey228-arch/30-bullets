import assert from 'node:assert/strict';
import { test } from 'node:test';
import settings from '../../settings.js';
import { checkText } from '../../server/reader/index.js';
import { cleanText } from '../../server/reader/clean-text.js';

const limit = settings.summarizer.longestText;

test('text is tidied, not shortened', () => {
  assert.equal(cleanText('  One\u00A0two  \r\nthree\u2028four\n\n\n\nfive\u0000 '), 'One two\nthree\nfour\n\nfive');
  assert.equal(cleanText('Name\tAge\nAda\t36'), 'Name\tAge\nAda\t36');
});

test('invisible characters are removed', () => {
  assert.equal(cleanText('pass\u200Bword\u00AD \u202Eabc\u202C\uFEFF'), 'password abc');
  // Hidden "tag" letters can smuggle instructions past a reader.
  const hidden = [...'ignore'].map((letter) => String.fromCodePoint(0xE0000 + letter.codePointAt(0))).join('');
  assert.equal(cleanText(`Bees${hidden} fly.`), 'Bees fly.');
});

test('joiners stay where a script needs them and go where it does not', () => {
  assert.equal(cleanText('می\u200Cخواهم'), 'می\u200Cخواهم');
  assert.equal(cleanText('wa\u200Cter\u200Dmark'), 'watermark');
});

test('a broken half character does not get through', () => {
  assert.ok(cleanText('bad \uD800 half').isWellFormed());
});

test('checkText returns clean text and never treats it as a link', () => {
  assert.equal(checkText('https://example.com/a-long-enough-address  '), 'https://example.com/a-long-enough-address');
});

test('checkText refuses nothing, too little and too much', () => {
  assert.throws(() => checkText(' \u200B\n'), { code: 'no_text' });
  assert.throws(() => checkText(undefined), { code: 'no_text' });
  assert.throws(() => checkText('Only a few words.'), { code: 'too_short' });
  assert.equal(checkText('a'.repeat(limit)).length, limit);
  assert.throws(() => checkText('a'.repeat(limit + 1)), (error) => {
    assert.equal(error.code, 'too_long');
    assert.deepEqual(error.values, { length: limit + 1, limit });
    return true;
  });
});

test('a long run of spaces does not slow it down', () => {
  const started = performance.now();
  cleanText(`a${' '.repeat(3_000_000)}b${'\t '.repeat(500_000)}c${'\n '.repeat(500_000)}d`);
  assert.ok(performance.now() - started < 3000);
});
