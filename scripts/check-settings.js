// Runs before every build. If settings.js has a mistake, it says where in plain
// English and stops, so the last good version of the site stays online.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Script } from 'node:vm';

const FILE = new URL('../settings.js', import.meta.url);

const text = (value) => typeof value === 'string' && value.trim() !== '' || 'needs some words between quote marks';
const color = (value) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) || "needs a color code such as '#F2B45C'";
const font = (value) => /^[\p{L}\p{N} ]+$/u.test(value) || "needs a font name such as 'Inter'";
const oneOf = (...allowed) => (value) => allowed.includes(value) || `needs to be one of these: ${allowed.join(', ')}`;
const model = (start) => (value) => new RegExp(`^${start}[a-z0-9.-]+$`).test(value) || `needs a model name that starts with '${start}'`;
const number = (from, to, whole = false) => (value) => (
  typeof value === 'number' && value >= from && value <= to && (!whole || Number.isInteger(value))
) || `needs a ${whole ? 'whole ' : ''}number from ${from} to ${to}, without quote marks`;

const RULES = {
  siteName: text,
  tagline: text,
  description: text,
  scrollHint: text,
  'summarizer.claudeModel': model('claude-'),
  'summarizer.effort': oneOf('low', 'medium', 'high'),
  'summarizer.geminiModel': model('gemini-'),
  'summarizer.perVisitorPerDay': number(1, 10000, true),
  'summarizer.everyonePerDay': number(1, 1000000, true),
  'summarizer.longestText': number(1000, 2000000, true),
  'summarizer.readerName': (value) => /^[\x20-\x7e]+$/.test(value) || 'needs plain English letters, numbers and signs',
  'colors.text': color,
  'colors.background': color,
  'colors.accent': color,
  'fonts.headline': font,
  'fonts.body': font,
  'motion.introLength': number(1, 6),
  'motion.cloudSpeed': number(0, 5),
  'motion.stars': number(500, 200000, true),
  'motion.starPush': number(0, 5),
};

// Every word the site shows, and the blanks it fills in, such as {limit}.
const WORDS = [
  'heading', 'intro', 'placeholder', 'boxLabel', 'button', 'pdfButton', 'pdfReady {name}', 'pdfRemove',
  'reading', 'watching', 'writing', 'checking', 'stop', 'copy', 'copied', 'copyFailed', 'source', 'pastedText',
  'another', 'usesLeft {left}', 'wrongCount {count}', 'skippedPages {count}', 'needsJavaScript',
  'errors.empty', 'errors.too_short', 'errors.too_long {length} {limit}', 'errors.too_big', 'errors.broken_link',
  'errors.private_address', 'errors.paywalled', 'errors.needs_login', 'errors.blocked', 'errors.no_text',
  'errors.wrong_type', 'errors.google_search', 'errors.scanned_pdf', 'errors.locked_pdf', 'errors.broken_pdf',
  'errors.not_a_video', 'errors.video_unreadable', 'errors.video_too_long', 'errors.video_busy', 'errors.video_off',
  'errors.visitor_limit {limit}', 'errors.site_limit', 'errors.too_many_tries', 'errors.claude_busy',
  'errors.claude_declined', 'errors.claude_failed', 'errors.out_of_budget', 'errors.not_set_up', 'errors.owner_fix',
  'errors.timeout', 'errors.offline', 'errors.unknown',
];
for (const word of WORDS) {
  const [name, ...blanks] = word.split(' ');
  RULES[`words.${name}`] = (value) => {
    if (text(value) !== true) return text(value);
    const wrong = value.match(/\{[^}]*\}/g)?.find((blank) => !blanks.includes(blank));
    return !wrong || `has ${wrong}, which the site can't fill in${blanks.length ? `. It can fill in ${blanks.join(' and ')}` : ''}`;
  };
}

/** Lists what is wrong with the settings, in plain English. An empty list means all is well. */
export function findMistakes(settings) {
  const mistakes = [];
  for (const [path, check] of Object.entries(RULES)) {
    const value = path.split('.').reduce((part, name) => part?.[name], settings);
    if (value === undefined) mistakes.push(`${path} is missing. Did a line get deleted?`);
    else {
      const result = check(value);
      if (result !== true) mistakes.push(`${path} ${result}. It is now: ${JSON.stringify(value)}`);
    }
  }
  return mistakes;
}

/** Loading a broken file doesn't say which line is at fault, but compiling it as a script does. */
function findBrokenLine(source) {
  try {
    new Script(source.replace('export default', 'void     '), { filename: 'settings.js' });
    return null;
  } catch (error) {
    return error.stack?.match(/^settings\.js:(\d+)/)?.[1];
  }
}

async function checkFile() {
  let settings;
  try {
    settings = (await import(FILE)).default;
  } catch (error) {
    const line = findBrokenLine(readFileSync(FILE, 'utf8'));
    return [
      `The file can't be read${line ? `. The mistake is on or just above line ${line}` : ''}.`,
      'The usual causes: a missing quote mark, a missing comma at the end of a line, or an apostrophe without a \\ before it.',
      `The computer's own words: ${error.message}`,
    ];
  }
  return findMistakes(settings ?? {});
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const mistakes = await checkFile();
  if (mistakes.length) {
    console.error('\nsettings.js needs a fix before the site can update:\n');
    for (const mistake of mistakes) console.error(`  • ${mistake}`);
    console.error('\nYour live site is still showing the last good version.\n');
    process.exit(1);
  }
  console.log('settings.js looks good.');
}
