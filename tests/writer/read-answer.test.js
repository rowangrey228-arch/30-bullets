import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAnswer } from '../../server/writer/read-answer.js';
import { savedAnswer } from '../helpers/fake-claude.js';

const bulletsOf = (answer) => readAnswer(answer).bullets;

test('a normal answer is read word for word', () => {
  const saved = savedAnswer('coffee');
  const { title, bullets, note } = readAnswer(saved);
  assert.equal([title, '', ...bullets.map((bullet) => `- ${bullet}`)].join('\n'), saved);
  assert.equal(note, null);
});

test('a short answer ends with its note', () => {
  const { bullets, note } = readAnswer(savedAnswer('library-hours'));
  assert.equal(bullets.length, 12);
  assert.equal(note, 'The notice has only 12 separate points, so this list stops there.');
});

test('the title is found in any style', () => {
  for (const title of [
    'C# and F# compared', '# C# and F# compared', '## C# and F# compared ##', '**C# and F# compared**',
    '# **C# and F# compared**', 'Title: C# and F# compared', '**Title:** C# and F# compared', '\n\nC# and F# compared\n',
  ]) {
    assert.equal(readAnswer(`${title}\n- One\n- Two`).title, 'C# and F# compared', title);
  }
  assert.equal(readAnswer('#MeToo five years on\n\n- One').title, '#MeToo five years on');
  assert.equal(readAnswer('- One\n- Two').title, null);
});

test('other bullet marks, blank lines and dividers make no difference', () => {
  const expected = ['One', 'Two', 'Three'];
  assert.deepEqual(bulletsOf('Title\n- One\n- Two\n- Three'), expected);
  assert.deepEqual(bulletsOf('Title\n\n* One\n\n* Two\n\n* Three\n'), expected);
  assert.deepEqual(bulletsOf('Title\r\n\r\n• One\r\n•Two\r\n•\u00a0Three\r\n'), expected);
  assert.deepEqual(bulletsOf('Title\n---\n  - One\n  -   Two\n-\n- Three  \n***\n'), expected);
});

test('a list with other marks is read too', () => {
  for (const mark of [(n) => `${n}. `, (n) => `${n}) `, () => '– ', () => '—', () => '-']) {
    const list = ['Bees dance', '-5°C was recorded', '1984 was cold'].map((fact, i) => `${mark(i + 1)}${fact}`).join('\n');
    const { title, bullets, note } = readAnswer(`10 facts about bees\n\n${list}\n\nNote: Only 3 points.`);
    assert.deepEqual({ title, bullets, note }, {
      title: '10 facts about bees', bullets: ['Bees dance', '-5°C was recorded', '1984 was cold'], note: 'Only 3 points.',
    }, list);
  }
  assert.deepEqual(bulletsOf('```\nTitle\n———\n- 7. Symphony by Beethoven\n- Two\n———\n```'), ['7. Symphony by Beethoven', 'Two']);
});

test('an introduction is not the title', () => {
  for (const above of ['Here are the 30 points:\n\nBees', '**Here is the summary:**\nBees', 'Bees\n\nThe main points:', '```\nBees']) {
    const { title, bullets } = readAnswer(`${above}\n\n- One:\n  two\n- Three`);
    assert.deepEqual({ title, bullets }, { title: 'Bees', bullets: ['One: two', 'Three'] }, above);
  }
  assert.equal(readAnswer('Bees: a history of honey\n- One').title, 'Bees: a history of honey');
  assert.equal(readAnswer('Bees:\n- One').title, 'Bees:');
});

test('a bullet can run over several lines', () => {
  assert.deepEqual(
    bulletsOf('Title\n- The coldest night of the winter was\n  12 January, when\n-5°C was recorded\n- Two'),
    ['The coldest night of the winter was 12 January, when -5°C was recorded', 'Two'],
  );
});

test('headings and remarks between bullets are not bullets', () => {
  assert.deepEqual(bulletsOf('Title\n- One\n## The rest\n- Two\n\nThat is all.'), ['One', 'Two']);
});

test('bold is removed, but stars, dashes, dollars and numbers with a meaning stay', () => {
  assert.deepEqual(bulletsOf('Title\n- **Sleep:** 5 hours is **not enough**.\n- **One\n  thing** at a time'), [
    'Sleep: 5 hours is not enough.', 'One thing at a time',
  ]);
  const untouched = [
    '1984 was published in 1949',
    '-5°C was recorded in Oslo',
    '- 5 is what the sign said',
    '$1 and $& cost $2.50 in 1990',
    'In Python, 2**3 is 8 and 2**4 is 16',
    'The curve x**2 + y**(n) grows fast',
    'Python calls f(*args, **kwargs) and g(**options) often',
    'M*A*S*H ran for 11 seasons',
    'The result was significant (*p* < 0.05), 3 * 4 = 12',
    '3.5 million people voted - half of them by post',
    '#1 hits: 20',
    '<b>Tags</b> & "quotes" stay as text',
  ];
  assert.deepEqual(bulletsOf(`Title\n${untouched.map((bullet) => `- ${bullet}`).join('\n')}`), untouched);
});

test('the note is found in any style, even marked as a bullet', () => {
  for (const line of [
    'Note: Only 2 points.', '**Note:** Only 2 points.', '**Note**: Only 2 points.', '**Note: Only 2 points.**', '*Note: Only 2 points.*',
    'NOTE: Only **2** points.', '- Note: Only 2 points.', '\nNote: Only\n2 points.', 'Note: Only 2 points.\n\nHope this helps!',
  ]) {
    const { bullets, note } = readAnswer(`Title\n- One\n- Two\n${line}`);
    assert.deepEqual({ bullets, note }, { bullets: ['One', 'Two'], note: 'Only 2 points.' }, line);
  }
});

test('only the end of the answer can hold the note', () => {
  const { title, bullets, note } = readAnswer('Title\nNote: a draft\n- Note: the museum closes on Mondays\n- Two');
  assert.equal(title, 'Title');
  assert.deepEqual(bullets, ['Note: the museum closes on Mondays', 'Two']);
  assert.equal(note, null);
});

test('identical bullets count once', () => {
  assert.deepEqual(bulletsOf('Title\n- One\n- Two\n- **One**\n* Two'), ['One', 'Two']);
});

test('an answer without bullets is empty, not an error', () => {
  assert.deepEqual(readAnswer(''), { title: null, bullets: [], note: null });
  assert.deepEqual(readAnswer(savedAnswer('no-bullets')).bullets, []);
});
