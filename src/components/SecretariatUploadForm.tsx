import {
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Link2,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { adminApi, formatBytes } from '../lib/api.ts';
import { parseYouTubeUrl } from '../lib/youtube.ts';
import type { Category, UploadItem } from '../types.ts';

interface SecretariatUploadFormProps {
  token: string;
  categories: Category[];
  onUploaded: (item: UploadItem) => void;
}

function isValidHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function SecretariatUploadForm({
  token,
  categories,
  onUploaded,
}: SecretariatUploadFormProps) {
  const [mediaMode, setMediaMode] = useState<'photo' | 'embed' | 'video'>('photo');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string>('');
  const [embedImageUrl, setEmbedImageUrl] = useState('');
  const [embedPreviewFailed, setEmbedPreviewFailed] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');

  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [uploadDate, setUploadDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [isTopUpload, setIsTopUpload] = useState(false);
  const [homepageSlot, setHomepageSlot] = useState<'' | 'hero' | 'about'>('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  const parsedYouTube = useMemo(() => parseYouTubeUrl(youtubeUrl), [youtubeUrl]);
  const parsedEmbedImage = useMemo(() => isValidHttpUrl(embedImageUrl), [embedImageUrl]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(mediaFile);
    setMediaPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);

  const handleMediaChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMediaFile(file);
      setError('');
      setSuccessMsg('');
    }
  };

  const toggleCategory = (id: number) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetForm = () => {
    setMediaFile(null);
    setEmbedImageUrl('');
    setEmbedPreviewFailed(false);
    setYoutubeUrl('');
    setCaption('');
    setDescription('');
    setContributorName('');
    setAffiliation('');
    setUploadDate(new Date().toISOString().slice(0, 10));
    setSelectedCategoryIds([]);
    setIsTopUpload(false);
    setHomepageSlot('');
    setStatus('published');
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (mediaMode === 'photo' && !mediaFile) {
      setError('Please select a photograph file to upload.');
      return;
    }
    if (mediaMode === 'embed' && !parsedEmbedImage) {
      setError('Please enter a valid https:// or http:// image URL to embed.');
      return;
    }
    if (mediaMode === 'video' && !parsedYouTube) {
      setError('Please enter a valid YouTube video URL (youtube.com or youtu.be).');
      return;
    }
    if (!caption.trim() || !contributorName.trim() || !affiliation.trim()) {
      setError('Caption, contributor name, and school/division/region are required.');
      return;
    }
    if (selectedCategoryIds.length === 0) {
      setError('Please select at least one category.');
      return;
    }

    const fd = new FormData();
    if (mediaMode === 'photo' && mediaFile) {
      fd.append('media', mediaFile);
    } else if (mediaMode === 'embed' && parsedEmbedImage) {
      fd.append('imageUrl', parsedEmbedImage);
    } else if (mediaMode === 'video' && parsedYouTube) {
      fd.append('youtubeUrl', parsedYouTube.watchUrl);
    }
    fd.append('caption', caption.trim());
    fd.append('description', description.trim());
    fd.append('contributorName', contributorName.trim());
    fd.append('affiliation', affiliation.trim());
    fd.append('uploadDate', uploadDate);
    fd.append('categoryIds', JSON.stringify(selectedCategoryIds));
    fd.append('isTopUpload', String(isTopUpload));
    if ((mediaMode === 'photo' || mediaMode === 'embed') && homepageSlot) {
      fd.append('homepageSlot', homepageSlot);
    }
    fd.append('status', status);

    setUploading(true);
    setProgress(0);
    try {
      const created = await adminApi.createUpload(token, fd, setProgress);
      setSuccessMsg(
        status === 'published'
          ? 'Submission saved and published to the public gallery.'
          : 'Submission saved as a draft.'
      );
      resetForm();
      onUploaded(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setUploading(false);
    }
  };

  const isPhotoLike = mediaMode === 'photo' || mediaMode === 'embed';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Media Source & Preview */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[#E4E0D8] bg-white p-5 space-y-4">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-2.5">
                Media Source
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFECE6] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMediaMode('photo');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 px-1 text-xs font-medium transition-colors ${
                    mediaMode === 'photo'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E] hover:text-[#18181B]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Upload Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaMode('embed');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 px-1 text-xs font-medium transition-colors ${
                    mediaMode === 'embed'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E] hover:text-[#18181B]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Embed Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaMode('video');
                    setHomepageSlot('');
                    setError('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 px-1 text-xs font-medium transition-colors ${
                    mediaMode === 'video'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E] hover:text-[#18181B]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">YouTube</span>
                </button>
              </div>
            </div>

            {mediaMode === 'photo' &&
              (!mediaFile ? (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#C8C1B4] bg-[#F9F8F5] px-6 py-12 text-center hover:border-[#1D4ED8] transition-colors">
                  <UploadCloud className="h-9 w-9 text-[#1D4ED8]" />
                  <span className="mt-3 text-sm font-medium text-[#18181B]">
                    Choose photograph to upload
                  </span>
                  <span className="mt-1 text-xs text-[#78716C]">
                    JPG, PNG, WebP, GIF (served via /api/media/)
                  </span>
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleMediaChange}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-lg border border-[#E4E0D8] bg-[#121214]">
                    <img
                      src={mediaPreviewUrl}
                      alt="Selected preview"
                      className="max-h-64 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMediaFile(null);
                        if (mediaInputRef.current) mediaInputRef.current.value = '';
                      }}
                      aria-label="Remove selected photograph"
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/75 text-white hover:bg-black"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#57534E]">
                    <span className="flex items-center gap-1.5 truncate">
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{mediaFile.name}</span>
                    </span>
                    <span className="font-mono shrink-0 ml-2">{formatBytes(mediaFile.size)}</span>
                  </div>
                </div>
              ))}

            {mediaMode === 'embed' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="embed-image-url-input"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    Direct Image Link (URL) *
                  </label>
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
                    <input
                      id="embed-image-url-input"
                      type="url"
                      value={embedImageUrl}
                      onChange={(e) => {
                        setEmbedImageUrl(e.target.value);
                        setEmbedPreviewFailed(false);
                        setError('');
                        setSuccessMsg('');
                      }}
                      placeholder="https://example.com/photo.jpg"
                      className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] py-2.5 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#78716C]">
                    Paste any direct image link (https://...) to display it without uploading a file.
                  </p>
                </div>

                {embedImageUrl.trim() && !parsedEmbedImage && (
                  <p className="text-xs font-medium text-red-700">
                    Enter a valid https:// or http:// image URL.
                  </p>
                )}

                {parsedEmbedImage && (
                  <div className="overflow-hidden rounded-lg border border-[#E4E0D8] bg-[#121214]">
                    {embedPreviewFailed ? (
                      <div className="p-6 text-center text-xs text-white/75">
                        Preview could not load from this URL. Make sure it is a public direct image link.
                      </div>
                    ) : (
                      <img
                        src={parsedEmbedImage}
                        alt="Embedded image preview"
                        referrerPolicy="no-referrer"
                        onError={() => setEmbedPreviewFailed(true)}
                        className="max-h-64 w-full object-contain"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {mediaMode === 'video' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="youtube-url-input"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    YouTube Video Link *
                  </label>
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
                    <input
                      id="youtube-url-input"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => {
                        setYoutubeUrl(e.target.value);
                        setError('');
                        setSuccessMsg('');
                      }}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] py-2.5 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#78716C]">
                    Videos are embedded directly from YouTube (supports watch, youtu.be, Shorts,
                    and Live links).
                  </p>
                </div>

                {youtubeUrl.trim() && !parsedYouTube && (
                  <p className="text-xs font-medium text-red-700">
                    Enter a valid YouTube URL to preview the embed.
                  </p>
                )}

                {parsedYouTube && (
                  <div className="overflow-hidden rounded-lg border border-[#E4E0D8] bg-black aspect-video">
                    <iframe
                      src={parsedYouTube.embedUrl}
                      title="YouTube video preview"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Metadata & Publishing Options */}
        <div className="lg:col-span-7 rounded-xl border border-[#E4E0D8] bg-white p-6 space-y-5">
          <div>
            <label htmlFor="upload-caption" className="block text-xs font-medium text-[#44403C] mb-1.5">
              Caption / Title *
            </label>
            <input
              id="upload-caption"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g., Plenary Session on Mindanao Youth Environmental Governance"
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="upload-description" className="block text-xs font-medium text-[#44403C] mb-1.5">
              Extended Description / Notes (Optional)
            </label>
            <textarea
              id="upload-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide context, key outcomes, or event highlights..."
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="upload-contributor" className="block text-xs font-medium text-[#44403C] mb-1.5">
                Submitting Learner Leader *
              </label>
              <input
                id="upload-contributor"
                type="text"
                value={contributorName}
                onChange={(e) => setContributorName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="upload-affiliation" className="block text-xs font-medium text-[#44403C] mb-1.5">
                School, Division, or Region *
              </label>
              <input
                id="upload-affiliation"
                type="text"
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                placeholder="e.g., Region XI · Davao City Division"
                className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upload-date" className="block text-xs font-medium text-[#44403C] mb-1.5">
              Upload Date
            </label>
            <input
              id="upload-date"
              type="date"
              value={uploadDate}
              onChange={(e) => setUploadDate(e.target.value)}
              className="w-full sm:w-56 rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2 text-sm font-mono text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#44403C] mb-2">
              Assign Categories * (select one or more)
            </span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = selectedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-pressed={selected}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                        : 'border-[#D6D0C4] bg-[#F9F8F5] text-[#44403C] hover:border-[#1D4ED8]'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#F0ECE4] pt-5">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-medium text-[#18181B]">
                <Star
                  className={`h-4 w-4 ${
                    isTopUpload ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#78716C]'
                  }`}
                />
                <span>
                  Feature in Highlights Today
                  <span className="block text-[11px] font-normal text-[#78716C]">
                    Shown on Homepage (incl. Dec 5–8 &amp; Video Highlights)
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={isTopUpload}
                onChange={(e) => setIsTopUpload(e.target.checked)}
                className="h-4 w-4 accent-[#1D4ED8]"
              />
            </label>

            <div className="flex items-center justify-between rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] p-1">
              <button
                type="button"
                onClick={() => setStatus('published')}
                className={`flex-1 rounded-md py-2 text-xs font-medium transition-colors ${
                  status === 'published'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#57534E] hover:text-[#18181B]'
                }`}
              >
                Published
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatus('draft');
                  setHomepageSlot('');
                }}
                className={`flex-1 rounded-md py-2 text-xs font-medium transition-colors ${
                  status === 'draft'
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#57534E] hover:text-[#18181B]'
                }`}
              >
                Save as Draft
              </button>
            </div>
          </div>

          {isPhotoLike && (
            <div className="rounded-lg border border-[#E4E0D8] bg-[#F9F8F5] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#44403C]">
                  Homepage Featured Photo Slot
                </span>
                <span className="text-[11px] text-[#78716C]">
                  Replaces the temporary logo on the home page
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { value: '' as const, label: 'Gallery / Auto' },
                  { value: 'hero' as const, label: 'Homepage Banner (Photo 1)' },
                  { value: 'about' as const, label: 'About Section (Photo 2)' },
                ].map((opt) => {
                  const active = homepageSlot === opt.value;
                  return (
                    <button
                      key={opt.value || 'auto'}
                      type="button"
                      onClick={() => {
                        setHomepageSlot(opt.value);
                        if (opt.value) {
                          setIsTopUpload(true);
                          setStatus('published');
                        }
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-left ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-[#D6D0C4] bg-white text-[#44403C] hover:border-[#2563EB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#57534E]">
                <span>Saving submission...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                <div
                  className="h-full bg-[#1D4ED8] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-[#1D4ED8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors"
            >
              {uploading ? 'Submitting...' : 'Submit Upload'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
