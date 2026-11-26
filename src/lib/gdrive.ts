const GDRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
]);

export function parseGoogleDriveUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!GDRIVE_HOSTS.has(host)) {
    return null;
  }

  parsed.protocol = 'https:';
  return parsed.toString();
}
