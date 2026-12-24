import { SiteError } from '../errors.js';

/**
 * Google Docs, Slides and Drive show a file only to visitors who run scripts, but
 * give out a plain copy at another address. Returns where that copy is and the
 * address people share, or null when the link isn't to such a file.
 */
export function findGoogleFile({ hostname, pathname, searchParams }) {
  const [, kind, id] = /^\/(?:a\/[^/]+\/)?(\w+)\/(?:u\/\d+\/)?d\/([\w-]{15,})/.exec(pathname) ?? [];
  // Files shared before 2021 only open with a second code from the link.
  const key = searchParams.has('resourcekey') ? `resourcekey=${encodeURIComponent(searchParams.get('resourcekey'))}` : '';
  const found = (page, copy) => (key ? { page: `${page}?${key}`, copy: `${copy}&${key}` } : { page, copy });

  if (hostname === 'docs.google.com') {
    // Published pages are ordinary ones, and their document itself can be private.
    if (pathname.endsWith('/pub')) return null;
    if (kind === 'document') {
      return found(`https://docs.google.com/document/d/${id}/edit`, `https://docs.google.com/document/d/${id}/export?format=txt`);
    }
    if (kind === 'presentation') {
      return found(`https://docs.google.com/presentation/d/${id}/edit`, `https://docs.google.com/presentation/d/${id}/export/txt?id=${id}`);
    }
    if (/^\/(?:a\/[^/]+\/)?(?:spreadsheets|drawings)\//.test(pathname)) throw new SiteError('wrong_type');
  }
  if (hostname === 'drive.google.com') {
    if (pathname.startsWith('/drive/')) throw new SiteError('wrong_type'); // A folder.
    const file = kind === 'file' ? id : pathname === '/uc' && searchParams.get('id');
    if (file && /^[\w-]+$/.test(file)) {
      return found(`https://drive.google.com/file/d/${file}/view`, `https://drive.usercontent.google.com/download?id=${file}&export=download`);
    }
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
