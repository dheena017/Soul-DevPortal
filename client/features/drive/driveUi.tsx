import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DriveApiError, errorCode, errorText } from './driveApi';

export const INPUT =
  'w-full h-10 px-3 rounded-xl bg-[#09090c] border border-white/[0.12] text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 transition-colors';
const BUTTON =
  'neu-btn inline-flex items-center justify-center gap-1.5 min-h-9 px-4 py-1.5 rounded-xl text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer';
export const PRIMARY = `${BUTTON} bg-white text-zinc-950 hover:bg-zinc-200`;
export const SECONDARY = `${BUTTON} bg-[#16161c] border border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.22]`;
export const DANGER = `${BUTTON} bg-rose-500/15 border border-rose-400/40 text-rose-200 hover:bg-rose-500/25`;
export const CARD = 'neu-card rounded-2xl bg-[#111115] border border-white/[0.08]';

const ICONS = {
  folder: 'M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  folderPlus: 'M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 11v6M9 14h6',
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5',
  image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8h.01',
  video: 'M3 5h13v14H3zM16 10l5-3v10l-5-3',
  audio: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  pdf: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h4',
  text: 'M5 5h14M5 10h14M5 15h14M5 20h8',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  shield: 'M12 3l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3z',
  cloud: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  refresh: 'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .69.4 1.32 1.03 1.58.15.06.31.1.48.1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  database: 'M4 6c0 1.66 3.58 3 8 3s8-1.34 8-3-3.58-3-8-3-8 1.34-8 3zM4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  copy: 'M9 9h10v10H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  check: 'M5 13l4 4L19 7',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  up: 'M12 19V5M6 11l6-6 6 6',
  close: 'M6 6l12 12M18 6L6 18',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22',
};
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = 'w-4 h-4' }: { name: IconName; className?: string }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function ErrorNote({ children, onDismiss }: { children?: React.ReactNode; onDismiss?: () => void }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200">
      <span className="flex-1 min-w-0 break-words">{children}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss this message" title="Dismiss" className="shrink-0 rounded hover:text-white cursor-pointer">
          <Icon name="close" className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function Banner({ warn, children, action }: { warn?: boolean; children: React.ReactNode; action?: React.ReactNode }) {
  const colour = warn ? 'bg-amber-500/10 border-amber-400/30 text-amber-100' : 'bg-[#111115] border-white/[0.1] text-zinc-300';
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs ${colour}`}>
      <span className="min-w-0 break-words">{children}</span>
      {action}
    </div>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: React.ReactNode;
  showToggle?: boolean;
};

export function Field({ label, hint, showToggle, type, ...input }: FieldProps) {
  const id = useId();
  const canToggle = type === 'password' && (showToggle ?? true);
  const [revealed, setRevealed] = useState(false);
  const inputType = canToggle ? (revealed ? 'text' : 'password') : type;
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <label htmlFor={id} className="text-xs font-semibold text-zinc-300">{label}</label>
      <div className="relative flex items-center">
        <input
          id={id}
          type={inputType}
          className={canToggle ? `${INPUT} pr-16` : INPUT}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...input}
        />
        {canToggle && (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
            aria-pressed={revealed}
            title={revealed ? 'Hide' : 'Show'}
            className="absolute right-1.5 inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Icon name={revealed ? 'eyeOff' : 'eye'} className="w-3.5 h-3.5" />
            <span>{revealed ? 'Hide' : 'Show'}</span>
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="text-[11px] text-zinc-400">{hint}</p>}
    </div>
  );
}

export function Check({ label, checked, onChange, disabled }: {
  label: React.ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-start gap-2 text-xs text-zinc-300 cursor-pointer">
      <input type="checkbox" className="mt-0.5 w-4 h-4 shrink-0 accent-white cursor-pointer" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** Runs one request at a time and keeps its error text. Resolves to true when it worked. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (work: () => Promise<unknown>) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (err) {
      if (errorCode(err) !== 'cancelled') setError(errorText(err));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}

/** True while keys belong to a text box. Checkboxes and buttons do not count. */
export function isTyping(): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'range'].includes(el.type);
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable === true;
}

/** Grey rows while something loads. */
export function Skeleton({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-white/[0.05]">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 h-12 animate-pulse motion-reduce:animate-none" aria-hidden="true">
          <span className="w-5 h-5 rounded bg-white/[0.07]" />
          <span className="h-3 rounded bg-white/[0.07]" style={{ width: `${30 + ((i * 17) % 35)}%` }} />
          <span className="ml-auto h-3 w-12 rounded bg-white/[0.05]" />
        </div>
      ))}
    </div>
  );
}

const openDialogs: symbol[] = [];
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,audio,video,[tabindex="0"]';

export function Modal({ title, onClose, children, wide, locked }: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  /** No closing while a request is running. */
  locked?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = () => {
    if (!locked) onClose();
  };
  const latestClose = useRef(close);
  latestClose.current = close;

  useEffect(() => {
    const self = Symbol('dialog');
    const before = document.activeElement as HTMLElement | null;
    openDialogs.push(self);
    (box.current?.querySelector<HTMLElement>('[data-autofocus]') || box.current)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== self) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        latestClose.current();
      } else if (event.key === 'Tab' && box.current) {
        const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        const current = document.activeElement as HTMLElement;
        const leaving = current === (event.shiftKey ? all[0] : all[all.length - 1]);
        const outside = !box.current.contains(current) || (event.shiftKey && current === box.current);
        if (!all.length || leaving || outside) {
          event.preventDefault();
          (event.shiftKey ? all[all.length - 1] : all[0])?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      openDialogs.splice(openDialogs.indexOf(self), 1);
      if (before?.isConnected) before.focus();
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`neu-card w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} max-h-[92vh] rounded-2xl bg-[#111115] border border-white/[0.12] shadow-2xl flex flex-col focus:outline-none`}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-white/[0.07]">
          <h2 id={titleId} className="text-base font-bold text-white truncate" title={title}>{title}</h2>
          <button
            type="button"
            onClick={close}
            disabled={locked}
            aria-label="Close"
            title="Close"
            className="w-8 h-8 shrink-0 rounded-lg bg-[#16161c] border border-white/[0.1] text-zinc-400 hover:text-white disabled:opacity-50 flex items-center justify-center cursor-pointer"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto min-h-0 flex flex-col gap-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose, busy, error }: {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  error?: string | null;
}) {
  return (
    <Modal title={title} onClose={onClose} locked={busy}>
      <div className="text-sm text-zinc-300 break-words flex flex-col gap-2">{children}</div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" data-autofocus className={SECONDARY} onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className={DANGER} onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}

/** Small form with one text box (new folder, rename). */
export function NameDialog({ title, label, initial = '', selectTo, submitLabel, onSubmit, onClose }: {
  title: string;
  label: string;
  initial?: string;
  /** Selects only the start of the name, so the extension survives typing. */
  selectTo?: number;
  submitLabel: string;
  onSubmit: (name: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const { busy, error, run } = useAction();
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    if (await run(() => onSubmit(name.trim()))) onClose();
  };
  return (
    <Modal title={title} onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={label} data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={255} autoComplete="off" dir="auto" onFocus={(e) => e.target.setSelectionRange(0, selectTo ?? e.target.value.length)} />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <button type="button" className={SECONDARY} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={busy || !name.trim() || name === initial}>
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Tries an action; when the file list is not backed up yet, asks before forcing it. */
export function useForce() {
  const [ask, setAsk] = useState<{ message: string; answer: (yes: boolean) => void } | null>(null);
  const attempt = useCallback(async <T,>(action: (force: boolean) => Promise<T>): Promise<T> => {
    try {
      return await action(false);
    } catch (err) {
      if (errorCode(err) !== 'unsaved') throw err;
      const yes = await new Promise<boolean>((answer) => setAsk({ message: errorText(err), answer }));
      setAsk(null);
      if (!yes) throw new DriveApiError('Stopped.', 'cancelled');
      return action(true);
    }
  }, []);
  const dialog = ask && (
    <ConfirmDialog title="Your latest changes are not backed up" confirmLabel="Continue anyway" onConfirm={() => ask.answer(true)} onClose={() => ask.answer(false)}>
      <p>{ask.message}</p>
      <p>If you continue, the newest changes to your file list (names and folders) are lost. Files in Telegram are not deleted.</p>
    </ConfirmDialog>
  );
  return { attempt, dialog };
}
