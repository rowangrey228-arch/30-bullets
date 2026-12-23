/**
 * A formula as one line of text. Most pages keep the source the formula was
 * made from, which reads better than its loose symbols.
 */
export function formulaText(node) {
  const math = node.localName === 'math' ? node : node.querySelector('math');
  const source = math?.getAttribute('alttext')
    ?? sourceInWiki(math)
    ?? node.querySelector('annotation')?.textContent
    ?? (math ? spellOut(math) : node.querySelector('img')?.getAttribute('alt'))
    ?? '';
  return source.trim().replace(/^\{\\(?:display|text)style\s*([\s\S]*)\}$/, '$1').trim();
}

/** Wikipedia keeps the source in an attribute with JSON. */
function sourceInWiki(math) {
  try {
    return JSON.parse(math?.getAttribute('data-mw') ?? 'null')?.body?.extsrc ?? null;
  } catch {
    return null;
  }
}

/** Without its own signs, 10 to the power of 6 would read as 106. */
function spellOut(node) {
  if (!node.children.length) return node.textContent.trim();
  const parts = [...node.children].map(spellOut);
  const [first, second, third] = parts;
  switch (node.localName) {
    case 'msup': return `${first}^${second}`;
    case 'msub': return `${first}_${second}`;
    case 'msubsup': return `${first}_${second}^${third}`;
    case 'mfrac': return `(${first})/(${second})`;
    case 'msqrt': return `√(${parts.join('')})`;
    default: return parts.join('');
  }
}
