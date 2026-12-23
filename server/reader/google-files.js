import { SiteError } from '../errors.js';

/**
 * Google Docs, Slides and Drive show a file only to visitors who run scripts, but
 * give out a plain copy at another address. Returns where that copy is and the
 * address people share, or null when the link isn't to such a file.
 */
export function findGoogleFile({ hostname, pathname, searchParams }) {
  const [, kind, id] = /^\/(?:a\/[^/]+\/)?(\w+)\/(?:u\/\d+\/)?d\/([\w-]{15,})/.exec(pathname) ?? [];

  if (hostname === 'docs.google.com') {
    // Published pages are ordinary ones, and their document itself can be private.
    if (pathname.endsWith('/pub')) return null;
    if (kind === 'document' || kind === 'presentation') {
      const page = `https://docs.google.com/${kind}/d/${id}`;
      return { page: `${page}/edit`, copy: kind === 'document' ? `${page}/export?format=txt` : `${page}/export/txt` };
    }
    if (/^\/(?:a\/[^/]+\/)?(?:spreadsheets|drawings)\//.test(pathname)) throw new SiteError('wrong_type');
  }
  if (hostname === 'drive.google.com') {
    if (pathname.startsWith('/drive/')) throw new SiteError('wrong_type'); // A folder.
    const file = kind === 'file' ? id : pathname === '/uc' && searchParams.get('id');
    if (!file) return null;
    const copy = new URL('https://drive.usercontent.google.com/download?export=download');
    copy.searchParams.set('id', file);
    // Older files need this second code as well.
    if (searchParams.has('resourcekey')) copy.searchParams.set('resourcekey', searchParams.get('resourcekey'));
    return { page: `https://drive.google.com/file/d/${file}/view`, copy: copy.href };
  }
  return null;
}

export async function openGoogleFile({ copy }, visit) {
  const response = await visit.follow(copy);
  // Google asks people to sign in when a file isn't shared with everyone.
  if (response.url.hostname === 'accounts.google.com' || [401, 403].includes(response.status)) {
    await response.close();
    throw new SiteError('needs_login');
  }
  return response;
}

/** The name of a file, from the note a server sends along with a download. */
export function nameOfFile(headers) {
  const note = headers.get('content-disposition') ?? '';
  const [, coded] = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(note) ?? [];
  const [, quoted, bare] = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(note) ?? [];
  const name = coded ? decodeURIComponent(coded) : quoted ?? bare ?? '';
  return name.replace(/\.(?:txt|pdf)$/i, '').trim() || null;
}
