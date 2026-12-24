// Claude is asked for "- ". When it uses another mark, it does so for the whole list, so the most
// common one counts. In a normal list, "-5°C was recorded" and "**Bold** words" don't start a bullet.
const MARKS = [
  /^(?:[-*]\s+|•\s*)(?=\S)/,
  /^\d{1,2}[.)]\s+(?=\S)/,
  /^[–—]\s*(?=\S)/,
  /^-(?=\S)/,
];
const NOTE = /^[*_]*note[*_]*\s*:[*_]*\s*/i;
const HEADING = /^#+\s/;

// Blank lines, dividers and bullets without any text.
const NOTHING = /^[-–—*_=•`\s]*$/;

// Such as "Here are the 30 points:" above the title.
const INTRODUCTION = /:[*_]*$/;

/**
 * Reads what Claude wrote: a title, lines starting with "- ", and sometimes a last
 * line starting "Note:". Small differences in style don't matter.
 */
export function readAnswer(answer) {
  const parts = splitIntoParts(answer);
  const afterBullets = 1 + parts.findLastIndex((part) => part.marked && !NOTE.test(part.text));
  const bullets = parts.slice(0, afterBullets).filter((part) => part.marked).map((part) => withoutBold(part.text));
  const note = parts.slice(afterBullets).find((part) => NOTE.test(part.text));
  const above = parts.slice(0, Math.max(0, parts.findIndex((part) => part.marked)));
  const title = above.find((part) => !INTRODUCTION.test(part.text)) ?? above[0];
  return {
    title: title ? cleanTitle(title.text) : null,
    bullets: [...new Set(bullets)],
    note: note ? withoutBold(note.text.replace(NOTE, '').replace(/[*_]+$/, '')) : null,
  };
}

/** One part per title, bullet or note. A line without a mark right below one belongs to it. */
function splitIntoParts(answer) {
  const lines = answer.split('\n').map((line) => line.trim());
  const uses = MARKS.map((mark) => lines.filter((line) => mark.test(line)).length);
  const mark = MARKS[uses.indexOf(Math.max(...uses))];

  const parts = [];
  let current = null;
  for (const line of lines) {
    if (NOTHING.test(line)) {
      current = null;
      continue;
    }
    const marked = mark.test(line);
    const startsNew = marked || NOTE.test(line) || HEADING.test(line)
      || (current && !current.marked && INTRODUCTION.test(current.text));
    if (current && !startsNew) {
      current.text += ` ${line}`;
    } else {
      current = { marked, text: line.replace(mark, '') };
      parts.push(current);
    }
  }
  return parts;
}

function cleanTitle(text) {
  return withoutBold(text.replace(/^#+\s+|\s+#+$/g, '')).replace(/^title\s*:\s*/i, '');
}

/** Removes the stars around **bold** words, but not from "2**3" or "**kwargs". */
function withoutBold(text) {
  return text.replace(/(?<![\p{L}\p{N}*])\*\*(?=\S)(.+?)(?<=\S)\*\*(?![\p{L}\p{N}*])/gu, '$1');
}
