const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export interface ParsedYouTubeVideo {
  videoId: string;
  embedUrl: string;
  watchUrl: string;
  thumbnailUrl: string;
}

export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeVideo | null {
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
  if (!YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let candidateId = '';
  const pathSegments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    candidateId = pathSegments[0] || '';
  } else if (pathSegments[0] === 'watch' || parsed.searchParams.has('v')) {
    candidateId = parsed.searchParams.get('v') || '';
  } else if (
    pathSegments[0] === 'embed' ||
    pathSegments[0] === 'shorts' ||
    pathSegments[0] === 'live' ||
    pathSegments[0] === 'v'
  ) {
    candidateId = pathSegments[1] || '';
  }

  if (!VIDEO_ID_REGEX.test(candidateId)) {
    return null;
  }

  return {
    videoId: candidateId,
    embedUrl: `https://www.youtube.com/embed/${candidateId}?rel=0`,
    watchUrl: `https://www.youtube.com/watch?v=${candidateId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${candidateId}/hqdefault.jpg`,
  };
}

export function extractYouTubeIdFromMediaKey(mediaKey: string): string | null {
  if (!mediaKey.startsWith('youtube:')) return null;
  const id = mediaKey.slice('youtube:'.length);
  return VIDEO_ID_REGEX.test(id) ? id : null;
}
