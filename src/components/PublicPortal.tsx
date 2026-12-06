import {
  ArrowDownUp,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Camera,
  ExternalLink,
  Film,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  Play,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatDate, normalizeMediaUrl, publicApi } from '../lib/api.ts';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../lib/siteContent.ts';
import type {
  Category,
  PublicPage,
  PublicStats,
  ResolutionItem,
  UploadItem,
} from '../types.ts';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';
import { MediaLightbox } from './MediaLightbox.tsx';
import { PublicHeader } from './PublicHeader.tsx';
import { PublicSubmitPhoto } from './PublicSubmitPhoto.tsx';
import { RichTextLinks, normalizeExternalHref } from './RichTextLinks.tsx';

interface PublicPortalProps {
  activePage: PublicPage;
  onNavigatePage: (page: PublicPage) => void;
  onOpenSecretariat: () => void;
}

const PAGE_SIZE = 12;

const CONVERGENCE_DAYS = [
  { key: '12-05', label: 'Day 1 · Dec 5', shortLabel: 'Dec 5', accent: '#2563EB' },
  { key: '12-06', label: 'Day 2 · Dec 6', shortLabel: 'Dec 6', accent: '#E11D48' },
  { key: '12-07', label: 'Day 3 · Dec 7', shortLabel: 'Dec 7', accent: '#F59E0B' },
  { key: '12-08', label: 'Day 4 · Dec 8', shortLabel: 'Dec 8', accent: '#16A34A' },
] as const;

function getYouTubeEmbedSrc(item: UploadItem): string {
  if (item.youtubeId) {
    return `https://www.youtube.com/embed/${item.youtubeId}?rel=0`;
  }
  return item.mediaUrl;
}

export function PublicPortal({
  activePage,
  onNavigatePage,
  onOpenSecretariat,
}: PublicPortalProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<PublicStats>({
    publishedUploads: 0,
    topUploads: 0,
    categories: 0,
    adoptedResolutions: 0,
    deliberationResolutions: 0,
  });
  const [topUploads, setTopUploads] = useState<UploadItem[]>([]);
  const [heroPhoto, setHeroPhoto] = useState<UploadItem | null>(null);
  const [aboutPhoto, setAboutPhoto] = useState<UploadItem | null>(null);
  const [siteContent, setSiteContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [galleryUploads, setGalleryUploads] = useState<UploadItem[]>([]);
  const [galleryTotal, setGalleryTotal] = useState(0);
  const [galleryHasMore, setGalleryHasMore] = useState(false);
  const [adoptedResolutions, setAdoptedResolutions] = useState<ResolutionItem[]>([]);
  const [deliberationResolutions, setDeliberationResolutions] = useState<ResolutionItem[]>([]);

  // Dec 5–8 selected day filter (null = show all uploaded Dec 5–8 days)
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Gallery filters (Featured Uploads page)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState('all');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Resolution filters
  const [adoptedSearch, setAdoptedSearch] = useState('');
  const [deliberationSearch, setDeliberationSearch] = useState('');

  // Modals & image fallbacks
  const [activeMedia, setActiveMedia] = useState<UploadItem | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [aboutImgFailed, setAboutImgFailed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadInitialMetadata = useCallback(async () => {
    try {
      const [cats, publicStats, top, homepageFeatured, adopted, deliberation, pageText] =
        await Promise.all([
          publicApi.getCategories(),
          publicApi.getStats(),
          publicApi.getTopUploads(),
          publicApi.getHomepageFeatured(),
          publicApi.getResolutions({ type: 'adopted' }),
          publicApi.getResolutions({ type: 'deliberation' }),
          publicApi.getSiteContent(),
        ]);
      setCategories(cats);
      setStats(publicStats);
      setTopUploads(top);
      setHeroPhoto(homepageFeatured.hero);
      setAboutPhoto(homepageFeatured.about);
      setHeroImgFailed(false);
      setAboutImgFailed(false);
      setAdoptedResolutions(adopted);
      setDeliberationResolutions(deliberation);
      setSiteContent(pageText);
    } catch {
      // Handled gracefully by empty states
    }
  }, []);

  useEffect(() => {
    void loadInitialMetadata();
  }, [loadInitialMetadata]);

  const fetchGallery = useCallback(
    async (offset: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoadingGallery(true);
      }
      try {
        const res = await publicApi.getUploads({
          q: debouncedQuery,
          category: selectedCategorySlug,
          mediaType: mediaTypeFilter,
          sort: sortOrder,
          limit: PAGE_SIZE,
          offset,
        });
        setGalleryUploads((prev) => (append ? [...prev, ...res.uploads] : res.uploads));
        setGalleryTotal(res.total);
        setGalleryHasMore(res.hasMore);
      } finally {
        setLoadingGallery(false);
        setLoadingMore(false);
      }
    },
    [debouncedQuery, selectedCategorySlug, mediaTypeFilter, sortOrder]
  );

  useEffect(() => {
    void fetchGallery(0, false);
  }, [fetchGallery]);

  const topPhotos = useMemo(
    () => topUploads.filter((item) => item.mediaType === 'photo'),
    [topUploads]
  );

  const topVideos = useMemo(
    () => topUploads.filter((item) => item.mediaType === 'video'),
    [topUploads]
  );

  // Build Dec 5–8 highlight groups dynamically, omitting any day with 0 uploads
  const dailyHighlightGroups = useMemo(() => {
    return CONVERGENCE_DAYS.map((day) => ({
      ...day,
      items: topUploads.filter((item) => item.uploadDate.endsWith(`-${day.key}`)),
    })).filter((group) => group.items.length > 0);
  }, [topUploads]);

  // Reset selectedDayKey if that day no longer exists in uploaded groups
  useEffect(() => {
    if (
      selectedDayKey &&
      !dailyHighlightGroups.some((group) => group.key === selectedDayKey)
    ) {
      setSelectedDayKey(null);
    }
  }, [dailyHighlightGroups, selectedDayKey]);

  const visibleDayGroups = useMemo(() => {
    if (!selectedDayKey) return dailyHighlightGroups;
    return dailyHighlightGroups.filter((group) => group.key === selectedDayKey);
  }, [dailyHighlightGroups, selectedDayKey]);

  const filteredAdopted = adoptedResolutions.filter((item) => {
    if (!adoptedSearch.trim()) return true;
    const q = adoptedSearch.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.resolutionNumber.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const filteredDeliberation = deliberationResolutions.filter((item) => {
    if (!deliberationSearch.trim()) return true;
    const q = deliberationSearch.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.resolutionNumber.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const renderHighlightCard = (item: UploadItem, idx: number, badgeLabel = 'Highlight') => (
    <article
      key={item.id}
      className="group cursor-pointer overflow-hidden rounded-2xl border border-white/15 border-t-2 border-t-[#F59E0B] bg-[#1E293B] transition-transform duration-200 hover:-translate-y-0.5"
      onClick={() => setActiveMedia(item)}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#020617]">
        {item.mediaType === 'video' ? (
          <>
            {item.youtubeThumbnailUrl ? (
              <img
                src={item.youtubeThumbnailUrl}
                alt={item.caption}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#0F172A] text-white/70 text-xs">
                YouTube Video
              </div>
            )}
            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-lg">
                <Play className="h-5 w-5 fill-current ml-0.5" />
              </span>
            </div>
          </>
        ) : (
          <img
            src={item.mediaUrl}
            alt={item.caption}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#1E293B] to-transparent" />
      </div>

      <div className="p-6">
        <div className="flex items-center gap-2 text-xs text-[#FBBF24]">
          <span className="font-mono tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
          <span aria-hidden="true">·</span>
          <span>{badgeLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="text-white/75 font-mono">{formatDate(item.uploadDate)}</span>
        </div>

        <h3 className="mt-2 font-display text-xl font-bold leading-snug text-white group-hover:text-[#FDE68A] transition-colors">
          {item.caption}
        </h3>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/75">
          <span className="font-medium text-white">{item.contributorName}</span>
          <span aria-hidden="true">·</span>
          <span>{item.affiliation}</span>
          {item.categories.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.categories.map((c) => c.name).join(', ')}</span>
            </>
          )}
        </div>
      </div>
    </article>
  );

  const renderEmbeddedVideoCard = (item: UploadItem, darkSurface = false) => {
    const embedSrc = getYouTubeEmbedSrc(item);
    return (
      <article
        key={`embed-${item.id}`}
        className={`overflow-hidden rounded-2xl border ${
          darkSurface
            ? 'border-white/15 border-t-2 border-t-[#E11D48] bg-[#1E293B]'
            : 'border-[#E4E0D8] border-t-[3px] border-t-[#E11D48] bg-white shadow-xs'
        }`}
      >
        <div className="relative aspect-video w-full bg-black">
          <iframe
            src={embedSrc}
            title={item.caption}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
            className="h-full w-full border-0"
          />
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-semibold ${darkSurface ? 'text-[#FB7185]' : 'text-[#E11D48]'}`}
              >
                Video Highlight
              </span>
              <span aria-hidden="true" className={darkSurface ? 'text-white/40' : 'text-[#78716C]'}>
                ·
              </span>
              <span
                className={`font-mono ${darkSurface ? 'text-white/75' : 'text-[#57534E]'}`}
              >
                {formatDate(item.uploadDate)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActiveMedia(item)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                darkSurface
                  ? 'border border-white/15 bg-white/5 text-white/90 hover:bg-white/15'
                  : 'border border-[#E4E0D8] bg-[#F9F8F5] text-[#44403C] hover:border-[#2563EB] hover:text-[#2563EB]'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
              <span>Details</span>
            </button>
          </div>

          <h3
            className={`mt-2 font-display text-lg sm:text-xl font-bold leading-snug ${
              darkSurface ? 'text-white' : 'text-[#18181B]'
            }`}
          >
            {item.caption}
          </h3>

          {item.description && (
            <p
              className={`mt-2 text-sm leading-relaxed line-clamp-2 ${
                darkSurface ? 'text-white/75' : 'text-[#44403C]'
              }`}
            >
              {item.description}
            </p>
          )}

          <div
            className={`mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
              darkSurface
                ? 'border-white/10 text-white/75'
                : 'border-[#F0ECE4] text-[#57534E]'
            }`}
          >
            <div>
              <span className={`font-medium ${darkSurface ? 'text-white' : 'text-[#18181B]'}`}>
                {item.contributorName}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{item.affiliation}</span>
            </div>

            {item.youtubeWatchUrl && (
              <a
                href={item.youtubeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 font-medium hover:underline ${
                  darkSurface ? 'text-[#93C5FD]' : 'text-[#2563EB]'
                }`}
              >
                <span>YouTube</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] text-[#18181B]">
      <PublicHeader
        headerTitle={siteContent.headerTitle}
        activePage={activePage}
        onNavigatePage={onNavigatePage}
      />

      <main className="flex-1">
        {/* ================================================================ */}
        {/* HOME PAGE: HERO + HIGHLIGHTS TODAY + DEC 5–8 + VIDEO HIGHLIGHTS  */}
        {/* ================================================================ */}
        {activePage === 'home' && (
          <>
            {/* HERO BANNER */}
            <section className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center py-2">
                    <div>
                      <div className="grid grid-cols-4 w-28 h-1 rounded-full overflow-hidden mb-4">
                        <div className="bg-[#2563EB]" />
                        <div className="bg-[#E11D48]" />
                        <div className="bg-[#F59E0B]" />
                        <div className="bg-[#16A34A]" />
                      </div>

                      <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                        {siteContent.heroEyebrow}
                      </p>
                      <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.1] text-[#18181B] text-balance">
                        {siteContent.heroTitle}
                      </h1>
                      <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#44403C]">
                        {siteContent.heroDescription}
                      </p>
                    </div>
                  </div>

                  {/* Right Visual Container (Uploaded Hero Photo or Temporary Logo Card) */}
                  <div className="lg:col-span-6">
                    {heroPhoto && !heroImgFailed ? (
                      <button
                        type="button"
                        onClick={() => setActiveMedia(heroPhoto)}
                        className="group relative block h-full w-full min-h-[280px] lg:min-h-[380px] overflow-hidden rounded-2xl border border-[#E4E0D8] bg-[#EAE6DE] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                      >
                        <div className="absolute inset-x-0 top-0 z-10 grid grid-cols-4 h-1">
                          <div className="bg-[#2563EB]" />
                          <div className="bg-[#E11D48]" />
                          <div className="bg-[#F59E0B]" />
                          <div className="bg-[#16A34A]" />
                        </div>
                        <img
                          src={heroPhoto.mediaUrl}
                          alt={heroPhoto.caption}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                            Featured Convergence Photo
                          </p>
                          <p className="mt-1 font-display text-base sm:text-lg font-bold text-white line-clamp-2">
                            {heroPhoto.caption}
                          </p>
                          <p className="mt-1 text-xs text-white/85">
                            {heroPhoto.contributorName} · {heroPhoto.affiliation}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <div className="relative flex h-full min-h-[300px] lg:min-h-[380px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E4E0D8] bg-white p-8 text-center shadow-xs">
                        <div className="absolute inset-x-0 top-0 grid grid-cols-4 h-1.5">
                          <div className="bg-[#2563EB]" />
                          <div className="bg-[#E11D48]" />
                          <div className="bg-[#F59E0B]" />
                          <div className="bg-[#16A34A]" />
                        </div>
                        <div className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-[#2563EB]/10 blur-2xl" />
                        <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#E11D48]/10 blur-2xl" />
                        <div className="pointer-events-none absolute -left-16 -bottom-16 h-44 w-44 rounded-full bg-[#F59E0B]/12 blur-2xl" />
                        <div className="pointer-events-none absolute -right-16 -bottom-16 h-44 w-44 rounded-full bg-[#16A34A]/10 blur-2xl" />

                        <div className="relative flex flex-col items-center">
                          <div className="rounded-full p-1.5 bg-[conic-gradient(from_315deg,#2563EB_0deg_90deg,#E11D48_90deg_180deg,#F59E0B_180deg_270deg,#16A34A_270deg_360deg)] shadow-sm">
                            <div className="rounded-full bg-white p-1.5">
                              <ConvergenceLogo size="2xl" variant="core" className="ring-0" />
                            </div>
                          </div>
                          <p className="mt-5 font-display text-base sm:text-lg font-bold text-[#18181B]">
                            {siteContent.heroLogoTitle}
                          </p>
                          <p className="mt-1 text-xs font-medium text-[#57534E]">
                            {siteContent.heroLogoSubtitle}
                          </p>
                          <div className="mt-4 flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                            <span className="h-2 w-2 rounded-full bg-[#E11D48]" />
                            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                            <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Clickable Live Archive Summary Strip */}
                <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-5 pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigatePage('featured-uploads')}
                    className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#2563EB] bg-white px-4 py-3.5 text-left hover:border-[#2563EB]/60 transition-colors"
                  >
                    <p className="text-xs font-medium text-[#2563EB]">Published Uploads</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                      {stats.publishedUploads}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('highlights')}
                    className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#F59E0B] bg-white px-4 py-3.5 text-left hover:border-[#F59E0B]/70 transition-colors"
                  >
                    <p className="text-xs font-medium text-[#D97706]">Highlights Today</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                      {stats.topUploads}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('featured-uploads')}
                    className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#16A34A] bg-white px-4 py-3.5 text-left hover:border-[#16A34A]/60 transition-colors"
                  >
                    <p className="text-xs font-medium text-[#15803D]">Convergence Categories</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                      {stats.categories}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('adopted-resolutions')}
                    className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#E11D48] bg-white px-4 py-3.5 text-left hover:border-[#E11D48]/60 transition-colors"
                  >
                    <p className="text-xs font-medium text-[#BE123C]">Resolutions Archived</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                      {stats.adoptedResolutions + stats.deliberationResolutions}
                    </p>
                  </button>
                </div>
              </div>
            </section>

            {/* HIGHLIGHTS TODAY (Top Uploads — Curated Spotlight) */}
            <section className="bg-[#0F172A] text-[#F9F8F5] border-b border-[#1E293B]">
              <div className="grid grid-cols-4 h-1 w-full">
                <div className="bg-[#2563EB]" />
                <div className="bg-[#E11D48]" />
                <div className="bg-[#F59E0B]" />
                <div className="bg-[#16A34A]" />
              </div>
              <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/15 pb-6">
                  <div>
                    <p className="text-xs font-semibold tracking-widest uppercase text-[#FBBF24]">
                      {siteContent.topEyebrow}
                    </p>
                    <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                      {siteContent.topTitle}
                    </h2>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                    <p className="max-w-md text-sm text-white/75 leading-relaxed">
                      {siteContent.topDescription}
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigatePage('highlights')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 self-start sm:self-end"
                    >
                      <span>View All Highlights</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {topUploads.length === 0 ? (
                  <div className="mt-8 rounded-xl border border-white/15 bg-white/5 p-10 text-center">
                    <p className="font-display text-xl font-semibold text-white">
                      No Highlights Designated Yet
                    </p>
                    <p className="mt-2 text-sm text-white/70 max-w-lg mx-auto">
                      Submissions marked as &ldquo;Feature in Highlights Today&rdquo; by the
                      Secretariat will appear in this homepage showcase.
                    </p>
                  </div>
                ) : topPhotos.length > 0 ? (
                  <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                    {topPhotos.map((item, idx) => renderHighlightCard(item, idx, 'Highlight'))}
                  </div>
                ) : (
                  <div className="mt-8 rounded-xl border border-white/15 bg-white/5 p-8 text-center">
                    <p className="font-display text-lg font-semibold text-white">
                      Video Highlights Live Below
                    </p>
                    <p className="mt-1 text-sm text-white/70">
                      Featured photographs for Highlights Today will appear here once uploaded by
                      the Secretariat.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* PER-DAY HIGHLIGHTS (DEC 5–8) — ONLY SHOWN FOR DAYS WITH UPLOADS */}
            {dailyHighlightGroups.length > 0 && (
              <section className="border-b border-[#E4E0D8] bg-white">
                <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E4E0D8] pb-6">
                    <div>
                      <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Convergence Schedule Highlights</span>
                      </div>
                      <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18181B]">
                        Daily Highlights · Dec 5–8
                      </h2>
                    </div>

                    {/* Show filter pills ONLY for days that have uploaded highlights */}
                    <div className="flex flex-wrap items-center gap-2">
                      {dailyHighlightGroups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDayKey(null)}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            selectedDayKey === null
                              ? 'bg-[#18181B] text-white'
                              : 'bg-[#F2EFE9] text-[#44403C] hover:bg-[#E4E0D8]'
                          }`}
                        >
                          All Days ({dailyHighlightGroups.reduce((acc, g) => acc + g.items.length, 0)})
                        </button>
                      )}
                      {dailyHighlightGroups.map((day) => {
                        const isActive =
                          selectedDayKey === day.key ||
                          (dailyHighlightGroups.length === 1 && selectedDayKey === null);
                        return (
                          <button
                            key={day.key}
                            type="button"
                            onClick={() =>
                              setSelectedDayKey((prev) => (prev === day.key ? null : day.key))
                            }
                            style={
                              isActive
                                ? { backgroundColor: day.accent, color: '#FFFFFF' }
                                : undefined
                            }
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              isActive ? '' : 'bg-[#F2EFE9] text-[#44403C] hover:bg-[#E4E0D8]'
                            }`}
                          >
                            {day.label} ({day.items.length})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-8 space-y-10">
                    {visibleDayGroups.map((day) => (
                      <div key={day.key}>
                        <div className="mb-4 flex items-center gap-3">
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: day.accent }}
                          />
                          <h3 className="font-display text-xl font-bold text-[#18181B]">
                            {day.label}
                          </h3>
                          <span className="font-mono text-xs text-[#78716C]">
                            {day.items.length} {day.items.length === 1 ? 'highlight' : 'highlights'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {day.items.map((item) => (
                            <article
                              key={`${day.key}-${item.id}`}
                              onClick={() => setActiveMedia(item)}
                              style={{ borderTopColor: day.accent }}
                              className="group cursor-pointer overflow-hidden rounded-xl border border-[#E4E0D8] border-t-[3px] bg-[#F9F8F5] transition-colors hover:border-[#2563EB]/60"
                            >
                              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#121214]">
                                {item.mediaType === 'video' ? (
                                  <>
                                    {item.youtubeThumbnailUrl ? (
                                      <img
                                        src={item.youtubeThumbnailUrl}
                                        alt={item.caption}
                                        referrerPolicy="no-referrer"
                                        loading="lazy"
                                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-xs text-white/70">
                                        YouTube Video
                                      </div>
                                    )}
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#18181B] shadow-md">
                                        <Play className="h-4 w-4 fill-current ml-0.5" />
                                      </span>
                                    </div>
                                  </>
                                ) : (
                                  <img
                                    src={item.mediaUrl}
                                    alt={item.caption}
                                    referrerPolicy="no-referrer"
                                    loading="lazy"
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                                  />
                                )}
                              </div>

                              <div className="p-4">
                                <div className="flex items-center gap-2 text-[11px] font-medium text-[#57534E]">
                                  <span style={{ color: day.accent }} className="font-semibold">
                                    {day.shortLabel}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {item.mediaType === 'video' ? 'Video Highlight' : 'Photograph'}
                                  </span>
                                </div>
                                <h4 className="mt-1.5 font-display text-base font-bold text-[#18181B] line-clamp-2 group-hover:text-[#2563EB] transition-colors">
                                  {item.caption}
                                </h4>
                                <p className="mt-2 text-xs text-[#57534E] truncate">
                                  {item.contributorName} · {item.affiliation}
                                </p>
                              </div>
                            </article>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* EMBEDDED VIDEO HIGHLIGHTS */}
            <section className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
              <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E4E0D8] pb-6">
                  <div>
                    <div className="h-1 w-16 rounded-full bg-[#E11D48] mb-3" />
                    <p className="text-xs font-semibold tracking-widest uppercase text-[#BE123C]">
                      {siteContent.videoEyebrow}
                    </p>
                    <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#18181B]">
                      {siteContent.videoTitle}
                    </h2>
                  </div>
                  <p className="max-w-md text-sm text-[#57534E] leading-relaxed">
                    {siteContent.videoDescription}
                  </p>
                </div>

                {topVideos.length === 0 ? (
                  <div className="mt-8 rounded-xl border border-[#E4E0D8] bg-white p-10 text-center">
                    <p className="font-display text-lg font-semibold text-[#18181B]">
                      No Video Highlights Featured Yet
                    </p>
                    <p className="mt-1.5 text-sm text-[#57534E] max-w-lg mx-auto">
                      YouTube highlights marked as &ldquo;Feature in Highlights Today&rdquo; by
                      the Secretariat will play directly here on the homepage.
                    </p>
                  </div>
                ) : (
                  <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {topVideos.map((item) => renderEmbeddedVideoCard(item, false))}
                  </div>
                )}
              </div>
            </section>

            {/* COMPACT PORTAL DIRECTORY (Links to Separate Pages) */}
            <section className="bg-white border-b border-[#E4E0D8]">
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigatePage('featured-uploads')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#2563EB] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                      Media Archive
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#2563EB] transition-colors">
                      Featured Uploads
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Browse all {stats.publishedUploads} published photos and videos by category.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePage('adopted-resolutions')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#16A34A] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                      Ratified Policy
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#15803D] transition-colors">
                      Adopted Resolutions
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Access {stats.adoptedResolutions} ratified convergence resolution documents.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePage('deliberation-resolutions')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#E11D48] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#BE123C]">
                      Plenary Docket
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#BE123C] transition-colors">
                      For Deliberation
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Review {stats.deliberationResolutions} draft resolutions under deliberation.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePage('program-kit')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#2563EB] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                      Delegate Guide
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#2563EB] transition-colors">
                      Program Kit &amp; Rules
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Reminders, venue maps, house rules, and official program kit materials.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePage('submit')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#2563EB] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                      Contribute Media
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#2563EB] transition-colors">
                      Submit a Photo
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Send delegation photos &amp; captions for Secretariat approval.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigatePage('about')}
                    className="group rounded-xl border border-[#E4E0D8] border-t-[3px] border-t-[#F59E0B] bg-[#F9F8F5] p-5 text-left hover:bg-white transition-colors"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#D97706]">
                      Mandate &amp; Overview
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-bold text-[#18181B] group-hover:text-[#D97706] transition-colors">
                      About Cluster 4
                    </h3>
                    <p className="mt-1.5 text-xs text-[#57534E] leading-relaxed">
                      Learn about the Mindanao Cluster Regional Learners Convergence.
                    </p>
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* HIGHLIGHTS TODAY DEDICATED PAGE                                  */}
        {/* ================================================================ */}
        {activePage === 'highlights' && (
          <>
            <section className="bg-[#0F172A] text-[#F9F8F5] border-b border-[#1E293B]">
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/15 pb-6">
                  <div>
                    <p className="text-xs font-semibold tracking-widest uppercase text-[#FBBF24]">
                      {siteContent.topEyebrow}
                    </p>
                    <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                      {siteContent.topTitle}
                    </h1>
                  </div>
                  <p className="max-w-md text-sm text-white/75 leading-relaxed">
                    {siteContent.topDescription}
                  </p>
                </div>

                {/* Dec 5–8 Filter Pills (shown only if at least one Dec 5–8 highlight exists) */}
                {dailyHighlightGroups.length > 0 && (
                  <div className="mt-6 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDayKey(null)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        selectedDayKey === null
                          ? 'bg-[#F59E0B] text-[#0F172A]'
                          : 'bg-white/10 text-white/80 hover:bg-white/15'
                      }`}
                    >
                      All Highlights ({topUploads.length})
                    </button>
                    {dailyHighlightGroups.map((day) => (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() =>
                          setSelectedDayKey((prev) => (prev === day.key ? null : day.key))
                        }
                        style={
                          selectedDayKey === day.key
                            ? { backgroundColor: day.accent, color: '#FFFFFF' }
                            : undefined
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          selectedDayKey === day.key
                            ? ''
                            : 'bg-white/10 text-white/80 hover:bg-white/15'
                        }`}
                      >
                        {day.label} ({day.items.length})
                      </button>
                    ))}
                  </div>
                )}

                {(() => {
                  const activeList = selectedDayKey
                    ? topUploads.filter((u) => u.uploadDate.endsWith(`-${selectedDayKey}`))
                    : topUploads;
                  const activePhotos = activeList.filter((u) => u.mediaType === 'photo');
                  const activeVideos = activeList.filter((u) => u.mediaType === 'video');

                  if (activeList.length === 0) {
                    return (
                      <div className="mt-8 rounded-xl border border-white/15 bg-white/5 p-12 text-center">
                        <p className="font-display text-xl font-semibold text-white">
                          No Highlights Designated Yet
                        </p>
                        <p className="mt-2 text-sm text-white/70 max-w-lg mx-auto">
                          Submissions marked as &ldquo;Feature in Highlights Today&rdquo; by the
                          Secretariat will appear here.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="mt-8 space-y-12">
                      {activePhotos.length > 0 && (
                        <div>
                          <h2 className="mb-5 font-display text-xl font-bold text-white">
                            Highlighted Photographs
                          </h2>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {activePhotos.map((item, idx) =>
                              renderHighlightCard(item, idx, 'Highlight')
                            )}
                          </div>
                        </div>
                      )}

                      {activeVideos.length > 0 && (
                        <div>
                          <h2 className="mb-5 font-display text-xl font-bold text-white">
                            {siteContent.videoTitle}
                          </h2>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {activeVideos.map((item) => renderEmbeddedVideoCard(item, true))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* FEATURED UPLOADS & PUBLIC GALLERY PAGE                           */}
        {/* ================================================================ */}
        {activePage === 'featured-uploads' && (
          <section className="border-b border-[#E4E0D8]">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div>
                  <div className="grid grid-cols-4 w-20 h-1 rounded-full overflow-hidden mb-3">
                    <div className="bg-[#2563EB]" />
                    <div className="bg-[#E11D48]" />
                    <div className="bg-[#F59E0B]" />
                    <div className="bg-[#16A34A]" />
                  </div>
                  <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                    {siteContent.galleryEyebrow}
                  </p>
                  <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
                    {siteContent.galleryTitle}
                  </h1>
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => onNavigatePage('submit')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Submit a Photo for Review</span>
                    </button>
                  </div>
                </div>

                {/* Search, Media Type & Sort Controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 sm:flex-initial sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search caption, leader, school..."
                      aria-label="Search gallery uploads"
                      className="w-full rounded-lg border border-[#D6D0C4] bg-white py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-[#EFECE6] p-1">
                    <button
                      type="button"
                      onClick={() => setMediaTypeFilter('all')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        mediaTypeFilter === 'all'
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#57534E] hover:text-[#18181B]'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaTypeFilter('photo')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        mediaTypeFilter === 'photo'
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#57534E] hover:text-[#18181B]'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Photos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaTypeFilter('video')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        mediaTypeFilter === 'video'
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#57534E] hover:text-[#18181B]'
                      }`}
                    >
                      <Film className="h-3.5 w-3.5" />
                      <span>Videos</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-xs font-medium text-[#18181B] hover:border-[#1D4ED8] transition-colors whitespace-nowrap"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5 text-[#57534E]" />
                    <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
                  </button>
                </div>
              </div>

              {/* Category Filter Controls */}
              <div className="mt-6 flex flex-wrap items-center gap-2 border-y border-[#E4E0D8] py-4">
                <button
                  type="button"
                  onClick={() => setSelectedCategorySlug('all')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedCategorySlug === 'all'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#EFECE6] text-[#44403C] hover:bg-[#E5E0D7]'
                  }`}
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategorySlug(cat.slug)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      selectedCategorySlug === cat.slug
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#EFECE6] text-[#44403C] hover:bg-[#E5E0D7]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Results Counter */}
              <div className="mt-4 flex items-center justify-between text-xs text-[#78716C]">
                <span>
                  Showing <span className="font-mono tabular-nums">{galleryUploads.length}</span> of{' '}
                  <span className="font-mono tabular-nums">{galleryTotal}</span> published
                  submissions
                </span>
                {selectedCategorySlug !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategorySlug('all')}
                    className="font-medium text-[#1D4ED8] hover:underline"
                  >
                    Clear category filter
                  </button>
                )}
              </div>

              {/* Gallery Masonry Grid */}
              {loadingGallery ? (
                <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-72 animate-pulse rounded-xl border border-[#E4E0D8] bg-[#EFECE6]"
                    />
                  ))}
                </div>
              ) : galleryUploads.length === 0 ? (
                <div className="mt-8 rounded-xl border border-[#E4E0D8] bg-white p-12 text-center">
                  <p className="font-display text-xl font-semibold text-[#18181B]">
                    No Published Documentation Found
                  </p>
                  <p className="mt-2 text-sm text-[#57534E] max-w-md mx-auto">
                    {debouncedQuery || selectedCategorySlug !== 'all' || mediaTypeFilter !== 'all'
                      ? 'Try adjusting your search keywords, media type, or category filter.'
                      : 'Published photographs and videos uploaded by the Secretariat will automatically appear here.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-8 columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
                    {galleryUploads.map((item) => (
                      <article
                        key={item.id}
                        onClick={() => setActiveMedia(item)}
                        className="break-inside-avoid group cursor-pointer overflow-hidden rounded-xl border border-[#E4E0D8] bg-white transition-colors hover:border-[#1D4ED8]/60"
                      >
                        <div className="relative overflow-hidden bg-[#EFECE6]">
                          {item.mediaType === 'video' ? (
                            <div className="relative aspect-video w-full bg-[#121214]">
                              {item.youtubeThumbnailUrl ? (
                                <img
                                  src={item.youtubeThumbnailUrl}
                                  alt={item.caption}
                                  referrerPolicy="no-referrer"
                                  loading="lazy"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-[#18181B] text-white/70 text-xs">
                                  YouTube Video
                                </div>
                              )}
                              <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
                                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#18181B] shadow-md">
                                  <Play className="h-4 w-4 fill-current ml-0.5" />
                                </span>
                              </div>
                            </div>
                          ) : (
                            <img
                              src={item.mediaUrl}
                              alt={item.caption}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-auto object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            />
                          )}
                        </div>

                        <div className="p-5">
                          <div className="flex items-center gap-2 text-xs text-[#78716C]">
                            <span
                              className={`font-semibold ${
                                item.mediaType === 'video' ? 'text-[#E11D48]' : 'text-[#2563EB]'
                              }`}
                            >
                              {item.mediaType === 'video' ? 'Video' : 'Photograph'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{formatDate(item.uploadDate)}</span>
                            {item.isTopUpload && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#D97706]">Highlight</span>
                              </>
                            )}
                          </div>

                          <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-[#18181B] group-hover:text-[#1D4ED8] transition-colors">
                            {item.caption}
                          </h3>

                          <div className="mt-3 pt-3 border-t border-[#F0ECE4] text-xs text-[#57534E] space-y-1">
                            <p className="font-medium text-[#18181B]">
                              {item.contributorName}
                              <span className="font-normal text-[#78716C]"> · {item.affiliation}</span>
                            </p>
                            {item.categories.length > 0 && (
                              <p className="text-[#78716C]">
                                {item.categories.map((c) => c.name).join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  {galleryHasMore && (
                    <div className="mt-10 flex justify-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void fetchGallery(galleryUploads.length, true)}
                        className="rounded-lg border border-[#D6D0C4] bg-white px-6 py-2.5 text-sm font-medium text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-50 transition-colors"
                      >
                        {loadingMore ? 'Loading more submissions...' : 'Load More Submissions'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* ADOPTED RESOLUTIONS PAGE                                         */}
        {/* ================================================================ */}
        {activePage === 'adopted-resolutions' && (
          <section className="border-b border-[#E4E0D8] bg-white">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E4E0D8]">
                <div>
                  <div className="h-1 w-16 rounded-full bg-[#16A34A] mb-3" />
                  <p className="text-xs font-semibold tracking-widest uppercase text-[#15803D]">
                    {siteContent.adoptedEyebrow}
                  </p>
                  <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
                    {siteContent.adoptedTitle}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm text-[#57534E]">
                    {siteContent.adoptedDescription}
                  </p>
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
                  <input
                    type="search"
                    value={adoptedSearch}
                    onChange={(e) => setAdoptedSearch(e.target.value)}
                    placeholder="Filter adopted resolutions..."
                    aria-label="Filter adopted resolutions"
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#16A34A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {filteredAdopted.length === 0 ? (
                <div className="mt-8 rounded-xl border border-[#E4E0D8] bg-[#F9F8F5] p-10 text-center">
                  <p className="font-display text-lg font-semibold text-[#18181B]">
                    No Adopted Resolutions Published
                  </p>
                  <p className="mt-1.5 text-sm text-[#57534E]">
                    Officially ratified resolution documents uploaded via the Secretariat dashboard
                    will be listed here for public access.
                  </p>
                </div>
              ) : (
                <div className="mt-6 divide-y divide-[#E4E0D8] border-b border-[#E4E0D8]">
                  {filteredAdopted.map((resItem) => (
                    <article
                      key={resItem.id}
                      className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                          <span className="font-mono font-semibold text-[#15803D]">
                            {resItem.resolutionNumber || 'Adopted'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            Date Adopted: {formatDate(resItem.resolutionDate)}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-xl font-bold text-[#18181B]">
                          {resItem.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#44403C] max-w-3xl">
                          {resItem.description}
                        </p>
                      </div>

                      <div className="flex items-center shrink-0">
                        <a
                          href={resItem.documentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap"
                        >
                          <span>Google Drive Document</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* RESOLUTIONS FOR DELIBERATION PAGE                                */}
        {/* ================================================================ */}
        {activePage === 'deliberation-resolutions' && (
          <section className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E4E0D8]">
                <div>
                  <div className="h-1 w-16 rounded-full bg-[#E11D48] mb-3" />
                  <p className="text-xs font-semibold tracking-widest uppercase text-[#BE123C]">
                    {siteContent.deliberationEyebrow}
                  </p>
                  <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
                    {siteContent.deliberationTitle}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm text-[#57534E]">
                    {siteContent.deliberationDescription}
                  </p>
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
                  <input
                    type="search"
                    value={deliberationSearch}
                    onChange={(e) => setDeliberationSearch(e.target.value)}
                    placeholder="Filter proposed resolutions..."
                    aria-label="Filter resolutions for deliberation"
                    className="w-full rounded-lg border border-[#D6D0C4] bg-white py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#E11D48] focus:outline-none"
                  />
                </div>
              </div>

              {filteredDeliberation.length === 0 ? (
                <div className="mt-8 rounded-xl border border-[#E4E0D8] bg-white p-10 text-center">
                  <p className="font-display text-lg font-semibold text-[#18181B]">
                    No Resolutions Currently Pending Deliberation
                  </p>
                  <p className="mt-1.5 text-sm text-[#57534E]">
                    Proposed draft resolutions uploaded by the Secretariat for open review will
                    appear here.
                  </p>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                  {filteredDeliberation.map((resItem) => (
                    <article
                      key={resItem.id}
                      className="flex flex-col justify-between rounded-xl border border-[#E4E0D8] border-t-2 border-t-[#E11D48] bg-white p-6"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-semibold text-[#BE123C]">Under Deliberation</span>
                          {resItem.resolutionNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#18181B]">
                                Ref. {resItem.resolutionNumber}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            Uploaded {formatDate(resItem.resolutionDate)}
                          </span>
                        </div>

                        <h3 className="mt-2 font-display text-xl font-bold text-[#18181B]">
                          {resItem.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#44403C]">
                          {resItem.description}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#F0ECE4] flex items-center justify-between gap-3">
                        <span className="text-xs text-[#78716C]">External Document Link</span>
                        <a
                          href={resItem.documentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#BE123C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9F1239] transition-colors whitespace-nowrap"
                        >
                          <span>Open in Google Drive</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* REMINDERS, MAPS, RULES & PROGRAM KIT PAGE                        */}
        {/* ================================================================ */}
        {activePage === 'program-kit' && (
          <section className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="border-b border-[#E4E0D8] pb-8">
                <div className="grid grid-cols-4 w-24 h-1 rounded-full overflow-hidden mb-3">
                  <div className="bg-[#2563EB]" />
                  <div className="bg-[#16A34A]" />
                  <div className="bg-[#E11D48]" />
                  <div className="bg-[#F59E0B]" />
                </div>
                <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                  {siteContent.guideEyebrow}
                </p>
                <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
                  {siteContent.guideTitle}
                </h1>
                <p className="mt-2 max-w-3xl text-sm text-[#57534E] leading-relaxed">
                  {siteContent.guideDescription}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <a
                    href="#guide-reminders"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>Reminders</span>
                  </a>
                  <a
                    href="#guide-maps"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] transition-colors"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Maps</span>
                  </a>
                  <a
                    href="#guide-rules"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E11D48]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Rules &amp; Regulations</span>
                  </a>
                  <a
                    href="#guide-kit"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#FFFBEB] transition-colors"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Program Kit</span>
                  </a>
                </div>
              </div>

              <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* 1. REMINDERS */}
                <article
                  id="guide-reminders"
                  className="scroll-mt-24 rounded-2xl border border-[#E4E0D8] border-t-[4px] border-t-[#2563EB] bg-white p-6 sm:p-8 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB] shrink-0">
                        <Bell className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                          Section 01 · Reminders
                        </p>
                        <h2 className="font-display text-2xl font-bold text-[#18181B]">
                          {siteContent.guideRemindersTitle}
                        </h2>
                      </div>
                    </div>
                    <RichTextLinks
                      text={siteContent.guideRemindersBody}
                      className="mt-5 text-sm leading-relaxed text-[#44403C] whitespace-pre-line"
                    />
                  </div>

                  {(() => {
                    const remindersHref = normalizeExternalHref(siteContent.guideRemindersLinkUrl);
                    if (!remindersHref) return null;
                    const isFacebook = /facebook\.com|fb\.watch|fb\.com/i.test(remindersHref);
                    const buttonLabel =
                      siteContent.guideRemindersLinkLabel.trim() ||
                      (isFacebook ? 'Open Facebook Post' : 'Open Reminders Link');
                    return (
                      <div className="mt-6 pt-5 border-t border-[#F0ECE4]">
                        <a
                          href={remindersHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                        >
                          <Bell className="h-3.5 w-3.5" />
                          <span>{buttonLabel}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    );
                  })()}
                </article>

                {/* 2. RULES & REGULATIONS */}
                <article
                  id="guide-rules"
                  className="scroll-mt-24 rounded-2xl border border-[#E4E0D8] border-t-[4px] border-t-[#E11D48] bg-white p-6 sm:p-8 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E11D48]/10 text-[#BE123C] shrink-0">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#BE123C]">
                          Section 02 · Conduct &amp; Decorum
                        </p>
                        <h2 className="font-display text-2xl font-bold text-[#18181B]">
                          {siteContent.guideRulesTitle}
                        </h2>
                      </div>
                    </div>
                    <RichTextLinks
                      text={siteContent.guideRulesBody}
                      className="mt-5 text-sm leading-relaxed text-[#44403C] whitespace-pre-line"
                    />
                  </div>

                  {(() => {
                    const rulesHref = normalizeExternalHref(siteContent.guideRulesLinkUrl);
                    if (!rulesHref) return null;
                    const isFacebook = /facebook\.com|fb\.watch|fb\.com/i.test(rulesHref);
                    const buttonLabel =
                      siteContent.guideRulesLinkLabel.trim() ||
                      (isFacebook ? 'Open Facebook Post' : 'Open Rules & Regulations');
                    return (
                      <div className="mt-6 pt-5 border-t border-[#F0ECE4]">
                        <a
                          href={rulesHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#BE123C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9F1239] transition-colors"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{buttonLabel}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    );
                  })()}
                </article>

                {/* 3. MAPS */}
                <article
                  id="guide-maps"
                  className="scroll-mt-24 rounded-2xl border border-[#E4E0D8] border-t-[4px] border-t-[#16A34A] bg-white p-6 sm:p-8 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A]/10 text-[#15803D] shrink-0">
                        <MapPin className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
                          Section 03 · Navigation &amp; Venue
                        </p>
                        <h2 className="font-display text-2xl font-bold text-[#18181B]">
                          {siteContent.guideMapsTitle}
                        </h2>
                      </div>
                    </div>

                    <RichTextLinks
                      text={siteContent.guideMapsBody}
                      className="mt-5 text-sm leading-relaxed text-[#44403C] whitespace-pre-line"
                    />

                    {siteContent.guideMapsImageUrl.trim() && (
                      <div className="mt-5 overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#F9F8F5]">
                        <img
                          src={normalizeMediaUrl(siteContent.guideMapsImageUrl.trim())}
                          alt={siteContent.guideMapsTitle}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto object-contain max-h-96"
                        />
                      </div>
                    )}
                  </div>

                  {(() => {
                    const mapsHref = normalizeExternalHref(siteContent.guideMapsLinkUrl);
                    if (!mapsHref) return null;
                    const isFacebook =
                      /facebook\.com|fb\.watch|fb\.com/i.test(mapsHref);
                    const buttonLabel =
                      siteContent.guideMapsLinkLabel.trim() ||
                      (isFacebook ? 'Open Facebook Post' : 'Open Venue Map');
                    return (
                      <div className="mt-6 pt-5 border-t border-[#F0ECE4]">
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534] transition-colors"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>{buttonLabel}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    );
                  })()}
                </article>

                {/* 4. PROGRAM KIT */}
                <article
                  id="guide-kit"
                  className="scroll-mt-24 rounded-2xl border border-[#E4E0D8] border-t-[4px] border-t-[#F59E0B] bg-white p-6 sm:p-8 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#B45309] shrink-0">
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D97706]">
                          Section 04 · Schedule &amp; Kit
                        </p>
                        <h2 className="font-display text-2xl font-bold text-[#18181B]">
                          {siteContent.guideKitTitle}
                        </h2>
                      </div>
                    </div>

                    <RichTextLinks
                      text={siteContent.guideKitBody}
                      className="mt-5 text-sm leading-relaxed text-[#44403C] whitespace-pre-line"
                    />
                  </div>

                  {(() => {
                    const kitHref = normalizeExternalHref(siteContent.guideKitLinkUrl);
                    if (!kitHref) return null;
                    const isFacebook = /facebook\.com|fb\.watch|fb\.com/i.test(kitHref);
                    const buttonLabel =
                      siteContent.guideKitLinkLabel.trim() ||
                      (isFacebook ? 'Open Facebook Post' : 'Open Program Kit');
                    return (
                      <div className="mt-6 pt-5 border-t border-[#F0ECE4]">
                        <a
                          href={kitHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#B45309] transition-colors"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{buttonLabel}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    );
                  })()}
                </article>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* ABOUT CONVERGENCE PAGE                                           */}
        {/* ================================================================ */}
        {activePage === 'about' && (
          <section className="bg-white border-b border-[#E4E0D8]">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                <div className="lg:col-span-5">
                  {aboutPhoto && !aboutImgFailed ? (
                    <button
                      type="button"
                      onClick={() => setActiveMedia(aboutPhoto)}
                      className="group relative block w-full overflow-hidden rounded-2xl border border-[#E4E0D8] bg-[#EAE6DE] aspect-[4/3] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      <div className="absolute inset-x-0 top-0 z-10 grid grid-cols-4 h-1">
                        <div className="bg-[#2563EB]" />
                        <div className="bg-[#E11D48]" />
                        <div className="bg-[#F59E0B]" />
                        <div className="bg-[#16A34A]" />
                      </div>
                      <img
                        src={aboutPhoto.mediaUrl}
                        alt={aboutPhoto.caption}
                        referrerPolicy="no-referrer"
                        onError={() => setAboutImgFailed(true)}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-5">
                        <p className="font-display text-sm font-bold text-white line-clamp-1">
                          {aboutPhoto.caption}
                        </p>
                        <p className="text-[11px] text-white/80">
                          {aboutPhoto.contributorName} · {aboutPhoto.affiliation}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E4E0D8] bg-[#F9F8F5] aspect-[4/3] p-8 text-center">
                      <div className="absolute inset-x-0 top-0 grid grid-cols-4 h-1.5">
                        <div className="bg-[#2563EB]" />
                        <div className="bg-[#E11D48]" />
                        <div className="bg-[#F59E0B]" />
                        <div className="bg-[#16A34A]" />
                      </div>
                      <ConvergenceLogo
                        size="xl"
                        variant="seal"
                        className="ring-4 ring-white shadow-sm"
                      />
                      <p className="mt-4 font-display text-base font-bold text-[#18181B]">
                        {siteContent.aboutCardTitle}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">
                        {siteContent.aboutCardSubtitle}
                      </p>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7">
                  <div className="flex items-center gap-4 mb-4">
                    <ConvergenceLogo size="md" variant="core" />
                    <div>
                      <div className="grid grid-cols-4 w-16 h-1 rounded-full overflow-hidden mb-1.5">
                        <div className="bg-[#2563EB]" />
                        <div className="bg-[#E11D48]" />
                        <div className="bg-[#F59E0B]" />
                        <div className="bg-[#16A34A]" />
                      </div>
                      <p className="text-xs font-semibold tracking-widest uppercase text-[#15803D]">
                        {siteContent.aboutEyebrow}
                      </p>
                    </div>
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B] text-balance">
                    {siteContent.aboutTitle}
                  </h1>
                  <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-[#44403C] max-w-2xl whitespace-pre-line">
                    <p>{siteContent.aboutParagraph1}</p>
                    <p>{siteContent.aboutParagraph2}</p>
                  </div>

                  <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-2">
                    <div className="border-t-2 border-[#2563EB] pt-3">
                      <dt className="text-xs font-medium text-[#2563EB]">
                        {siteContent.aboutPillar1Label}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                        {siteContent.aboutPillar1Value}
                      </dd>
                    </div>
                    <div className="border-t-2 border-[#E11D48] pt-3">
                      <dt className="text-xs font-medium text-[#BE123C]">
                        {siteContent.aboutPillar2Label}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                        {siteContent.aboutPillar2Value}
                      </dd>
                    </div>
                    <div className="border-t-2 border-[#F59E0B] pt-3">
                      <dt className="text-xs font-medium text-[#D97706]">
                        {siteContent.aboutPillar3Label}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                        {siteContent.aboutPillar3Value}
                      </dd>
                    </div>
                    <div className="border-t-2 border-[#16A34A] pt-3">
                      <dt className="text-xs font-medium text-[#15803D]">
                        {siteContent.aboutPillar4Label}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                        {siteContent.aboutPillar4Value}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </section>
        )}
        {/* ================================================================ */}
        {/* PUBLIC PHOTO SUBMISSION PAGE                                     */}
        {/* ================================================================ */}
        {activePage === 'submit' && (
          <PublicSubmitPhoto
            categories={categories}
            onBackHome={() => onNavigatePage('home')}
          />
        )}
      </main>

      {/* ================================================================== */}
      {/* FOOTER (with discreet Secretariat link in bottom corner)           */}
      {/* ================================================================== */}
      <footer className="border-t border-[#E4E0D8] bg-[#F2EFE9]">
        <div className="grid grid-cols-4 h-1">
          <div className="bg-[#2563EB]" />
          <div className="bg-[#E11D48]" />
          <div className="bg-[#F59E0B]" />
          <div className="bg-[#16A34A]" />
        </div>
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ConvergenceLogo size="md" variant="core" />
              <div>
                <p className="font-display text-base font-bold text-[#18181B]">
                  {siteContent.footerTitle}
                </p>
                <p className="mt-0.5 text-xs text-[#78716C]">{siteContent.footerSubtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#57534E]">
              <button
                type="button"
                onClick={() => onNavigatePage('home')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('featured-uploads')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Featured Uploads
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('adopted-resolutions')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Adopted Resolutions
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('deliberation-resolutions')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Deliberation
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('program-kit')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Reminders &amp; Program Kit
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('submit')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Submit Photo
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('about')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                About
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#E4E0D8] pt-5 text-xs text-[#78716C]">
            <span>&copy; {new Date().getFullYear()} Cluster 4 Mindanao Convergence</span>
            <a
              href="/secretariat"
              onClick={(e) => {
                e.preventDefault();
                onOpenSecretariat();
              }}
              className="text-[11px] text-[#78716C]/80 hover:text-[#18181B] transition-colors"
            >
              Secretariat
            </a>
          </div>
        </div>
      </footer>

      <MediaLightbox item={activeMedia} onClose={() => setActiveMedia(null)} />
    </div>
  );
}
