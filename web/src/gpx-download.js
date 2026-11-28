export function isIosDevice(nav = globalThis.navigator) {
  if (!nav) return false;
  const userAgent = String(nav.userAgent ?? '');
  return /iPhone|iPad|iPod/.test(userAgent)
    || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1);
}

export function downloadFilename(href, preferred = '') {
  if (preferred) return preferred;
  const path = String(href ?? '').split(/[?#]/)[0];
  return path.split('/').pop() || 'download';
}

export function downloadMimeType(filename) {
  return /\.zip$/i.test(filename) ? 'application/zip' : 'application/gpx+xml';
}

// iOS: Direkt-Link würde die App verlassen (kein Zurück). Daher Teilen-Dialog, sonst neuer Tab.
export async function iosDownload(href, filename, {
  nav = globalThis.navigator,
  fetchFn = (...args) => globalThis.fetch(...args),
  open = (url) => globalThis.open(url, '_blank', 'noopener'),
  FileCtor = globalThis.File,
} = {}) {
  try {
    const response = await fetchFn(href);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const file = new FileCtor([blob], filename, { type: blob.type || downloadMimeType(filename) });
    if (typeof nav?.canShare === 'function' && typeof nav.share === 'function'
      && nav.canShare({ files: [file] })) {
      await nav.share({ files: [file], title: filename });
      return 'shared';
    }
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled';
    console.error('Der Download konnte nicht über den Teilen-Dialog geöffnet werden.', error);
  }
  open(href);
  return 'opened';
}

export function bindIosDownloads(links, env = {}) {
  const nav = env.nav ?? globalThis.navigator;
  links.filter(Boolean).forEach((link) => {
    link.addEventListener('click', (event) => {
      if (!isIosDevice(nav) || !link.getAttribute('href')) return;
      event.preventDefault();
      const filename = downloadFilename(link.href, link.getAttribute('download') || '');
      iosDownload(link.href, filename, env);
    });
  });
}

export function gpxDownload(day, gpx, baseUrl) {
  if (gpx.state !== 'loaded' || gpx.segments.length === 0) {
    return null;
  }
  const path = day.frontmatter.gpx_datei;
  return { href: `${baseUrl}${path}`, filename: path.split('/').pop() };
}
