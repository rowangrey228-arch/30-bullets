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

test('a title in an encyclopedia keeps the sign it ends with, because another page can have the name without it', () => {
  // "君の名は。" is a film of 2016, "君の名は" a radio play of 1952.
  for (const address of [
    'https://ja.wikipedia.org/wiki/君の名は。',
    'https://zh.wikipedia.org/wiki/請問您今天要來點兔子嗎？',
    'https://zh.wikipedia.org/wiki/《求是》',
    'https://es.wikipedia.org/wiki/Washington_D._C.',
    'https://en.wikipedia.org/wiki/Washington,_D.C.',
  ]) assert.equal(linkIn(address), new URL(address).href, address);
  for (const [input, link] of [
    ['https://en.wikipedia.org/wiki/Vitamin_C.', 'https://en.wikipedia.org/wiki/Vitamin_C'],
    ['https://zh.wikipedia.org/wiki/%E8%9C%9C%E8%9C%82。', 'https://zh.wikipedia.org/wiki/%E8%9C%9C%E8%9C%82'],
    ['蜜蜂：https://zh.wikipedia.org/wiki/蜜蜂。', new URL('https://zh.wikipedia.org/wiki/蜜蜂').href],
    ['https://example.com/bees。', 'https://example.com/bees'],
  ]) assert.equal(linkIn(input), link, input);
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

test('a strange text does not hold up the server', () => {
  for (const input of [
    `((${')'.repeat(300_000)}`, `((${')'.repeat(19_000)}`, `//${'蜂.'.repeat(9_000)} x`, `x${'/wiki/'.repeat(50_000)}`,
  ]) {
    const start = performance.now();
    assert.equal(linkIn(input), null);
    assert.ok(performance.now() - start < 1000, `took ${performance.now() - start} ms: ${input.slice(0, 20)}`);
  }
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
