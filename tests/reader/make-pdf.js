// Builds small PDF files for tests, so that each test shows what is on the page.
//
//   makePdf([page, page], { title: 'What the file calls itself' })
//
// A page is a list of pieces: { text, x, y, size, font }. x counts from the left
// and y from the top, in points. A page is 612 wide and 792 high. Letters are all
// equally wide (0.6 × size), so the end of a line is easy to work out. `font` can be
// 'bold', or 'japanese' for text given as bytes. The piece 'picture' is a picture as
// big as the page, and an empty list is an empty page.
export function makePdf(pages, { title } = {}) {
  const objects = [];
  const add = (body) => objects.push(body);
  const text = (value) => `(${value.replace(/[\\()]/g, '\\$&')})`;
  const stream = (body, more = '') => `<< ${more} /Length ${body.length} >>\nstream\n${body}\nendstream`;

  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // The list of pages, filled in below.
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
  // This font isn't in the file. Its codes only turn into letters with a table from outside.
  add(`<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiMin-W3 /Encoding /90ms-RKSJ-H /DescendantFonts [<<
    /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiMin-W3 /DW 1000
    /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >>
    /FontDescriptor << /Type /FontDescriptor /FontName /HeiseiMin-W3 /Flags 4 /FontBBox [0 -200 1000 900]
      /ItalicAngle 0 /Ascent 850 /Descent -150 /CapHeight 700 /StemV 80 >> >>] >>`);
  add(stream('\x80', '/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8'));

  const kids = pages.map((page) => {
    const draw = [page].flat().map((piece) => {
      if (piece === 'picture') return 'q 612 0 0 792 0 0 cm /Picture Do Q';
      const { text: words, x, y, size = 11, font = 'plain' } = piece;
      const shown = Buffer.isBuffer(words) ? `<${words.toString('hex')}>` : text(words);
      return `BT /${font} ${size} Tf 1 0 0 1 ${x} ${792 - y} Tm ${shown} Tj ET`;
    }).join('\n');
    const content = add(stream(draw));
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${content} 0 R /Resources <<
      /Font << /plain 3 0 R /bold 4 0 R /japanese 5 0 R >> /XObject << /Picture 6 0 R >> >> >>`);
  });
  objects[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((number) => `${number} 0 R`).join(' ')}] >>`;
  const info = title === undefined ? '' : `/Info ${add(`<< /Title ${text(title)} >>`)} 0 R`;

  let file = '%PDF-1.7\n';
  const places = objects.map((body, index) => {
    const place = file.length;
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return place;
  });
  const table = places.map((place) => `${String(place).padStart(10, '0')} 00000 n \n`).join('');
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${info} >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(file, 'latin1');
}

/** Lines of text under each other. */
export function lines(texts, { x = 72, y = 100, size = 11, font } = {}) {
  return texts.map((text, index) => ({ text, x, y: y + index * size * 1.2, size, font }));
}
