export type BlockType = "image" | "grid" | "video" | "text";

export interface MediaAsset {
  id: string;
  originalName: string;
  storedFile: string; // e.g. "<id>.jpg"
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  kind: "image" | "video";
  uploadedAt: string;
  /** Studio-internal only. Never exposed to clients. */
  caption?: string;
}

export type VideoMode = "muted-loop" | "controls";

export type ContentBlock =
  | { id: string; type: "image"; asset: MediaAsset | null }
  | { id: string; type: "grid"; assets: MediaAsset[] }
  | { id: string; type: "video"; asset: MediaAsset | null; mode: VideoMode }
  | { id: string; type: "text"; html: string; align?: "left" | "center" | "right" };

export type TitleSize = "sm" | "md" | "lg";

export interface GalleryMeta {
  slug: string;
  title: string;
  titleSize?: TitleSize;
  shootDate: string; // YYYY-MM-DD
  passwordHash: string | null;
  heroAssetId: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
  /** Manual link switch. Disabled galleries are hidden from clients. */
  disabled: boolean;
}

export interface ClientComment {
  id: string;
  author?: string;
  text: string;
  createdAt: string;
}

export interface GalleryInteractions {
  likes: Record<string, boolean>;
  photoComments: Record<string, ClientComment[]>;
  galleryComments: ClientComment[];
}

export type GalleryStatus = "published" | "unpublished-changes" | "draft";

export interface GallerySummary {
  slug: string;
  title: string;
  shootDate: string;
  status: GalleryStatus;
  hasPassword: boolean;
  disabled: boolean;
  photoCount: number;
  videoCount: number;
  storageBytes: number;
  heroUrl: string | null;
  likeCount: number;
  commentCount: number;
  updatedAt: string;
}

export interface StudioStats {
  disk: { usedBytes: number; freeBytes: number; totalBytes: number; dataBytes: number };
  totalGalleries: number;
  totalPhotos: number;
  totalVideos: number;
  activeLinks: number;
  passwordProtectedLinks: number;
  totalLikes: number;
  totalComments: number;
}
