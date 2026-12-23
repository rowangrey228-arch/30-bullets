// The fonts in settings.js that don't come with the site are fetched from Google Fonts.

/** `css` is the site's stylesheet, which names the fonts the site brings along itself. */
export function otherFonts(fonts, css) {
  const own = [...css.matchAll(/font-family: "([^"]+)"/g)].map(([, name]) => name);
  const others = [...new Set(Object.values(fonts))].filter((name) => !own.includes(name));
  // Google leaves out the weights a font doesn't have.
  return others.map((name) => (
    `https://fonts.googleapis.com/css?family=${encodeURIComponent(name).replaceAll('%20', '+')}:400,600,700,900&display=swap`
  ));
}
