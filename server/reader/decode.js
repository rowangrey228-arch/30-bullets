const MARKS = [
  { bytes: [0xEF, 0xBB, 0xBF], name: 'utf-8' },
  { bytes: [0xFE, 0xFF], name: 'utf-16be' },
  { bytes: [0xFF, 0xFE], name: 'utf-16le' },
];

/** Turns the bytes of a page into text, using the alphabet the page was written in. */
export function decodeText(bytes, contentType = '') {
  const mark = MARKS.find((one) => one.bytes.every((byte, index) => bytes[index] === byte));
  if (mark) return new TextDecoder(mark.name).decode(bytes);

  // Some pages name the wrong alphabet. Bytes that form proper UTF-8 letters are
  // never anything else, so that beats whatever the page says.
  if (bytes.some((byte) => byte > 127)) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch { /* Not UTF-8. Go by the name instead. */ }
  }

  const start = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
  const name = /charset\s*=\s*["']?([\w:-]+)/i.exec(contentType)?.[1]
    ?? /<meta[^>]+charset\s*=\s*["']?([\w:-]+)/i.exec(start)?.[1]
    ?? /^\s*<\?xml[^>]+encoding\s*=\s*["']([\w:-]+)/i.exec(start)?.[1];
  try {
    return new TextDecoder(name ?? 'windows-1252').decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
