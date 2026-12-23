import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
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
  assert.match(changed((s) => { s.motion.introSeconds = 60; }), /motion\.introSeconds needs a number from 1 to 20/);
  assert.match(changed((s) => { delete s.words.copy; }), /words\.copy is missing/);
  assert.match(changed((s) => { s.siteName = ' '; }), /siteName needs some words/);
  assert.match(changed((s) => { s.words.errors.too_long = 'Max {max}'; }), /can't fill in/);
  assert.match(changed((s) => { s.summarizer.effort = 'extreme'; }), /low, medium, high/);
});

test('a typo stops the build and names its line', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'settings-'));
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(join(folder, 'scripts'));
  writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
  cpSync(fileURLToPath(new URL('../../scripts/check-settings.js', import.meta.url)), join(folder, 'scripts/check-settings.js'));

  const good = readFileSync(new URL('../../settings.js', import.meta.url), 'utf8');
  const build = (text) => {
    writeFileSync(join(folder, 'settings.js'), text);
    return spawnSync(process.execPath, ['scripts/check-settings.js'], { cwd: folder, encoding: 'utf8' });
  };
  assert.equal(build(good).status, 0);

  const line = good.split('\n').findIndex((each) => each.includes('scrollHint:')) + 1;
  for (const typo of ['scrollHint: Scroll,', "scrollHint: 'Scroll,", "scrollHint: Scroll down',", "scrollHint 'Scroll',"]) {
    const { status, stderr } = build(good.replace(/scrollHint: .*/, typo));
    assert.equal(status, 1);
    assert.match(stderr, new RegExp(`on or just above line ${line}\\.`), typo);
  }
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
