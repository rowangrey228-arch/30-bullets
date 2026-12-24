import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeText } from '../../server/reader/decode.js';
import { readSource } from '../../server/reader/index.js';
import { fakeWeb } from './fake-web.js';

const bytes = (...values) => Buffer.from(values);
const joined = (...parts) => Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part, 'latin1') : part)));

test('a page is read in the alphabet it was written in', () => {
  const cyrillic = bytes(0xCF, 0xF7, 0xE5, 0xEB, 0xFB); // "Пчелы" (bees) in windows-1251.
  const japanese = bytes(0x96, 0x49); // "蜂" (bee) in Shift_JIS.
  assert.equal(decodeText(cyrillic, 'text/html; charset=windows-1251'), 'Пчелы');
  assert.equal(decodeText(joined('<meta charset="windows-1251">', cyrillic)), '<meta charset="windows-1251">Пчелы');
  assert.match(decodeText(joined('<meta http-equiv="Content-Type" content="text/html; charset=Shift_JIS">', japanese)), /蜂$/);
  assert.match(decodeText(joined('<?xml version="1.0" encoding="shift_jis"?>', japanese)), /蜂$/);
  // With nothing said, old pages are usually Western European: curly quotes and all.
  assert.equal(decodeText(bytes(0x93, 0x63, 0x61, 0x66, 0xE9, 0x94)), '“café”');
});

test('real UTF-8 wins over a wrong name, and unknown names do no harm', () => {
  assert.equal(decodeText(Buffer.from('Bienenstöcke 🐝'), 'text/html; charset=iso-8859-1'), 'Bienenstöcke 🐝');
  assert.equal(decodeText(Buffer.from('Bienenstöcke'), 'text/html; charset=no-such-alphabet'), 'Bienenstöcke');
  assert.equal(decodeText(bytes(0x63, 0x61, 0x66, 0xE9), 'text/html; charset=no-such-alphabet'), 'café');
});

test('one broken letter does not spoil the whole page', () => {
  // The first half of the last "ü" is missing.
  const page = joined(Buffer.from('Bienenstöcke für Köln, Zürich, Düren, München und T'), bytes(0xBC), 'bingen');
  for (const type of ['text/html', 'text/html; charset=iso-8859-1']) {
    assert.equal(decodeText(page, type), 'Bienenstöcke für Köln, Zürich, Düren, München und T\uFFFDbingen');
  }
  // Signs that the site itself broke long ago are part of its text.
  assert.equal(decodeText(Buffer.from('K\uFFFDln')), 'K\uFFFDln');
  // In other alphabets, a few letters look like UTF-8 by chance: "ß“" in windows-1252, "蜂" and "年" in EUC-JP.
  const western = Buffer.from('845669656c20537061df932c2073616774204afc7267656e2e', 'hex');
  assert.equal(decodeText(western), '„Viel Spaß“, sagt Jürgen.');
  const japanese = Buffer.from('cbaa2032303138c7af2032303139c7af2032303230c7af20a4cf', 'hex');
  assert.equal(decodeText(joined('<meta charset="euc-jp">', japanese)), '<meta charset="euc-jp">蜂 2018年 2019年 2020年 は');
});

test('a mark at the start of the file beats everything else', () => {
  assert.equal(decodeText(joined(bytes(0xEF, 0xBB, 0xBF), Buffer.from('蜂')), 'text/html; charset=windows-1251'), '蜂');
  assert.equal(decodeText(joined(bytes(0xFF, 0xFE), Buffer.from('蜂蜜', 'utf16le'))), '蜂蜜');
  assert.equal(decodeText(joined(bytes(0xFE, 0xFF), Buffer.from('蜂蜜', 'utf16le').swap16())), '蜂蜜');
  // Pages in two-byte letters are known by their first "<", even without a mark.
  const page = '<html><title>蜂蜜</title>';
  assert.equal(decodeText(Buffer.from(page, 'utf16le'), 'text/html; charset=iso-8859-1'), page);
  assert.equal(decodeText(Buffer.from(page, 'utf16le').swap16()), page);
});

test('a page that hides its alphabet is refused, not guessed', () => {
  // "Пчелы летают над полем" (bees fly over the field) in windows-1251, and "蜂は花を好む" in EUC-JP.
  const russian = Buffer.from('cff7e5ebfb20ebe5f2e0fef220ede0e420efeeebe5ec20'.repeat(20), 'hex');
  const japanese = Buffer.from('cbaaa4cfb2d6a4f2b9a5a4e020'.repeat(30), 'hex');
  for (const text of [russian, japanese, Buffer.from('\x1B$BK*$O2V$r9%$`\x1B(B'.repeat(5), 'latin1')]) {
    assert.throws(() => decodeText(text), { code: 'no_text' });
  }
  // The server says "Western" without looking, but the page itself knows better.
  const page = joined('<meta charset="windows-1251">', russian);
  assert.match(decodeText(page, 'text/html; charset=iso-8859-1'), /Пчелы летают над полем/);
  // Western texts with many accents and signs are fine.
  const french = Buffer.from('« Où étaient-ils ? » … — ¡¿Él?! ÀÉÈ ———— ····· “É” '.normalize(), 'latin1');
  assert.ok(decodeText(Buffer.concat(Array(50).fill(french))));
  const everyAccent = 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ';
  assert.ok(decodeText(Buffer.from(`<script>const accents = '${everyAccent}', plain = '…';</script><p>Voilà.</p>`, 'latin1')));
});

test('the alphabet survives the whole way from the site to the text', async () => {
  const sentence = 'Los panales están llenos de miel y las abejas vuelven al atardecer. '.repeat(5);
  const page = `<title>Señales</title><article><h1>Señales</h1><p>${sentence}</p></article>`;
  const web = fakeWeb({ 'https://example.com/': { type: 'text/html; charset=ISO-8859-1', body: Buffer.from(page, 'latin1') } });
  const { title, text } = await readSource('https://example.com/', { dispatcher: web.dispatcher });
  assert.equal(title, 'Señales');
  assert.match(text, /están llenos/);
});

test('text files from old Windows programs are read', async () => {
  const text = 'Die Bienen fliegen über das Feld und kommen am Abend zurück. '.repeat(3);
  const wide = Buffer.from(text, 'utf16le');
  const web = fakeWeb({
    'https://example.com/marked.txt': { type: 'text/plain', body: joined(bytes(0xFF, 0xFE), wide) },
    'https://example.com/named.txt': { type: 'text/plain; charset=UTF-16LE', body: wide },
  });
  for (const name of ['marked', 'named']) {
    assert.equal((await readSource(`https://example.com/${name}.txt`, { dispatcher: web.dispatcher })).text, text.trim());
  }
});
