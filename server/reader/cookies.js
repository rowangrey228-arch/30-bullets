const MOST_COOKIES = 100;

/**
 * Remembers cookies while one link is being read, then forgets them. Some sites
 * send a visitor without cookies round in circles.
 */
export function createCookieJar() {
  const jar = new Map();

  return {
    save(url, lines) {
      for (const line of lines) {
        const [pair, ...rest] = line.split(';').map((part) => part.trim());
        const equals = pair.indexOf('=');
        if (equals < 1 || jar.size >= MOST_COOKIES) continue;

        const details = new Map(rest.map((part) => {
          const [name, value = ''] = part.split('=');
          return [name.toLowerCase(), value];
        }));
        const shared = sharedWith(url.hostname, details.get('domain'));
        const host = shared ?? url.hostname;
        const key = `${host} ${pair.slice(0, equals)}`;
        const over = details.has('max-age')
          ? Number(details.get('max-age')) <= 0
          : Date.parse(details.get('expires')) <= Date.now();
        if (over) jar.delete(key);
        else jar.set(key, { pair, host, shared: Boolean(shared), secure: details.has('secure') });
      }
    },

    headerFor(url) {
      return [...jar.values()]
        .filter(({ host, shared }) => url.hostname === host || (shared && url.hostname.endsWith(`.${host}`)))
        .filter(({ secure }) => !secure || url.protocol === 'https:')
        .map(({ pair }) => pair)
        .join('; ');
    },
  };
}

/** The wider name a cookie asks to be shared with, if the host really belongs to it. */
function sharedWith(host, domain = '') {
  const wide = domain.replace(/^\./, '').toLowerCase();
  if (host !== wide && !host.endsWith(`.${wide}`)) return null;
  // Endings like co.uk or com.au belong to everyone, so nothing is shared there.
  return /^[^.]{1,3}\.[^.]{2}$|^[^.]*$/.test(wide) ? null : wide;
}
