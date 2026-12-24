import { formulaText } from './formulas.js';
import { walk } from './walk.js';

const SKIP = new Set([
  'script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'embed', 'canvas', 'audio',
  'video', 'picture', 'map', 'head', 'input', 'select', 'textarea', 'datalist', 'progress',
  'rt', 'rp', // The small reading aids above Japanese and Chinese words.
  'del', 's', 'strike', // Words the writer has taken back.
]);
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const LISTS = new Set(['ul', 'ol', 'menu']);
const LINES = new Set(['li', 'dt', 'dd', 'tr', 'caption']);
const PARAGRAPHS = new Set([
  'p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'nav', 'blockquote', 'figure',
  'figcaption', 'address', 'details', 'summary', 'fieldset', 'legend', 'form', 'pre', 'hr', 'dl',
  'center', 'hgroup', 'search', 'dialog', 'table', 'td', 'th',
]);
// Side by side without a space, these are usually separate things: a date and a time, two labels.
const SEPARATE = new Set(['span', 'a', 'time', 'label', 'button', 'cite', 'strong']);

// A table cell longer than this is page layout, not data.
const LONGEST_CELL = 500;
// How much text repeating one cell in the rows it reaches may add.
const MOST_REPEATED = 1000;

/**
 * Turns part of a page into plain text: a blank line between paragraphs,
 * headings on their own line, "- " before list items and "cell | cell" for the
 * rows of a table.
 */
export function toText(root) {
  const page = createPage();
  const open = { lists: 0, headings: 0, pre: 0 };
  const rowsAbove = new Map();
  const breakAround = (name) => {
    if (HEADINGS.has(name)) page.endLine(2);
    else if (LINES.has(name)) page.endLine(1);
    else if (LISTS.has(name) || PARAGRAPHS.has(name)) page.endLine(open.lists > 0 ? 1 : 2);
  };

  walk(root, (node) => {
    if (node.nodeType === 3) {
      if (open.pre) page.writeLines(node.data);
      else page.write(node.data);
      return false;
    }
    const name = node.localName;
    // Buttons are controls, except where a question in a list of answers is one.
    if (SKIP.has(name) || (name === 'button' && !open.headings)) return false;
    // The sign beside a heading that links to the heading itself.
    if (name === 'a' && /^[¶#]$/.test(node.textContent.trim())) return false;
    if (name === 'math') {
      page.write(formulaText(node));
      return false;
    }
    if (name === 'sup') return writeRaised(node, page);
    if (name === 'br') page.lineBreak();
    if (name === 'q') page.write('"');
    if (SEPARATE.has(name) && node.previousSibling?.nodeType === 1) page.keepApart();

    breakAround(name);
    if (name === 'tr' && !node.querySelector('table')) {
      writeRow(cellsOf(node, rowsAbove), page);
      return false;
    }
    if (name === 'li') page.startItem();
    if (name === 'pre') open.pre += 1;
    if (LISTS.has(name)) open.lists += 1;
    if (HEADINGS.has(name)) open.headings += 1;
    return true;
  }, (node) => {
    const name = node.localName;
    if (name === 'q') page.write('"');
    if (name === 'pre') open.pre -= 1;
    if (LISTS.has(name)) open.lists -= 1;
    if (HEADINGS.has(name)) open.headings -= 1;
    breakAround(name);
  });
  return page.finish();
}

/** Keeps 10<sup>6</sup> from turning into 106, and leaves out footnote numbers. */
function writeRaised(node, page) {
  const words = node.textContent.trim();
  const before = node.previousElementSibling;
  if (node.closest('.texhtml') || (/^(?:i|em|var)$/.test(before?.localName) && /^\p{L}$/u.test(before.textContent.trim()))) {
    page.write(words.length > 1 ? `^(${words})` : `^${words}`);
    return false;
  }
  if (!/^\[?[-−–+]?\d[\d\s.,;–-]*\]?$/.test(words)) return true;
  const line = page.lastWords();
  const isPower = /^[-−–+]/.test(words)
    || /(?:^|[^\d.,\p{L}])(?:\d{1,3}|\p{L}{1,2})$/u.test(line)
    || /[(\[][^()[\]]*[+*/=×−-][^()[\]]*[)\]]$/.test(line);
  if (isPower && !node.querySelector('a')) page.write(`^${words}`);
  return false;
}

/**
 * The texts in one row. A cell can reach down into the rows below it, and
 * repeating it there keeps every row understandable alone.
 */
function cellsOf(row, rowsAbove) {
  const above = rowsAbove.get(row.parentNode) ?? [];
  const below = [];
  const cells = [];
  const addFromAbove = () => {
    while (above[cells.length]?.rows > 0) {
      const { text, rows } = above[cells.length];
      below[cells.length] = { text, rows: rows - 1 };
      cells.push(text);
    }
  };
  for (const cell of row.children) {
    if (cell.localName !== 'td' && cell.localName !== 'th') continue;
    addFromAbove();
    const text = toText(cell);
    const rows = Number.parseInt(cell.getAttribute('rowspan'), 10);
    const columns = Number.parseInt(cell.getAttribute('colspan'), 10) || 1;
    if (rows > 1 && text.length * rows < MOST_REPEATED) below[cells.length] = { text, rows: rows - 1 };
    cells.push(text);
    for (let extra = 1; extra < Math.min(columns, 50); extra += 1) cells.push('');
  }
  addFromAbove();
  rowsAbove.set(row.parentNode, below);
  return cells;
}

function writeRow(cells, page) {
  if (cells.some((text) => text.length > LONGEST_CELL)) {
    for (const text of cells) {
      page.endLine(2);
      page.writeLines(text);
    }
    page.endLine(2);
    return;
  }
  const onOneLine = cells.map((text) => text.replace(/^- /gm, '').replace(/([,;:.])?\n+/g, (_, sign = ',') => `${sign} `));
  while (onOneLine.length && !onOneLine.at(-1)) onOneLine.pop();
  const filled = onOneLine.filter(Boolean);
  page.write(filled.length > 1 ? onOneLine.join(' | ') : filled.join(''));
  page.endLine(1);
}

/** Collects words into lines, and lines into paragraphs. */
function createPage() {
  const parts = [];
  let line = '';
  let gap = 0;
  let bullet = '';
  let apart = false;

  const page = {
    write(words) {
      // "2026" next to "9:43" and "Politics" next to "Ukraine" need a space the page only draws.
      if (apart && /[\p{Ll}\d.!?)]$/u.test(line) && /^[\p{Lu}\d]/u.test(words)) line += ' ';
      line += words;
      if (words) apart = false;
    },
    keepApart() { apart = true; },
    lastWords: () => line.slice(-12),
    startItem() { bullet = '- '; },
    endLine(space) {
      const words = line.replace(/\s+/g, ' ').trim();
      line = '';
      apart = false;
      // Captions are often written twice, once for small screens and once for large ones.
      if (words && !(words.length > 40 && words === parts.at(-1))) {
        if (parts.length) parts.push('\n'.repeat(gap));
        parts.push(bullet, words);
        gap = 0;
      }
      if (words) bullet = '';
      gap = Math.max(gap, space);
    },
    lineBreak() {
      // Two breaks in a row are how older pages separate paragraphs.
      page.endLine(line.trim() ? 1 : 2);
    },
    writeLines(text) {
      const lines = text.split('\n');
      lines.forEach((one, index) => {
        if (index) page.lineBreak();
        page.write(one);
      });
    },
    finish() {
      page.endLine(0);
      return parts.join('');
    },
  };
  return page;
}
