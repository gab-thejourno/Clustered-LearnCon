export type PublicPage =
  | 'home'
  | 'featured-uploads'
  | 'highlights'
  | 'adopted-resolutions'
  | 'deliberation-resolutions'
  | 'program-kit'
  | 'submit'
  | 'about';

export interface Category {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
  uploadCount?: number;
  publishedCount?: number;
  createdAt: string;
}

export interface UploadItem {
  id: number;
  caption: string;
  description: string;
  contributorName: string;
  affiliation: string;
  mediaType: 'photo' | 'video';
  mediaKey: string;
  mediaUrl: string;
  mediaMime: string;
  mediaSize: number;
  originalFilename: string;
  youtubeId?: string;
  youtubeWatchUrl?: string;
  youtubeThumbnailUrl?: string;
  supportingDocKey: string;
  supportingDocUrl: string;
  supportingDocName: string;
  supportingDocMime: string;
  isTopUpload: boolean;
  homepageSlot?: 'hero' | 'about' | null;
  status: 'draft' | 'published';
  uploadDate: string;
  categories: Category[];
  createdAt: string;
  updatedAt: string;
}

export interface PendingSubmission {
  id: number;
  caption: string;
  description: string;
  publisherName: string;
  sdoRegion: string;
  mediaKey: string;
  mediaUrl: string;
  mediaMime: string;
  mediaSize: number;
  originalFilename: string;
  categoryIds: number[];
  categories: Category[];
  uploadDate: string;
  createdAt: string;
}

export interface ResolutionItem {
  id: number;
  type: 'adopted' | 'deliberation';
  resolutionNumber: string;
  title: string;
  description: string;
  resolutionDate: string;
  documentKey: string;
  documentUrl: string;
  documentDownloadUrl: string;
  documentName: string;
  documentMime: string;
  documentSize: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStats {
  publishedUploads: number;
  topUploads: number;
  categories: number;
  adoptedResolutions: number;
  deliberationResolutions: number;
}

export interface AdminOverview {
  totalUploads: number;
  publishedUploads: number;
  draftUploads: number;
  pendingSubmissions: number;
  topUploads: number;
  categories: number;
  adoptedResolutions: number;
  deliberationResolutions: number;
  storageMode: 'r2' | 'local';
  r2BucketName: string | null;
  isInitialPassword: boolean;
}
