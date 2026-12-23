// The space after - and * matters: "-5°C was recorded" and "**Bold** words" don't start a bullet.
const MARK = /^(?:[-*]\s+|•\s*)(?=\S)/;
const NOTE = /^[*_]*note\s*:[*_]*\s*/i;
const HEADING = /^#+\s/;

// Blank lines, dividers and bullets without any text.
const NOTHING = /^[-*_=•\s]*$/;

/**
 * Reads what Claude wrote: a title, lines starting with "- ", and sometimes a last
 * line starting "Note:". Small differences in style don't matter.
 */
export function readAnswer(answer) {
  const parts = splitIntoParts(answer);
  const afterBullets = 1 + parts.findLastIndex((part) => part.marked && !NOTE.test(part.text));
  const bullets = parts.slice(0, afterBullets).filter((part) => part.marked).map((part) => withoutBold(part.text));
  const note = parts.slice(afterBullets).find((part) => NOTE.test(part.text));
  const hasTitle = parts.length > 0 && !parts[0].marked && parts[0] !== note;
  return {
    title: hasTitle ? cleanTitle(parts[0].text) : null,
    bullets: [...new Set(bullets)],
    note: note ? withoutBold(note.text.replace(NOTE, '').replace(/[*_]+$/, '')) : null,
  };
}

/** One part per title, bullet or note. A line without a mark right below one belongs to it. */
function splitIntoParts(answer) {
  const parts = [];
  let current = null;
  for (const line of answer.split('\n').map((each) => each.trim())) {
    if (NOTHING.test(line)) {
      current = null;
      continue;
    }
    const marked = MARK.test(line);
    if (current && !marked && !NOTE.test(line) && !HEADING.test(line)) {
      current.text += ` ${line}`;
    } else {
      current = { marked, text: line.replace(MARK, '') };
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
