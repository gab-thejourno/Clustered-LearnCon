import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes, formatDate, publicApi } from '../lib/api.ts';
import type { Category, PendingSubmission } from '../types.ts';

interface PublicSubmitPhotoProps {
  categories: Category[];
  onBackHome: () => void;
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

export function PublicSubmitPhoto({ categories, onBackHome }: PublicSubmitPhotoProps) {
  const [mediaMode, setMediaMode] = useState<'photo' | 'embed'>('photo');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState('');
  const [embedImageUrl, setEmbedImageUrl] = useState('');
  const [embedPreviewFailed, setEmbedPreviewFailed] = useState(false);

  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [publisherName, setPublisherName] = useState('');
  const [sdoRegion, setSdoRegion] = useState('');
  const [uploadDate, setUploadDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [submittedItem, setSubmittedItem] = useState<PendingSubmission | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const parsedEmbedImage = useMemo(() => isValidHttpUrl(embedImageUrl), [embedImageUrl]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreviewUrl('');
      return;
    }
    const objectUrl = URL.createObjectURL(mediaFile);
    setMediaPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [mediaFile]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMediaFile(file);
      setError('');
    }
  };

  const toggleCategory = (id: number) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setError('');
  };

  const resetForm = () => {
    setMediaFile(null);
    setEmbedImageUrl('');
    setEmbedPreviewFailed(false);
    setCaption('');
    setDescription('');
    setPublisherName('');
    setSdoRegion('');
    setUploadDate(new Date().toISOString().slice(0, 10));
    setSelectedCategoryIds([]);
    setError('');
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (mediaMode === 'photo' && !mediaFile) {
      setError('Please select a photograph file to submit.');
      return;
    }
    if (mediaMode === 'embed' && !parsedEmbedImage) {
      setError('Please enter a valid https:// or http:// image link.');
      return;
    }
    if (!caption.trim()) {
      setError('Please provide a photo caption.');
      return;
    }
    if (!publisherName.trim()) {
      setError('Please enter the Name of Publisher.');
      return;
    }
    if (!sdoRegion.trim()) {
      setError('Please enter your SDO / Region.');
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
    }
    fd.append('caption', caption.trim());
    fd.append('description', description.trim());
    fd.append('publisherName', publisherName.trim());
    fd.append('sdoRegion', sdoRegion.trim());
    fd.append('uploadDate', uploadDate);
    fd.append('categoryIds', JSON.stringify(selectedCategoryIds));

    setSubmitting(true);
    setProgress(0);
    try {
      const created = await publicApi.submitPhoto(fd, setProgress);
      setSubmittedItem(created);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="border-b border-[#E4E0D8] bg-[#F9F8F5]">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="border-b border-[#E4E0D8] pb-7">
          <div className="grid grid-cols-4 w-24 h-1 rounded-full overflow-hidden mb-3">
            <div className="bg-[#2563EB]" />
            <div className="bg-[#E11D48]" />
            <div className="bg-[#F59E0B]" />
            <div className="bg-[#16A34A]" />
          </div>
          <p className="text-xs font-semibold tracking-widest uppercase text-[#2563EB]">
            Delegate &amp; Participant Documentation
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#18181B]">
            Submit a Photo &amp; Caption
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#57534E] leading-relaxed">
            Share event photographs from your delegation. Every submission is reviewed by the
            Convergence Secretariat—only approved entries are published or featured in Highlights
            Today, and unapproved files are removed from storage.
          </p>
        </div>

        {submittedItem ? (
          <div className="mt-8 rounded-2xl border border-emerald-200 bg-white p-8 shadow-xs">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <div className="flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Submitted for Secretariat Review
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#18181B]">
                  Thank you, {submittedItem.publisherName}!
                </h2>
                <p className="mt-2 text-sm text-[#44403C] leading-relaxed">
                  Your photo submission is now in the Secretariat moderation queue. Once approved, it
                  will be published in the public archive (and considered for Highlights Today).
                </p>

                <div className="mt-5 rounded-xl border border-[#E4E0D8] bg-[#F9F8F5] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[#78716C] block">Caption</span>
                    <span className="font-semibold text-[#18181B]">{submittedItem.caption}</span>
                  </div>
                  <div>
                    <span className="text-[#78716C] block">Name of Publisher</span>
                    <span className="font-semibold text-[#18181B]">
                      {submittedItem.publisherName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#78716C] block">SDO / Region</span>
                    <span className="font-semibold text-[#18181B]">{submittedItem.sdoRegion}</span>
                  </div>
                  <div>
                    <span className="text-[#78716C] block">Activity Date</span>
                    <span className="font-mono text-[#18181B]">
                      {formatDate(submittedItem.uploadDate)}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setSubmittedItem(null)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Submit Another Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="rounded-lg border border-[#D6D0C4] bg-white px-4 py-2.5 text-xs font-semibold text-[#44403C] hover:border-[#18181B]"
                  >
                    Return to Home
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Photo File or Embed */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-[#E4E0D8] bg-white p-5 space-y-4 shadow-xs">
                  <div>
                    <span className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-2">
                      Photograph Source
                    </span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EFECE6] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMediaMode('photo');
                          setError('');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 px-2 text-xs font-medium transition-colors ${
                          mediaMode === 'photo'
                            ? 'bg-white text-[#18181B] shadow-xs'
                            : 'text-[#57534E] hover:text-[#18181B]'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>Upload Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaMode('embed');
                          setError('');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 px-2 text-xs font-medium transition-colors ${
                          mediaMode === 'embed'
                            ? 'bg-white text-[#18181B] shadow-xs'
                            : 'text-[#57534E] hover:text-[#18181B]'
                        }`}
                      >
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Image Link</span>
                      </button>
                    </div>
                  </div>

                  {mediaMode === 'photo' ? (
                    !mediaFile ? (
                      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#C8C1B4] bg-[#F9F8F5] px-6 py-12 text-center hover:border-[#2563EB] transition-colors">
                        <UploadCloud className="h-9 w-9 text-[#2563EB]" />
                        <span className="mt-3 text-sm font-medium text-[#18181B]">
                          Tap or click to choose a photo
                        </span>
                        <span className="mt-1 text-xs text-[#78716C]">
                          JPG, PNG, WebP, or GIF (max 25 MB)
                        </span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    ) : (
                      <div className="space-y-3">
                        <div className="relative overflow-hidden rounded-lg border border-[#E4E0D8] bg-[#121214]">
                          <img
                            src={mediaPreviewUrl}
                            alt="Selected photo preview"
                            className="max-h-64 w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setMediaFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            aria-label="Remove selected photo"
                            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/75 text-white hover:bg-black"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#57534E]">
                          <span className="truncate">{mediaFile.name}</span>
                          <span className="font-mono shrink-0 ml-2">
                            {formatBytes(mediaFile.size)}
                          </span>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="public-embed-url"
                          className="block text-xs font-medium text-[#44403C] mb-1.5"
                        >
                          Direct Image URL *
                        </label>
                        <input
                          id="public-embed-url"
                          type="url"
                          value={embedImageUrl}
                          onChange={(e) => {
                            setEmbedImageUrl(e.target.value);
                            setEmbedPreviewFailed(false);
                            setError('');
                          }}
                          placeholder="https://example.com/photo.jpg"
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3 py-2.5 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>
                      {embedImageUrl.trim() && !parsedEmbedImage && (
                        <p className="text-xs font-medium text-red-700">
                          Please enter a valid https:// or http:// image link.
                        </p>
                      )}
                      {parsedEmbedImage && (
                        <div className="overflow-hidden rounded-lg border border-[#E4E0D8] bg-[#121214]">
                          {embedPreviewFailed ? (
                            <div className="p-6 text-center text-xs text-white/75">
                              Preview could not load from this URL. Make sure it is a direct public
                              image link.
                            </div>
                          ) : (
                            <img
                              src={parsedEmbedImage}
                              alt="Embedded photo preview"
                              referrerPolicy="no-referrer"
                              onError={() => setEmbedPreviewFailed(true)}
                              className="max-h-64 w-full object-contain"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-[#E4E0D8] bg-[#F9F8F5] p-3.5 flex items-start gap-2.5 text-xs text-[#57534E]">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D] mt-0.5" />
                    <span>
                      Submitted photos are privately queued for Secretariat verification and will
                      not appear publicly unless approved.
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Caption, Publisher Name, SDO/Region */}
              <div className="lg:col-span-7 rounded-2xl border border-[#E4E0D8] bg-white p-6 space-y-5 shadow-xs">
                <div>
                  <label
                    htmlFor="public-submit-caption"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    Photo Caption / Title *
                  </label>
                  <input
                    id="public-submit-caption"
                    type="text"
                    maxLength={240}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="e.g., Region XI Delegates During Committee Breakout Session"
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="public-submit-desc"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    Caption Story / Context Notes (Optional)
                  </label>
                  <textarea
                    id="public-submit-desc"
                    rows={3}
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add context about the activity, speakers, or delegation moment..."
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="public-submit-publisher"
                      className="block text-xs font-medium text-[#44403C] mb-1.5"
                    >
                      Name of Publisher *
                    </label>
                    <input
                      id="public-submit-publisher"
                      type="text"
                      maxLength={120}
                      value={publisherName}
                      onChange={(e) => setPublisherName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="public-submit-sdo"
                      className="block text-xs font-medium text-[#44403C] mb-1.5"
                    >
                      SDO / Region *
                    </label>
                    <input
                      id="public-submit-sdo"
                      type="text"
                      maxLength={160}
                      value={sdoRegion}
                      onChange={(e) => setSdoRegion(e.target.value)}
                      placeholder="e.g., Davao City SDO · Region XI"
                      className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="public-submit-date"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    Activity Date
                  </label>
                  <input
                    id="public-submit-date"
                    type="date"
                    value={uploadDate}
                    onChange={(e) => setUploadDate(e.target.value)}
                    className="w-full sm:w-56 rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] px-3.5 py-2 text-sm font-mono text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#44403C] mb-2">
                    Category * (select one or more)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const active = selectedCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          aria-pressed={active}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-[#D6D0C4] bg-[#F9F8F5] text-[#44403C] hover:border-[#2563EB]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {submitting && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-[#57534E]">
                      <span>Uploading submission for review...</span>
                      <span className="font-mono tabular-nums">{progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                      <div
                        className="h-full bg-[#2563EB] transition-all duration-150"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#F0ECE4]">
                  <button
                    type="button"
                    onClick={onBackHome}
                    disabled={submitting}
                    className="rounded-lg border border-[#D6D0C4] bg-white px-4 py-2.5 text-xs font-medium text-[#44403C] hover:border-[#18181B] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
                  >
                    <UploadCloud className="h-4 w-4" />
                    <span>{submitting ? 'Submitting...' : 'Submit for Secretariat Review'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
