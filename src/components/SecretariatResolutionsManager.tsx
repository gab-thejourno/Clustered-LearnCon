import { CheckCircle2, Edit3, ExternalLink, Link2, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { adminApi, formatDate } from '../lib/api.ts';
import { parseGoogleDriveUrl } from '../lib/gdrive.ts';
import type { ResolutionItem } from '../types.ts';

interface SecretariatResolutionsManagerProps {
  token: string;
  type: 'adopted' | 'deliberation';
  resolutions: ResolutionItem[];
  onRefresh: () => Promise<void>;
}

export function SecretariatResolutionsManager({
  token,
  type,
  resolutions,
  onRefresh,
}: SecretariatResolutionsManagerProps) {
  const [resolutionNumber, setResolutionNumber] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [resolutionDate, setResolutionDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [gdriveUrl, setGdriveUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Edit / Delete modals
  const [editing, setEditing] = useState<ResolutionItem | null>(null);
  const [editNumber, setEditNumber] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editGdriveUrl, setEditGdriveUrl] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleting, setDeleting] = useState<ResolutionItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const isAdopted = type === 'adopted';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (isAdopted && !resolutionNumber.trim()) {
      setError('Resolution number is required for adopted resolutions.');
      return;
    }
    if (!title.trim() || !description.trim()) {
      setError('Title and brief description are required.');
      return;
    }

    const validDriveUrl = parseGoogleDriveUrl(gdriveUrl);
    if (!validDriveUrl) {
      setError('Enter a valid Google Drive link (drive.google.com or docs.google.com).');
      return;
    }

    setSaving(true);
    try {
      await adminApi.createResolution(token, {
        type,
        resolutionNumber: resolutionNumber.trim(),
        title: title.trim(),
        description: description.trim(),
        resolutionDate,
        gdriveUrl: validDriveUrl,
      });
      setResolutionNumber('');
      setTitle('');
      setDescription('');
      setResolutionDate(new Date().toISOString().slice(0, 10));
      setGdriveUrl('');
      setSuccessMsg(
        isAdopted
          ? 'Adopted resolution published to the official repository.'
          : 'Proposed resolution added to the deliberation docket.'
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish resolution.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');

    if (isAdopted && !editNumber.trim()) {
      setEditError('Resolution number is required for adopted resolutions.');
      return;
    }
    if (!editTitle.trim() || !editDesc.trim()) {
      setEditError('Title and description are required.');
      return;
    }

    const validDriveUrl = parseGoogleDriveUrl(editGdriveUrl);
    if (!validDriveUrl) {
      setEditError('Enter a valid Google Drive link (drive.google.com or docs.google.com).');
      return;
    }

    setSavingEdit(true);
    try {
      await adminApi.updateResolution(token, editing.id, {
        resolutionNumber: editNumber.trim(),
        title: editTitle.trim(),
        description: editDesc.trim(),
        resolutionDate: editDate,
        gdriveUrl: validDriveUrl,
      });
      setEditing(null);
      await onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update resolution.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await adminApi.deleteResolution(token, deleting.id);
      setDeleting(null);
      await onRefresh();
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Add New Resolution */}
      <div className="lg:col-span-5">
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#E2DDD5] bg-white p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-semibold text-[#18181B]">
            {isAdopted ? 'Publish Adopted Resolution' : 'Add Resolution for Deliberation'}
          </h3>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              {isAdopted ? 'Resolution Number *' : 'Reference Number (Optional)'}
            </label>
            <input
              type="text"
              value={resolutionNumber}
              onChange={(e) => setResolutionNumber(e.target.value)}
              placeholder={isAdopted ? 'e.g., RES-2026-C4-001' : 'e.g., PROP-2026-04'}
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm font-mono focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              {isAdopted ? 'Resolution Title *' : 'Proposed Resolution Title *'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter formal resolution title"
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              {isAdopted ? 'Date Adopted *' : 'Date Posted *'}
            </label>
            <input
              type="date"
              value={resolutionDate}
              onChange={(e) => setResolutionDate(e.target.value)}
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm font-mono focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              Brief Description *
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize key provisions and scope..."
              className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              Google Drive Document Link *
            </label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]" />
              <input
                type="url"
                value={gdriveUrl}
                onChange={(e) => setGdriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] py-2 pl-9 pr-3 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#78716C]">
              Resolutions link directly to Google Drive or Google Docs (`drive.google.com` or
              `docs.google.com`).
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? 'Publishing...' : 'Publish Resolution'}</span>
          </button>
        </form>
      </div>

      {/* Right: Existing Resolutions List */}
      <div className="lg:col-span-7 space-y-3">
        {resolutions.length === 0 ? (
          <div className="rounded-xl border border-[#E2DDD5] bg-white p-10 text-center">
            <p className="font-display text-lg font-medium text-[#18181B]">
              No {isAdopted ? 'Adopted Resolutions' : 'Resolutions for Deliberation'} Yet
            </p>
            <p className="mt-1 text-sm text-[#57534E]">
              Use the form on the left to link a Google Drive resolution document.
            </p>
          </div>
        ) : (
          resolutions.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#E2DDD5] bg-white p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                    {item.resolutionNumber && (
                      <span className="font-mono font-medium text-[#1D4ED8]">
                        {item.resolutionNumber}
                      </span>
                    )}
                    <span className="font-mono">
                      {isAdopted ? 'Adopted ' : 'Posted '}
                      {formatDate(item.resolutionDate)}
                    </span>
                  </div>
                  <h4 className="mt-1 font-display text-lg font-semibold text-[#18181B]">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-sm text-[#44403C]">{item.description}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(item);
                      setEditNumber(item.resolutionNumber);
                      setEditTitle(item.title);
                      setEditDesc(item.description);
                      setEditDate(item.resolutionDate);
                      setEditGdriveUrl(item.documentUrl);
                      setEditError('');
                    }}
                    title="Edit resolution"
                    className="rounded-md border border-[#E2DDD5] p-1.5 text-[#44403C] hover:border-[#1D4ED8]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(item)}
                    title="Delete resolution"
                    className="rounded-md border border-[#E2DDD5] p-1.5 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[#EFECE6] pt-3 text-xs">
                <span className="text-[#78716C] truncate">{item.documentUrl}</span>
                <a
                  href={item.documentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline shrink-0"
                >
                  <span>Open Google Drive</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Edit Resolution Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <h3 className="font-display text-lg font-semibold">Edit Resolution Details</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5 text-[#78716C]" />
              </button>
            </div>

            {editError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">
                  {isAdopted ? 'Resolution Number' : 'Reference Number'}
                </label>
                <input
                  type="text"
                  value={editNumber}
                  onChange={(e) => setEditNumber(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Date</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Google Drive Link</label>
                <input
                  type="url"
                  value={editGdriveUrl}
                  onChange={(e) => setEditGdriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-lg border border-[#D6D0C4] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-[#D6D0C4] px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E2DDD5] bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold">Remove Resolution?</h3>
            <p className="mt-2 text-sm text-[#57534E]">
              Permanently remove <strong>{deleting.title}</strong> from the repository?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="rounded-lg border border-[#D6D0C4] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white"
              >
                {deletingBusy ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
