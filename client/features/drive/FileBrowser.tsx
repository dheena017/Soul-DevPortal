import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderSearch, HeaderToolbar } from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import ScrollRow from '../../components/ScrollRow';
import { downloadFile, downloadZip, driveApi, MAX_ZIP, errorCode, errorText } from './driveApi';
import {
  baseNameLength,
  filterItems,
  formatDate,
  formatSize,
  plural,
  ROOT_ID,
  selectRange,
  sortItems,
  summarizeItems,
  SYNC_LABEL,
  type ItemFilter,
  type SortChoice,
  type SortKey,
} from './driveUtils';
import type { DriveItem, DriveStatus, FolderListing } from './driveTypes';
import { Banner, CARD, ConfirmDialog, DANGER, ErrorNote, Icon, isTyping, Modal, NameDialog, PRIMARY, SECONDARY, Skeleton, useAction } from './driveUi';
import { uploads, useUploadChanges, type PickedFile } from './uploadStore';
import { readDrop } from './dropFiles';
import Breadcrumbs from './Breadcrumbs';
import DriveSettings, { UnlockForm, type SettingsTab } from './DriveSettings';
import FileList, { type ViewMode } from './FileList';
import FolderPickerDialog from './FolderPickerDialog';
import PreviewDialog from './PreviewDialog';
import UploadPanel from './UploadPanel';

const VIEW_KEY = 'soul-drive-view';
const SORT_KEY = 'soul-drive-sort';
const PAGE = 200;
const SEARCH_LIMIT = 200; // the server returns no more than this
const SORTS: { value: string; label: string }[] = [
  { value: 'name:asc', label: 'Name, A to Z' },
  { value: 'name:desc', label: 'Name, Z to A' },
  { value: 'modified:desc', label: 'Newest first' },
  { value: 'modified:asc', label: 'Oldest first' },
  { value: 'size:desc', label: 'Largest first' },
  { value: 'size:asc', label: 'Smallest first' },
];
const VIEWS: { id: ViewMode; label: string }[] = [
  { id: 'list', label: 'List' },
  { id: 'grid', label: 'Grid' },
];
const FILTER_LABELS: { id: ItemFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'folder', label: 'Folders' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'text', label: 'Text' },
  { id: 'encrypted', label: 'Encrypted' },
  { id: 'other', label: 'Other' },
];

function remembered(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked; the choice then lasts until the page closes.
  }
}
const sortValue = ({ key, desc }: SortChoice) => `${key}:${desc ? 'desc' : 'asc'}`;
function readSort(value: string): SortChoice {
  const [key, order] = (SORTS.find((sort) => sort.value === value) || SORTS[0]).value.split(':');
  return { key: key as SortKey, desc: order === 'desc' };
}

type Dialog =
  | { type: 'settings'; tab: SettingsTab }
  | { type: 'new-folder' }
  | { type: 'rename' | 'preview' | 'info'; item: DriveItem }
  | { type: 'move' | 'copy' | 'delete'; items: DriveItem[] };

function InfoRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-white/[0.06] last:border-0">
      <dt className="text-xs text-zinc-400 shrink-0">{label}</dt>
      <dd className={`text-xs text-zinc-100 text-right break-all ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}

function InfoDialog({ item, readOnly, canDownload, onClose, onRename, onTransfer, onDelete }: {
  item: DriveItem;
  readOnly: boolean;
  canDownload: boolean;
  onClose: () => void;
  onRename: () => void;
  onTransfer: (mode: 'move' | 'copy') => void;
  onDelete: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Modal title={item.kind === 'folder' ? 'Folder details' : 'File details'} onClose={onClose}>
      <div className="flex items-center gap-3 p-3 rounded-xl bg-[#09090c] border border-white/[0.08]">
        <Icon name={item.kind === 'folder' ? 'folder' : item.preview || 'file'} className={`w-8 h-8 ${item.kind === 'folder' ? 'text-zinc-200' : 'text-zinc-300'}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white break-words" dir="auto">{item.name}</p>
          <p className="text-xs text-zinc-400">{item.kind === 'folder' ? 'Folder' : formatSize(item.size)}</p>
        </div>
      </div>
      <dl className="px-3 py-1 rounded-xl bg-[#09090c] border border-white/[0.08]">
        <InfoRow label="Type" value={item.kind === 'folder' ? 'Folder' : item.mime || 'Unknown'} mono={item.kind === 'file'} />
        {item.kind === 'file' && (
          <>
            <InfoRow label="Size" value={`${formatSize(item.size)} (${item.size.toLocaleString()} bytes)`} mono />
            <InfoRow label="Telegram parts" value={plural(item.part_count || 1, 'part')} />
          </>
        )}
        <InfoRow label="Encryption" value={item.encrypted ? 'Encrypted (AES-256)' : 'Not encrypted'} />
        {item.path && <InfoRow label="Location" value={item.path} />}
        <InfoRow label="Created" value={formatDate(item.created_at)} />
        <InfoRow label="Modified" value={formatDate(item.modified_at)} />
      </dl>
      <ErrorNote>{problem}</ErrorNote>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={DANGER} disabled={readOnly} onClick={onDelete}>
          <Icon name="trash" className="w-3.5 h-3.5" /> Delete
        </button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY} disabled={readOnly} onClick={onRename}>
            <Icon name="edit" className="w-3.5 h-3.5" /> Rename
          </button>
          <button type="button" className={SECONDARY} disabled={readOnly} onClick={() => onTransfer('move')}>Move</button>
          <button type="button" className={SECONDARY} disabled={readOnly} onClick={() => onTransfer('copy')}>Copy</button>
          <button
            type="button"
            className={PRIMARY}
            disabled={!canDownload}
            onClick={() => void (item.kind === 'folder' ? downloadZip([item.id]) : downloadFile(item.id, item.name)).then(setProblem)}
          >
            <Icon name="download" className="w-3.5 h-3.5" /> {item.kind === 'folder' ? 'Download as zip' : 'Download'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface Props {
  key?: string;
  status: DriveStatus;
  onStatus: (status: DriveStatus) => void;
  onRefresh: () => Promise<void>;
  onBack?: () => void;
  folderId: string;
  onFolder: (id: string) => void;
  notice: React.ReactNode;
  /** The portal server and Telegram both answer. */
  reachable: boolean;
}

export default function FileBrowser({ status, onStatus, onRefresh, onBack, folderId, onFolder, notice, reachable }: Props) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [results, setResults] = useState<{ query: string; items: DriveItem[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ItemFilter>('all');
  const [view, setView] = useState<ViewMode>(() => (remembered(VIEW_KEY) === 'grid' ? 'grid' : 'list'));
  const [sort, setSort] = useState<SortChoice>(() => readSort(remembered(SORT_KEY)));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dragging, setDragging] = useState(false);
  const anchor = useRef<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [downloadProblem, setDownloadProblem] = useState<string | null>(null);
  const removing = useAction();
  const changes = useUploadChanges();

  const { encryption, stats, sync } = status;
  const locked = encryption.has_vault && !encryption.unlocked;
  const readOnly = locked || status.phase !== 'ready';
  const canDownload = (item: DriveItem) => status.phase === 'ready' && !(locked && item.encrypted);
  const download = (item: DriveItem) =>
    void (item.kind === 'folder' ? downloadZip([item.id]) : downloadFile(item.id, item.name)).then(setDownloadProblem);

  const reload = useCallback(() => {
    setVersion((n) => n + 1);
    void onRefresh();
  }, [onRefresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelected(new Set());
    setShown(PAGE);
    setFilter('all');
    anchor.current = null;
  }, [folderId, query]);

  // The numbers change when another action, an import or a sync changed the list.
  // The list also loads again once the connection is back.
  const listKey = `${stats.files}/${stats.folders}/${stats.bytes}/${sync.last_saved_at}/${version}/${reachable}`;
  useEffect(() => {
    const stop = new AbortController();
    setLoadError(null);
    const load = query
      ? driveApi.search(query, stop.signal).then((answer) => setResults({ query, items: answer.items }))
      : driveApi.list(folderId, stop.signal).then(setListing);
    load.catch((err) => {
      if (stop.signal.aborted) return;
      if (errorCode(err) === 'not_found' && folderId !== ROOT_ID) onFolder(ROOT_ID);
      else setLoadError(errorText(err));
    });
    return () => stop.abort();
  }, [folderId, query, listKey, onFolder]);

  // At most one reload per half second, also while many small files arrive.
  const seenChanges = useRef(changes);
  const reloadTimer = useRef(0);
  useEffect(() => {
    if (seenChanges.current === changes) return;
    seenChanges.current = changes;
    reloadTimer.current ||= window.setTimeout(() => {
      reloadTimer.current = 0;
      reload();
    }, 500);
  }, [changes, reload]);
  useEffect(
    () => () => {
      window.clearTimeout(reloadTimer.current);
      reloadTimer.current = 0;
    },
    []
  );

  useEffect(() => {
    folderInput.current?.setAttribute('webkitdirectory', '');
  }, []);

  const current = query ? results?.query === query && results.items : listing?.folder.id === folderId && listing.items;
  const summary = useMemo(() => (current ? summarizeItems(current) : null), [current]);
  const items = useMemo(
    () => (current ? sortItems(filterItems(current, filter), sort) : null),
    [current, filter, sort]
  );
  const visible = items?.slice(0, shown) || [];
  const chosen = items?.filter((item) => selected.has(item.id)) || [];
  const folder = listing?.folder.id === folderId ? listing.folder : { id: folderId, name: '' };
  const previews = items?.filter((item) => item.kind === 'file') || [];
  const allChosen = chosen.length > 0 && chosen.length === items?.length;
  const previewAt = dialog?.type === 'preview' ? previews.findIndex((item) => item.id === dialog.item.id) : -1;
  const filterOptions = summary
    ? FILTER_LABELS.filter((opt) => opt.id === 'all' || summary.counts[opt.id] > 0)
    : [];

  const openFolder = (id: string) => {
    setSearch('');
    setQuery('');
    onFolder(id);
  };
  const open = (item: DriveItem) => (item.kind === 'folder' ? openFolder(item.id) : setDialog({ type: 'preview', item }));
  const select = (item: DriveItem, range: boolean) => {
    if (range) setSelected(selectRange(visible.map((i) => i.id), anchor.current, item.id, selected));
    else {
      const next = new Set(selected);
      if (!next.delete(item.id)) next.add(item.id);
      setSelected(next);
    }
    anchor.current = item.id;
  };
  const changeSort = (next: SortChoice) => {
    setSort(next);
    remember(SORT_KEY, sortValue(next));
  };
  const changeView = (next: ViewMode) => {
    setView(next);
    remember(VIEW_KEY, next);
  };
  const picked = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files: PickedFile[] = [...(event.target.files || [])].map((file) => ({ file, path: file.webkitRelativePath || file.name }));
    event.target.value = '';
    if (files.length) uploads.add(folderId, files);
  };
  const drop = async (data: DataTransfer) => {
    const { files, folders, unreadable } = await readDrop(data);
    if (files.length || folders.length) uploads.add(folderId, files, folders);
    if (unreadable) uploads.report(`${plural(unreadable, 'dropped item')} could not be read. Use the upload buttons for them.`);
  };
  const askDelete = (targets: DriveItem[]) => {
    removing.setError(null);
    setDialog({ type: 'delete', items: targets });
  };

  // Files can be dropped anywhere on the page. A file dropped by mistake must not replace the portal either.
  const dropTarget = useRef({ drop, readOnly });
  dropTarget.current = { drop, readOnly };
  useEffect(() => {
    const blocked = () => dropTarget.current.readOnly || document.querySelector('[aria-modal="true"]') !== null;
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = blocked() ? 'none' : 'copy';
      setDragging(!blocked());
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDragging(false);
    };
    const land = (event: DragEvent) => {
      setDragging(false);
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      if (!blocked()) void dropTarget.current.drop(event.dataTransfer);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', land);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', land);
    };
  }, []);

  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
    if (event.key === 'Escape' && document.activeElement === searchInput.current) {
      setSearch('');
      searchInput.current?.blur();
      return;
    }
    if (isTyping()) return;
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (event.key === '/' && plain) {
      event.preventDefault();
      searchInput.current?.focus();
    } else if (event.key === 'Escape' && chosen.length) {
      setSelected(new Set());
    } else if (event.key.toLowerCase() === 'a' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && items?.length) {
      event.preventDefault();
      setSelected(new Set(items.map((item) => item.id)));
    } else if (event.key === 'Delete' && plain && chosen.length && !readOnly) {
      askDelete(chosen);
    } else if (event.key === 'F2' && chosen.length === 1 && !readOnly) {
      event.preventDefault();
      setDialog({ type: 'rename', item: chosen[0] });
    }
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const handle = (event: KeyboardEvent) => latestKey.current(event);
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  const remove = async (targets: DriveItem[]) => {
    if (await removing.run(() => driveApi.remove(targets.map((item) => item.id)))) {
      setDialog(null);
      setSelected(new Set());
    }
    // Also after a failure: part of it may be gone already.
    reload();
  };
  // One file downloads as it is; folders or several items come as one zip.
  const downloadChosen = async () => {
    setDownloadProblem(null);
    const [first] = chosen;
    const problem =
      chosen.length === 1 && first.kind === 'file' ? await downloadFile(first.id, first.name) : await downloadZip(chosen.map((item) => item.id));
    setDownloadProblem(problem);
  };
  const transferred = () => {
    setDialog(null);
    setSelected(new Set());
    reload();
  };

  const syncProblem = sync.state === 'error' || sync.state === 'conflict';

  return (
    <>
      <PageHeader
        title="Drive"
        subtitle={status.drive?.title}
        icon={<Icon name="cloud" className="w-5 h-5 text-zinc-200" />}
        onBack={onBack}
        badge={
          <button
            type="button"
            onClick={() => setDialog({ type: 'settings', tab: 'backup' })}
            title={sync.last_saved_at ? `File list backed up ${formatDate(sync.last_saved_at)}` : 'Backup of your file list'}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
              syncProblem ? 'border-amber-400/40 text-amber-200' : 'border-white/[0.12] text-zinc-300 hover:text-white'
            }`}
          >
            <Icon name={syncProblem ? 'info' : sync.state === 'saved' ? 'check' : 'refresh'} className="w-3 h-3" />
            {SYNC_LABEL[sync.state]}
          </button>
        }
        stats={[
          { label: stats.files === 1 ? 'file' : 'files', value: stats.files.toLocaleString() },
          { label: 'stored', value: formatSize(stats.bytes) },
        ]}
        actions={
          <>
            <button type="button" className={`${HEADER_BUTTON} bg-white! text-zinc-950! hover:bg-zinc-200!`} disabled={readOnly} onClick={() => fileInput.current?.click()}>
              <Icon name="upload" className="w-3.5 h-3.5" /> Upload files
            </button>
            <button type="button" className={HEADER_BUTTON} disabled={readOnly} onClick={() => folderInput.current?.click()}>
              Upload folder
            </button>
            <button type="button" className={HEADER_BUTTON} disabled={readOnly} onClick={() => setDialog({ type: 'new-folder' })}>
              <Icon name="folderPlus" className="w-3.5 h-3.5" /> New folder
            </button>
            <button type="button" className={HEADER_BUTTON} title="Refresh" aria-label="Refresh files" onClick={reload}>
              <Icon name="refresh" className="w-3.5 h-3.5" />
            </button>
            <button type="button" className={HEADER_BUTTON} title="Settings" aria-label="Drive settings" onClick={() => setDialog({ type: 'settings', tab: 'overview' })}>
              <Icon name="settings" className="w-3.5 h-3.5" />
            </button>
          </>
        }
      >
        <HeaderToolbar>
          <HeaderSearch inputRef={searchInput} value={search} onChange={setSearch} placeholder="Search all files and folders" label="Search all files and folders" />
          <div className="flex items-center justify-between gap-2">
            <select aria-label="Sort by" value={sortValue(sort)} onChange={(e) => changeSort(readSort(e.target.value))} className="h-9 px-2.5 rounded-xl bg-[#16161c] border border-white/[0.1] text-xs text-zinc-200 cursor-pointer">
              {SORTS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <div role="group" aria-label="View" className="flex p-0.5 rounded-xl bg-[#09090c] border border-white/[0.08]">
              {VIEWS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  aria-label={`${label} view`}
                  title={`${label} view`}
                  onClick={() => changeView(id)}
                  className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${view === id ? 'bg-white/[0.12] text-white' : 'text-zinc-500 hover:text-white'}`}
                >
                  <Icon name={id} className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>
        </HeaderToolbar>
      </PageHeader>
      <input ref={fileInput} type="file" multiple hidden onChange={picked} />
      <input ref={folderInput} type="file" multiple hidden onChange={picked} />

      {notice}
      {sync.state === 'conflict' && (
        <Banner warn action={<button type="button" className={SECONDARY} onClick={() => setDialog({ type: 'settings', tab: 'backup' })}>Choose</button>}>
          Another computer changed this drive too. Choose which file list to keep.
        </Banner>
      )}
      {sync.state === 'error' && (
        <Banner warn action={<button type="button" className={SECONDARY} onClick={() => setDialog({ type: 'settings', tab: 'backup' })}>Open settings</button>}>
          {sync.message || 'Your file list could not be backed up.'}
        </Banner>
      )}
      {status.import.state === 'running' && (
        <Banner action={<button type="button" className={SECONDARY} onClick={() => setDialog({ type: 'settings', tab: 'import' })}>Details</button>}>
          Importing from a chat: {status.import.done}{status.import.total ? ` of ${status.import.total}` : ''} added
        </Banner>
      )}
      {locked && dialog?.type !== 'settings' && (
        <section className="p-4 rounded-2xl bg-[#111115] border border-amber-400/30 flex flex-col gap-3" aria-label="Unlock drive">
          <p className="text-sm text-zinc-200">This drive is locked. Unlock it to change files and to open encrypted ones.</p>
          <UnlockForm onStatus={onStatus} />
        </section>
      )}
      <ErrorNote onDismiss={() => setDownloadProblem(null)}>{downloadProblem}</ErrorNote>
      <UploadPanel />

      {dragging && (
        <div role="status" className="fixed inset-3 z-[90] pointer-events-none rounded-3xl border-2 border-dashed border-white/50 bg-black/70 flex items-center justify-center p-6">
          <p className="flex flex-col items-center gap-3 text-center text-base font-bold text-white min-w-0">
            <Icon name="upload" className="w-10 h-10" />
            <span className="max-w-full break-words">Drop to upload into “{folder.name || 'My files'}”</span>
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 min-h-64">
        {chosen.length > 0 ? (
          <div role="toolbar" aria-label="Selected items" className="sticky top-2 z-20 flex items-center gap-2 min-h-11 px-2 rounded-xl bg-[#1c1c22] border border-white/[0.16] shadow-lg">
            <button type="button" className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] cursor-pointer" title="Clear selection (Esc)" aria-label="Clear selection" onClick={() => setSelected(new Set())}>
              <Icon name="close" />
            </button>
            <span className="text-xs font-semibold text-white whitespace-nowrap tabular-nums" role="status">
              {chosen.length} selected
            </span>
            <div className="ml-auto min-w-0">
              <ScrollRow gap="gap-1.5" className="py-1">
                {!allChosen && <button type="button" className={HEADER_BUTTON} onClick={() => setSelected(new Set(items!.map((item) => item.id)))}>Select all</button>}
                <button
                  type="button"
                  className={HEADER_BUTTON}
                  disabled={status.phase !== 'ready' || chosen.length > MAX_ZIP || chosen.some((item) => !canDownload(item))}
                  title={chosen.length > MAX_ZIP ? `Choose at most ${MAX_ZIP} items` : chosen.length > 1 || chosen[0].kind === 'folder' ? 'Download as one zip' : undefined}
                  onClick={() => void downloadChosen()}
                >
                  <Icon name="download" className="w-3.5 h-3.5" /> Download
                </button>
                <button type="button" className={HEADER_BUTTON} disabled={readOnly} onClick={() => setDialog({ type: 'move', items: chosen })}>Move</button>
                <button type="button" className={HEADER_BUTTON} disabled={readOnly} onClick={() => setDialog({ type: 'copy', items: chosen })}>Copy</button>
                {chosen.length === 1 && (
                  <button type="button" className={HEADER_BUTTON} disabled={readOnly} title="Rename (F2)" onClick={() => setDialog({ type: 'rename', item: chosen[0] })}>Rename</button>
                )}
                <button type="button" className={`${HEADER_BUTTON} text-rose-200!`} disabled={readOnly} title="Delete (Del)" onClick={() => askDelete(chosen)}>
                  <Icon name="trash" className="w-3.5 h-3.5" /> Delete
                </button>
              </ScrollRow>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-h-11">
            <div className="min-w-0 max-w-full">
              {query ? (
                <p role="status" className="text-xs text-zinc-300 break-words">
                  {!current
                    ? 'Searching…'
                    : current.length >= SEARCH_LIMIT
                      ? `First ${SEARCH_LIMIT} results for “${query}”. Type more to narrow it down.`
                      : `${plural(current.length, 'result')} for “${query}”`}
                </p>
              ) : (
                listing && <Breadcrumbs crumbs={listing.breadcrumbs} onOpen={openFolder} />
              )}
            </div>
            {summary && items!.length > 0 && (
              <div className="ml-auto flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                <span>
                  {[
                    summary.folders ? plural(summary.folders, 'folder') : null,
                    summary.files ? `${plural(summary.files, 'file')}, ${formatSize(summary.bytes)}` : null,
                  ].filter(Boolean).join(' · ')}
                </span>
                <button type="button" className={HEADER_BUTTON} onClick={() => setSelected(new Set(items!.map((item) => item.id)))}>Select all</button>
              </div>
            )}
          </div>
        )}

        {filterOptions.length > 2 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by type">
            {filterOptions.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-[#111115] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/[0.2]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-zinc-700' : 'text-zinc-500'}`}>
                    {summary!.counts[opt.id]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {loadError && items && reachable && (
          <Banner warn action={<button type="button" className={SECONDARY} onClick={reload}>Try again</button>}>This list may be out of date. {loadError}</Banner>
        )}
        {!items ? (
          loadError ? (
            <EmptyState title="The files could not be loaded" description={loadError} actionLabel="Try again" onAction={reload} />
          ) : (
            <div className={`${CARD} overflow-hidden`}><Skeleton label={query ? 'Searching' : 'Loading files'} /></div>
          )
        ) : !items.length ? (
          filter !== 'all' ? (
            <EmptyState title="No matching items" description="There is nothing of this type here." actionLabel="Show all" onAction={() => setFilter('all')} />
          ) : query ? (
            <EmptyState title="Nothing found" description={`No file or folder name contains “${query}”.`} onAction={() => openFolder(folderId)} />
          ) : (
            <div className={`${CARD} flex flex-col items-center gap-4 px-4 py-14 text-center`} role="status">
              <span className="w-12 h-12 rounded-xl bg-[#09090c] border border-white/[0.07] flex items-center justify-center text-zinc-300"><Icon name="folder" className="w-6 h-6" /></span>
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-bold text-white">{folderId !== ROOT_ID ? 'This folder is empty' : 'Your drive is empty'}</h3>
                <p className="text-xs text-zinc-400 max-w-sm">
                  {locked ? 'Unlock the drive to add files.' : readOnly ? 'You can add files when Telegram is connected.' : 'Drop files anywhere on this page, or choose where to start.'}
                </p>
              </div>
              {!readOnly && (
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className={PRIMARY} onClick={() => fileInput.current?.click()}><Icon name="upload" className="w-3.5 h-3.5" /> Upload files</button>
                  <button type="button" className={SECONDARY} onClick={() => setDialog({ type: 'new-folder' })}>New folder</button>
                  <button type="button" className={SECONDARY} onClick={() => setDialog({ type: 'settings', tab: 'import' })}>Import from a chat</button>
                </div>
              )}
            </div>
          )
        ) : (
          <>
            <FileList
              items={visible}
              view={view}
              selected={selected}
              readOnly={readOnly}
              canDownload={canDownload}
              onDownload={download}
              sort={sort}
              onSort={changeSort}
              onOpen={open}
              onSelect={select}
              onRename={(item) => setDialog({ type: 'rename', item })}
              onInfo={(item) => setDialog({ type: 'info', item })}
            />
            {items.length > shown && (
              <button type="button" className={`${SECONDARY} self-center`} onClick={() => setShown(shown + PAGE)}>Show more ({items.length - shown} left)</button>
            )}
          </>
        )}
      </div>

      {dialog?.type === 'settings' && (
        <DriveSettings status={status} onStatus={onStatus} folder={folder} initialTab={dialog.tab} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === 'new-folder' && (
        <NameDialog title="New folder" label="Folder name" submitLabel="Create" onClose={() => setDialog(null)} onSubmit={async (name) => { await driveApi.createFolder(folderId, name); reload(); }} />
      )}
      {dialog?.type === 'rename' && (
        <NameDialog title="Rename" label="New name" initial={dialog.item.name} selectTo={baseNameLength(dialog.item.name, dialog.item.kind === 'file')} submitLabel="Rename" onClose={() => setDialog(null)} onSubmit={async (name) => { await driveApi.rename(dialog.item.id, name); reload(); }} />
      )}
      {dialog?.type === 'info' && (
        <InfoDialog
          item={dialog.item}
          readOnly={readOnly}
          canDownload={canDownload(dialog.item)}
          onClose={() => setDialog(null)}
          onRename={() => setDialog({ type: 'rename', item: dialog.item })}
          onTransfer={(mode) => setDialog({ type: mode, items: [dialog.item] })}
          onDelete={() => askDelete([dialog.item])}
        />
      )}
      {dialog?.type === 'preview' && (
        <PreviewDialog item={dialog.item} previous={previews[previewAt - 1]} canDownload={canDownload(dialog.item)} next={previewAt < 0 ? undefined : previews[previewAt + 1]} onOpen={(item) => setDialog({ type: 'preview', item })} onClose={() => setDialog(null)} />
      )}
      {(dialog?.type === 'move' || dialog?.type === 'copy') && (
        <FolderPickerDialog mode={dialog.type} items={dialog.items} startId={folderId} onDone={transferred} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === 'delete' && (
        <ConfirmDialog
          title={`Delete ${dialog.items.length === 1 ? `“${dialog.items[0].name}”` : plural(dialog.items.length, 'item')}?`}
          confirmLabel="Delete for good"
          onConfirm={() => void remove(dialog.items)}
          onClose={() => setDialog(null)}
          busy={removing.busy}
          error={removing.error}
        >
          <p>This also removes {dialog.items.length === 1 ? 'it' : 'them'} from Telegram for good. You cannot undo it.</p>
          {dialog.items.some((item) => item.kind === 'folder') && <p>Everything inside the selected folders is deleted too.</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
