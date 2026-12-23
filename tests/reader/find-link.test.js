import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findLink } from '../../server/reader/find-link.js';

const linkIn = (input) => findLink(input)?.href ?? null;

test('one web address is a link, with or without https://', () => {
  for (const [input, link] of [
    ['https://en.wikipedia.org/wiki/Bee', 'https://en.wikipedia.org/wiki/Bee'],
    ['  en.wikipedia.org/wiki/Bee \n', 'https://en.wikipedia.org/wiki/Bee'],
    ['EXAMPLE.COM', 'https://example.com/'],
    ['http://example.com/old', 'http://example.com/old'],
    ['HTTPS://Example.com/Page?a=1&b=2#part', 'https://example.com/Page?a=1&b=2#part'],
    ['<https://example.com/story>', 'https://example.com/story'],
    ['"https://example.com/story".', 'https://example.com/story'],
    ['müller.example/straße', 'https://xn--mller-kva.example/stra%C3%9Fe'],
  ]) assert.equal(linkIn(input), link, input);
});

test('small slips in a link are forgiven', () => {
  for (const input of [
    'https//example.com/bees', 'https:/example.com/bees', 'https:example.com/bees', '//example.com/bees',
    'https://https://example.com/bees', 'Look at this: https//example.com/bees', 'https://example.com/bees，', 'https://example.com/bees。',
  ]) assert.equal(linkIn(input), 'https://example.com/bees', input);
  assert.equal(linkIn('http//example.com/old'), 'http://example.com/old');
  // Not every two slashes are a slip.
  assert.equal(linkIn('total = 3; //this.value is never used'), null);
  assert.equal(linkIn('// bees.sort() puts the oldest bee first, and bees.pop() takes the youngest'), null);
});

test('a film title keeps its exclamation mark, a sentence loses it', () => {
  assert.equal(linkIn('https://en.wikipedia.org/wiki/Mamma_Mia!'), 'https://en.wikipedia.org/wiki/Mamma_Mia!');
  assert.equal(linkIn('Read this: https://en.wikipedia.org/wiki/Bee!'), 'https://en.wikipedia.org/wiki/Bee');
  assert.equal(linkIn('https://example.com/bees!'), 'https://example.com/bees');
});

test('a bracket at the end stays when it belongs to the address', () => {
  assert.equal(linkIn('https://en.wikipedia.org/wiki/Bee_(disambiguation)'), 'https://en.wikipedia.org/wiki/Bee_(disambiguation)');
  assert.equal(linkIn('A page about bees (https://en.wikipedia.org/wiki/Bee)'), 'https://en.wikipedia.org/wiki/Bee');
});

test('a title or short note with one link, as phones share it, is a link', () => {
  for (const input of [
    'How bees find their way home https://example.com/bees',
    'How bees find their way home\n\nhttps://example.com/bees\n\nSent from my phone',
    'Look at this: example.com/bees!',
    '蜜蜂如何找到回家的路 https://example.com/bees',
    'https://example.com/bees https://example.com/bees',
  ]) assert.equal(linkIn(input), 'https://example.com/bees', input);
});

test('a text stays a text, even with links or names of sites in it', () => {
  const words = 'Bees find their way home by the sun, by landmarks and by the smell of their own hive. ';
  for (const input of [
    'Bees fly by the sun. They remember landmarks. They know the smell of home.',
    `${words.repeat(3)} Read more at https://example.com/bees`,
    'Compare https://example.com/bees with https://example.org/wasps and tell me which one of them is right.',
    'Amazon.com opened in 1994 and sold books.',
    'The function a.b(c) returns e.g. a list, i.e. an array.',
  ]) assert.equal(linkIn(input), null, input);
});

test('nothing, or links without words around them, asks for something to read', () => {
  assert.throws(() => findLink(' \n\t '), { code: 'empty' });
  assert.throws(() => findLink(undefined), { code: 'empty' });
  assert.throws(() => findLink('https://example.com/a https://example.com/b'), { code: 'too_short' });
});

test('an address with a mistake in it is a broken link', () => {
  assert.throws(() => findLink('https://example.com:abc/'), { code: 'broken_link' });
  assert.throws(() => findLink('https://'), { code: 'broken_link' });
});

test('numeric and local addresses count as links, so that they can be refused', () => {
  for (const input of ['127.0.0.1', 'localhost:3000/admin', '[::1]/', 'http://169.254.169.254/latest/meta-data/']) {
    assert.ok(findLink(input), input);
  }
});
