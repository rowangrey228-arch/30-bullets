import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { otherFonts } from '../../scripts/other-fonts.js';
import settings from '../../settings.js';

const css = readFileSync(new URL('../../src/style.css', import.meta.url), 'utf8');

test('the fonts in settings.js come with the site', () => {
  assert.deepEqual(otherFonts(settings.fonts, css), []);
});

test('any other font is fetched from Google Fonts, once', () => {
  const links = otherFonts({ ...settings.fonts, title: 'Bebas Neue', headline: 'Bebas Neue' }, css);
  assert.deepEqual(links, ['https://fonts.googleapis.com/css?family=Bebas+Neue:400,600,700,900&display=swap']);
});

test('the site allows its pages to load them', () => {
  const [{ value }] = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url))).headers[0].headers;
  assert.match(value, /style-src [^;]*https:\/\/fonts\.googleapis\.com/);
  assert.match(value, /font-src [^;]*https:\/\/fonts\.gstatic\.com/);
});
