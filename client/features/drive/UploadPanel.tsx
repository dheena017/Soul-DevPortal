import React, { useEffect, useState } from 'react';
import { formatDuration, formatSize, isActive, plural, uploadSummary, type UploadItem } from './driveUtils';
import { uploads, useUploads, useUploadState } from './uploadStore';
import { CARD, Check, ErrorNote, Icon } from './driveUi';

const SHOWN = 100;
const ORDER = { conflict: 0, uploading: 1, error: 2, queued: 3, done: 4, skipped: 5, cancelled: 6 };
const SMALL = 'px-2.5 py-1 rounded-lg border border-white/[0.1] text-[11px] font-semibold text-zinc-200 hover:text-white hover:border-white/[0.25] cursor-pointer shrink-0';

function describe(item: UploadItem): string {
  switch (item.status) {
    case 'queued':
      return `Waiting · ${formatSize(item.size)}`;
    case 'uploading':
      return item.loaded >= item.size ? 'Finishing…' : `${formatSize(item.loaded)} of ${formatSize(item.size)}`;
    case 'conflict':
      return 'This name is already used';
    case 'done':
      return `Done · ${formatSize(item.size)}`;
    case 'skipped':
      return 'Skipped';
    case 'cancelled':
      return 'Cancelled';
    default:
      return item.error || 'Failed';
  }
}

function Conflict({ item, others }: { key?: string; item: UploadItem; others: number }) {
  const [all, setAll] = useState(false);
  const choose = (policy: 'rename' | 'replace' | 'skip') => uploads.resolve(item.id, policy, all);
  return (
    <div role="alert" className="flex flex-col gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-400/30">
      <p className="text-xs text-amber-100 break-words">
        <strong>{item.name}</strong> already exists in its folder. What do you want to do?
      </p>
      {others > 0 && <Check label={`Do the same for the other ${plural(others, 'waiting file')}`} checked={all} onChange={setAll} />}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={SMALL} onClick={() => choose('rename')}>Keep both</button>
        <button type="button" className={SMALL} onClick={() => choose('replace')}>Replace</button>
        <button type="button" className={SMALL} onClick={() => choose('skip')}>Skip</button>
      </div>
    </div>
  );
}

function headline({ active, done, failed, percent }: ReturnType<typeof uploadSummary>, preparing: boolean): string {
  if (active) return `Uploading ${plural(active, 'file')} · ${percent}%`;
  if (preparing) return 'Preparing the upload…';
  if (done) return `${plural(done, 'file')} uploaded`;
  return failed ? 'Upload failed' : 'Upload stopped';
}

export default function UploadPanel() {
  const items = useUploads();
  const { preparing, problem } = useUploadState();
  const [open, setOpen] = useState(true);
  const [, tick] = useState(0);
  const summary = uploadSummary(items);
  const { active, failed, percent, bytesLeft, clearable } = summary;

  // Keeps the speed honest when no progress arrives.
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [active > 0]);

  const note = <ErrorNote onDismiss={() => uploads.report(null)}>{problem}</ErrorNote>;
  if (!items.length && !preparing) return note;

  const speed = active ? uploads.speed() : 0;
  const clash = items.find((item) => item.status === 'conflict');
  const others = clash ? items.filter((i) => i.id !== clash.id && i.batch === clash.batch && isActive(i.status)).length : 0;
  const rows = open ? [...items].sort((a, b) => ORDER[a.status] - ORDER[b.status]).slice(0, SHOWN) : [];

  return (
    <>
      {note}
      <section className={`${CARD} p-3 sm:p-4 flex flex-col gap-3`} aria-label="Uploads">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white">
              {headline(summary, preparing > 0)}
              {failed > 0 && (active > 0 || summary.done > 0) && <span className="text-rose-300"> · {failed} failed</span>}
            </h2>
            {active > 0 && (
              <p className="text-[11px] text-zinc-400 tabular-nums">
                {bytesLeft > 0 ? `${formatSize(bytesLeft)} left` : 'Saving in Telegram…'}
                {bytesLeft > 0 && speed > 0 && ` · ${formatSize(speed)}/s · about ${formatDuration(bytesLeft / speed)}`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(active > 0 || preparing > 0) && <button type="button" className={SMALL} onClick={uploads.cancelAll}>Cancel all</button>}
            {failed > 1 && <button type="button" className={SMALL} onClick={uploads.retryFailed}>Retry failed</button>}
            {clearable > 0 ? (
              <button type="button" className={SMALL} onClick={uploads.clearFinished}>Clear finished</button>
            ) : (
              failed > 1 && <button type="button" className={SMALL} onClick={uploads.clearFailed}>Clear failed</button>
            )}
            {items.length > 0 && <button type="button" className={SMALL} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide list' : 'Show list'}</button>}
          </div>
        </div>
        {active > 0 && (
          <div role="progressbar" aria-label="All uploads" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div className="h-full bg-white transition-[width]" style={{ width: `${percent}%` }} />
          </div>
        )}
        {clash && <Conflict key={clash.id} item={clash} others={others} />}
        {rows.length > 0 && (
          <ul className="max-h-64 overflow-y-auto divide-y divide-white/[0.06]">
            {rows.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <p className="text-xs text-zinc-100 truncate" dir="auto" title={item.name}>{item.name}</p>
                  <p className={`text-[11px] break-words ${item.status === 'error' ? 'text-rose-300' : item.status === 'conflict' ? 'text-amber-200' : item.status === 'done' ? 'text-emerald-300' : 'text-zinc-400'}`}>{describe(item)}</p>
                  {item.status === 'uploading' && item.size > 0 && (
                    <span className="h-1 rounded-full bg-white/[0.08] overflow-hidden" aria-hidden="true">
                      <span className="block h-full bg-zinc-300 transition-[width]" style={{ width: `${(item.loaded / item.size) * 100}%` }} />
                    </span>
                  )}
                </div>
                {isActive(item.status) && <button type="button" className={SMALL} aria-label={`Cancel ${item.name}`} onClick={() => uploads.cancel(item.id)}>Cancel</button>}
                {(item.status === 'error' || item.status === 'cancelled') && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    <button type="button" className={SMALL} aria-label={`Retry ${item.name}`} onClick={() => uploads.retry(item.id)}>Retry</button>
                    <button type="button" className={`${SMALL} px-1.5`} title="Remove from this list" aria-label={`Remove ${item.name} from this list`} onClick={() => uploads.dismiss(item.id)}>
                      <Icon name="close" className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </li>
            ))}
            {items.length > SHOWN && <li className="py-2 text-[11px] text-zinc-400">and {items.length - SHOWN} more</li>}
          </ul>
        )}
      </section>
    </>
  );
}
