import { useSyncExternalStore } from 'react';
import { driveApi, errorCode, errorText, uploadFile } from './driveApi';
import {
  addSample,
  foldersToCreate,
  isActive,
  nextUploads,
  policyForServer,
  splitPath,
  transferSpeed,
  uploadReducer,
  withoutDuplicates,
  type SpeedSample,
  type UploadAction,
  type UploadItem,
} from './driveUtils';

// Lives outside React so uploads go on while another portal page is open.
let items: UploadItem<File>[] = [];
/** Goes up when a file or folder arrived in the drive. */
let changes = 0;
/** Folder creation goes on when another page opens, so its state lives here too. */
let state: { preparing: number; problem: string | null } = { preparing: 0, problem: null };
let queue: Promise<void> = Promise.resolve();
let samples: SpeedSample[] = [];
let counter = 0;
/** Goes up at cancelAll, so folders still being prepared are dropped too. */
let generation = 0;
const listeners = new Set<() => void>();
const stops = new Map<string, AbortController>();
const folderNames = new Map<string, { at: number; names: Promise<Set<string>> }>();

const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  event.returnValue = '';
};

function notify() {
  if (state.preparing || items.some((item) => isActive(item.status))) window.addEventListener('beforeunload', warnBeforeLeaving);
  else window.removeEventListener('beforeunload', warnBeforeLeaving);
  listeners.forEach((listener) => listener());
}

function dispatch(action: UploadAction<File>) {
  items = uploadReducer(items, action);
  notify();
}

function setState(next: Partial<typeof state>) {
  state = { ...state, ...next };
  notify();
}

/** Looks before sending a big file whose name is taken. The server still has the last word. */
async function nameTaken(parentId: string, name: string): Promise<boolean> {
  let known = folderNames.get(parentId);
  if (!known || Date.now() - known.at > 10_000) {
    const names = driveApi.list(parentId).then((listing) => new Set(listing.items.map((i) => i.name.toLowerCase())));
    known = { at: Date.now(), names };
    folderNames.set(parentId, known);
  }
  try {
    return (await known.names).has(name.toLowerCase());
  } catch {
    folderNames.delete(parentId);
    return false;
  }
}

async function run({ id, attempt, policy, parentId, name, file }: UploadItem<File>) {
  const stop = new AbortController();
  stops.set(id, stop);
  const onConflict = policyForServer(policy);
  let lastProgress = 0;
  let sent = 0;
  try {
    if (onConflict === 'error' && (await nameTaken(parentId, name))) {
      dispatch({ type: 'clash', id, attempt });
      return;
    }
    if (stop.signal.aborted) return;
    samples = addSample(samples, 0, Date.now());
    await uploadFile({
      file,
      name,
      parentId,
      onConflict,
      signal: stop.signal,
      onProgress: (loaded) => {
        const now = Date.now();
        if (now - lastProgress < 200 && loaded < file.size) return;
        lastProgress = now;
        samples = addSample(samples, loaded - sent, now);
        sent = loaded;
        dispatch({ type: 'progress', id, attempt, loaded });
      },
    });
    changes += 1;
    void folderNames.get(parentId)?.names.then((names) => names.add(name.toLowerCase()), () => {});
    dispatch({ type: 'done', id, attempt });
  } catch (error) {
    if (stop.signal.aborted) return;
    if (onConflict === 'error' && errorCode(error) === 'exists') dispatch({ type: 'clash', id, attempt });
    else dispatch({ type: 'fail', id, attempt, error: errorText(error) });
  } finally {
    if (stops.get(id) === stop) stops.delete(id);
    pump();
  }
}

function pump() {
  for (const { id } of nextUploads(items)) {
    dispatch({ type: 'start', id });
    void run(items.find((item) => item.id === id)!);
  }
}

export interface PickedFile {
  file: File;
  /** Path inside the picked folder, or just the file name. */
  path: string;
}

/** Creates the needed folders first, then queues the files. */
async function prepare(started: number, parentId: string, files: PickedFile[], folders: string[]) {
  folderNames.clear();
  const placed = files.map(({ file, path }) => ({ file, ...splitPath(path) }));
  const folderIds = new Map([['', parentId]]);
  for (const path of foldersToCreate([...placed.map((entry) => entry.folder), ...folders])) {
    if (started !== generation) return;
    const { folder, name } = splitPath(path);
    const created = await driveApi.createFolder(folderIds.get(folder)!, name, true);
    folderIds.set(path, created.id);
    changes += 1;
  }
  if (started !== generation || !placed.length) return;
  const batch = `b${++counter}`;
  const added = placed.map(({ file, folder, name }) => ({
    id: `u${++counter}`,
    batch,
    file,
    name,
    size: file.size,
    parentId: folderIds.get(folder)!,
  }));
  dispatch({ type: 'add', uploads: withoutDuplicates(items, added) });
  pump();
}

export const uploads = {
  add(parentId: string, files: PickedFile[], folders: string[] = []) {
    const started = generation;
    setState({ preparing: state.preparing + 1, problem: null });
    queue = queue
      .then(() => prepare(started, parentId, files, folders))
      .catch((error) => {
        if (started === generation) setState({ problem: `The upload did not start. ${errorText(error)}` });
      })
      .finally(() => setState({ preparing: state.preparing - 1 }));
  },
  report: (problem: string | null) => setState({ problem }),
  speed: () => transferSpeed(samples, Date.now()),
  cancel(id: string) {
    dispatch({ type: 'cancel', id });
    stops.get(id)?.abort();
    pump();
  },
  cancelAll() {
    generation += 1;
    dispatch({ type: 'cancel_all' });
    stops.forEach((stop) => stop.abort());
  },
  /** Runs an action that closes this drive. Its uploads stop first, and old rows cannot be retried into another drive. */
  async leaveDrive<T>(action: () => Promise<T>): Promise<T> {
    uploads.cancelAll();
    let answer: T;
    for (let tries = 0; ; tries += 1) {
      try {
        answer = await action();
        break;
      } catch (error) {
        // The server needs a moment to notice that an upload was stopped.
        if (errorCode(error) !== 'busy' || tries >= 8) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }
    }
    items = [];
    folderNames.clear();
    setState({ problem: null });
    return answer;
  },
  retry(id: string) {
    folderNames.clear();
    dispatch({ type: 'retry', id });
    pump();
  },
  retryFailed() {
    folderNames.clear();
    dispatch({ type: 'retry_failed' });
    pump();
  },
  resolve(id: string, policy: 'rename' | 'replace' | 'skip', all: boolean) {
    dispatch({ type: 'resolve', id, policy, all });
    pump();
  },
  dismiss: (id: string) => dispatch({ type: 'dismiss', id }),
  clearFinished: () => dispatch({ type: 'clear_finished' }),
  clearFailed: () => dispatch({ type: 'clear_failed' }),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useUploads = () => useSyncExternalStore(subscribe, () => items);
export const useUploadState = () => useSyncExternalStore(subscribe, () => state);
/** Goes up each time a file or folder arrives in the drive. */
export const useUploadChanges = () => useSyncExternalStore(subscribe, () => changes);
