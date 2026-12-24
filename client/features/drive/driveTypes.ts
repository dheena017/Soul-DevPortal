export type DrivePhase =
  | 'needs_key'
  | 'connecting'
  | 'offline'
  | 'signed_out'
  | 'code_sent'
  | 'password_needed'
  | 'qr'
  | 'needs_drive'
  | 'ready';

export type SyncState = 'saved' | 'pending' | 'saving' | 'conflict' | 'error';

export type SyncSchedule = 'off' | '5m' | '15m' | '30m' | '1h' | '6h' | '24h';

export interface PreviewCacheInfo {
  files: number;
  bytes: number;
  limit_mb: number;
  dir: string;
}

export interface DriveStatus {
  phase: DrivePhase;
  message: string | null;
  api_key_saved: boolean;
  api_key_source?: 'saved' | 'env' | null;
  api_id_hint?: string | null;
  account: { name: string; username: string | null; phone_masked: string | null } | null;
  drive: { title: string } | null;
  encryption: { has_vault: boolean; unlocked: boolean; encrypt_new: boolean };
  settings: {
    part_size_mb: number;
    sync_schedule?: SyncSchedule;
    preview_cache_mb?: number;
    cache_dir?: string;
  };
  preview_cache?: PreviewCacheInfo | null;
  stats: { files: number; folders: number; bytes: number };
  sync: { state: SyncState; last_saved_at: string | null; message: string | null };
  import: {
    state: 'idle' | 'running' | 'done' | 'error';
    done: number;
    total: number | null;
    skipped: number;
    /** Files already in the drive, so not added again. */
    duplicates?: number;
    message: string | null;
  };
}

export type PreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'text';

export interface DriveItem {
  id: string;
  parent_id: string | null;
  name: string;
  kind: 'folder' | 'file';
  size: number;
  mime: string | null;
  created_at: string;
  modified_at: string;
  encrypted: boolean;
  part_count: number;
  preview: PreviewKind | null;
  /** Only in search results. */
  path?: string;
}

export interface Crumb {
  id: string;
  name: string;
}

export interface FolderListing {
  folder: DriveItem;
  breadcrumbs: Crumb[];
  items: DriveItem[];
}

export interface DriveChannel {
  id: string;
  title: string;
  is_current: boolean;
}

export interface DriveChat {
  id: string;
  title: string;
  kind: 'saved' | 'user' | 'group' | 'channel';
}

export interface QrLogin {
  status: 'waiting' | 'password_needed' | 'done' | 'error';
  matrix: boolean[][] | null;
  expires_at: string | null;
  message: string | null;
}

export type OnConflict = 'error' | 'rename' | 'replace';

export interface DriveMountStatus {
  mounted: boolean;
  letter: string | null;
  preferred_letter: string;
  mode: 'rclone' | 'netuse' | null;
  port: number | null;
  cache_mode: 'off' | 'full';
  cache_size_gb?: number;
  cache_dir?: string;
  label: string;
  winfsp_installed: boolean;
  rclone_installed: boolean;
  rclone_path: string | null;
  free_letters: string[];
  message: string | null;
}
