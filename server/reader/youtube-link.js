import { SiteError } from '../errors.js';

const HOSTS = /^(?:(?:www|m|music|gaming)\.)?youtube(?:-nocookie)?\.com$|^(?:www\.)?youtu\.be$/;
const VIDEO_ID = /^[\w-]{11}$/;
// These two are 11 letters long as well, but they stand for a playlist and a channel.
const NOT_IDS = new Set(['videoseries', 'live_stream']);

export const isYouTube = (url) => HOSTS.test(url.hostname);

/** Turns every form of YouTube link into the plain address of one video. */
export function toVideoAddress(url) {
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean);
  let id;
  if (url.hostname.endsWith('youtu.be')) id = first;
  else if (['shorts', 'live', 'embed', 'v', 'e'].includes(first)) id = second;
  else if (first === 'attribution_link') return toVideoAddress(new URL(url.searchParams.get('u') ?? '/', url));
  else id = url.searchParams.get('v');

  if (!id || NOT_IDS.has(id)) throw new SiteError('not_a_video');
  if (!VIDEO_ID.test(id)) throw new SiteError('broken_link');
  return `https://www.youtube.com/watch?v=${id}`;
}
