import { Edit3, Play, RefreshCw, Search, Star, Trash2, UploadCloud, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { adminApi, formatBytes, formatDate } from '../lib/api.ts';
import { parseYouTubeUrl } from '../lib/youtube.ts';
import type { Category, UploadItem } from '../types.ts';

interface SecretariatContentManagerProps {
  token: string;
  uploads: UploadItem[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

export function SecretariatContentManager({
  token,
  uploads,
  categories,
  onRefresh,
}: SecretariatContentManagerProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = useState<number>(0);
  const [topOnly, setTopOnly] = useState(false);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<UploadItem | null>(null);
  const [replacingItem, setReplacingItem] = useState<UploadItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<UploadItem | null>(null);

  // Edit modal fields
  const [editCaption, setEditCaption] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editContributor, setEditContributor] = useState('');
  const [editAffiliation, setEditAffiliation] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategories, setEditCategories] = useState<number[]>([]);
  const [editTop, setEditTop] = useState(false);
  const [editHomepageSlot, setEditHomepageSlot] = useState<'none' | 'hero' | 'about'>('none');
  const [editStatus, setEditStatus] = useState<'published' | 'draft'>('published');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Replace file / Embed image / YouTube link modal
  const [replaceMediaMode, setReplaceMediaMode] = useState<'photo' | 'embed' | 'video'>('photo');
  const [newMediaFile, setNewMediaFile] = useState<File | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newYoutubeUrl, setNewYoutubeUrl] = useState('');
  const [replaceProgress, setReplaceProgress] = useState(0);
  const [replacingFile, setReplacingFile] = useState(false);
  const [replaceError, setReplaceError] = useState('');

  const filtered = uploads.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (topOnly && !item.isTopUpload) return false;
    if (categoryFilter > 0 && !item.categories.some((c) => c.id === categoryFilter)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        item.caption.toLowerCase().includes(q) ||
        item.contributorName.toLowerCase().includes(q) ||
        item.affiliation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleTopUpload = async (item: UploadItem) => {
    setBusyId(item.id);
    try {
      await adminApi.updateUpload(token, item.id, { isTopUpload: !item.isTopUpload });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = async (item: UploadItem) => {
    setBusyId(item.id);
    try {
      await adminApi.updateUpload(token, item.id, {
        status: item.status === 'published' ? 'draft' : 'published',
      });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (item: UploadItem) => {
    setEditingItem(item);
    setEditCaption(item.caption);
    setEditDesc(item.description);
    setEditContributor(item.contributorName);
    setEditAffiliation(item.affiliation);
    setEditDate(item.uploadDate);
    setEditCategories(item.categories.map((c) => c.id));
    setEditTop(item.isTopUpload);
    setEditHomepageSlot(item.homepageSlot || 'none');
    setEditStatus(item.status);
    setEditError('');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (editCategories.length === 0) {
      setEditError('Please keep at least one category assigned.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await adminApi.updateUpload(token, editingItem.id, {
        caption: editCaption,
        description: editDesc,
        contributorName: editContributor,
        affiliation: editAffiliation,
        uploadDate: editDate,
        categoryIds: editCategories,
        isTopUpload: editTop,
        homepageSlot: editingItem.mediaType === 'photo' ? editHomepageSlot : undefined,
        status: editStatus,
      });
      setEditingItem(null);
      await onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update upload.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReplaceFiles = async (e: FormEvent) => {
    e.preventDefault();
    if (!replacingItem) return;

    const trimmedYt = newYoutubeUrl.trim();
    const trimmedImg = newImageUrl.trim();

    if (replaceMediaMode === 'video' && trimmedYt) {
      const parsed = parseYouTubeUrl(trimmedYt);
      if (!parsed) {
        setReplaceError('Enter a valid YouTube URL (youtube.com or youtu.be).');
        return;
      }
    }

    if (replaceMediaMode === 'embed') {
      try {
        const parsedImg = new URL(trimmedImg);
        if (parsedImg.protocol !== 'https:' && parsedImg.protocol !== 'http:') {
          throw new Error('bad protocol');
        }
      } catch {
        setReplaceError('Enter a valid https:// or http:// image URL.');
        return;
      }
    }

    if (
      (replaceMediaMode === 'photo' && !newMediaFile) ||
      (replaceMediaMode === 'embed' && !trimmedImg) ||
      (replaceMediaMode === 'video' && !trimmedYt)
    ) {
      setReplaceError('Provide a replacement photograph, image URL, or YouTube link.');
      return;
    }

    const fd = new FormData();
    if (replaceMediaMode === 'photo' && newMediaFile) {
      fd.append('media', newMediaFile);
    } else if (replaceMediaMode === 'embed' && trimmedImg) {
      fd.append('imageUrl', trimmedImg);
    } else if (replaceMediaMode === 'video' && trimmedYt) {
      const parsed = parseYouTubeUrl(trimmedYt);
      if (parsed) fd.append('youtubeUrl', parsed.watchUrl);
    }

    setReplacingFile(true);
    setReplaceError('');
    setReplaceProgress(0);
    try {
      await adminApi.replaceUploadFile(token, replacingItem.id, fd, setReplaceProgress);
      setReplacingItem(null);
      setNewMediaFile(null);
      setNewImageUrl('');
      setNewYoutubeUrl('');
      await onRefresh();
    } catch (err) {
      setReplaceError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setReplacingFile(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setBusyId(deletingItem.id);
    try {
      await adminApi.deleteUpload(token, deletingItem.id);
      setDeletingItem(null);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DDD5] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search submissions..."
            className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] py-2 pl-9 pr-3 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
            aria-label="Filter by publication status"
            className="rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-xs font-medium text-[#18181B]"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published Only</option>
            <option value="draft">Drafts Only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(Number(e.target.value))}
            aria-label="Filter by category"
            className="rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-xs font-medium text-[#18181B]"
          >
            <option value={0}>All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setTopOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              topOnly
                ? 'border-[#D97706] bg-amber-50 text-amber-900'
                : 'border-[#D6D0C4] bg-white text-[#44403C]'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${topOnly ? 'fill-[#D97706] text-[#D97706]' : ''}`} />
            <span>Highlights Today</span>
          </button>
        </div>
      </div>

      {/* Table / List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E2DDD5] bg-white p-12 text-center">
          <p className="font-display text-lg font-medium text-[#18181B]">
            No Submissions Match Filters
          </p>
          <p className="mt-1 text-sm text-[#57534E]">
            Upload photos or videos using the New Upload tab, or clear your search filters.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E2DDD5] bg-white">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2DDD5] bg-[#F9F7F3] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                <th className="py-3 px-4">Media &amp; Caption</th>
                <th className="py-3 px-4">Contributor</th>
                <th className="py-3 px-4">Categories</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Highlights Today</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] text-sm">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#F9F7F3]/60">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3 min-w-[240px]">
                      <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md border border-[#E2DDD5] bg-[#18181B]">
                        {item.mediaType === 'video' ? (
                          <>
                            {item.youtubeThumbnailUrl && (
                              <img
                                src={item.youtubeThumbnailUrl}
                                alt={item.caption}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                              <Play className="h-3.5 w-3.5 fill-current" />
                            </span>
                          </>
                        ) : (
                          <img
                            src={item.mediaUrl}
                            alt={item.caption}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[#18181B] line-clamp-1">{item.caption}</p>
                        <p className="text-xs text-[#78716C] font-mono">
                          {item.mediaType === 'video'
                            ? 'YOUTUBE EMBED'
                            : item.mediaKey.startsWith('embed:')
                              ? 'EMBEDDED IMAGE'
                              : `PHOTO · ${formatBytes(item.mediaSize)}`}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4 text-xs">
                    <p className="font-medium text-[#18181B]">{item.contributorName}</p>
                    <p className="text-[#78716C]">{item.affiliation}</p>
                  </td>

                  <td className="py-3 px-4 text-xs text-[#44403C] max-w-[180px]">
                    {item.categories.map((c) => c.name).join(', ')}
                  </td>

                  <td className="py-3 px-4 text-xs font-mono text-[#57534E] whitespace-nowrap">
                    {formatDate(item.uploadDate)}
                  </td>

                  <td className="py-3 px-4">
                    <div className="flex flex-col items-start gap-1">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void toggleTopUpload(item)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          item.isTopUpload
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-[#D6D0C4] bg-white text-[#57534E] hover:border-[#18181B]'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            item.isTopUpload ? 'fill-amber-600 text-amber-600' : ''
                          }`}
                        />
                        <span>{item.isTopUpload ? 'Featured' : 'Standard'}</span>
                      </button>
                      {item.homepageSlot === 'hero' && (
                        <span className="text-[11px] font-semibold text-[#2563EB]">
                          Homepage Banner
                        </span>
                      )}
                      {item.homepageSlot === 'about' && (
                        <span className="text-[11px] font-semibold text-[#16A34A]">
                          About Photo
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void toggleStatus(item)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        item.status === 'published'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-100 text-stone-700 border border-stone-300'
                      }`}
                    >
                      {item.status === 'published' ? 'Published' : 'Draft'}
                    </button>
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="Edit metadata"
                        className="rounded-md border border-[#E2DDD5] p-1.5 text-[#44403C] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingItem(item);
                          setReplaceMediaMode(
                            item.mediaType === 'video'
                              ? 'video'
                              : item.mediaKey.startsWith('embed:')
                                ? 'embed'
                                : 'photo'
                          );
                          setReplaceError('');
                          setNewMediaFile(null);
                          setNewImageUrl(
                            item.mediaKey.startsWith('embed:')
                              ? item.mediaKey.slice('embed:'.length)
                              : ''
                          );
                          setNewYoutubeUrl(item.youtubeWatchUrl || '');
                        }}
                        title="Replace photograph, embedded image, or YouTube link"
                        className="rounded-md border border-[#E2DDD5] p-1.5 text-[#44403C] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingItem(item)}
                        title="Delete submission"
                        className="rounded-md border border-[#E2DDD5] p-1.5 text-red-700 hover:border-red-300 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-4">
              <h3 className="font-display text-xl font-semibold text-[#18181B]">
                Edit Submission Details
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-[#78716C] hover:text-[#18181B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#44403C] mb-1">Caption</label>
                <input
                  type="text"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44403C] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Learner Leader
                  </label>
                  <input
                    type="text"
                    value={editContributor}
                    onChange={(e) => setEditContributor(e.target.value)}
                    className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    School / Division
                  </label>
                  <input
                    type="text"
                    value={editAffiliation}
                    onChange={(e) => setEditAffiliation(e.target.value)}
                    className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#44403C] mb-2">Categories</span>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = editCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setEditCategories((prev) =>
                            prev.includes(cat.id)
                              ? prev.filter((id) => id !== cat.id)
                              : [...prev, cat.id]
                          )
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          active
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                            : 'border-[#D6D0C4] bg-[#F9F7F3] text-[#44403C]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {editingItem.mediaType === 'photo' && (
                <div className="rounded-lg border border-[#E4E0D8] bg-[#F9F8F5] p-3.5">
                  <label
                    htmlFor="edit-homepage-slot"
                    className="block text-xs font-medium text-[#44403C] mb-1.5"
                  >
                    Homepage Featured Photo Placement
                  </label>
                  <select
                    id="edit-homepage-slot"
                    value={editHomepageSlot}
                    onChange={(e) => {
                      const val = e.target.value as 'none' | 'hero' | 'about';
                      setEditHomepageSlot(val);
                      if (val !== 'none') {
                        setEditStatus('published');
                        setEditTop(true);
                      }
                    }}
                    className="w-full rounded-lg border border-[#D6D0C4] bg-white px-3 py-2 text-xs font-medium text-[#18181B]"
                  >
                    <option value="none">Gallery / Auto (No explicit homepage pin)</option>
                    <option value="hero">Homepage Banner (Photo 1)</option>
                    <option value="about">About Section (Photo 2)</option>
                  </select>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EFECE6] pt-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-[#18181B]">
                  <input
                    type="checkbox"
                    checked={editTop}
                    onChange={(e) => setEditTop(e.target.checked)}
                    className="h-4 w-4 accent-[#1D4ED8]"
                  />
                  <span>Feature in Highlights Today</span>
                </label>

                <div className="flex items-center gap-2">
                  <select
                    value={editStatus}
                    onChange={(e) => {
                      const nextStatus = e.target.value as 'published' | 'draft';
                      setEditStatus(nextStatus);
                      if (nextStatus === 'draft') {
                        setEditHomepageSlot('none');
                      }
                    }}
                    className="rounded-lg border border-[#D6D0C4] px-3 py-2 text-xs font-medium"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace Media / File Modal */}
      {replacingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <h3 className="font-display text-lg font-semibold text-[#18181B]">
                Replace Photograph or YouTube Link
              </h3>
              <button
                type="button"
                onClick={() => setReplacingItem(null)}
                className="p-1 text-[#78716C] hover:text-[#18181B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-xs text-[#57534E]">
              Updating media for: <strong className="text-[#18181B]">{replacingItem.caption}</strong>
            </p>

            {replaceError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {replaceError}
              </div>
            )}

            <form onSubmit={handleReplaceFiles} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#EFECE6] p-1">
                <button
                  type="button"
                  onClick={() => setReplaceMediaMode('photo')}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    replaceMediaMode === 'photo'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E]'
                  }`}
                >
                  Upload Photo
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceMediaMode('embed')}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    replaceMediaMode === 'embed'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E]'
                  }`}
                >
                  Embed Image
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceMediaMode('video')}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    replaceMediaMode === 'video'
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#57534E]'
                  }`}
                >
                  YouTube Link
                </button>
              </div>

              {replaceMediaMode === 'photo' ? (
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Replacement Photograph (JPG, PNG, WebP, GIF)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => setNewMediaFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-[#57534E] file:mr-3 file:rounded-md file:border file:border-[#D6D0C4] file:bg-[#F9F7F3] file:px-3 file:py-1.5 file:text-xs file:font-medium"
                  />
                </div>
              ) : replaceMediaMode === 'embed' ? (
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Direct Image Link (URL)
                  </label>
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1">
                    Replacement YouTube Video Link
                  </label>
                  <input
                    type="url"
                    value={newYoutubeUrl}
                    onChange={(e) => setNewYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {replacingFile && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                  <div
                    className="h-full bg-[#1D4ED8]"
                    style={{ width: `${replaceProgress}%` }}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReplacingItem(null)}
                  className="rounded-lg border border-[#D6D0C4] px-4 py-2 text-xs font-medium text-[#44403C]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={replacingFile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{replacingFile ? 'Saving...' : 'Update Media'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#18181B]">
              Delete Submission?
            </h3>
            <p className="mt-2 text-sm text-[#57534E]">
              This will permanently remove <strong>{deletingItem.caption}</strong> and its stored
              files from storage. This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="rounded-lg border border-[#D6D0C4] px-4 py-2 text-xs font-medium text-[#44403C]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingItem.id}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
              >
                {busyId === deletingItem.id ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
