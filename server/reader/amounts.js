const DENSE_LETTERS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

/** The length of a text. Chinese, Japanese and Korean letters say more each, so they count twice. */
export function amountOf(text) {
  return text.length + (text.match(DENSE_LETTERS)?.length ?? 0);
}

/** The length of the real paragraphs in a text, without headings, buttons, short lists and tables. */
export function proseIn(text, shortest = 80) {
  return text.split('\n')
    .filter((line) => !line.includes(' | '))
    .map(amountOf)
    .filter((amount) => amount >= shortest)
    .reduce((sum, amount) => sum + amount, 0);
}
