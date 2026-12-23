import { createHmac } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { getCache } from '@vercel/functions';
import settings from '../settings.js';
import { SiteError } from './errors.js';

// Links that fail don't use up a summary, but opening them still costs the
// site something, so there is a looser limit on tries.
const TRIES_PER_SUMMARY = 5;

const TWO_DAYS = 2 * 24 * 60 * 60;
const CACHE_PATIENCE = 1500;

/**
 * Counts summaries per visitor and for everyone together, starting again at
 * midnight UTC.
 *
 * The counts live in two places. `memory` is exact but forgotten when the host
 * restarts the server. `cache` is the host's shared cache: it remembers, but two
 * requests at the same moment can overwrite each other. The higher count wins.
 */
export function createLimits({
  cache = getCache({ namespace: '30-bullets' }),
  today = () => new Date().toISOString().slice(0, 10),
} = {}) {
  const { perVisitorPerDay, everyonePerDay } = settings.summarizer;
  const memory = new Map();
  let memoryDay = today();

  async function add(name, amount) {
    const day = today();
    if (day !== memoryDay) {
      memory.clear();
      memoryDay = day;
    }
    const key = `${day}:${name}`;
    const saved = Number(await patiently(() => cache.get(key))) || 0;
    // Nothing waits between reading and writing `memory`, so requests that
    // arrive together on this server each get their own number.
    const total = Math.max(count(key), saved) + amount;
    memory.set(key, total);
    if (amount) await patiently(() => cache.set(key, count(key), { ttl: TWO_DAYS }));
    return total;
  }

  const count = (key) => memory.get(key) ?? 0;

  async function take(name, limit, code) {
    const total = await add(name, 1);
    if (total > limit) {
      await add(name, -1);
      throw new SiteError(code, { values: { limit } });
    }
    return limit - total;
  }

  return {
    forVisitor(request) {
      const visitor = visitorName(request);
      return {
        /** Call before opening a link or reading text. */
        async startTry() {
          if (await add(visitor, 0) >= perVisitorPerDay) {
            throw new SiteError('visitor_limit', { values: { limit: perVisitorPerDay } });
          }
          if (await add('everyone', 0) >= everyonePerDay) throw new SiteError('site_limit');
          await take(`${visitor}:tries`, perVisitorPerDay * TRIES_PER_SUMMARY, 'too_many_tries');
        },

        /** Call just before paying for a summary. Says how many are left. */
        async takeSummary() {
          const left = await take(visitor, perVisitorPerDay, 'visitor_limit');
          try {
            await take('everyone', everyonePerDay, 'site_limit');
          } catch (error) {
            await add(visitor, -1);
            throw error;
          }
          return left;
        },

        /** Call when the summary failed and cost nothing. */
        async giveBack() {
          await add(visitor, -1);
          await add('everyone', -1);
        },
      };
    },
  };
}

/** A slow or broken cache must never stop a visitor. */
async function patiently(work) {
  let timer;
  const tooSlow = new Promise((resolve) => { timer = setTimeout(resolve, CACHE_PATIENCE, null); });
  try {
    return await Promise.race([work(), tooSlow]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Scrambles the visitor's address with a secret, so it is never stored as it is. */
function visitorName(request) {
  // Vercel writes these headers itself, so a visitor can't fake them.
  const address = request.headers.get('x-real-ip')
    ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? 'unknown';
  return createHmac('sha256', process.env.ANTHROPIC_API_KEY ?? 'no key yet')
    .update(household(address))
    .digest('base64url')
    .slice(0, 22);
}

/** One home or phone gets billions of IPv6 addresses that share the first four groups. */
function household(address) {
  const v4 = address.match(/(?:^|:)(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (v4) return v4;
  if (!isIPv6(address)) return address;
  const [start, end] = address.split('%')[0].split('::');
  const groups = start ? start.split(':') : [];
  if (end !== undefined) {
    const last = end ? end.split(':') : [];
    while (groups.length + last.length < 8) groups.push('0');
    groups.push(...last);
  }
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':');
}
