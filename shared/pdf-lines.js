// Turns an opened PDF into plain text. The server uses this for links and the page
// uses it for files, so it may only use what both Node and an older phone have.

// Two pieces of text further apart than this, in letter heights, are separate cells.
const CELL_GAP = 2;
const SENTENCE_END = /[.!?:;…。！？：；][\s"'”’»)\]」』）]*$/;
const BULLET = /^[•●▪■◦‣○►·*–—-]\s*(?=\S)/;
const NUMBERED = /^\(?(?:\d{1,3}|[a-z]|[ivx]{1,4})[.)]\s/i;
const PAGE_WORDS = /\b(?:page|seite|p[aá]g(?:ina)?|pg|p|s|of|von|de)\b/giu;
const PAGE_NUMBER = /^[^\p{L}\p{N}]*(?:(?:page|seite|p[aá]g(?:ina)?|pg|p|s)\.?\s*)?\d{1,4}(?:\s*(?:of|von|de|\/)\s*\d{1,4})?[^\p{L}\p{N}]*$/iu;
const ROMAN = /\b(?=[ivxlc])(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})\b/g;
const CHINESE_OR_JAPANESE = '[\\u3000-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef]';
const WITHOUT_SPACE = new RegExp(`${CHINESE_OR_JAPANESE}\n${CHINESE_OR_JAPANESE}`);
// Marks a hyphen at the end of a line until it is clear whether the word needs it.
const LINE_END_HYPHEN = '\u0001';
// A look at a page unpacks its pictures, which can take half a second. After this many
// pages without readable text, the others without any are counted unseen.
const MOST_LOOKS = 10;

/**
 * Reads a PDF that pdf.js has opened. `skippedPages` counts the pages that show
 * something but have no readable text, such as scans. `text` is empty when that
 * goes for the whole document.
 */
export async function readPdf(pdfDocument) {
  const all = [];
  for (let number = 1; number <= pdfDocument.numPages; number += 1) {
    const page = await pdfDocument.getPage(number);
    const rows = rowsOf(await page.getTextContent(), page.getViewport({ scale: 1 }));
    all.push({ number, page, rows: isReadable(rows) ? rows : [], lines: [] });
    page.cleanup();
  }
  const pages = all.filter(({ rows }) => rows.length);
  if (!pages.length) return { title: null, text: '', skippedPages: all.length };
  dropLineNumbers(pages);
  for (const page of pages) page.lines = page.rows.map(toLine);
  const style = commonStyle(pages);
  dropRepeats(pages, style);

  // Scans can carry a line of real text on every page, such as the number of a court case.
  const skipped = new Set();
  for (const page of all) {
    const hasOwnText = page.lines.some((line) => !line.isRepeated);
    if (!hasOwnText && (skipped.size >= MOST_LOOKS || await showsMore(page))) skipped.add(page);
  }
  const skippedPages = skipped.size;
  // A library's cover sheet in front of scanned pages isn't the document.
  const readPages = pages.filter((page) => !skipped.has(page)).length;
  const letters = pages.flatMap(({ rows }) => rows.flat()).reduce((sum, piece) => sum + piece.text.length, 0);
  if (skippedPages > readPages && letters < (skippedPages + readPages) * 400) return { title: null, text: '', skippedPages };

  const text = mendHyphens(toParagraphs(pages, style).join('\n\n'));
  const { info } = await pdfDocument.getMetadata().catch(() => ({}));
  return { title: findTitle(info?.Title, pages, style) ?? firstLine(text), text, skippedPages };
}

/** The first line of a text, if it looks like a title. */
export function firstLine(text) {
  const line = text.trimStart().split('\n', 1)[0].trim();
  return line.length >= 3 && line.length <= 150 && /\p{L}/u.test(line) && !/[.,;:]$| \| /.test(line) ? line : null;
}

// Lines ---------------------------------------------------------------------

/** Puts the loose pieces of text on a page together into rows, in the order of the file. */
function rowsOf({ items, styles }, viewport) {
  const pieces = placePieces(items, styles, viewport);
  const rows = [];
  for (const piece of pieces) {
    const last = rows.at(-1)?.at(-1);
    const isSameLine = last && Math.abs(piece.y - last.y) < Math.max(piece.size, last.size) / 2;
    if (!isSameLine) rows.push([piece]);
    // Some files draw a word twice in the same place to make it look bold.
    else if (!rows.at(-1).some((other) => other.text === piece.text && Math.abs(other.x - piece.x) < piece.size / 4)) {
      rows.at(-1).push(piece);
    }
  }
  return rows;
}

/**
 * Where each piece stands when the page is held so that most of its text is
 * upright. Text in other directions, such as a stamp in the margin, is left out.
 */
function placePieces(items, styles, viewport) {
  const [a, b, c, d, left, top] = viewport.transform;
  const turn = ([x, y]) => [a * x + c * y, b * x + d * y];
  const letters = [0, 0, 0, 0];
  let isRightToLeft = 0;
  const placed = [];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const { transform } = item;
    const isVertical = styles[item.fontName]?.vertical;
    const [alongX, alongY] = turn(transform.slice(0, 2));
    const [x, y] = turn(transform.slice(4, 6));
    const quarters = Math.atan2(alongY, alongX) / (Math.PI / 2);
    const quarter = Math.round(quarters);
    if (Math.abs(quarters - quarter) > 0.1) continue;
    const direction = (quarter + (isVertical ? 1 : 0) + 4) % 4;
    const count = item.str.trim().length;
    letters[direction] += count;
    isRightToLeft += item.dir === 'rtl' ? count : -count;
    placed.push({
      direction,
      // The page as it looks when turned so that this direction runs from left to right.
      at: [[x + left, y + top], [y + top, -x - left], [-x - left, -y - top], [-y - top, x + left]][direction],
      length: isVertical ? item.height : item.width,
      size: Math.hypot(...turn(transform.slice(2, 4))) || 1,
      text: item.str,
      font: item.fontName,
    });
  }
  const main = letters.indexOf(Math.max(...letters));
  return placed.filter((piece) => piece.direction === main).map(({ at: [x, y], length, size, text, font }) => ({
    // Arabic and Hebrew pages are mirrored, so that reading order is always from small to large.
    x: isRightToLeft > 0 ? -x - length : x,
    end: isRightToLeft > 0 ? -x : x + length,
    y,
    size,
    text,
    font,
  }));
}

/** Joins the pieces of one line, with " | " between cells of a table. */
function toLine(row) {
  const pieces = [...row].sort((one, other) => one.x - other.x);
  const main = pieces.reduce((longest, piece) => (piece.text.length > longest.text.length ? piece : longest));
  let text = '';
  let cells = 1;
  let last = null;
  for (const piece of pieces) {
    const words = piece.text.replace(/\s+/g, ' ');
    const gap = last ? piece.x - last.end : 0;
    const isRaised = piece.size < main.size * 0.85 && main.y - piece.y > main.size * 0.15;
    if (isRaised && last && gap < main.size) {
      text += raised(words.trim(), text) + (/\s$/.test(words) ? ' ' : '');
    } else if (last && gap > main.size * CELL_GAP && !isLabel(text, words)) {
      text = `${text.trimEnd()} | ${words.trimStart()}`;
      cells += 1;
    } else {
      text += last && gap > main.size * 0.12 && !/\s$/.test(text) && !/^\s/.test(words) ? ` ${words}` : words;
    }
    last = piece;
  }
  return {
    text: text
      // Symbol fonts keep their bullets among characters without a meaning.
      .replace(/^[\ue000-\uf8ff]\s*(?=\S)/, '• ')
      .replace(/[\u0000-\u001f\u007f-\u009f\ue000-\uf8ff]/g, '')
      // The dots in a table of contents.
      .replace(/(?:[.·•_…]\s*){5,}/g, '… ')
      .trim(),
    cells,
    x: pieces[0].x,
    end: Math.max(...pieces.map((piece) => piece.end)),
    y: main.y,
    size: main.size,
    tallest: Math.max(...pieces.map((piece) => piece.size)),
    font: main.font,
  };
}

/** The number of a chapter or the sign of a list item stands apart, but isn't a cell. */
function isLabel(text, next) {
  return BULLET.test(`${text}.`) || NUMBERED.test(`${text} `) || (/^\d{1,2}(?:\.\d{1,2})*$/.test(text) && /^\s*\p{L}/u.test(next));
}

/** Small raised numbers are powers after a number or a short unit, and otherwise point to a note. */
function raised(words, before) {
  if (/^[a-z]{2,3}$/i.test(words) || /^[®™°′″]/.test(words)) return words;
  if (/^[-−–+]?\d+$/.test(words) && /(?:^|[^\d.,\p{L}])(?:\d{1,3}|\p{L}{1,2})$/u.test(before)) return `^${words}`;
  return /^[\d\s,;–*†‡§¶a-z✉-]+$/.test(words) && /[\p{L}\d.,;:!?)\]”’"]{3}$/u.test(before) ? '' : words;
}

/** Laws and manuscripts often number the lines of every page in the margin: 1, 2, 3 or 5, 10, 15. */
function dropLineNumbers(pages) {
  const isNumber = (piece) => /^\d{1,4}$/.test(piece.text.trim());
  const numbered = pages.map(({ rows }) => {
    const pieces = rows.flat();
    const starts = pieces.filter((piece) => /\p{L}{2}/u.test(piece.text)).map((piece) => piece.x).sort((one, other) => one - other);
    const textStart = starts[Math.floor(starts.length / 10)];
    return pieces.filter((piece) => isNumber(piece) && piece.end < textStart).sort((one, other) => one.y - other.y);
  }).filter((numbers) => {
    const steps = numbers.slice(1).map((piece, index) => piece.text - numbers[index].text);
    return steps.length >= 4 && steps[1] > 0 && steps.filter((step) => step === steps[1]).length > steps.length * 0.8;
  });
  if (numbered.length < 3 || numbered.length < pages.length / 2) return;
  const edge = Math.max(...numbered.flat().map((piece) => piece.end));
  for (const page of pages) {
    page.rows = page.rows.map((row) => row.filter((piece) => !isNumber(piece) || piece.end > edge)).filter((row) => row.length);
  }
}

// Pages ---------------------------------------------------------------------

/** Some files don't say which letters their shapes stand for, and give nonsense instead. */
function isReadable(rows) {
  const letters = rows.flat().map((piece) => piece.text).join('').replace(/\s/g, '');
  if (!letters) return false;
  const strange = letters.match(/[\u0000-\u001f\u007f-\u009f\ue000-\uf8ff\ufffd]/g)?.length ?? 0;
  return strange < letters.length * 0.1;
}

/** Nobody needs to hear that an empty page couldn't be read, or one with nothing but the line that is on every page. */
async function showsMore({ page, rows }) {
  const { fnArray, argsArray } = await page.getOperatorList();
  page.cleanup();
  // Pictures are known by names such as "img_p0_1", or "g_d0_img_p0_1" when several pages share one.
  const hasPicture = argsArray.some((args) => /(?:^|_)(?:img|mask)_/.test(args?.[0]) || args?.[0]?.width > 1);
  return hasPicture || (!rows.length && fnArray.length >= 10);
}

/**
 * Takes out page numbers, and the lines that return at the top or bottom of the
 * pages. The first of those stays, because it can be the head of a table.
 */
function dropRepeats(pages, style) {
  const enough = Math.min(3, Math.max(2, pages.length));
  for (const side of [1, -1]) {
    const outer = pages.flatMap(({ number, lines }) => {
      const fromEdge = [...lines].sort((one, other) => side * (one.y - other.y)).slice(0, 5);
      return fromEdge.map((line, index) => ({
        line,
        number,
        isAlone: index === 0 && !(Math.abs(fromEdge[1]?.y - line.y) < line.size * 1.2),
        keys: waysToCount(line, number),
      }));
    }).filter(({ line }) => line.size < style.size * 1.4);

    const heights = new Map();
    for (const { line, keys } of outer) for (const key of keys) heights.set(key, [...heights.get(key) ?? [], line.y]);
    const kept = new Set();
    const dropped = new Set();
    for (const { line, number, isAlone, keys } of outer) {
      const repeated = keys.filter((key) => heights.get(key).filter((y) => Math.abs(y - line.y) < line.size * 2).length >= enough);
      const isPageNumber = !/\p{L}{3}/u.test(line.text.replace(PAGE_WORDS, '')) && (repeated.length > 0
        || (isAlone && Number(/\d+/.exec(line.text)?.[0]) === number && PAGE_NUMBER.test(line.text)));
      if (repeated.length) line.isRepeated = true;
      if (isPageNumber || repeated.some((key) => kept.has(key))) dropped.add(line);
      for (const key of repeated) kept.add(key);
    }
    for (const page of pages) page.lines = page.lines.filter((line) => !dropped.has(line));
  }
}

/**
 * The words of a line, and the same words with each number counted from the
 * number of the page. "12 Annual Report" on page 14 and "13 Annual Report" on
 * page 15 then have one in common.
 */
function waysToCount(line, page) {
  const text = `${Math.round(line.size)} ${line.text.toLowerCase().replace(ROMAN, '~')}`;
  const start = text.indexOf(' ') + 1;
  const numbers = [...text.slice(start).matchAll(/\d+/g)];
  return [text, ...numbers.map((match) => {
    const at = start + match.index;
    return `${text.slice(0, at)}#${match[0] - page}#${text.slice(at + match[0].length)}`;
  })];
}

// Paragraphs ----------------------------------------------------------------

function toParagraphs(pages, style) {
  const paragraphs = [];
  // For each font, the last paragraph if it stopped in the middle of a sentence. A
  // column, a page, a picture or a footnote can come between it and the rest.
  const unfinished = new Map();
  let latest = null;
  const fontOf = (line) => `${line.font} ${Math.round(line.size * 2)}`;
  for (const { lines } of pages) {
    for (const block of toBlocks(lines, style)) {
      const [first] = block;
      const last = block[block.length - 1];
      const parts = joinBlock(block);
      const same = unfinished.get(fontOf(first));
      const before = same?.isFull ? same : latest ?? same;
      const goesOn = before && first.cells === 1 && !isListItem(first.text)
        && (/^\p{Ll}/u.test(first.text) || (before === latest && before === same && before.isFull));
      if (goesOn) paragraphs[before.index] = join(paragraphs[before.index], parts.shift());
      const index = parts.length ? paragraphs.push(...parts) - 1 : before.index;

      const isLong = last.end - last.x > last.size * 15;
      latest = last.cells > 1 || SENTENCE_END.test(last.text) ? null
        : { index, isFull: block.length > 1 && isLong && last.end > rightEdge(block) - last.size * 4 };
      if (latest) unfinished.set(fontOf(last), latest);
      else unfinished.delete(fontOf(last));
    }
  }
  return paragraphs;
}

/** The letter height of most of the text, and the usual distance between its lines. */
function commonStyle(pages) {
  const most = (values) => {
    const counts = new Map();
    for (const [value, count] of values) counts.set(value, (counts.get(value) ?? 0) + count);
    return [...counts].sort((one, other) => other[1] - one[1])[0]?.[0];
  };
  const size = most(pages.flatMap(({ lines }) => lines.map((line) => [Math.round(line.size * 2) / 2, line.text.length])));
  const steps = pages.flatMap(({ lines }) => lines.slice(1).map((line, index) => (line.y - lines[index].y) / line.size))
    .filter((step) => step > 0.9 && step < 3);
  return { size, step: most(steps.map((step) => [Math.round(step * 20) / 20, 1])) ?? 1.2 };
}

/** Splits a page where the letter height changes, a gap is wider than usual, or the text jumps to another spot. */
function toBlocks(lines, style) {
  const blocks = [];
  lines.forEach((line, index) => {
    const before = lines[index - 1];
    const step = before && (line.y - before.y) / line.size;
    const isNext = before && step > 0 && step < Math.max(style.step * 1.25, 1.4)
      && line.x < before.end && line.end > before.x
      // Small capitals make part of a line smaller.
      && (Math.abs(line.size - before.size) < line.size * 0.08 || Math.abs(line.tallest - before.tallest) < line.size * 0.08);
    // A big first letter that reaches down over several lines.
    if (before && /^\p{Lu}$/u.test(before.text) && before.size > line.size * 1.7) {
      blocks.at(-1).pop();
      if (!blocks.at(-1).length) blocks.pop();
      blocks.push([{ ...line, text: before.text + line.text }]);
    } else if (isNext) blocks.at(-1).push(line);
    else blocks.push([line]);
  });
  return blocks;
}

const rightEdge = (block) => Math.max(...block.map((line) => line.end));
const isListItem = (text) => BULLET.test(text) || NUMBERED.test(text);

/** The number or letter in front of a list item, as a number to count with. */
function countOf(text) {
  const [, label] = /^\(?(\d{1,3}|[a-z])[.)]\s/i.exec(text) ?? [];
  return label ? Number(label) || label.toLowerCase().charCodeAt(0) : null;
}

/** Joins the lines of a block into one or more paragraphs. */
function joinBlock(block) {
  const right = rightEdge(block);
  const parts = [block[0].text];
  let count = countOf(block[0].text);
  for (let index = 1; index < block.length; index += 1) {
    const [before, line, after] = [block[index - 1], block[index], block[index + 1]];
    const indent = line.size * 0.8;
    const isIndented = line.x > before.x + indent && (!after || after.x < line.x - indent);
    // A line that had room for the next word was ended on purpose.
    const [word] = line.text.split(' ', 1);
    const wordWidth = ((line.end - line.x) * (word.length + 1)) / line.text.length;
    const isEnded = before.end + wordWidth < right - line.size * 0.5 || /… ?\S{1,5}(?: \S)?$/.test(before.text);
    const isSentenceEnd = SENTENCE_END.test(before.text);
    const isNext = count !== null && countOf(line.text) === count + 1;
    const isNewItem = BULLET.test(line.text) || isNext || (NUMBERED.test(line.text) && (isEnded || isSentenceEnd));
    if (isNewItem) count = countOf(line.text);

    if (line.cells > 1 || before.cells > 1 || isNewItem) parts.push(`${parts.pop()}\n${line.text}`);
    else if (isIndented || (isEnded && isSentenceEnd)) parts.push(line.text);
    else if (isEnded) parts.push(`${parts.pop()}\n${line.text}`);
    else parts.push(join(parts.pop(), line.text));
  }
  return parts;
}

/** Puts two lines of one sentence together. */
function join(before, after) {
  if (/\p{L}[-‐\u00ad]$/u.test(before) && /^\p{L}/u.test(after)) return `${before.slice(0, -1)}-${LINE_END_HYPHEN}${after}`;
  if (/[\p{L}\d][-‐–—/]$/u.test(before) || WITHOUT_SPACE.test(`${before.slice(-1)}\n${after[0]}`)) return before + after;
  return `${before} ${after}`;
}

/** Whether a word needs its hyphen shows in how the same document writes it elsewhere. */
function mendHyphens(text) {
  const words = new Set(text.toLowerCase().match(/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu));
  return text.replace(new RegExp(`([\\p{L}\\d-]+)-${LINE_END_HYPHEN}([\\p{L}\\d]+)`, 'gu'), (_, start, end) => {
    const whole = `${start}${end}`.toLowerCase();
    const isCompound = !words.has(whole)
      && (words.has(`${start}-${end}`.toLowerCase()) || start.includes('-') || /^\p{Lu}/u.test(end));
    return isCompound ? `${start}-${end}` : start + end;
  });
}

// Title ---------------------------------------------------------------------

/**
 * The title in the file is often a leftover such as "Microsoft Word - draft3.doc".
 * It is only used when its words are on the first pages. Otherwise the largest
 * letters on the first page are the title.
 */
function findTitle(given, pages, style) {
  const wordsOf = (text) => text.toLowerCase().match(/\p{L}[\p{L}\d]+/gu) ?? [];
  const start = new Set(wordsOf(pages.slice(0, 3).flatMap(({ lines }) => lines.map((line) => line.text)).join(' ')));
  const words = wordsOf(given ?? '');
  if (words.length > 1 && words.filter((word) => start.has(word)).length > words.length * 0.6) {
    return given.replace(/\s+/g, ' ').trim();
  }
  const lines = pages[0].lines.filter((line) => /\p{L}{2}/u.test(line.text));
  const largest = Math.max(...lines.map((line) => line.size));
  const isLarge = (line) => line.size > largest * 0.97;
  const from = lines.findIndex(isLarge);
  const length = lines.slice(from).findIndex((line) => !isLarge(line));
  const heading = lines.slice(from, length < 0 ? undefined : from + length).map((line) => line.text).join(' ');
  return largest > style.size * 1.15 && heading.length <= 250 ? heading : null;
}
