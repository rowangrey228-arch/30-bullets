import { SiteError } from '../errors.js';
import { findGoogleFile, nameOfFile, openGoogleFile } from './google-files.js';
import { isGoogleNews, unwrapGoogle } from './google-links.js';
import { findStoryAddress } from './google-news.js';
import { plainAddress } from './plain-address.js';
import { readAnswer } from './read-answer.js';
import { startVisit } from './safe-fetch.js';
import { watchVideo } from './watch-video.js';
import { isYouTube, toVideoAddress } from './youtube-link.js';

const MOST_STEPS = 10;
// Storage services give out addresses that only work for a few minutes.
const IS_TEMPORARY = /[?&](?:X-Amz-Signature|X-Goog-Signature|AWSAccessKeyId|Signature|Expires|sig)=/i;

/** Follows a link to the real page behind it, and reads that page by its own type. */
export async function readLink(link, { isGuess, onStage, signal, dispatcher }) {
  const visit = startVisit({ signal, dispatcher });
  const seen = [];
  let askedUrl = null;
  let url = link;

  for (let step = 0; step <= MOST_STEPS; step += 1) {
    url = unwrapGoogle(url);
    askedUrl ??= url.href;
    if (isYouTube(url)) return watchVideo(toVideoAddress(url), { onStage, signal });
    if (isGoogleNews(url)) {
      url = await findStoryAddress(url, visit);
      askedUrl = url.href;
      continue;
    }
    const file = findGoogleFile(url);
    if (file) {
      const response = await openGoogleFile(file, visit);
      const source = await readAnswer(response, { askedUrl, seen, visit, signal });
      const name = nameOfFile(response.headers);
      // People name their Docs with care, but a PDF on Drive can be called "scan (3)".
      return { ...source, title: source.kind === 'pdf' ? source.title ?? name : name ?? source.title, url: file.page };
    }

    const response = await visit.open(url).catch((error) => {
      // The visitor typed no https://, and a few old sites only work without it.
      if (step > 0 || !isGuess || error.code !== 'broken_link') throw error;
      return visit.open(Object.assign(new URL(url), { protocol: 'http:' }));
    });
    seen.push(response.url.href);

    if (response.redirect) {
      await response.close();
      if (isSentToFrontPage(response.url, response.redirect)) throw new SiteError('broken_link');
      url = response.redirect;
      continue;
    }
    const source = await readAnswer(response, { askedUrl, seen, visit, signal });
    if (!source.goTo) {
      const lasting = seen.findLast((address) => !IS_TEMPORARY.test(address)) ?? seen[0];
      return { ...source, url: plainAddress(lasting) };
    }
    url = new URL(source.goTo);
  }
  throw new SiteError('broken_link');
}

/** Many sites send visitors to their front page when an article is gone. */
function isSentToFrontPage(from, to) {
  const site = (url) => url.hostname.replace(/^(?:www|m)\./, '');
  const steps = from.pathname.split('/').filter(Boolean);
  const isDeep = steps.length > 2 || steps.some((step) => step.length > 20);
  return isDeep && site(from) === site(to) && /^\/(?:[a-z]{2}\/?)?$/.test(to.pathname) && !to.search;
}
