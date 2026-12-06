import {
  CheckCircle2,
  Inbox,
  Maximize2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { adminApi, formatBytes, formatDate } from '../lib/api.ts';
import type { Category, PendingSubmission } from '../types.ts';

interface SecretariatSubmissionsQueueProps {
  token: string;
  submissions: PendingSubmission[];
  categories: Category[];
  onRefresh: () => Promise<void>;
}

interface ReviewDraft {
  caption: string;
  description: string;
  publisherName: string;
  sdoRegion: string;
  uploadDate: string;
  categoryIds: number[];
  isTopUpload: boolean;
  homepageSlot: 'none' | 'hero' | 'about';
}

export function SecretariatSubmissionsQueue({
  token,
  submissions,
  categories,
  onRefresh,
}: SecretariatSubmissionsQueueProps) {
  const [drafts, setDrafts] = useState<Record<number, ReviewDraft>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmRejectId, setConfirmRejectId] = useState<number | null>(null);
  const [previewItem, setPreviewItem] = useState<PendingSubmission | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const getDraft = (item: PendingSubmission): ReviewDraft => {
    return (
      drafts[item.id] || {
        caption: item.caption,
        description: item.description,
        publisherName: item.publisherName,
        sdoRegion: item.sdoRegion,
        uploadDate: item.uploadDate,
        categoryIds: item.categoryIds,
        isTopUpload: false,
        homepageSlot: 'none',
      }
    );
  };

  const updateDraft = (item: PendingSubmission, patch: Partial<ReviewDraft>) => {
    const current = getDraft(item);
    setDrafts((prev) => ({
      ...prev,
      [item.id]: { ...current, ...patch },
    }));
    setError('');
    setFeedback('');
  };

  const handleApprove = async (item: PendingSubmission) => {
    const draft = getDraft(item);
    if (!draft.caption.trim() || !draft.publisherName.trim() || !draft.sdoRegion.trim()) {
      setError('Caption, Name of Publisher, and SDO / Region are required before approving.');
      return;
    }
    if (draft.categoryIds.length === 0) {
      setError('Select at least one category before approving.');
      return;
    }

    setBusyId(item.id);
    setError('');
    setFeedback('');
    try {
      await adminApi.approveSubmission(token, item.id, {
        caption: draft.caption.trim(),
        description: draft.description.trim(),
        publisherName: draft.publisherName.trim(),
        sdoRegion: draft.sdoRegion.trim(),
        uploadDate: draft.uploadDate,
        categoryIds: draft.categoryIds,
        isTopUpload: draft.isTopUpload,
        homepageSlot: draft.homepageSlot,
      });
      setFeedback(
        draft.isTopUpload
          ? `Approved "${draft.caption.trim()}" and featured it in Highlights Today.`
          : `Approved and published "${draft.caption.trim()}" to the public gallery.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve submission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: PendingSubmission) => {
    setBusyId(item.id);
    setError('');
    setFeedback('');
    try {
      await adminApi.rejectSubmission(token, item.id);
      setConfirmRejectId(null);
      setFeedback(`Rejected "${item.caption}" and removed its image from storage.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject submission.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2DDD5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Submitted Photos Pending Secretariat Approval
          </h2>
          <p className="mt-1 text-xs text-[#57534E]">
            Review the publisher name, SDO/Region, and photo quality. Decide whether to feature
            approved items in <strong>Highlights Today</strong>, or reject to delete the file from
            storage permanently.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] shrink-0">
          <Inbox className="h-3.5 w-3.5" />
          <span>{submissions.length} Pending</span>
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{feedback}</span>
        </div>
      )}

      {submissions.length === 0 ? (
        <div className="rounded-xl border border-[#E2DDD5] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#18181B]">
            No Pending Public Submissions
          </p>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Photos submitted by delegates and contributors via the public submission page will appear
            here for your review.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {submissions.map((item) => {
            const draft = getDraft(item);
            const isBusy = busyId === item.id;
            const isConfirmingReject = confirmRejectId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#E2DDD5] border-t-[3px] border-t-[#F59E0B] bg-white p-5 sm:p-6 shadow-xs"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Photo Preview Column */}
                  <div className="lg:col-span-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="group relative block w-full overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#121214] aspect-[4/3]"
                    >
                      <img
                        src={item.mediaUrl}
                        alt={item.caption}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white">
                        <Maximize2 className="h-3 w-3" />
                        <span>Inspect</span>
                      </span>
                    </button>

                    <div className="rounded-xl border border-[#E4E0D8] bg-[#F9F8F5] p-3 text-xs space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="text-[#78716C]">Publisher:</span>
                        <span className="font-semibold text-[#18181B] text-right">
                          {item.publisherName}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#78716C]">SDO / Region:</span>
                        <span className="font-semibold text-[#18181B] text-right">
                          {item.sdoRegion}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#78716C]">Source:</span>
                        <span className="font-mono text-[#57534E]">
                          {item.mediaKey.startsWith('embed:')
                            ? 'Linked Image URL'
                            : `R2 Storage · ${formatBytes(item.mediaSize)}`}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#78716C]">Submitted Date:</span>
                        <span className="font-mono text-[#57534E]">
                          {formatDate(item.uploadDate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Moderation Controls Column */}
                  <div className="lg:col-span-8 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          Caption *
                        </label>
                        <input
                          type="text"
                          value={draft.caption}
                          onChange={(e) => updateDraft(item, { caption: e.target.value })}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          Name of Publisher *
                        </label>
                        <input
                          type="text"
                          value={draft.publisherName}
                          onChange={(e) => updateDraft(item, { publisherName: e.target.value })}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          SDO / Region *
                        </label>
                        <input
                          type="text"
                          value={draft.sdoRegion}
                          onChange={(e) => updateDraft(item, { sdoRegion: e.target.value })}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          Description / Notes
                        </label>
                        <textarea
                          rows={2}
                          value={draft.description}
                          onChange={(e) => updateDraft(item, { description: e.target.value })}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          Activity Date
                        </label>
                        <input
                          type="date"
                          value={draft.uploadDate}
                          onChange={(e) => updateDraft(item, { uploadDate: e.target.value })}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm font-mono text-[#18181B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#44403C] mb-1">
                          Homepage Photo Placement
                        </label>
                        <select
                          value={draft.homepageSlot}
                          onChange={(e) => {
                            const slot = e.target.value as 'none' | 'hero' | 'about';
                            updateDraft(item, {
                              homepageSlot: slot,
                              isTopUpload: slot !== 'none' ? true : draft.isTopUpload,
                            });
                          }}
                          className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-xs font-medium text-[#18181B]"
                        >
                          <option value="none">Standard (No Banner Pin)</option>
                          <option value="hero">Homepage Banner (Photo 1)</option>
                          <option value="about">About Section (Photo 2)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Categories *
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {categories.map((cat) => {
                          const selected = draft.categoryIds.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                const nextIds = selected
                                  ? draft.categoryIds.filter((cid) => cid !== cat.id)
                                  : [...draft.categoryIds, cat.id];
                                updateDraft(item, { categoryIds: nextIds });
                              }}
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                                selected
                                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                  : 'border-[#D6D0C4] bg-[#F9F7F3] text-[#44403C]'
                              }`}
                            >
                              {cat.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Highlights Check & Decision Buttons */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#F0ECE4] pt-4">
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-amber-950">
                        <input
                          type="checkbox"
                          checked={draft.isTopUpload}
                          onChange={(e) =>
                            updateDraft(item, { isTopUpload: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#D97706]"
                        />
                        <Star
                          className={`h-4 w-4 shrink-0 ${
                            draft.isTopUpload
                              ? 'fill-[#D97706] text-[#D97706]'
                              : 'text-amber-700'
                          }`}
                        />
                        <span>Feature in Highlights Today</span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        {isConfirmingReject ? (
                          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                            <span className="text-xs font-medium text-red-900">
                              Delete from storage?
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReject(item)}
                              className="rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                            >
                              {isBusy ? 'Removing...' : 'Confirm Reject'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRejectId(null)}
                              className="rounded-md border border-[#D6D0C4] bg-white px-2.5 py-1 text-xs font-medium text-[#44403C]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRejectId(item.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Reject &amp; Delete</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{isBusy ? 'Processing...' : 'Approve & Publish'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Image Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E4E0D8] px-5 py-3.5">
              <div>
                <p className="font-display text-base font-bold text-[#18181B]">
                  {previewItem.caption}
                </p>
                <p className="text-xs text-[#57534E]">
                  {previewItem.publisherName} · {previewItem.sdoRegion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#F3F0EA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#0F172A] flex items-center justify-center max-h-[75vh]">
              <img
                src={previewItem.mediaUrl}
                alt={previewItem.caption}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
