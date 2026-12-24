import { API_BASE } from '../../services/api';
import { readError, UNREACHABLE } from './driveUtils';
import type {
  DriveChannel,
  DriveChat,
  DriveItem,
  DriveMountStatus,
  DriveStatus,
  FolderListing,
  OnConflict,
  PreviewCacheInfo,
  QrLogin,
  SyncSchedule,
} from './driveTypes';

const BASE = `${API_BASE}/drive`;

export class DriveApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'DriveApiError';
    this.code = code;
  }
}

export const errorCode = (error: unknown) => (error instanceof DriveApiError ? error.code : '');
export const errorText = (error: unknown) =>
  error instanceof DriveApiError ? error.message : 'Something went wrong. Try again.';

const stopped = () => new DriveApiError('Stopped.', 'cancelled');
const unreachable = () => new DriveApiError(UNREACHABLE.message, UNREACHABLE.code);

function failure(status: number, text: string): DriveApiError {
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON: readError handles null.
  }
  const { message, code } = readError(status, body);
  return new DriveApiError(message, code);
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { cache: 'no-store', ...init });
  } catch {
    throw init.signal?.aborted ? stopped() : unreachable();
  }
  if (!res.ok) throw failure(res.status, await res.text().catch(() => ''));
  return res;
}

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await send(path, {
    method,
    signal,
    headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  try {
    return (await res.json()) as T;
  } catch {
    throw signal?.aborted ? stopped() : unreachable();
  }
}

const post = (path: string, body: unknown = {}) => call<DriveStatus>('POST', path, body);
const query = (values: Record<string, string>) => `?${new URLSearchParams(values)}`;
const node = (id: string) => encodeURIComponent(id);

export const driveApi = {
  // Without a limit, one request that never answers would end the polling.
  status: async () => {
    const limit = AbortSignal.timeout(20_000);
    try {
      return await call<DriveStatus>('GET', '/status', undefined, limit);
    } catch (error) {
      throw limit.aborted ? unreachable() : error;
    }
  },
  saveKey: (api_id: number, api_hash: string) => call<DriveStatus>('PUT', '/credentials', { api_id, api_hash }),
  removeKey: (force: boolean) => call<DriveStatus>('DELETE', `/credentials${query({ force: String(force) })}`),

  loginPhone: (phone: string) => post('/login/phone', { phone }),
  loginCode: (code: string) => post('/login/code', { code }),
  loginPassword: (password: string) => post('/login/password', { password }),
  loginCancel: () => post('/login/cancel'),
  startQr: () => post('/login/qr'),
  readQr: (signal?: AbortSignal) => call<QrLogin>('GET', '/login/qr', undefined, signal),
  logout: (force: boolean) => post('/logout', { force }),

  channels: (signal?: AbortSignal) => call<{ items: DriveChannel[] }>('GET', '/channels', undefined, signal),
  createChannel: (title: string, force: boolean) => post('/channels', { title, force }),
  selectChannel: (id: string, force: boolean, password?: string) =>
    post('/channels/select', { id, force, ...(password ? { password } : {}) }),

  list: (parentId: string, signal?: AbortSignal) =>
    call<FolderListing>('GET', `/nodes${query({ parent_id: parentId })}`, undefined, signal),
  search: (q: string, signal?: AbortSignal) =>
    call<{ items: DriveItem[] }>('GET', `/search${query({ q })}`, undefined, signal),
  createFolder: (parent_id: string, name: string, exist_ok = false) =>
    call<DriveItem>('POST', '/folders', { parent_id, name, exist_ok }),
  rename: (id: string, name: string) => call<DriveItem>('PATCH', `/nodes/${node(id)}`, { name }),
  transfer: (mode: 'move' | 'copy', ids: string[], parent_id: string, on_conflict: OnConflict) =>
    call<{ items: DriveItem[] }>('POST', `/${mode}`, { ids, parent_id, on_conflict }),
  remove: (ids: string[]) => call<{ deleted: number }>('POST', '/delete', { ids }),

  savePartSize: (part_size_mb: number) => call<DriveStatus>('PUT', '/settings', { part_size_mb }),
  saveSettings: (settings: {
    part_size_mb?: number;
    sync_schedule?: SyncSchedule;
    preview_cache_mb?: number;
    cache_dir?: string;
  }) => call<DriveStatus>('PUT', '/settings', settings),
  enableEncryption: (password: string, remember: boolean) => post('/encryption/enable', { password, remember }),
  unlock: (password: string, remember: boolean) => post('/encryption/unlock', { password, remember }),
  lock: () => post('/encryption/lock'),
  setEncryptNew: (encrypt_new: boolean) => post('/encryption/mode', { encrypt_new }),
  changePassword: (current: string, next: string) => post('/encryption/password', { current, new: next }),
  /** `password` is only needed when the other computer turned on encryption (answer 423 "locked"). */
  sync: (resolve?: 'remote' | 'local' | 'merge', password?: string) =>
    post('/sync', resolve ? { resolve, ...(password ? { password } : {}) } : {}),
  syncFolderChannels: () =>
    call<{ created_folders: number; created_channels: number; status: DriveStatus }>('POST', '/folders/sync-channels', {}),
  logs: (lines = 80, signal?: AbortSignal) =>
    call<{ lines: string[]; path: string }>('GET', `/logs${query({ lines: String(lines) })}`, undefined, signal),
  clearPreviewCache: () =>
    call<{ preview_cache: PreviewCacheInfo; status: DriveStatus }>('POST', '/preview-cache/clear', {}),

  chats: (q: string, signal?: AbortSignal) =>
    call<{ items: DriveChat[] }>('GET', `/chats${query({ q })}`, undefined, signal),
  startImport: (chat_id: string, parent_id: string, limit: number, sort_categories = false) =>
    post('/import', { chat_id, parent_id, limit, sort_categories }),
  cancelImport: () => post('/import/cancel'),

  mountStatus: (signal?: AbortSignal) => call<DriveMountStatus>('GET', '/mount/status', undefined, signal),
  mount: (options: { letter?: string; label?: string; cache_mode?: 'off' | 'full'; cache_size_gb?: number; cache_dir?: string }) =>
    call<DriveMountStatus>('POST', '/mount', options),
  unmount: () => call<DriveMountStatus>('POST', '/unmount', {}),
};

export const contentUrl = (id: string, download = false) =>
  `${BASE}/files/${node(id)}/content${download ? '?download=1' : ''}`;

/** The first bytes of a file as text. */
export async function readText(id: string, maxBytes: number, signal?: AbortSignal): Promise<string> {
  const res = await send(`/files/${node(id)}/content`, { signal, headers: { Range: `bytes=0-${maxBytes - 1}` } });
  try {
    return await res.text();
  } catch {
    throw signal?.aborted ? stopped() : unreachable();
  }
}

/** Why a file cannot be shown (image and video tags do not tell). */
export async function contentProblem(id: string): Promise<string | null> {
  try {
    await (await send(`/files/${node(id)}/content`, { headers: { Range: 'bytes=0-0' } })).arrayBuffer();
    return null;
  } catch (error) {
    return errorText(error);
  }
}

/** Resolves to the reason when the file cannot be downloaded: the browser itself would say nothing. */
export async function downloadFile(id: string, name: string): Promise<string | null> {
  const allowed = await fetch(contentUrl(id, true), { method: 'HEAD', cache: 'no-store' }).then((res) => res.ok, () => false);
  if (!allowed) return (await contentProblem(id)) || 'This file could not be downloaded. Try again.';
  const link = document.createElement('a');
  link.href = contentUrl(id, true);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return null;
}

export const MAX_ZIP = 500;

/** Folders and several files arrive as one zip. Resolves to the reason when that is not possible. */
export async function downloadZip(ids: string[]): Promise<string | null> {
  const params = new URLSearchParams();
  ids.forEach((id) => params.append('ids', id));
  const url = `${BASE}/zip?${params}`;
  try {
    await send(`/zip?${params}`, { method: 'HEAD' });
  } catch (error) {
    // A HEAD answer has no body, so ask for the reason with a short GET.
    if (errorCode(error) === 'unreachable') return errorText(error);
    const stop = new AbortController();
    try {
      await send(`/zip?${params}`, { signal: stop.signal });
      stop.abort();
    } catch (again) {
      return errorText(again);
    }
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = '';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return null;
}

/** Uses XMLHttpRequest because fetch cannot report upload progress. */
export function uploadFile(options: {
  file: File;
  name: string;
  parentId: string;
  onConflict: OnConflict;
  onProgress: (loaded: number) => void;
  signal: AbortSignal;
}): Promise<DriveItem> {
  const { file, name, parentId, onConflict, onProgress, signal } = options;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    const params = query({ parent_id: parentId, name, size: String(file.size), on_conflict: onConflict });
    xhr.open('PUT', `${BASE}/upload${params}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return reject(failure(xhr.status, xhr.responseText));
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        reject(unreachable());
      }
    };
    xhr.onerror = () =>
      reject(new DriveApiError('The upload was interrupted. Check the connection, then retry.', UNREACHABLE.code));
    xhr.onabort = () => reject(stopped());
    xhr.onloadend = () => signal.removeEventListener('abort', stop);
    signal.addEventListener('abort', stop);
    xhr.send(file);
  });
}
