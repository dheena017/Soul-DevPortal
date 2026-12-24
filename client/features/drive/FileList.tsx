import React from 'react';
import { fileExtension, formatDate, formatSize, type SortChoice, type SortKey } from './driveUtils';
import type { DriveItem } from './driveTypes';
import { CARD, Icon } from './driveUi';

export type ViewMode = 'list' | 'grid';

interface Props {
  items: DriveItem[];
  view: ViewMode;
  selected: Set<string>;
  readOnly: boolean;
  canDownload: (item: DriveItem) => boolean;
  onDownload: (item: DriveItem) => void;
  sort?: SortChoice;
  onSort?: (next: SortChoice) => void;
  onOpen: (item: DriveItem) => void;
  onSelect: (item: DriveItem, range: boolean) => void;
  onRename: (item: DriveItem) => void;
  onInfo: (item: DriveItem) => void;
}

const ICON_BUTTON =
  'w-9 h-9 sm:w-8 sm:h-8 shrink-0 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] disabled:opacity-40 flex items-center justify-center cursor-pointer transition-colors';

function iconColor(item: DriveItem): string {
  if (item.kind === 'folder') return 'text-zinc-200';
  switch (item.preview) {
    case 'image':
      return 'text-emerald-300';
    case 'video':
      return 'text-orange-300';
    case 'audio':
      return 'text-amber-300';
    case 'pdf':
      return 'text-rose-300';
    case 'text':
      return 'text-zinc-200';
    default:
      return 'text-zinc-400';
  }
}

export default function FileList({ items, view, selected, readOnly, canDownload, onDownload, sort, onSort, onOpen, onSelect, onRename, onInfo }: Props) {
  const checkbox = (item: DriveItem) => (
    <input
      type="checkbox"
      aria-label={`Select ${item.name}`}
      className="w-4 h-4 shrink-0 accent-white cursor-pointer"
      checked={selected.has(item.id)}
      onChange={(e) => onSelect(item, (e.nativeEvent as MouseEvent).shiftKey === true)}
    />
  );
  const icon = (item: DriveItem, size: string) => (
    <Icon name={item.kind === 'folder' ? 'folder' : item.preview || 'file'} className={`${size} ${iconColor(item)}`} />
  );
  const encrypted = (item: DriveItem) =>
    item.encrypted && (
      <span title="Encrypted" role="img" aria-label="Encrypted" className="shrink-0">
        <Icon name="lock" className="w-3.5 h-3.5 text-emerald-300" />
      </span>
    );
  const extBadge = (item: DriveItem) => {
    if (item.kind === 'folder') return null;
    const ext = fileExtension(item.name);
    if (!ext) return null;
    return (
      <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.07] text-[10px] font-mono text-zinc-400 shrink-0">
        {ext}
      </span>
    );
  };
  const tint = (item: DriveItem) => (selected.has(item.id) ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]');

  const toggleSort = (key: SortKey) => {
    if (!onSort || !sort) return;
    onSort(sort.key === key ? { key, desc: !sort.desc } : { key, desc: key === 'modified' });
  };

  const sortName = (key: SortKey, label: string) =>
    `Sort by ${label}${sort?.key === key ? `, now ${sort.desc ? 'descending' : 'ascending'}` : ''}`;

  const sortIndicator = (key: SortKey) => {
    if (!sort || sort.key !== key) return null;
    return <span aria-hidden="true" className="ml-1 text-zinc-300">{sort.desc ? '↓' : '↑'}</span>;
  };

  // Arrow keys walk through the names.
  const walk = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const [back, forward] = view === 'grid' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const step = event.key === forward ? 1 : event.key === back ? -1 : 0;
    if (!step || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const names = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-name]')];
    const at = names.findIndex((name) => name.closest('li')?.contains(event.target as Node));
    if (at < 0 || !names[at + step]) return;
    event.preventDefault();
    names[at + step].focus();
  };

  if (view === 'grid') {
    return (
      <ul onKeyDown={walk} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7 gap-3">
        {items.map((item) => {
          const ext = item.kind === 'file' ? fileExtension(item.name) : null;
          return (
            <li key={item.id} className={`${CARD} group relative ${tint(item)} transition-colors`}>
              <div className="absolute top-3 left-3 z-[1]">{checkbox(item)}</div>
              <div className="absolute top-3 right-3 z-[1] flex items-center gap-1">{encrypted(item)}</div>
              <button
                type="button"
                data-name
                onClick={() => onOpen(item)}
                title={item.path || item.name}
                className="w-full flex flex-col items-center gap-2 px-3 pt-9 pb-2.5 rounded-2xl cursor-pointer"
              >
                <div className="relative flex items-center justify-center">
                  {icon(item, 'w-10 h-10')}
                  {ext && (
                    <span className="absolute -bottom-1 -right-2 px-1 py-0 rounded bg-[#09090c] border border-white/[0.12] text-[9px] font-mono font-bold text-zinc-300">
                      {ext}
                    </span>
                  )}
                </div>
                <span className="w-full truncate text-xs font-semibold text-zinc-100 text-center" dir="auto">{item.name}</span>
                <span className="text-[11px] text-zinc-500">
                  {item.kind === 'folder' ? 'Folder' : formatSize(item.size)}
                </span>
              </button>
              <div className="flex items-center justify-center gap-0.5 pb-2 px-2 opacity-70 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button type="button" className={ICON_BUTTON} title="Details and actions" aria-label={`Details and actions for ${item.name}`} onClick={() => onInfo(item)}>
                  <Icon name="info" className="w-3.5 h-3.5" />
                </button>
                <button type="button" className={ICON_BUTTON} title={item.kind === 'folder' ? 'Download as zip' : 'Download'} aria-label={`Download ${item.name}${item.kind === 'folder' ? ' as zip' : ''}`} disabled={!canDownload(item)} onClick={() => onDownload(item)}>
                  <Icon name="download" className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className={`${CARD} overflow-hidden`}>
      {onSort && sort && (
        <div className="hidden sm:flex items-center gap-3 px-3 py-2 border-b border-white/[0.07] bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          <span className="w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-0 flex items-center gap-3">
            <span className="w-5 shrink-0" aria-hidden="true" />
            <button type="button" aria-label={sortName('name', 'name')} onClick={() => toggleSort('name')} className="flex-1 text-left hover:text-zinc-200 cursor-pointer">
              Name{sortIndicator('name')}
            </button>
            <button type="button" aria-label={sortName('size', 'size')} onClick={() => toggleSort('size')} className="w-20 shrink-0 text-right hover:text-zinc-200 cursor-pointer">
              Size{sortIndicator('size')}
            </button>
            <button type="button" aria-label={sortName('modified', 'date')} onClick={() => toggleSort('modified')} className="hidden md:block w-44 shrink-0 text-right hover:text-zinc-200 cursor-pointer">
              Modified{sortIndicator('modified')}
            </button>
          </div>
          <span className="w-24 shrink-0" aria-hidden="true" />
        </div>
      )}
      <ul onKeyDown={walk} className="divide-y divide-white/[0.06]">
        {items.map((item) => (
          <li key={item.id} className={`flex items-center gap-3 pl-3 pr-1.5 sm:pr-3 transition-colors ${tint(item)}`}>
            {checkbox(item)}
            <button type="button" data-name onClick={() => onOpen(item)} title={item.name} className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left cursor-pointer">
              {icon(item, 'w-5 h-5')}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate text-sm text-zinc-100" dir="auto">{item.name}</span>
                  {encrypted(item)}
                  {extBadge(item)}
                </span>
                {item.path ? (
                  <span className="block truncate text-[11px] text-zinc-500">{item.path}</span>
                ) : (
                  <span className="sm:hidden block truncate text-[11px] text-zinc-500">
                    {item.kind === 'folder' ? 'Folder' : formatSize(item.size)} · {formatDate(item.modified_at)}
                  </span>
                )}
              </span>
              <span className="hidden sm:block w-20 shrink-0 text-right text-xs text-zinc-400 tabular-nums">
                {item.kind === 'folder' ? '—' : formatSize(item.size)}
              </span>
              <span className="hidden md:block w-44 shrink-0 text-right text-xs text-zinc-400">
                {formatDate(item.modified_at)}
              </span>
            </button>
            <span className="flex items-center gap-0.5 sm:w-24 shrink-0 justify-end">
              <button type="button" className={ICON_BUTTON} title="Details and actions" aria-label={`Details and actions for ${item.name}`} onClick={() => onInfo(item)}>
                <Icon name="info" className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <span className="hidden sm:contents">
                <button type="button" className={ICON_BUTTON} title={item.kind === 'folder' ? 'Download as zip' : 'Download'} aria-label={`Download ${item.name}${item.kind === 'folder' ? ' as zip' : ''}`} disabled={!canDownload(item)} onClick={() => onDownload(item)}>
                  <Icon name="download" className="w-3.5 h-3.5" />
                </button>
                <button type="button" className={ICON_BUTTON} title="Rename" aria-label={`Rename ${item.name}`} disabled={readOnly} onClick={() => onRename(item)}>
                  <Icon name="edit" className="w-3.5 h-3.5" />
                </button>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
