/** Puts values into words such as '{left} left today'. */
export function fill(words, values = {}) {
  return words.replace(/\{(\w+)\}/g, (whole, name) => {
    const value = values[name];
    if (value === undefined) return whole;
    return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
  });
}
