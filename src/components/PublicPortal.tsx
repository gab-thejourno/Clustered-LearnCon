import {
  ArrowDownUp,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Play,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatDate, publicApi } from '../lib/api.ts';
import type { Category, PublicStats, ResolutionItem, UploadItem } from '../types.ts';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';
import { MediaLightbox } from './MediaLightbox.tsx';
import { PublicHeader } from './PublicHeader.tsx';

interface PublicPortalProps {
  onOpenSecretariat: () => void;
}

const PAGE_SIZE = 12;

export function PublicPortal({ onOpenSecretariat }: PublicPortalProps) {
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
  const [galleryUploads, setGalleryUploads] = useState<UploadItem[]>([]);
  const [galleryTotal, setGalleryTotal] = useState(0);
  const [galleryHasMore, setGalleryHasMore] = useState(false);
  const [adoptedResolutions, setAdoptedResolutions] = useState<ResolutionItem[]>([]);
  const [deliberationResolutions, setDeliberationResolutions] = useState<ResolutionItem[]>([]);

  // Gallery filters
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
      const [cats, publicStats, top, homepageFeatured, adopted, deliberation] = await Promise.all([
        publicApi.getCategories(),
        publicApi.getStats(),
        publicApi.getTopUploads(),
        publicApi.getHomepageFeatured(),
        publicApi.getResolutions({ type: 'adopted' }),
        publicApi.getResolutions({ type: 'deliberation' }),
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

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] text-[#18181B]">
      <PublicHeader
        categories={categories}
        selectedCategorySlug={selectedCategorySlug}
        onSelectCategory={setSelectedCategorySlug}
        onNavigateSection={scrollToSection}
      />

      <main className="flex-1">
        {/* ================================================================ */}
        {/* HERO BANNER                                                      */}
        {/* ================================================================ */}
        <section id="home" className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Typographic Column */}
              <div className="lg:col-span-6 flex flex-col justify-between py-2">
                <div>
                  <div className="grid grid-cols-4 w-28 h-1 rounded-full overflow-hidden mb-4">
                    <div className="bg-[#2563EB]" />
                    <div className="bg-[#E11D48]" />
                    <div className="bg-[#F59E0B]" />
                    <div className="bg-[#16A34A]" />
                  </div>

                  <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                    Cluster 4 – Mindanao Cluster
                  </p>
                  <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight leading-[1.1] text-[#18181B] text-balance">
                    Clustered Regional Learners Convergence
                  </h1>
                  <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#44403C]">
                    The official digital archive and policy repository documenting the assemblies,
                    collaborative workshops, learner-led initiatives, and regional resolutions of
                    student leaders across Mindanao.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToSection('featured-uploads')}
                    className="rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Documentation
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('adopted-resolutions')}
                    className="rounded-lg border border-[#16A34A]/40 bg-white px-5 py-3 text-sm font-medium text-[#15803D] hover:border-[#16A34A] hover:bg-[#F0FDF4] transition-colors whitespace-nowrap shrink-0"
                  >
                    Adopted Resolutions
                  </button>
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
                        Learners&apos; Convergence Philippines
                      </p>
                      <p className="mt-1 text-xs font-medium text-[#57534E]">
                        Cluster 4 – Mindanao Cluster · Official Documentation Portal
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

            {/* Full-Width Live Archive Summary Strip */}
            <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-5 pt-4">
              <div className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#2563EB] bg-white px-4 py-3.5">
                <p className="text-xs font-medium text-[#2563EB]">Published Uploads</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                  {stats.publishedUploads}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#F59E0B] bg-white px-4 py-3.5">
                <p className="text-xs font-medium text-[#D97706]">Top Uploads</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                  {stats.topUploads}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#16A34A] bg-white px-4 py-3.5">
                <p className="text-xs font-medium text-[#15803D]">Convergence Categories</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                  {stats.categories}
                </p>
              </div>
              <div className="rounded-lg border border-[#E4E0D8] border-t-[3px] border-t-[#E11D48] bg-white px-4 py-3.5">
                <p className="text-xs font-medium text-[#BE123C]">Resolutions Archived</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                  {stats.adoptedResolutions + stats.deliberationResolutions}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* TOP UPLOADS SPOTLIGHT                                            */}
        {/* ================================================================ */}
        <section
          id="top-uploads"
          className="scroll-mt-16 bg-[#0F172A] text-[#F9F8F5] border-b border-[#1E293B]"
        >
          <div className="grid grid-cols-4 h-1 w-full">
            <div className="bg-[#2563EB]" />
            <div className="bg-[#E11D48]" />
            <div className="bg-[#F59E0B]" />
            <div className="bg-[#16A34A]" />
          </div>
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/15 pb-6">
              <div>
                <p className="text-xs font-semibold tracking-widest uppercase text-[#FBBF24]">
                  Secretariat Curated Distinction
                </p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Top Uploads
                </h2>
              </div>
              <p className="max-w-md text-sm text-white/75 leading-relaxed">
                Outstanding documentation selected by the Convergence Secretariat for exemplary
                regional leadership, documentation clarity, and learner participation.
              </p>
            </div>

            {topUploads.length === 0 ? (
              <div className="mt-8 rounded-xl border border-white/15 bg-white/5 p-10 text-center">
                <p className="font-display text-xl font-semibold text-white">
                  No Top Uploads Designated Yet
                </p>
                <p className="mt-2 text-sm text-white/70 max-w-lg mx-auto">
                  Submissions marked as &ldquo;Feature as Top Upload&rdquo; by the Secretariat
                  will appear in this spotlight showcase.
                </p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                {topUploads.map((item, idx) => (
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
                        <span className="font-mono tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Top Upload</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-white/75 font-mono">
                          {formatDate(item.uploadDate)}
                        </span>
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
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* PUBLIC PHOTO AND VIDEO GALLERY (FEATURED UPLOADS)                */}
        {/* ================================================================ */}
        <section id="featured-uploads" className="scroll-mt-16 border-b border-[#E4E0D8]">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <div className="grid grid-cols-4 w-20 h-1 rounded-full overflow-hidden mb-3">
                  <div className="bg-[#2563EB]" />
                  <div className="bg-[#E11D48]" />
                  <div className="bg-[#F59E0B]" />
                  <div className="bg-[#16A34A]" />
                </div>
                <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
                  Centralized Media Archive
                </p>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
                  Featured Uploads &amp; Public Gallery
                </h2>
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
                <span className="font-mono tabular-nums">{galleryTotal}</span> published submissions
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
                              <span className="font-semibold text-[#D97706]">Top Upload</span>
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

        {/* ================================================================ */}
        {/* ADOPTED RESOLUTIONS REPOSITORY                                   */}
        {/* ================================================================ */}
        <section id="adopted-resolutions" className="scroll-mt-16 border-b border-[#E4E0D8] bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E4E0D8]">
              <div>
                <div className="h-1 w-16 rounded-full bg-[#16A34A] mb-3" />
                <p className="text-xs font-semibold tracking-widest uppercase text-[#15803D]">
                  Official Policy Archive · Ratified
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#18181B]">
                  Adopted Resolutions
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-[#57534E]">
                  Ratified resolutions formally adopted by the Clustered Regional Learners
                  Convergence – Cluster 4 (Mindanao Cluster).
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

        {/* ================================================================ */}
        {/* RESOLUTIONS FOR DELIBERATION REPOSITORY                          */}
        {/* ================================================================ */}
        <section id="deliberation-resolutions" className="scroll-mt-16 border-b border-[#E4E0D8] bg-[#F9F8F5]">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E4E0D8]">
              <div>
                <div className="h-1 w-16 rounded-full bg-[#E11D48] mb-3" />
                <p className="text-xs font-semibold tracking-widest uppercase text-[#BE123C]">
                  Active Committee &amp; Plenary Docket
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#18181B]">
                  Resolutions for Deliberation
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-[#57534E]">
                  Proposed regional resolutions currently undergoing committee review, stakeholder
                  consultation, and plenary deliberation.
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
                  Proposed draft resolutions uploaded by the Secretariat for open review will appear
                  here.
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

        {/* ================================================================ */}
        {/* ABOUT SECTION                                                    */}
        {/* ================================================================ */}
        <section id="about" className="scroll-mt-16 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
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
                      Cluster 4 – Mindanao Cluster
                    </p>
                    <p className="mt-1 text-xs text-[#57534E]">
                      Regional Youth Leadership Assembly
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
                      About the Convergence
                    </p>
                  </div>
                </div>

                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B] text-balance">
                  Empowering Learner Governance Across Cluster 4 – Mindanao
                </h2>
                <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-[#44403C] max-w-2xl">
                  <p>
                    The <strong>Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster)</strong> brings
                    together elected learner leaders, division representatives, and youth advocates
                    from across Mindanao to collaborate on learner rights, campus governance,
                    civic participation, and sustainable community programs.
                  </p>
                  <p>
                    This digital repository serves as the permanent public record of the
                    convergence—preserving visual documentation from workshops, cultural exchanges,
                    and regional presentations alongside both formally adopted resolutions and
                    drafts under plenary deliberation.
                  </p>
                </div>

                <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-2">
                  <div className="border-t-2 border-[#2563EB] pt-3">
                    <dt className="text-xs font-medium text-[#2563EB]">Cluster Scope</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                      Mindanao Regions
                    </dd>
                  </div>
                  <div className="border-t-2 border-[#E11D48] pt-3">
                    <dt className="text-xs font-medium text-[#BE123C]">Deliberation</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                      Learner Voice
                    </dd>
                  </div>
                  <div className="border-t-2 border-[#F59E0B] pt-3">
                    <dt className="text-xs font-medium text-[#D97706]">Documentation</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                      Photos &amp; Videos
                    </dd>
                  </div>
                  <div className="border-t-2 border-[#16A34A] pt-3">
                    <dt className="text-xs font-medium text-[#15803D]">Policy Outputs</dt>
                    <dd className="mt-1 text-sm font-semibold text-[#18181B]">
                      Adopted Resolutions
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>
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
                  Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster)
                </p>
                <p className="mt-0.5 text-xs text-[#78716C]">
                  Official Regional Youth Leadership Documentation &amp; Resolutions Archive
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#57534E]">
              <button
                type="button"
                onClick={() => scrollToSection('featured-uploads')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Gallery
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('top-uploads')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Top Uploads
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('adopted-resolutions')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Adopted Resolutions
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('deliberation-resolutions')}
                className="hover:text-[#1D4ED8] transition-colors"
              >
                Deliberation
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('about')}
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
