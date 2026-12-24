import type { DriveItem, DriveStatus, OnConflict, SyncState } from './driveTypes';

export const ROOT_ID = 'root';
export const MAX_UPLOADS = 2;

export const SYNC_LABEL: Record<SyncState, string> = {
  saved: 'Backed up',
  pending: 'Backup waiting',
  saving: 'Backing up…',
  conflict: 'Needs your choice',
  error: 'Backup failed',
};

export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let unit = 0;
  while (unit < units.length - 1 && Math.round(value * 10) / 10 >= 1024) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 || value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
  return `${text} ${units[unit]}`;
}

export function formatDate(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** "45 s", "3 min", "1 h 20 min" */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))} s`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/* ---- Errors ---- */

export interface ReadableError {
  message: string;
  code: string;
}

export const UNREACHABLE: ReadableError = {
  message: 'Cannot reach the portal server. Check that it is running, then try again.',
  code: 'unreachable',
};

/** Turns any failed answer into one message and code. `body` is the parsed JSON, or null. */
export function readError(status: number, body: any): ReadableError {
  if (status === 0) return UNREACHABLE;
  const detail = body?.detail;
  if (typeof detail === 'string' && body.code) return { message: detail, code: String(body.code) };
  if (Array.isArray(detail) && detail.length) {
    const field = Array.isArray(detail[0]?.loc) ? detail[0].loc[detail[0].loc.length - 1] : null;
    const text = detail[0]?.msg || 'This value is not valid.';
    return { message: field ? `${field}: ${text}` : text, code: 'invalid' };
  }
  if (status === 404 || status === 405) {
    return { message: 'The portal server does not have the Drive feature yet. Restart the portal.', code: 'missing' };
  }
  if (typeof detail === 'string' && detail) return { message: detail, code: 'error' };
  if (status >= 500) {
    return body ? { message: 'The portal server had a problem. Try again.', code: 'error' } : UNREACHABLE;
  }
  return { message: `The request failed (${status}).`, code: 'error' };
}

/* ---- Status polling ---- */

/** How long to wait before asking for the status again. */
export function pollDelay(status: DriveStatus | null, failed: boolean): number {
  if (failed || !status) return 5000;
  if (status.phase === 'connecting') return 1500;
  if (status.phase !== 'ready') return 5000;
  const busy = status.import.state === 'running' || status.sync.state === 'pending' || status.sync.state === 'saving';
  return busy ? 2000 : 20000;
}

/* ---- File list ---- */

export type SortKey = 'name' | 'size' | 'modified';
export interface SortChoice {
  key: SortKey;
  desc: boolean;
}

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Folders always come first. */
export function sortItems(items: DriveItem[], { key, desc }: SortChoice): DriveItem[] {
  const direction = desc ? -1 : 1;
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    let order = 0;
    if (key === 'size') order = a.size - b.size;
    else if (key === 'modified') order = Date.parse(a.modified_at) - Date.parse(b.modified_at);
    if (order) return order * direction;
    // Equal sizes or dates stay A to Z in both directions.
    return names.compare(a.name, b.name) * (key === 'name' ? direction : 1);
  });
}

export type ItemFilter = 'all' | 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'encrypted' | 'other';

export interface ItemSummary {
  folders: number;
  files: number;
  bytes: number;
  encrypted: number;
  counts: Record<ItemFilter, number>;
}

/** Filters items by folder, preview kind, encryption, or other file types. */
export function filterItems(items: DriveItem[], filter: ItemFilter): DriveItem[] {
  if (filter === 'all') return items;
  if (filter === 'folder') return items.filter((item) => item.kind === 'folder');
  if (filter === 'encrypted') return items.filter((item) => item.encrypted);
  if (filter === 'other') return items.filter((item) => item.kind === 'file' && !item.preview);
  return items.filter((item) => item.kind === 'file' && item.preview === filter);
}

/** Counts folders, files, bytes, encrypted items, and filter buckets. */
export function summarizeItems(items: DriveItem[]): ItemSummary {
  const counts: Record<ItemFilter, number> = {
    all: items.length,
    folder: 0,
    image: 0,
    video: 0,
    audio: 0,
    pdf: 0,
    text: 0,
    encrypted: 0,
    other: 0,
  };
  let bytes = 0;
  for (const item of items) {
    if (item.encrypted) counts.encrypted += 1;
    if (item.kind === 'folder') {
      counts.folder += 1;
    } else {
      bytes += Number.isFinite(item.size) && item.size > 0 ? item.size : 0;
      if (item.preview) counts[item.preview] += 1;
      else counts.other += 1;
    }
  }
  return { folders: counts.folder, files: items.length - counts.folder, bytes, encrypted: counts.encrypted, counts };
}

/** How much of a name to select for a rename: a file keeps its extension. */
export function baseNameLength(name: string, isFile: boolean): number {
  const dot = isFile ? name.lastIndexOf('.') : -1;
  return dot > 0 ? dot : name.length;
}

/** Uppercase extension badge for a file name, or null when absent. */
export function fileExtension(name: string): string | null {
  const base = name.split('/').pop() || name;
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return null;
  const ext = base.slice(dot + 1).trim();
  return ext && ext.length <= 6 && /^[a-zA-Z0-9]+$/.test(ext) ? ext.toUpperCase() : null;
}

/** Number of Telegram message parts needed for a file of `fileMb` using `partMb` chunks. */
export function estimateParts(fileMb: number, partMb: number): number {
  if (!Number.isFinite(fileMb) || fileMb <= 0) return 0;
  if (!Number.isFinite(partMb) || partMb <= 0) return 0;
  return Math.max(1, Math.ceil(fileMb / partMb));
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  tone: string;
}

/** Simple client-side password strength estimate for vault setup. */
export function passwordStrength(password: string): PasswordStrength {
  const len = [...password].length;
  if (!len) return { score: 0, label: 'Enter a password', tone: 'text-zinc-500' };
  let points = 0;
  if (len >= 8) points += 1;
  if (len >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points += 1;
  if (len < 8) points = 1;
  else if (points === 0) points = 1;
  const table: Record<0 | 1 | 2 | 3 | 4, PasswordStrength> = {
    0: { score: 0, label: 'Enter a password', tone: 'text-zinc-500' },
    1: { score: 1, label: 'Weak', tone: 'text-rose-300' },
    2: { score: 2, label: 'Fair', tone: 'text-amber-300' },
    3: { score: 3, label: 'Good', tone: 'text-zinc-200' },
    4: { score: 4, label: 'Strong', tone: 'text-emerald-300' },
  };
  return table[points as 0 | 1 | 2 | 3 | 4];
}

/** Adds every id between two rows (shift + click) to the selection. */
export function selectRange(ids: string[], from: string | null, to: string, selected: Set<string>): Set<string> {
  const start = from === null ? -1 : ids.indexOf(from);
  const end = ids.indexOf(to);
  const next = new Set(selected);
  if (start < 0 || end < 0) return next.add(to);
  ids.slice(Math.min(start, end), Math.max(start, end) + 1).forEach((id) => next.add(id));
  return next;
}

/* ---- Folder upload ---- */

/** "a/b/c.txt" -> { folder: "a/b", name: "c.txt" } */
export function splitPath(path: string): { folder: string; name: string } {
  const parts = path.split('/').filter((part) => part && part !== '.');
  return { name: parts.pop() || '', folder: parts.join('/') };
}

/** Every folder these folder paths need, parents before children. */
export function foldersToCreate(folderPaths: string[]): string[] {
  const all = new Set<string>();
  for (const path of folderPaths) {
    const parts = path.split('/').filter(Boolean);
    parts.forEach((_, i) => all.add(parts.slice(0, i + 1).join('/')));
  }
  return [...all].sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
}

/* ---- Upload queue ---- */

export type UploadStatus = 'queued' | 'uploading' | 'conflict' | 'done' | 'skipped' | 'cancelled' | 'error';
export type ConflictPolicy = 'ask' | 'rename' | 'replace' | 'skip';

export interface UploadItem<F = unknown> {
  id: string;
  batch: string;
  file: F;
  name: string;
  size: number;
  parentId: string;
  status: UploadStatus;
  policy: ConflictPolicy;
  loaded: number;
  /** Goes up at each start, so a late answer from an older try is ignored. */
  attempt: number;
  error: string | null;
}

export type NewUpload<F = unknown> = Pick<UploadItem<F>, 'id' | 'batch' | 'file' | 'name' | 'size' | 'parentId'>;

export type UploadAction<F = unknown> =
  | { type: 'add'; uploads: NewUpload<F>[] }
  | { type: 'start'; id: string }
  | { type: 'progress'; id: string; attempt: number; loaded: number }
  | { type: 'done'; id: string; attempt: number }
  | { type: 'fail'; id: string; attempt: number; error: string }
  | { type: 'clash'; id: string; attempt: number }
  | { type: 'resolve'; id: string; policy: 'rename' | 'replace' | 'skip'; all: boolean }
  | { type: 'cancel'; id: string }
  | { type: 'cancel_all' }
  | { type: 'retry'; id: string }
  | { type: 'retry_failed' }
  | { type: 'dismiss'; id: string }
  | { type: 'clear_finished' }
  | { type: 'clear_failed' };

export const isActive = (status: UploadStatus) =>
  status === 'queued' || status === 'uploading' || status === 'conflict';

function applyPolicy<F>(item: UploadItem<F>, policy: ConflictPolicy): UploadItem<F> {
  if (item.status !== 'conflict') return { ...item, policy };
  return { ...item, policy, loaded: 0, status: policy === 'skip' ? 'skipped' : 'queued' };
}

const requeue = <F>(item: UploadItem<F>): UploadItem<F> => ({
  ...item,
  status: 'queued',
  policy: item.policy === 'skip' ? 'ask' : item.policy,
  loaded: 0,
  error: null,
});

/** The same file picked again while it still waits or uploads is not added twice. */
export function withoutDuplicates<F>(items: UploadItem<F>[], added: NewUpload<F>[]): NewUpload<F>[] {
  const key = (item: NewUpload<F>) =>
    JSON.stringify([item.parentId, item.name, item.size, (item.file as { lastModified?: number } | null)?.lastModified]);
  const known = new Set(items.filter((item) => isActive(item.status)).map(key));
  return added.filter((item) => !known.has(key(item)) && known.add(key(item)));
}

export function uploadReducer<F>(items: UploadItem<F>[], action: UploadAction<F>): UploadItem<F>[] {
  const change = (id: string, edit: (item: UploadItem<F>) => UploadItem<F>) =>
    items.map((item) => (item.id === id ? edit(item) : item));
  const running = (id: string, attempt: number, edit: (item: UploadItem<F>) => Partial<UploadItem<F>>) =>
    change(id, (item) =>
      item.status === 'uploading' && item.attempt === attempt ? { ...item, ...edit(item) } : item
    );

  switch (action.type) {
    case 'add':
      return [
        // A new round starts with a clean list, so its percentage starts at 0.
        ...(items.some((item) => isActive(item.status))
          ? items
          : items.filter((item) => item.status !== 'done' && item.status !== 'skipped')),
        ...action.uploads.map(
          (upload): UploadItem<F> => ({ ...upload, status: 'queued', policy: 'ask', loaded: 0, attempt: 0, error: null })
        ),
      ];
    case 'start':
      return change(action.id, (item) =>
        item.status === 'queued'
          ? { ...item, status: 'uploading', loaded: 0, error: null, attempt: item.attempt + 1 }
          : item
      );
    case 'progress':
      return running(action.id, action.attempt, (item) => ({ loaded: Math.min(action.loaded, item.size) }));
    case 'done':
      return running(action.id, action.attempt, (item) => ({ status: 'done', loaded: item.size }));
    case 'fail':
      return running(action.id, action.attempt, () => ({ status: 'error', error: action.error }));
    case 'clash':
      return running(action.id, action.attempt, (item) => ({
        loaded: 0,
        // The answer for the whole batch may have come while this file was on its way.
        status: item.policy === 'skip' ? 'skipped' : item.policy === 'ask' ? 'conflict' : 'queued',
      }));
    case 'resolve': {
      const target = items.find((item) => item.id === action.id);
      if (!target) return items;
      return items.map((item) => {
        const included =
          item.id === action.id ||
          (action.all && item.batch === target.batch && isActive(item.status));
        return included ? applyPolicy(item, action.policy) : item;
      });
    }
    case 'cancel':
      return change(action.id, (item) => (isActive(item.status) ? { ...item, status: 'cancelled' } : item));
    case 'cancel_all':
      return items.map((item) => (isActive(item.status) ? { ...item, status: 'cancelled' } : item));
    case 'retry':
      return change(action.id, (item) =>
        isActive(item.status) || item.status === 'done' ? item : requeue(item)
      );
    case 'retry_failed':
      return items.map((item) => (item.status === 'error' ? requeue(item) : item));
    case 'dismiss':
      return items.filter((item) => item.id !== action.id || isActive(item.status));
    case 'clear_failed':
      return items.filter((item) => item.status !== 'error');
    case 'clear_finished':
      return items.filter((item) => isActive(item.status) || item.status === 'error');
    default:
      return items;
  }
}

/** The queued uploads that may start now. */
export function nextUploads<F>(items: UploadItem<F>[], max = MAX_UPLOADS): UploadItem<F>[] {
  const free = max - items.filter((item) => item.status === 'uploading').length;
  return free > 0 ? items.filter((item) => item.status === 'queued').slice(0, free) : [];
}

export const policyForServer = (policy: ConflictPolicy): OnConflict =>
  policy === 'rename' || policy === 'replace' ? policy : 'error';

export function uploadSummary(items: UploadItem[]) {
  // Only files that arrived or still can: a failed file would keep the total below 100 forever.
  const counted = items.filter((item) => isActive(item.status) || item.status === 'done');
  const total = counted.reduce((sum, item) => sum + item.size, 0);
  const loaded = counted.reduce((sum, item) => sum + item.loaded, 0);
  const count = (status: UploadStatus) => items.filter((item) => item.status === status).length;
  const active = items.filter((item) => isActive(item.status)).length;
  return {
    active,
    done: count('done'),
    failed: count('error'),
    /** Rows that "clear finished" would remove. */
    clearable: count('done') + count('skipped') + count('cancelled'),
    bytesLeft: total - loaded,
    percent: total ? Math.floor((loaded / total) * 100) : active ? 0 : 100,
  };
}

export interface SpeedSample {
  at: number;
  /** All bytes sent so far. */
  total: number;
}

const SPEED_WINDOW = 8000;

/** Adds a sample and drops the ones too old to matter. */
export function addSample(samples: SpeedSample[], bytes: number, now: number): SpeedSample[] {
  const total = (samples[samples.length - 1]?.total ?? 0) + Math.max(0, bytes);
  return [...samples.filter((sample) => now - sample.at <= SPEED_WINDOW), { at: now, total }];
}

/** Bytes per second over the last seconds, or 0 when it is not known. */
export function transferSpeed(samples: SpeedSample[], now: number): number {
  const recent = samples.filter((sample) => now - sample.at <= SPEED_WINDOW);
  if (recent.length < 2) return 0;
  return ((recent[recent.length - 1].total - recent[0].total) * 1000) / Math.max(1000, now - recent[0].at);
}

/* ---- QR code ---- */

/** One SVG path for the dark squares, with the quiet border scanners need. */
export function qrPath(matrix: boolean[][], quiet = 4): { size: number; path: string } {
  let path = '';
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    })
  );
  return { size: matrix.length + quiet * 2, path };
}
