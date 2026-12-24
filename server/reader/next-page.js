const PAGE_WORDS = ['page', 'p', 'pg', 'paged', 'pagina', 'seite', 'part'];

/**
 * The address of the next part of an article that is split over numbered pages,
 * or null. `first` is the address of its first page. Only addresses that are the
 * same apart from the number count, because "next" often leads to another story.
 */
export function findNextPage(document, first, number) {
  const wanted = new Set(numberedForms(first, number + 1).map(plain));
  for (const link of document.querySelectorAll('a[href], link[rel="next"][href]')) {
    const target = URL.parse(link.getAttribute('href'), first);
    if (target && wanted.has(plain(target))) return target.href;
  }
  return null;
}

function numberedForms(first, number) {
  const path = first.pathname.replace(/\/+$/, '');
  const [, stem, ending] = /^(.+)(\.[a-z]{3,5})$/i.exec(path) ?? [];
  const paths = [`${path}/${number}`, ...PAGE_WORDS.flatMap((word) => [
    `${path}/${word}/${number}`, `${path}/${word}-${number}`, `${path}/${word}${number}`,
  ])];
  if (stem) {
    for (const sign of ['-', '_', ',']) {
      paths.push(`${stem}${sign}${number}${ending}`);
      for (const word of PAGE_WORDS) {
        paths.push(`${stem}${sign}${word}-${number}${ending}`, `${stem}${sign}${word}${number}${ending}`);
      }
    }
  }
  const change = (edit) => {
    const url = new URL(first);
    edit(url);
    return url;
  };
  return [
    ...paths.map((changed) => change((url) => { url.pathname = changed; })),
    ...PAGE_WORDS.map((word) => change((url) => { url.searchParams.set(word, number); })),
  ];
}

/** Compares addresses without the details that don't matter. */
function plain(url) {
  const params = [...url.searchParams].filter(([, value]) => value).map((pair) => pair.join('=')).sort().join('&');
  return `${url.hostname}${url.pathname.replace(/\/+$/, '')}?${params}`.toLowerCase();
}
