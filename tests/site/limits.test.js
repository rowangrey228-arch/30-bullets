import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLimits } from '../../server/limits.js';
import settings from '../../settings.js';

const { perVisitorPerDay, everyonePerDay } = settings.summarizer;

function fakeCache() {
  const saved = new Map();
  return { saved, get: async (key) => saved.get(key) ?? null, set: async (key, value) => { saved.set(key, value); } };
}
const from = (address) => new Request('http://site.example', { headers: { 'x-real-ip': address } });
const problem = (code) => (error) => error.code === code;

test('a visitor gets their daily summaries and no more', async () => {
  const limits = createLimits({ cache: fakeCache() });
  const visitor = limits.forVisitor(from('203.0.113.5'));
  for (let left = perVisitorPerDay - 1; left >= 0; left -= 1) assert.equal(await visitor.takeSummary(), left);
  await assert.rejects(visitor.takeSummary(), problem('visitor_limit'));
  await assert.rejects(visitor.startTry(), problem('visitor_limit'));
  await limits.forVisitor(from('203.0.113.6')).startTry();
});

test('requests sent at the same moment are all counted', async () => {
  const limits = createLimits({ cache: fakeCache() });
  const results = await Promise.allSettled(
    Array.from({ length: perVisitorPerDay * 3 }, () => limits.forVisitor(from('203.0.113.5')).takeSummary()),
  );
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, perVisitorPerDay);
});

test('the count survives a restart of the server', async () => {
  const cache = fakeCache();
  const before = createLimits({ cache }).forVisitor(from('203.0.113.5'));
  for (let i = 0; i < perVisitorPerDay; i += 1) await before.takeSummary();
  const after = createLimits({ cache }).forVisitor(from('203.0.113.5'));
  await assert.rejects(after.takeSummary(), problem('visitor_limit'));
});

test('everyone together has a limit too, and a refused visitor loses nothing', async () => {
  const cache = fakeCache();
  const limits = createLimits({ cache });
  for (let i = 0; i < everyonePerDay; i += 1) await limits.forVisitor(from(`198.51.100.${i}`)).takeSummary();
  const visitor = limits.forVisitor(from('203.0.113.5'));
  await assert.rejects(visitor.takeSummary(), problem('site_limit'));
  await assert.rejects(visitor.startTry(), problem('site_limit'));
  const mine = [...cache.saved].filter(([key, count]) => !key.includes('everyone') && count === 0);
  assert.equal(mine.length, 1);
});

test('a summary that cost nothing can be given back', async () => {
  const visitor = createLimits({ cache: fakeCache() }).forVisitor(from('203.0.113.5'));
  await visitor.takeSummary();
  await visitor.giveBack();
  assert.equal(await visitor.takeSummary(), perVisitorPerDay - 1);
});

test('failed links are limited separately', async () => {
  const visitor = createLimits({ cache: fakeCache() }).forVisitor(from('203.0.113.5'));
  for (let i = 0; i < perVisitorPerDay * 5; i += 1) await visitor.startTry();
  await assert.rejects(visitor.startTry(), problem('too_many_tries'));
});

test('a new day starts at zero', async () => {
  let day = '2027-01-01';
  const visitor = createLimits({ cache: fakeCache(), today: () => day }).forVisitor(from('203.0.113.5'));
  for (let i = 0; i < perVisitorPerDay; i += 1) await visitor.takeSummary();
  day = '2027-01-02';
  assert.equal(await visitor.takeSummary(), perVisitorPerDay - 1);
});

test('one home on IPv6 is one visitor, and different homes are not', async () => {
  const cache = fakeCache();
  const limits = createLimits({ cache });
  for (const address of ['2001:db8:1:2::1', '2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:0db8:0001:0002::9']) {
    await limits.forVisitor(from(address)).takeSummary();
  }
  assert.equal(cache.saved.size, 2);
  await limits.forVisitor(from('2001:db8:1:3::1')).takeSummary();
  await limits.forVisitor(from('::ffff:203.0.113.5')).takeSummary();
  await limits.forVisitor(from('203.0.113.5')).takeSummary();
  assert.equal(cache.saved.size, 4);
});

test('the visitor\'s address is never saved', async () => {
  const cache = fakeCache();
  await createLimits({ cache }).forVisitor(from('203.0.113.5')).takeSummary();
  assert.ok(!JSON.stringify([...cache.saved]).includes('203.0'));
});

test('a broken or frozen cache never stops a visitor', async () => {
  const broken = { get: async () => { throw new Error('down'); }, set: () => { throw new Error('down'); } };
  const visitor = createLimits({ cache: broken }).forVisitor(from('203.0.113.5'));
  assert.equal(await visitor.takeSummary(), perVisitorPerDay - 1);
  assert.equal(await visitor.takeSummary(), perVisitorPerDay - 2);
});
