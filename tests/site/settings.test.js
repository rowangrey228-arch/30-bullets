import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findMistakes } from '../../scripts/check-settings.js';
import settings from '../../settings.js';

const changed = (change) => {
  const copy = structuredClone(settings);
  change(copy);
  return findMistakes(copy).join('\n');
};

test('the settings as they are have no mistakes', () => {
  assert.deepEqual(findMistakes(settings), []);
});

test('typical mistakes are explained', () => {
  assert.match(changed((s) => { s.colors.accent = 'gold'; }), /colors\.accent needs a color code/);
  assert.match(changed((s) => { s.motion.stars = '24000'; }), /motion\.stars needs a whole number/);
  assert.match(changed((s) => { s.motion.introLength = 60; }), /motion\.introLength needs a number from 1 to 6/);
  assert.match(changed((s) => { delete s.words.copy; }), /words\.copy is missing/);
  assert.match(changed((s) => { s.siteName = ' '; }), /siteName needs some words/);
  assert.match(changed((s) => { s.words.errors.too_long = 'Max {max}'; }), /can't fill in/);
  assert.match(changed((s) => { s.summarizer.effort = 'extreme'; }), /low, medium, high/);
});

test('every message the code can show exists in settings.js, and none is left over', () => {
  const files = ['server', 'src', 'shared'].flatMap((folder) => (
    readdirSync(new URL(`../../${folder}`, import.meta.url), { recursive: true })
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(new URL(`../../${folder}/${name}`, import.meta.url), 'utf8'))
  )).join('\n');
  const used = new Set([...files.matchAll(/new (?:SiteError|Problem)\(\s*'(\w+)'/g)].map(([, code]) => code));
  for (const code of used) assert.ok(settings.words.errors[code], `settings.js has no message for "${code}"`);
  for (const code of Object.keys(settings.words.errors)) {
    assert.ok(files.includes(`'${code}'`) || files.includes(`${code}:`), `nothing in the code uses the message "${code}"`);
  }
});

test('no key or password is in the settings', () => {
  assert.doesNotMatch(JSON.stringify(settings), /sk-ant|AIza|api[_-]?key"\s*:/i);
});
