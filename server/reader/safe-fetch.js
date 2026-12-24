import dns from 'node:dns';
import { isIP } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { Agent, fetch } from 'undici';
import settings from '../../settings.js';
import { SiteError } from '../errors.js';
import { createCookieJar } from './cookies.js';
import { isPublicAddress } from './public-address.js';

const WAIT_FOR_ANSWER = 20_000;
const WAIT_FOR_EVERYTHING = 45_000;
const LONGEST_PAUSE = 5_000;
const MOST_REDIRECTS = 10;
const FIRST_LOOK = 1024;

const safeAgent = new Agent({
  // Checking a name first and connecting later leaves a gap in which the name can
  // start pointing somewhere else. So the check happens as part of connecting.
  connect: { lookup: lookUpPublic, timeout: 10_000 },
  // HTTP/2 puts all visits to a site on one connection, and giving up on one page
  // (too big, or the visitor left) then breaks the visits after it.
  allowH2: false,
  maxHeaderSize: 65_536,
});

export function lookUpPublic(name, options, done) {
  dns.lookup(name, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    if (!found.length || !found.every(({ address }) => isPublicAddress(address))) {
      return done(new SiteError('private_address'));
    }
    return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
  });
}

/** Refuses addresses this site must never open. Numeric ones never reach lookUpPublic. */
export function checkAddress(url) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new SiteError('broken_link');
  const host = url.hostname.replace(/^\[|\]$|\.$/g, '');
  const isPrivate = isIP(host)
    ? !isPublicAddress(host)
    : !host.includes('.') || /\.(localhost|local|internal|home\.arpa)$/.test(host);
  if (isPrivate || url.username || url.password || !['', '80', '443'].includes(url.port)) {
    throw new SiteError('private_address');
  }
}

/**
 * Everything needed to read one visitor's link: a time limit, a few cookies and
 * a safe way to open addresses. Every address the server opens goes through here.
 */
export function startVisit({ signal, dispatcher = safeAgent } = {}) {
  const timeUp = AbortSignal.timeout(WAIT_FOR_EVERYTHING);
  const cookies = createCookieJar();

  /** Opens one address. It does not follow a redirect, only says where it leads. */
  async function open(address, options) {
    const response = await openOnce(address, options);
    const pause = askedPause(response);
    if (pause === null) return response;
    await response.close();
    await wait(pause, null, { signal }).catch(() => signal.throwIfAborted());
    return openOnce(address, options);
  }

  async function openOnce(address, { method = 'GET', headers = {}, body } = {}) {
    const url = new URL(address);
    checkAddress(url);
    const slow = new AbortController();
    const timer = setTimeout(() => slow.abort(), WAIT_FOR_ANSWER);
    const stop = AbortSignal.any([timeUp, slow.signal, ...(signal ? [signal] : [])]);

    const orExplain = async (work) => {
      try {
        return await work();
      } catch (error) {
        signal?.throwIfAborted();
        throw explain(error, stop);
      }
    };

    const cookie = cookies.headerFor(url);
    const response = await orExplain(() => fetch(url, {
      method,
      body,
      dispatcher,
      redirect: 'manual',
      signal: stop,
      headers: {
        'user-agent': `Mozilla/5.0 (compatible; ${settings.summarizer.readerName})`,
        accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.9,*;q=0.5',
        ...(cookie && { cookie }),
        ...headers,
      },
    })).finally(() => clearTimeout(timer));
    cookies.save(url, response.headers.getSetCookie());

    return {
      url,
      status: response.status,
      headers: response.headers,
      redirect: whereTo(response, url),

      /**
       * The whole answer, unpacked. Stops with too_big as soon as it passes `most`
       * bytes, and with wrong_type when `isRight` doesn't recognize how it starts.
       */
      read: (most, isRight = () => true) => orExplain(async () => {
        const parts = [];
        let size = 0;
        let isChecked = false;
        const check = () => {
          isChecked = true;
          if (!isRight(Buffer.concat(parts))) throw new SiteError('wrong_type');
        };
        for await (const part of response.body ?? []) {
          size += part.length;
          if (size > most) throw new SiteError('too_big');
          parts.push(part);
          if (!isChecked && size >= FIRST_LOOK) check();
        }
        if (!isChecked) check();
        return Buffer.concat(parts);
      }),

      /** Hangs up without reading the answer. */
      close: () => response.body?.cancel().catch(() => {}),
    };
  }

  /** Opens an address and goes wherever it redirects, checking each address on the way. */
  async function follow(address, options) {
    let next = address;
    for (let step = 0; step <= MOST_REDIRECTS; step += 1) {
      const response = await open(next, options);
      if (!response.redirect) return response;
      await response.close();
      next = response.redirect;
    }
    throw new SiteError('broken_link');
  }

  return { open, follow };
}

/** Busy sites such as Wikipedia can ask for a few seconds of patience before the next visit. */
function askedPause({ status, headers }) {
  const pause = Number(headers.get('retry-after') ?? NaN) * 1000;
  return status === 429 && pause <= LONGEST_PAUSE ? pause : null;
}

function whereTo(response, url) {
  if (response.status < 300 || response.status > 399) return null;
  const location = response.headers.get('location');
  // Some sites send plain UTF-8 letters here, which arrive as separate bytes.
  return location && URL.parse(Buffer.from(location, 'latin1').toString(), url);
}

const TIMEOUTS = new Set([
  'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT',
]);

/** Turns a failed connection into something the visitor can understand. */
function explain(error, stop) {
  for (let cause = error; cause; cause = cause.cause) {
    if (cause instanceof SiteError) return cause;
    if (stop.aborted || TIMEOUTS.has(cause.code)) return new SiteError('timeout', { cause: error });
  }
  return new SiteError('broken_link', { cause: error });
}
