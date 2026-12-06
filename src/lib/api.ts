import type {
  AdminOverview,
  Category,
  PendingSubmission,
  PublicStats,
  ResolutionItem,
  UploadItem,
} from '../types.ts';
import type { SiteContent } from './siteContent.ts';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function normalizeMediaUrl(url: string, mediaKey = ''): string {
  if (!url && !mediaKey) return '';
  if (mediaKey.startsWith('embed:')) {
    return mediaKey.slice('embed:'.length);
  }
  if (mediaKey.startsWith('photos/')) {
    const encoded = mediaKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `/api/media/${encoded}`;
  }
  if (url.startsWith('/api/storage/file?')) {
    try {
      const parsed = new URL(url, 'https://placeholder.local');
      const key = parsed.searchParams.get('key');
      if (key && key.startsWith('photos/')) {
        return `/api/media/${key.split('/').map(encodeURIComponent).join('/')}`;
      }
    } catch {
      return url;
    }
  }
  if (url.startsWith('https://') || url.startsWith('http://')) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.replace(/^\/+/, '');
      if (
        host.endsWith('.r2.dev') ||
        host.endsWith('.r2.cloudflarestorage.com') ||
        pathname.startsWith('photos/')
      ) {
        const photosIdx = pathname.indexOf('photos/');
        const key = photosIdx >= 0 ? pathname.slice(photosIdx) : pathname;
        if (key) {
          return `/api/media/${key.split('/').map(encodeURIComponent).join('/')}`;
        }
      }
    } catch {
      return url;
    }
  }
  return url;
}

function normalizeUploadItem(item: UploadItem): UploadItem {
  if (item.mediaType !== 'photo') return item;
  return {
    ...item,
    mediaUrl: normalizeMediaUrl(item.mediaUrl, item.mediaKey),
  };
}

function normalizePendingSubmission(item: PendingSubmission): PendingSubmission {
  return {
    ...item,
    mediaUrl: normalizeMediaUrl(item.mediaUrl, item.mediaKey),
  };
}

export const publicApi = {
  async getCategories(): Promise<Category[]> {
    const res = await fetch('/api/categories');
    const data = await parseJsonResponse<{ categories: Category[] }>(res);
    return data.categories;
  },

  async getStats(): Promise<PublicStats> {
    const res = await fetch('/api/stats/public');
    return parseJsonResponse<PublicStats>(res);
  },

  async getTopUploads(): Promise<UploadItem[]> {
    const res = await fetch('/api/uploads/top');
    const data = await parseJsonResponse<{ uploads: UploadItem[] }>(res);
    return data.uploads.map(normalizeUploadItem);
  },

  async getHomepageFeatured(): Promise<{ hero: UploadItem | null; about: UploadItem | null }> {
    const res = await fetch('/api/uploads/homepage');
    const data = await parseJsonResponse<{ hero: UploadItem | null; about: UploadItem | null }>(res);
    return {
      hero: data.hero ? normalizeUploadItem(data.hero) : null,
      about: data.about ? normalizeUploadItem(data.about) : null,
    };
  },

  async getUploads(params: {
    q?: string;
    category?: string;
    mediaType?: string;
    sort?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }): Promise<{ uploads: UploadItem[]; total: number; hasMore: boolean }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.mediaType && params.mediaType !== 'all') qs.set('mediaType', params.mediaType);
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    const res = await fetch(`/api/uploads?${qs.toString()}`);
    const data = await parseJsonResponse<{ uploads: UploadItem[]; total: number; hasMore: boolean }>(
      res
    );
    return {
      ...data,
      uploads: data.uploads.map(normalizeUploadItem),
    };
  },

  async getResolutions(params?: {
    type?: 'adopted' | 'deliberation';
    q?: string;
  }): Promise<ResolutionItem[]> {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.q) qs.set('q', params.q);
    const res = await fetch(`/api/resolutions?${qs.toString()}`);
    const data = await parseJsonResponse<{ resolutions: ResolutionItem[] }>(res);
    return data.resolutions;
  },

  async getSiteContent(): Promise<SiteContent> {
    const res = await fetch('/api/site-content');
    const data = await parseJsonResponse<{ content: SiteContent }>(res);
    return data.content;
  },

  async submitPhoto(
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<PendingSubmission> {
    const data = await uploadWithProgress<{ submission: PendingSubmission }>(
      'POST',
      '/api/submissions',
      null,
      formData,
      onProgress
    );
    return normalizePendingSubmission(data.submission);
  },
};

function authHeaders(token: string, extra?: Record<string, string>): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

function uploadWithProgress<T>(
  method: 'POST' | 'PUT',
  url: string,
  token: string | null,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as T);
        } else {
          reject(new Error((parsed as { error?: string }).error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during file upload.'));
    xhr.send(formData);
  });
}

export const adminApi = {
  async login(password: string): Promise<{ token: string; isInitialPassword: boolean }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    return parseJsonResponse<{ token: string; isInitialPassword: boolean }>(res);
  },

  async verifySession(token: string): Promise<{ authenticated: boolean; isInitialPassword: boolean }> {
    const res = await fetch('/api/auth/session', {
      headers: authHeaders(token),
    });
    return parseJsonResponse<{ authenticated: boolean; isInitialPassword: boolean }>(res);
  },

  async logout(token: string): Promise<void> {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: authHeaders(token),
    });
  },

  async changePassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ token: string; isInitialPassword: boolean }> {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return parseJsonResponse<{ token: string; isInitialPassword: boolean }>(res);
  },

  async getOverview(token: string): Promise<AdminOverview> {
    const res = await fetch('/api/admin/overview', {
      headers: authHeaders(token),
    });
    return parseJsonResponse<AdminOverview>(res);
  },

  async getPendingSubmissions(token: string): Promise<PendingSubmission[]> {
    const res = await fetch('/api/admin/submissions', {
      headers: authHeaders(token),
    });
    const data = await parseJsonResponse<{ submissions: PendingSubmission[] }>(res);
    return data.submissions.map(normalizePendingSubmission);
  },

  async approveSubmission(
    token: string,
    id: number,
    payload: {
      caption?: string;
      description?: string;
      publisherName?: string;
      sdoRegion?: string;
      uploadDate?: string;
      categoryIds?: number[];
      isTopUpload?: boolean;
      homepageSlot?: 'hero' | 'about' | 'none' | null;
    }
  ): Promise<UploadItem> {
    const res = await fetch(`/api/admin/submissions/${id}/approve`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ upload: UploadItem }>(res);
    return normalizeUploadItem(data.upload);
  },

  async rejectSubmission(token: string, id: number): Promise<void> {
    const res = await fetch(`/api/admin/submissions/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async getUploads(
    token: string,
    params?: { q?: string; status?: string; categoryId?: number; topOnly?: boolean }
  ): Promise<UploadItem[]> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.categoryId) qs.set('categoryId', String(params.categoryId));
    if (params?.topOnly) qs.set('topOnly', 'true');
    const res = await fetch(`/api/admin/uploads?${qs.toString()}`, {
      headers: authHeaders(token),
    });
    const data = await parseJsonResponse<{ uploads: UploadItem[] }>(res);
    return data.uploads.map(normalizeUploadItem);
  },

  async createUpload(
    token: string,
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<UploadItem> {
    const data = await uploadWithProgress<{ upload: UploadItem }>(
      'POST',
      '/api/admin/uploads',
      token,
      formData,
      onProgress
    );
    return normalizeUploadItem(data.upload);
  },

  async updateUpload(
    token: string,
    id: number,
    payload: {
      caption?: string;
      description?: string;
      contributorName?: string;
      affiliation?: string;
      categoryIds?: number[];
      isTopUpload?: boolean;
      homepageSlot?: 'hero' | 'about' | 'none' | null;
      status?: 'draft' | 'published';
      uploadDate?: string;
    }
  ): Promise<UploadItem> {
    const res = await fetch(`/api/admin/uploads/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ upload: UploadItem }>(res);
    return normalizeUploadItem(data.upload);
  },

  async replaceUploadFile(
    token: string,
    id: number,
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<UploadItem> {
    const data = await uploadWithProgress<{ upload: UploadItem }>(
      'PUT',
      `/api/admin/uploads/${id}/file`,
      token,
      formData,
      onProgress
    );
    return normalizeUploadItem(data.upload);
  },

  async deleteUpload(token: string, id: number): Promise<void> {
    const res = await fetch(`/api/admin/uploads/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async createCategory(token: string, name: string): Promise<Category> {
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name }),
    });
    const data = await parseJsonResponse<{ category: Category }>(res);
    return data.category;
  },

  async renameCategory(token: string, id: number, name: string): Promise<Category> {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name }),
    });
    const data = await parseJsonResponse<{ category: Category }>(res);
    return data.category;
  },

  async deleteCategory(token: string, id: number): Promise<void> {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async getResolutions(
    token: string,
    type?: 'adopted' | 'deliberation'
  ): Promise<ResolutionItem[]> {
    const qs = type ? `?type=${type}` : '';
    const res = await fetch(`/api/admin/resolutions${qs}`, {
      headers: authHeaders(token),
    });
    const data = await parseJsonResponse<{ resolutions: ResolutionItem[] }>(res);
    return data.resolutions;
  },

  async createResolution(
    token: string,
    payload: {
      type: 'adopted' | 'deliberation';
      resolutionNumber: string;
      title: string;
      description: string;
      resolutionDate: string;
      gdriveUrl: string;
    }
  ): Promise<ResolutionItem> {
    const res = await fetch('/api/admin/resolutions', {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ resolution: ResolutionItem }>(res);
    return data.resolution;
  },

  async updateResolution(
    token: string,
    id: number,
    payload: {
      resolutionNumber?: string;
      title?: string;
      description?: string;
      resolutionDate?: string;
      gdriveUrl?: string;
    }
  ): Promise<ResolutionItem> {
    const res = await fetch(`/api/admin/resolutions/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ resolution: ResolutionItem }>(res);
    return data.resolution;
  },

  async deleteResolution(token: string, id: number): Promise<void> {
    const res = await fetch(`/api/admin/resolutions/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonResponse<{ ok: boolean }>(res);
  },

  async updateSiteContent(
    token: string,
    payload: { content?: Partial<SiteContent>; reset?: boolean }
  ): Promise<SiteContent> {
    const res = await fetch('/api/admin/site-content', {
      method: 'PUT',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ content: SiteContent }>(res);
    return data.content;
  },
};
