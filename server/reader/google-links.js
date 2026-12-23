import { SiteError } from '../errors.js';

const GOOGLE = /^(?:([a-z\d-]+)\.)?google\.(?:[a-z]{2,3}|com?\.[a-z]{2})$/;
const SEARCH_PAGES = /^\/(?:search|webhp|imghp|images|videohp|shopping)?\/?$/;

/**
 * Google wraps other sites' addresses in its own. Returns the address inside, or
 * the same one when there is nothing to unwrap.
 */
export function unwrapGoogle(url) {
  // One wrapper can hold another, such as a consent page around a search link.
  for (let layer = 0; layer < 5; layer += 1) {
    const inside = unwrapOnce(url);
    if (!inside) return url;
    url = inside;
  }
  return url;
}

function unwrapOnce(url) {
  const { hostname, pathname, searchParams } = url;
  const linkIn = (...names) => {
    const link = names.map((name) => searchParams.get(name)).find(Boolean);
    return link && URL.parse(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  };

  if (hostname.endsWith('.translate.goog')) return fromTranslated(url);
  if (hostname.endsWith('.cdn.ampproject.org')) return fromPath(/^\/[a-z]+\/(s\/)?(.+)/, url);
  if (hostname === 'www.youtube.com' && pathname === '/redirect') return linkIn('q');
  if (hostname === 'consent.youtube.com') return linkIn('continue');

  const google = GOOGLE.exec(hostname);
  if (!google) return null;
  const service = google[1] ?? 'www';
  if (service === 'consent') return linkIn('continue');
  if (service === 'translate') return linkIn('u');
  if (service === 'scholar') {
    if (pathname.startsWith('/scholar_url')) return linkIn('url');
    if (pathname === '/scholar') throw new SiteError('google_search');
    return null;
  }
  if (service === 'news') {
    // Front pages, topics and searches hold many short previews, like search results do.
    if (!isGoogleNews(url)) throw new SiteError('google_search');
    return null;
  }
  if (!['www', 'm', 'images', 'encrypted'].includes(service)) return null;
  if (pathname === '/url') return linkIn('q', 'url');
  if (pathname === '/imgres') return linkIn('imgrefurl');
  if (pathname === '/aclk') return linkIn('adurl');
  if (pathname.startsWith('/amp/')) return fromPath(/^\/amp\/(s\/)?(.+)/, url);
  if (pathname.startsWith('/sorry')) throw new SiteError('blocked');
  if (SEARCH_PAGES.test(pathname)) throw new SiteError('google_search');
  return null;
}

/** Addresses such as /amp/s/www.example.com/page, where "s" stands for https. */
function fromPath(shape, url) {
  const [, secure, rest] = shape.exec(url.pathname) ?? [];
  return rest ? URL.parse(`${secure ? 'https' : 'http'}://${rest}${url.search}`) : null;
}

/** Translated pages live at names such as en-m-wikipedia-org.translate.goog. */
function fromTranslated(url) {
  const name = url.hostname.replace(/\.translate\.goog$/, '');
  // A real dash is doubled, so set those aside while the single ones turn into dots.
  const host = name.replaceAll('--', '\n').replaceAll('-', '.').replaceAll('\n', '-');
  const page = new URL(url);
  const scheme = page.searchParams.get('_x_tr_sch') === 'http' ? 'http' : 'https';
  const start = page.searchParams.get('_x_tr_hp') ?? '';
  for (const key of [...page.searchParams.keys()]) if (key.startsWith('_x_tr_')) page.searchParams.delete(key);
  return URL.parse(`${scheme}://${start}${host}${page.pathname}${page.search}`);
}

/** One story at Google News, whose real address has to be asked for. */
export function isGoogleNews(url) {
  return url.hostname === 'news.google.com' && /^\/(?:rss\/)?(?:articles|read)\/[\w-]+/.test(url.pathname);
}
