import { ExternalLink, X } from 'lucide-react';
import { useEffect } from 'react';
import { formatBytes, formatDate } from '../lib/api.ts';
import type { UploadItem } from '../types.ts';

interface MediaLightboxProps {
  item: UploadItem | null;
  onClose: () => void;
}

export function MediaLightbox({ item, onClose }: MediaLightboxProps) {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [item, onClose]);

  if (!item) return null;

  const youtubeEmbedSrc = item.youtubeId
    ? `https://www.youtube.com/embed/${item.youtubeId}?autoplay=1&rel=0`
    : item.mediaUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 md:p-8 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={item.caption}
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-6xl max-h-[92vh] flex-col lg:flex-row overflow-hidden rounded-xl bg-[#F9F8F5] border border-[#E4E0D8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close viewer"
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-lg bg-[#18181B]/80 text-white hover:bg-[#18181B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Media Viewport */}
        <div className="flex flex-1 items-center justify-center bg-[#121214] min-h-[280px] lg:min-h-[520px] p-4">
          {item.mediaType === 'video' ? (
            <div className="w-full max-w-4xl aspect-video overflow-hidden rounded-lg bg-black shadow-lg">
              <iframe
                key={youtubeEmbedSrc}
                src={youtubeEmbedSrc}
                title={item.caption}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : (
            <img
              src={item.mediaUrl}
              alt={item.caption}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] w-auto max-w-full rounded object-contain"
            />
          )}
        </div>

        {/* Archival Metadata Sidebar */}
        <aside className="flex w-full lg:w-[380px] shrink-0 flex-col justify-between overflow-y-auto bg-[#F9F8F5] p-6 lg:p-8 border-t lg:border-t-0 lg:border-l border-[#E4E0D8]">
          <div className="space-y-6">
            <div>
              {item.isTopUpload && (
                <p className="text-xs font-semibold tracking-wide text-[#B45309] mb-2">
                  Featured Highlight
                </p>
              )}
              <h3 className="font-display text-2xl font-bold leading-snug text-[#18181B]">
                {item.caption}
              </h3>
              {item.description && (
                <p className="mt-3 text-sm leading-relaxed text-[#44403C] whitespace-pre-line">
                  {item.description}
                </p>
              )}
            </div>

            <dl className="divide-y divide-[#E4E0D8] border-y border-[#E4E0D8] text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#78716C] shrink-0">Learner Leader</dt>
                <dd className="font-medium text-[#18181B] text-right">
                  {item.contributorName}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#78716C] shrink-0">Delegation</dt>
                <dd className="font-medium text-[#18181B] text-right">{item.affiliation}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#78716C] shrink-0">Upload Date</dt>
                <dd className="font-mono text-xs text-[#18181B] text-right pt-0.5">
                  {formatDate(item.uploadDate)}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#78716C] shrink-0">Categories</dt>
                <dd className="text-[#18181B] text-right">
                  {item.categories.map((c) => c.name).join(' · ') || 'Uncategorized'}
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#78716C] shrink-0">Media Format</dt>
                <dd className="font-mono text-xs text-[#57534E] text-right pt-0.5">
                  {item.mediaType === 'video'
                    ? 'YouTube Video Embed'
                    : item.mediaKey.startsWith('embed:')
                      ? 'Embedded Image'
                      : `Photograph · ${formatBytes(item.mediaSize)}`}
                </dd>
              </div>
            </dl>
          </div>

          {item.mediaType === 'video' && item.youtubeWatchUrl && (
            <div className="mt-6 pt-4 border-t border-[#E4E0D8]">
              <a
                href={item.youtubeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-lg border border-[#D6D0C4] bg-white px-4 py-2.5 text-xs font-medium text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
