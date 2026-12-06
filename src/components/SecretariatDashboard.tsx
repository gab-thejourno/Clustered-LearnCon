import {
  Check,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileClock,
  FolderKanban,
  HardDrive,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldAlert,
  Trash2,
  Type,
  UploadCloud,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { adminApi, publicApi } from '../lib/api.ts';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../lib/siteContent.ts';
import type {
  AdminOverview,
  Category,
  PendingSubmission,
  ResolutionItem,
  UploadItem,
} from '../types.ts';
import { SecretariatContentManager } from './SecretariatContentManager.tsx';
import { SecretariatResolutionsManager } from './SecretariatResolutionsManager.tsx';
import { SecretariatSiteContentEditor } from './SecretariatSiteContentEditor.tsx';
import { SecretariatSubmissionsQueue } from './SecretariatSubmissionsQueue.tsx';
import { SecretariatUploadForm } from './SecretariatUploadForm.tsx';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';

type DashboardTab =
  | 'overview'
  | 'submissions'
  | 'upload'
  | 'content'
  | 'adopted'
  | 'deliberation'
  | 'categories'
  | 'site-content'
  | 'security';

interface SecretariatDashboardProps {
  token: string;
  onTokenUpdate: (newToken: string) => void;
  onLogout: () => void;
  onViewPublicSite: () => void;
}

const TAB_LABELS: Record<DashboardTab, string> = {
  overview: 'Overview',
  submissions: 'Pending Approval',
  upload: 'Upload Media',
  content: 'Content Management',
  adopted: 'Adopted Resolutions',
  deliberation: 'Resolutions for Deliberation',
  categories: 'Categories',
  'site-content': 'Main Page & Program Kit',
  security: 'Security & Password',
};

export function SecretariatDashboard({
  token,
  onTokenUpdate,
  onLogout,
  onViewPublicSite,
}: SecretariatDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [pendingSubmissions, setPendingSubmissions] = useState<PendingSubmission[]>([]);
  const [adoptedResolutions, setAdoptedResolutions] = useState<ResolutionItem[]>([]);
  const [deliberationResolutions, setDeliberationResolutions] = useState<ResolutionItem[]>([]);
  const [siteContent, setSiteContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [loading, setLoading] = useState(true);

  // Category Management state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catError, setCatError] = useState('');
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const refreshAll = useCallback(async () => {
    try {
      const [ov, cats, ups, subs, adopted, delib, pageText] = await Promise.all([
        adminApi.getOverview(token),
        publicApi.getCategories(),
        adminApi.getUploads(token),
        adminApi.getPendingSubmissions(token),
        adminApi.getResolutions(token, 'adopted'),
        adminApi.getResolutions(token, 'deliberation'),
        publicApi.getSiteContent(),
      ]);
      setOverview(ov);
      setCategories(cats);
      setUploads(ups);
      setPendingSubmissions(subs);
      setAdoptedResolutions(adopted);
      setDeliberationResolutions(delib);
      setSiteContent(pageText);
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('session')) {
        onLogout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setCatError('');
    if (!newCategoryName.trim()) {
      setCatError('Category name cannot be empty.');
      return;
    }
    try {
      await adminApi.createCategory(token, newCategoryName.trim());
      setNewCategoryName('');
      await refreshAll();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleRenameCategory = async (id: number) => {
    setCatError('');
    if (!renameValue.trim()) {
      setCatError('Category name cannot be empty.');
      return;
    }
    try {
      await adminApi.renameCategory(token, id, renameValue.trim());
      setRenamingId(null);
      await refreshAll();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to rename category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    setCatError('');
    try {
      await adminApi.deleteCategory(token, id);
      await refreshAll();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 10) {
      setPwError('New password must be at least 10 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await adminApi.changePassword(token, currentPassword, newPassword);
      onTokenUpdate(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Administrator password updated. Active sessions have been refreshed.');
      await refreshAll();
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'submissions',
      label: 'Pending Approval',
      icon: Inbox,
      badge: pendingSubmissions.length,
    },
    { id: 'upload', label: 'Upload Media', icon: UploadCloud },
    { id: 'content', label: 'Content Management', icon: FolderKanban },
    { id: 'adopted', label: 'Adopted Resolutions', icon: FileCheck2 },
    { id: 'deliberation', label: 'Deliberation Docket', icon: FileClock },
    { id: 'categories', label: 'Categories', icon: Plus },
    { id: 'site-content', label: 'Main Page & Kit', icon: Type },
    { id: 'security', label: 'Security', icon: KeyRound },
  ];

  const selectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F9F7F3] text-[#18181B]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-[#E4E0D8] bg-white">
        <div>
          <div className="grid grid-cols-4 h-1">
            <div className="bg-[#2563EB]" />
            <div className="bg-[#E11D48]" />
            <div className="bg-[#F59E0B]" />
            <div className="bg-[#16A34A]" />
          </div>
          <div className="border-b border-[#E4E0D8] px-5 py-4 flex items-center gap-3">
            <ConvergenceLogo size="sm" variant="core" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                Cluster 4 Mindanao
              </p>
              <h1 className="font-display text-base font-bold text-[#18181B]">
                Secretariat Console
              </h1>
            </div>
          </div>

          <nav aria-label="Dashboard sections" className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#44403C] hover:bg-[#F3F0EA] hover:text-[#18181B]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold ${
                        active
                          ? 'bg-white text-[#1D4ED8]'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[#E2DDD5] p-4 space-y-2">
          <button
            type="button"
            onClick={onViewPublicSite}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-xs font-medium text-[#18181B] hover:border-[#1D4ED8]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>View Public Site</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E2DDD5] bg-white px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle dashboard menu"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2DDD5] lg:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-[#78716C]">Secretariat</span>
              <span className="text-[#D6D0C4]">/</span>
              <span className="font-semibold text-[#18181B]">{TAB_LABELS[activeTab]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => selectTab('upload')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>New Upload</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden rounded-lg border border-[#D6D0C4] px-3 py-2 text-xs font-medium text-red-700"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="border-b border-[#E2DDD5] bg-white p-3 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                      active ? 'bg-[#1D4ED8] text-white' : 'bg-[#F9F7F3] text-[#44403C]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold ${
                          active ? 'bg-white text-[#1D4ED8]' : 'bg-amber-200 text-amber-950'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onViewPublicSite}
                className="flex items-center gap-2 rounded-lg bg-[#F9F7F3] px-3 py-2 text-xs font-medium text-[#1D4ED8]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Public Site</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab Viewports */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-28 animate-pulse rounded-xl border border-[#E2DDD5] bg-[#EFECE6]"
                />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'overview' && overview && (
                <div className="space-y-6">
                  {overview.isInitialPassword && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Initial Secretariat Password Active</p>
                          <p className="text-xs text-amber-900 mt-0.5">
                            For stronger security, replace the initial administrator credential in
                            Security settings.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('security')}
                        className="rounded-lg bg-amber-900 px-4 py-2 text-xs font-medium text-white hover:bg-amber-950 whitespace-nowrap shrink-0"
                      >
                        Change Password
                      </button>
                    </div>
                  )}

                  {overview.pendingSubmissions > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] p-4 text-sm text-[#1E3A8A]">
                      <div className="flex items-start gap-3">
                        <Inbox className="h-5 w-5 text-[#2563EB] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">
                            {overview.pendingSubmissions} Public Photo Submission
                            {overview.pendingSubmissions === 1 ? '' : 's'} Awaiting Review
                          </p>
                          <p className="text-xs text-[#1E40AF] mt-0.5">
                            Approve entries to publish (and optionally feature in Highlights Today),
                            or reject to remove unapproved files from storage.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('submissions')}
                        className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                      >
                        Review Queue ({overview.pendingSubmissions})
                      </button>
                    </div>
                  )}

                  {/* Key Overview Metrics */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#2563EB] bg-white p-5">
                      <p className="text-xs font-medium text-[#2563EB]">Total Uploads</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.totalUploads}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">
                        <span className="font-mono tabular-nums">{overview.draftUploads}</span>{' '}
                        drafts ·{' '}
                        <span className="font-mono tabular-nums">{overview.pendingSubmissions}</span>{' '}
                        pending approval
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#16A34A] bg-white p-5">
                      <p className="text-xs font-medium text-[#15803D]">Published Submissions</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.publishedUploads}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">Visible in public gallery</p>
                    </div>

                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#F59E0B] bg-white p-5">
                      <p className="text-xs font-medium text-[#D97706]">Highlights Today</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.topUploads}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">
                        Featured on homepage &amp; Dec 5–8
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#E11D48] bg-white p-5">
                      <p className="text-xs font-medium text-[#BE123C]">Total Categories</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.categories}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">Synced with navigation header</p>
                    </div>

                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#16A34A] bg-white p-5">
                      <p className="text-xs font-medium text-[#15803D]">Adopted Resolutions</p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.adoptedResolutions}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">Officially ratified archive</p>
                    </div>

                    <div className="rounded-xl border border-[#E2DDD5] border-t-2 border-t-[#E11D48] bg-white p-5">
                      <p className="text-xs font-medium text-[#BE123C]">
                        Resolutions for Deliberation
                      </p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#18181B]">
                        {overview.deliberationResolutions}
                      </p>
                      <p className="mt-1 text-xs text-[#57534E]">Active docket proposals</p>
                    </div>
                  </div>

                  {/* Storage Configuration Card */}
                  <div className="rounded-xl border border-[#E2DDD5] bg-white p-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] shrink-0">
                        <HardDrive className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-display text-lg font-semibold text-[#18181B]">
                          Object Storage Integration
                        </h2>
                        {overview.storageMode === 'r2' ? (
                          <p className="mt-1 text-sm text-[#44403C]">
                            Connected to Cloudflare R2 bucket{' '}
                            <span className="font-mono font-medium text-[#1D4ED8]">
                              {overview.r2BucketName}
                            </span>
                            . Uploaded photographs are stored under{' '}
                            <span className="font-mono text-xs">photos/</span>, videos are
                            embedded via YouTube links, and resolutions link directly to Google
                            Drive.
                          </p>
                        ) : (
                          <p className="mt-1 text-sm text-[#44403C]">
                            Running with local persistent disk storage for photographs under{' '}
                            <span className="font-mono text-xs">/data/uploads/photos/</span>. Set{' '}
                            <span className="font-mono text-xs">
                              R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME
                            </span>{' '}
                            in your deployment environment to store photographs in Cloudflare R2.
                            Videos use YouTube embeds and resolutions link to Google Drive.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'submissions' && (
                <SecretariatSubmissionsQueue
                  token={token}
                  submissions={pendingSubmissions}
                  categories={categories}
                  onRefresh={refreshAll}
                />
              )}

              {activeTab === 'upload' && (
                <SecretariatUploadForm
                  token={token}
                  categories={categories}
                  onUploaded={async () => {
                    await refreshAll();
                  }}
                />
              )}

              {activeTab === 'content' && (
                <SecretariatContentManager
                  token={token}
                  uploads={uploads}
                  categories={categories}
                  onRefresh={refreshAll}
                />
              )}

              {activeTab === 'adopted' && (
                <SecretariatResolutionsManager
                  token={token}
                  type="adopted"
                  resolutions={adoptedResolutions}
                  onRefresh={refreshAll}
                />
              )}

              {activeTab === 'deliberation' && (
                <SecretariatResolutionsManager
                  token={token}
                  type="deliberation"
                  resolutions={deliberationResolutions}
                  onRefresh={refreshAll}
                />
              )}

              {activeTab === 'categories' && (
                <div className="max-w-3xl space-y-6">
                  <form
                    onSubmit={handleCreateCategory}
                    className="rounded-xl border border-[#E2DDD5] bg-white p-6"
                  >
                    <h2 className="font-display text-lg font-semibold text-[#18181B]">
                      Create Category
                    </h2>
                    <p className="mt-1 text-xs text-[#57534E]">
                      New categories appear immediately in the public navigation dropdown and
                      gallery filter bar.
                    </p>

                    {catError && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        {catError}
                      </div>
                    )}

                    <div className="mt-4 flex gap-3">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Enter new category name"
                        className="flex-1 rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3.5 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#1D4ED8] px-5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap"
                      >
                        Add Category
                      </button>
                    </div>
                  </form>

                  <div className="rounded-xl border border-[#E2DDD5] bg-white divide-y divide-[#EFECE6]">
                    {categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between gap-4 px-5 py-3.5"
                      >
                        {renamingId === cat.id ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className="flex-1 rounded-md border border-[#1D4ED8] px-3 py-1.5 text-sm"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void handleRenameCategory(cat.id)}
                              className="rounded-md bg-[#1D4ED8] p-1.5 text-white"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="rounded-md border border-[#D6D0C4] p-1.5 text-[#57534E]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div>
                              <p className="text-sm font-medium text-[#18181B]">{cat.name}</p>
                              <p className="text-xs text-[#78716C] font-mono">
                                /{cat.slug} · {cat.uploadCount ?? 0} total uploads
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingId(cat.id);
                                  setRenameValue(cat.name);
                                }}
                                title="Rename category"
                                className="rounded-md border border-[#E2DDD5] p-1.5 text-[#44403C] hover:border-[#1D4ED8]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCategory(cat.id)}
                                title="Delete category"
                                className="rounded-md border border-[#E2DDD5] p-1.5 text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'site-content' && (
                <SecretariatSiteContentEditor
                  token={token}
                  initialContent={siteContent}
                  onSaved={(updated) => setSiteContent(updated)}
                  onSessionExpired={onLogout}
                />
              )}

              {activeTab === 'security' && (
                <div className="max-w-lg rounded-xl border border-[#E2DDD5] bg-white p-6">
                  <h2 className="font-display text-lg font-semibold text-[#18181B]">
                    Change Secretariat Password
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Passwords are stored using salted PBKDF2-SHA256 hashing. Updating your
                    password revokes all prior active sessions.
                  </p>

                  {pwError && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                      {pwError}
                    </div>
                  )}
                  {pwSuccess && (
                    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                      {pwSuccess}
                    </div>
                  )}

                  <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1">
                        New Password (min. 10 characters)
                      </label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3 py-2 text-sm focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {pwSaving ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
