import type { ReactNode } from 'react';

export function normalizeExternalHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (!withScheme) return null;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const TOKEN_REGEX =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+|www\.[^\s)]+)\)|(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;

export function RichTextLinks({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  if (!text) return null;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let keyCounter = 0;

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    const mdLabel = match[1];
    const mdRawUrl = match[2];
    const plainRawUrl = match[3];

    if (mdLabel && mdRawUrl) {
      const href = normalizeExternalHref(mdRawUrl);
      if (href) {
        nodes.push(
          <a
            key={`link-${keyCounter++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#2563EB] underline underline-offset-2 hover:text-[#1D4ED8] break-words"
          >
            {mdLabel}
          </a>
        );
      } else {
        nodes.push(match[0]);
      }
      lastIndex = matchIndex + match[0].length;
    } else if (plainRawUrl) {
      let cleanUrl = plainRawUrl;
      let trailing = '';
      while (/[.,);!?]$/.test(cleanUrl)) {
        trailing = cleanUrl.slice(-1) + trailing;
        cleanUrl = cleanUrl.slice(0, -1);
      }
      const href = normalizeExternalHref(cleanUrl);
      if (href) {
        nodes.push(
          <a
            key={`link-${keyCounter++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#2563EB] underline underline-offset-2 hover:text-[#1D4ED8] break-all"
          >
            {cleanUrl}
          </a>
        );
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(match[0]);
      }
      lastIndex = matchIndex + match[0].length;
    }
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <div className={className}>{nodes}</div>;
}
