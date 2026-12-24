import React, { useEffect, useState } from 'react';
import { driveApi, errorCode, errorText } from './driveApi';
import { estimateParts, formatDate, formatSize, passwordStrength, plural, SYNC_LABEL } from './driveUtils';
import type { DriveChat, DriveMountStatus, DriveStatus, SyncSchedule } from './driveTypes';
import { AccountActions } from './SetupSteps';
import DrivePicker from './DrivePicker';
import { Check, ConfirmDialog, DANGER, ErrorNote, Field, Icon, type IconName, Modal, PRIMARY, SECONDARY, useAction } from './driveUi';

interface Props {
  status: DriveStatus;
  onStatus: (status: DriveStatus) => void;
}

export type SettingsTab = 'overview' | 'mount' | 'backup' | 'security' | 'import' | 'storage' | 'account';

const MIN_PASSWORD = 8;
const CHAT_KIND = { saved: 'Saved Messages', user: 'Person', group: 'Group', channel: 'Channel' };
const PART_PRESETS = [50, 100, 250, 500, 1000, 1900];
const IMPORT_PRESETS = [25, 50, 100, 250, 500];
const SAMPLE_SIZES_MB = [500, 1024, 2048, 4096];
const SYNC_SCHEDULES: { value: SyncSchedule; label: string }[] = [
  { value: 'off', label: 'Off (manual & on change)' },
  { value: '5m', label: 'Every 5 minutes' },
  { value: '15m', label: 'Every 15 minutes' },
  { value: '30m', label: 'Every 30 minutes' },
  { value: '1h', label: 'Every hour' },
  { value: '6h', label: 'Every 6 hours' },
  { value: '24h', label: 'Daily (every 24 hours)' },
];

const TABS: { id: SettingsTab; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'info' },
  { id: 'mount', label: 'Windows Drive', icon: 'folder' },
  { id: 'backup', label: 'Backup & Sync', icon: 'refresh' },
  { id: 'security', label: 'Security', icon: 'shield' },
  { id: 'import', label: 'Import', icon: 'download' },
  { id: 'storage', label: 'Storage', icon: 'database' },
  { id: 'account', label: 'Account', icon: 'user' },
];

function StatusPill({ tone, children }: { tone: 'ok' | 'warn' | 'muted' | 'info'; children: React.ReactNode }) {
  const styles = {
    ok: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200',
    warn: 'bg-amber-500/15 border-amber-400/30 text-amber-200',
    info: 'bg-white/[0.08] border-white/[0.14] text-zinc-200',
    muted: 'bg-white/[0.05] border-white/[0.1] text-zinc-300',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${styles[tone]}`}>
      {children}
    </span>
  );
}

function Panel({ title, description, badge, children }: {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/[0.07]">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white">{title}</h3>
          {description && <p className="text-xs text-zinc-400 mt-0.5">{description}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

function StatCard({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: string }) {
  return (
    <div className="p-3 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-1 min-w-0">
      <span className="text-[11px] font-medium text-zinc-400">{label}</span>
      <span className={`text-sm font-bold truncate tabular-nums ${tone || 'text-white'}`}>{value}</span>
      {hint && <span className="text-[11px] text-zinc-500 truncate">{hint}</span>}
    </div>
  );
}

export function UnlockForm({ onStatus }: Pick<Props, 'onStatus'>) {
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const secret = password;
    setPassword('');
    void run(async () => onStatus(await driveApi.unlock(secret, remember)));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 w-full max-w-md">
      <Field label="Encryption password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <Check label="Stay unlocked on this computer" checked={remember} onChange={setRemember} />
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !password}>{busy ? 'Unlocking…' : 'Unlock'}</button>
    </form>
  );
}

/** New password typed twice: turns encryption on, or changes the password. */
function NewPasswordForm({ onStatus, change }: Pick<Props, 'onStatus'> & { change?: boolean }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [remember, setRemember] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [saved, setSaved] = useState(false);
  const { busy, error, setError, run } = useAction();
  const strength = passwordStrength(next);
  const barColors = ['bg-zinc-700', 'bg-rose-400', 'bg-amber-400', 'bg-zinc-200', 'bg-emerald-400'];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaved(false);
    if ([...next].length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (next !== again) return setError('The two passwords are not the same.');
    const [oldSecret, secret] = [current, next];
    setCurrent('');
    setNext('');
    setAgain('');
    const ok = await run(async () =>
      onStatus(await (change ? driveApi.changePassword(oldSecret, secret) : driveApi.enableEncryption(secret, remember)))
    );
    setSaved(ok);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 max-w-md p-4 rounded-xl bg-[#09090c] border border-white/[0.08]">
      <p className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
        Keep this password somewhere safe. If you lose it, nobody can recover your encrypted files.
      </p>
      {change && <Field label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />}
      <div className="flex flex-col gap-1.5">
        <Field label="New password" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} hint={`At least ${MIN_PASSWORD} characters.`} />
        {next && (
          <div className="flex items-center gap-2" aria-live="polite">
            <div className="flex-1 grid grid-cols-4 gap-1 h-1">
              {[1, 2, 3, 4].map((step) => (
                <span key={step} className={`rounded-full ${step <= strength.score ? barColors[strength.score] : 'bg-white/[0.08]'}`} />
              ))}
            </div>
            <span className={`text-[11px] font-semibold ${strength.tone}`}>{strength.label}</span>
          </div>
        )}
      </div>
      <Field label="New password again" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      {again && next !== again && <p className="text-[11px] text-rose-300">Passwords do not match yet.</p>}
      {!change && <Check label="Stay unlocked on this computer" checked={remember} onChange={setRemember} />}
      <Check label="I understand that a lost password cannot be recovered" checked={understood} onChange={setUnderstood} />
      <ErrorNote>{error}</ErrorNote>
      {saved && <p role="status" className="text-xs text-emerald-300">Password saved.</p>}
      <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !understood || !next || !again || (change && !current)}>
        {busy ? 'Saving…' : change ? 'Change password' : 'Turn on encryption'}
      </button>
    </form>
  );
}

function Encryption({ status, onStatus }: Props) {
  const { has_vault, unlocked, encrypt_new } = status.encryption;
  const [changing, setChanging] = useState(false);
  const { busy, error, run } = useAction();

  if (!has_vault) {
    return (
      <Panel
        title="Encryption"
        description="Files are encrypted with AES-256 on this computer before they go to Telegram. Existing files stay as they are."
        badge={<StatusPill tone="muted">Not enabled</StatusPill>}
      >
        <NewPasswordForm onStatus={onStatus} />
      </Panel>
    );
  }
  if (!unlocked) {
    return (
      <Panel
        title="Encryption"
        description="This drive is locked. Unlock it to change files and to open encrypted ones."
        badge={<StatusPill tone="warn">Locked</StatusPill>}
      >
        <UnlockForm onStatus={onStatus} />
      </Panel>
    );
  }
  return (
    <Panel
      title="Encryption"
      description="Your vault is unlocked. Choose whether new uploads are encrypted before leaving this computer."
      badge={<StatusPill tone="ok">Unlocked</StatusPill>}
    >
      <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-2">
        <Check label="Encrypt new uploads automatically" checked={encrypt_new} disabled={busy} onChange={(value) => void run(async () => onStatus(await driveApi.setEncryptNew(value)))} />
        <p className="text-[11px] text-zinc-500 pl-6">
          {encrypt_new ? 'New files you upload will be encrypted with AES-256.' : 'New files will be stored without encryption.'}
        </p>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={SECONDARY} disabled={busy} onClick={() => void run(async () => onStatus(await driveApi.lock()))}>
          <Icon name="lock" className="w-3.5 h-3.5" /> Lock now
        </button>
        <button type="button" className={SECONDARY} aria-expanded={changing} onClick={() => setChanging(!changing)}>
          {changing ? 'Hide password form' : 'Change password'}
        </button>
      </div>
      {changing && <NewPasswordForm onStatus={onStatus} change />}
    </Panel>
  );
}

function PartSize({ status, onStatus }: Props) {
  const saved = String(status.settings.part_size_mb);
  const savedCacheMb = String(status.settings.preview_cache_mb ?? 512);
  const [value, setValue] = useState(saved);
  const [cacheMb, setCacheMb] = useState(savedCacheMb);
  const [savedNote, setSavedNote] = useState(false);
  const [cacheNote, setCacheNote] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  useEffect(() => {
    setCacheMb(savedCacheMb);
  }, [savedCacheMb]);

  const numeric = Number(value);
  const valid = Number.isInteger(numeric) && numeric >= 1 && numeric <= 1900;
  const cacheNumeric = Number(cacheMb);
  const cacheValid = Number.isInteger(cacheNumeric) && cacheNumeric >= 0 && cacheNumeric <= 10240;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavedNote(false);
    if (!valid) return setError('Choose a whole number from 1 to 1900.');
    const ok = await run(async () => onStatus(await driveApi.savePartSize(numeric)));
    setSavedNote(ok);
  };

  const saveCache = async () => {
    setCacheNote(null);
    if (!cacheValid) return setError('Preview cache limit must be a whole number from 0 to 10240 MB.');
    const ok = await run(async () => onStatus(await driveApi.saveSettings({ preview_cache_mb: cacheNumeric })));
    if (ok) setCacheNote('Preview cache limit saved.');
  };

  const clearCache = async () => {
    setCacheNote(null);
    const ok = await run(async () => {
      const res = await driveApi.clearPreviewCache();
      onStatus(res.status);
    });
    if (ok) setCacheNote('Preview cache cleared.');
  };

  const cacheStats = status.preview_cache;

  return (
    <Panel
      title="Large file splitting & preview cache"
      description="Telegram limits each uploaded file part to under 2 GB. Larger files are split into chunks of this size and rejoined automatically on download."
      badge={<StatusPill tone="info">{saved} MB chunks</StatusPill>}
    >
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-zinc-300">Quick presets</span>
        <div className="flex flex-wrap gap-2">
          {PART_PRESETS.map((preset) => {
            const active = Number(value) === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setValue(String(preset));
                  setSavedNote(false);
                  setError(null);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-[#09090c] border-white/[0.1] text-zinc-300 hover:text-white hover:border-white/[0.25]'
                }`}
              >
                {preset >= 1000 ? `${(preset / 1000).toFixed(preset % 1000 === 0 ? 0 : 1)} GB` : `${preset} MB`}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3 max-w-md">
        <Field label="Custom part size in MB" type="number" min={1} max={1900} step={1} required value={value} onChange={(e) => { setValue(e.target.value); setSavedNote(false); }} hint="Only new uploads use this size. Existing files keep their parts." />
        <ErrorNote>{error}</ErrorNote>
        {savedNote && <p role="status" className="text-xs text-emerald-300">Part size saved.</p>}
        <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || value === saved}>{busy ? 'Saving…' : 'Save part size'}</button>
      </form>

      {valid && (
        <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-2">
          <span className="text-xs font-semibold text-zinc-300">Estimated Telegram messages per upload</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SAMPLE_SIZES_MB.map((sampleMb) => (
              <div key={sampleMb} className="p-2 rounded-lg bg-[#111115] border border-white/[0.06]">
                <div className="text-[11px] text-zinc-400">{sampleMb >= 1024 ? `${sampleMb / 1024} GB file` : `${sampleMb} MB file`}</div>
                <div className="text-xs font-bold text-zinc-100 tabular-nums">{plural(estimateParts(sampleMb, numeric), 'part')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-white">Preview cache</h4>
            <p className="text-[11px] text-zinc-400">
              {cacheStats
                ? `${formatSize(cacheStats.bytes)} used across ${plural(cacheStats.files, 'file')} (limit ${cacheStats.limit_mb} MB)`
                : 'Caches small previews locally for faster loading.'}
            </p>
          </div>
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => void clearCache()}>
            Clear cache
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[180px] max-w-xs">
            <Field
              label="Max preview cache (MB, 0 = off)"
              type="number"
              min={0}
              max={10240}
              step={1}
              value={cacheMb}
              onChange={(e) => {
                setCacheMb(e.target.value);
                setCacheNote(null);
              }}
            />
          </div>
          <button type="button" className={PRIMARY} disabled={busy || cacheMb === savedCacheMb} onClick={() => void saveCache()}>
            Save limit
          </button>
        </div>
        {cacheNote && <p role="status" className="text-xs text-emerald-300">{cacheNote}</p>}
      </div>
    </Panel>
  );
}

function Backup({ status, onStatus }: Props) {
  const { state, last_saved_at, message } = status.sync;
  const [choice, setChoice] = useState<'remote' | 'local' | null>(null);
  const [channelSyncNote, setChannelSyncNote] = useState<string | null>(null);
  const [scheduleNote, setScheduleNote] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();
  const open = (next: 'remote' | 'local') => {
    setError(null);
    setChoice(next);
  };
  // The other computer may have turned on encryption: then its password is asked once.
  const [needsPassword, setNeedsPassword] = useState<'remote' | 'merge' | null>(null);
  const [otherPassword, setOtherPassword] = useState('');
  const syncWith = async (how: 'remote' | 'local' | 'merge', password?: string) => {
    try {
      onStatus(await driveApi.sync(how, password));
      setNeedsPassword(null);
    } catch (err) {
      if (errorCode(err) === 'locked' && how !== 'local') {
        setChoice(null);
        setNeedsPassword(how);
        if (password) throw err;
        return;
      }
      throw err;
    }
  };
  const resolve = async () => {
    if (await run(() => syncWith(choice!))) setChoice(null);
  };
  const smartMerge = () => void run(() => syncWith('merge'));
  const sendPassword = (event: React.FormEvent) => {
    event.preventDefault();
    const secret = otherPassword;
    setOtherPassword('');
    if (needsPassword) void run(() => syncWith(needsPassword, secret));
  };
  const updateSchedule = async (value: SyncSchedule) => {
    setScheduleNote(null);
    const ok = await run(async () => onStatus(await driveApi.saveSettings({ sync_schedule: value })));
    if (ok) setScheduleNote('Auto-sync schedule saved.');
  };
  const syncChannels = async () => {
    setChannelSyncNote(null);
    await run(async () => {
      const res = await driveApi.syncFolderChannels();
      onStatus(res.status);
      setChannelSyncNote(
        `Synced: +${res.created_folders} folders from Telegram, +${res.created_channels} channels created.`
      );
    });
  };

  const pillTone = state === 'saved' ? 'ok' : state === 'error' || state === 'conflict' ? 'warn' : 'info';
  const scheduleValue = status.settings.sync_schedule || 'off';

  return (
    <Panel
      title="Index backup & sync"
      description="Your file list (names, folders, sizes, and metadata) is backed up inside your Telegram channel so you can open the same drive on another computer."
      badge={<StatusPill tone={pillTone}>{SYNC_LABEL[state]}</StatusPill>}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <StatCard label="Sync status" value={SYNC_LABEL[state]} tone={state === 'error' || state === 'conflict' ? 'text-amber-200' : state === 'saved' ? 'text-emerald-300' : 'text-zinc-200'} />
        <StatCard label="Last backed up" value={last_saved_at ? formatDate(last_saved_at) : 'Not saved yet'} />
      </div>
      {message && <p className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 break-words">{message}</p>}
      {state === 'conflict' ? (
        <div className="flex flex-col gap-3">
          <div className="p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.14] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-zinc-200">Smart merge (recommended)</h4>
              <p className="text-[11px] text-zinc-400">Combines both computers’ additions without losing files from either side.</p>
            </div>
            <button type="button" className={PRIMARY} disabled={busy} onClick={smartMerge}>
              {busy ? 'Merging…' : 'Merge both lists'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.1] flex flex-col gap-2">
              <h4 className="text-xs font-bold text-white">Other computer’s list</h4>
              <p className="text-[11px] text-zinc-400 flex-1">Replaces this computer’s file list with the newer backup found in Telegram.</p>
              <button type="button" className={SECONDARY} onClick={() => open('remote')}>Use the other computer’s list</button>
            </div>
            <div className="p-3.5 rounded-xl bg-[#09090c] border border-rose-400/25 flex flex-col gap-2">
              <h4 className="text-xs font-bold text-white">This computer’s list</h4>
              <p className="text-[11px] text-zinc-400 flex-1">Overwrites the backup in Telegram with the file list currently on this computer.</p>
              <button type="button" className={DANGER} onClick={() => open('local')}>Keep this computer’s list</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={busy || state === 'saving'} onClick={() => void run(async () => onStatus(await driveApi.sync()))}>
            <Icon name="refresh" className="w-3.5 h-3.5" />
            {busy || state === 'saving' ? 'Backing up…' : 'Back up now'}
          </button>
          <button type="button" className={SECONDARY} disabled={busy || status.phase !== 'ready'} onClick={() => void syncChannels()}>
            Sync folders with channels
          </button>
        </div>
      )}
      <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-2 max-w-md">
        <label htmlFor="drive-sync-schedule" className="text-xs font-semibold text-zinc-300">Auto-sync schedule</label>
        <select
          id="drive-sync-schedule"
          value={scheduleValue}
          disabled={busy}
          onChange={(e) => void updateSchedule(e.target.value as SyncSchedule)}
          className="h-10 px-3 rounded-xl bg-[#111115] border border-white/[0.12] text-sm text-zinc-100 focus:outline-none focus:border-zinc-400 cursor-pointer"
        >
          {SYNC_SCHEDULES.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
        {scheduleNote && <p role="status" className="text-xs text-emerald-300">{scheduleNote}</p>}
      </div>
      {channelSyncNote && <p role="status" className="text-xs text-emerald-300">{channelSyncNote}</p>}
      {needsPassword && (
        <form onSubmit={sendPassword} className="flex flex-col gap-3 max-w-md p-3.5 rounded-xl bg-[#09090c] border border-amber-400/30">
          <p className="text-xs text-amber-100">The other computer encrypted this drive. Enter its encryption password to {needsPassword === 'merge' ? 'merge the lists' : 'use its list'}.</p>
          <Field label="Encryption password of the other computer" type="password" autoComplete="current-password" autoFocus value={otherPassword} onChange={(e) => setOtherPassword(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={PRIMARY} disabled={busy || !otherPassword}>{busy ? 'Checking…' : 'Continue'}</button>
            <button type="button" className={SECONDARY} disabled={busy} onClick={() => setNeedsPassword(null)}>Cancel</button>
          </div>
        </form>
      )}
      {!choice && <ErrorNote>{error}</ErrorNote>}
      {choice && (
        <ConfirmDialog title={choice === 'remote' ? 'Use the other list?' : 'Keep this list?'} confirmLabel={choice === 'remote' ? 'Use the other list' : 'Keep this list'} onConfirm={() => void resolve()} onClose={() => setChoice(null)} busy={busy} error={error}>
          <p>{choice === 'remote' ? 'Changes made only on this computer are lost from the list.' : 'Changes made only on the other computer are lost from the list.'}</p>
        </ConfirmDialog>
      )}
    </Panel>
  );
}

function ImportFiles({ status, onStatus, folder }: Props & { folder: { id: string; name: string } }) {
  const [text, setText] = useState('');
  const [chats, setChats] = useState<DriveChat[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setPicked] = useState<DriveChat | null>(null);
  const [limit, setLimit] = useState('100');
  const [sortCategories, setSortCategories] = useState(true);
  const { busy, error, setError, run } = useAction();
  const { state, done, total, skipped, message } = status.import;
  const running = state === 'running';
  const online = status.phase === 'ready';
  const progress = total ? Math.min(100, Math.round((done / total) * 100)) : 0;

  useEffect(() => {
    if (running || !online) return;
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadError(null);
      driveApi
        .chats(text.trim(), stop.signal)
        .then((answer) => setChats(answer.items))
        .catch((err) => {
          if (!stop.signal.aborted) setLoadError(errorText(err));
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [text, running, online]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const count = Number(limit);
    if (!picked) return setError('Choose a chat first.');
    if (!Number.isInteger(count) || count < 1 || count > 5000) return setError('Choose a number of files from 1 to 5000.');
    void run(async () => onStatus(await driveApi.startImport(picked.id, folder.id, count, sortCategories)));
  };

  return (
    <Panel
      title="Import from a Telegram chat"
      description={`Index files already sent in a chat into “${folder.name || 'My files'}” without downloading them first. Imported files are not encrypted.`}
      badge={running ? <StatusPill tone="info">Running</StatusPill> : state === 'done' ? <StatusPill tone="ok">Finished</StatusPill> : undefined}
    >
      {!online && (
        <p role="status" className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
          Connect to Telegram to browse chats and import files.
        </p>
      )}
      {state !== 'idle' && (
        <div className="p-3 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-2" role="status">
          <p className="text-xs text-zinc-200">
            {running ? 'Importing: ' : state === 'done' ? 'Import finished: ' : 'Import stopped: '}
            {done}{running && total ? ` of ${total}` : ''} added{status.import.duplicates ? `, ${status.import.duplicates} already in the drive` : ''}{skipped ? `, ${skipped} skipped` : ''}.{message ? ` ${message}` : ''}
          </p>
          {running && total ? (
            <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div className="h-full bg-zinc-200 transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>
      )}
      {running ? (
        <button type="button" className={`${SECONDARY} self-start`} disabled={busy} onClick={() => void run(async () => onStatus(await driveApi.cancelImport()))}>Stop import</button>
      ) : online ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label="Find a chat" type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search channels, groups, or Saved Messages" />
          <div className="max-h-52 overflow-y-auto rounded-xl bg-[#09090c] border border-white/[0.08]" role="radiogroup" aria-label="Chats">
            {loadError ? (
              <div className="p-3"><ErrorNote>{loadError}</ErrorNote></div>
            ) : !chats ? (
              <p role="status" className="p-3 text-xs text-zinc-400">Loading chats…</p>
            ) : !chats.length ? (
              <p className="p-3 text-xs text-zinc-400">No chats found.</p>
            ) : (
              chats.map((chat) => {
                const selected = picked?.id === chat.id;
                return (
                  <label key={chat.id} className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer border-b border-white/[0.04] last:border-0 ${selected ? 'bg-white/[0.07] text-white' : 'text-zinc-200 hover:bg-white/[0.04]'}`}>
                    <input type="radio" name="drive-import-chat" className="accent-white" checked={selected} onChange={() => setPicked(chat)} />
                    <span className="truncate flex-1">{chat.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 shrink-0">{CHAT_KIND[chat.kind]}</span>
                  </label>
                );
              })
            )}
          </div>
          {picked && <p className="text-xs text-zinc-200">Selected: {picked.title}</p>}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-zinc-300">Newest files to import</span>
            <div className="flex flex-wrap gap-2">
              {IMPORT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLimit(String(preset))}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                    Number(limit) === preset ? 'bg-white text-zinc-950 border-white' : 'bg-[#09090c] border-white/[0.1] text-zinc-300 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="max-w-xs"><Field label="Custom count (1–5000)" type="number" min={1} max={5000} step={1} required value={limit} onChange={(e) => setLimit(e.target.value)} /></div>
          </div>
          <Check
            label="Sort imported files into category folders (Photos, Videos, Music, Documents, Programs, Archives, Other)"
            checked={sortCategories}
            onChange={setSortCategories}
          />
          <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !picked || !limit}>{busy ? 'Starting…' : 'Start import'}</button>
        </form>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </Panel>
  );
}

function MountPanel({ status }: { status: DriveStatus }) {
  const [mount, setMount] = useState<DriveMountStatus | null>(null);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [letter, setLetter] = useState('T');
  const [label, setLabel] = useState(status.drive?.title || 'Telegram Drive');
  const [cacheMode, setCacheMode] = useState<'off' | 'full'>('off');
  const [cacheSizeGb, setCacheSizeGb] = useState('10');
  const [cacheDir, setCacheDir] = useState(status.settings.cache_dir || '');
  const { busy, error, run } = useAction();

  useEffect(() => {
    const stop = new AbortController();
    setLoadError(null);
    driveApi
      .mountStatus(stop.signal)
      .then((info) => {
        setMount(info);
        setLetter(info.letter || (info.free_letters.includes(info.preferred_letter) ? info.preferred_letter : info.free_letters[0] || 'T'));
        setCacheMode(info.cache_mode || 'off');
        if (info.cache_size_gb) setCacheSizeGb(String(info.cache_size_gb));
        if (info.cache_dir && !status.settings.cache_dir) setCacheDir(info.cache_dir);
        if (info.label) setLabel(info.label);
      })
      .catch((err) => {
        if (!stop.signal.aborted) setLoadError(errorText(err));
      });
    return () => stop.abort();
  }, [status.settings.cache_dir, reload]);

  const doMount = () =>
    void run(async () => {
      const size = Math.max(1, Math.min(500, Number(cacheSizeGb) || 10));
      const next = await driveApi.mount({
        letter,
        label: label.trim() || 'Telegram Drive',
        cache_mode: cacheMode,
        cache_size_gb: size,
        cache_dir: cacheDir.trim() || undefined,
      });
      setMount(next);
    });
  const doUnmount = () =>
    void run(async () => {
      setMount(await driveApi.unmount());
    });

  // The chosen letter stays in the list, or the box would show another one than the button.
  const letters = [...new Set([...(mount?.free_letters || []), letter])].sort();
  const fullModeReady = Boolean(mount?.winfsp_installed && mount?.rclone_installed);

  return (
    <Panel
      title="Windows File Explorer drive"
      description="Mount this Telegram Drive as a virtual drive letter (reports 1 PB space so Windows treats it as unlimited)."
      badge={
        mount?.mounted ? (
          <StatusPill tone="ok">Mounted {mount.letter}:</StatusPill>
        ) : (
          <StatusPill tone="muted">Not mounted</StatusPill>
        )
      }
    >
      {loadError ? (
        <div className="flex flex-col items-start gap-2">
          <ErrorNote>{loadError}</ErrorNote>
          <button type="button" className={SECONDARY} onClick={() => setReload((n) => n + 1)}>Try again</button>
        </div>
      ) : !mount ? (
        <p role="status" className="text-xs text-zinc-400">Checking Windows mount tools…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatCard
              label="WinFsp driver"
              value={mount.winfsp_installed ? 'Installed' : 'Not installed'}
              tone={mount.winfsp_installed ? 'text-emerald-300' : 'text-amber-300'}
              hint={mount.winfsp_installed ? 'Ready for virtual drive' : 'Install from winfsp.dev'}
            />
            <StatCard
              label="rclone"
              value={mount.rclone_installed ? 'Installed' : 'Not found'}
              tone={mount.rclone_installed ? 'text-emerald-300' : 'text-amber-300'}
              hint={mount.rclone_installed ? mount.rclone_path || 'Found in PATH' : 'winget install Rclone.Rclone'}
            />
          </div>

          {!fullModeReady && !mount.mounted && (
            <div className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 flex flex-col gap-1">
              <span>
                Full mode needs both <strong>WinFsp</strong> and <strong>rclone</strong>. Without them, Drive falls back to Windows WebClient (<strong>50 MB per file limit</strong>).
              </span>
              {!mount.rclone_installed && (
                <span className="font-mono text-[11px] text-amber-200">winget install Rclone.Rclone</span>
              )}
            </div>
          )}

          {mount.message && (
            <p role="status" className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 break-words">
              {mount.message}
            </p>
          )}

          {mount.mounted ? (
            <div className="p-3.5 rounded-xl bg-[#09090c] border border-emerald-400/25 flex flex-col gap-2">
              <p className="text-xs text-emerald-200 font-semibold">
                Drive is mounted at <span className="font-mono">{mount.letter}:\</span> ({mount.mode === 'rclone' ? 'rclone + WinFsp' : 'Windows WebClient'})
              </p>
              <p className="text-[11px] text-zinc-400">
                Open File Explorer and go to This PC → <span className="font-mono text-zinc-200">{mount.letter}:</span>. Unmount cleanly before closing or unplugging.
              </p>
              <button type="button" className={`${DANGER} self-start`} disabled={busy} onClick={doUnmount}>
                {busy ? 'Unmounting…' : `Unmount ${mount.letter}:`}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 max-w-md">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="drive-mount-letter" className="text-xs font-semibold text-zinc-300">Drive letter</label>
                <select
                  id="drive-mount-letter"
                  value={letter}
                  onChange={(e) => setLetter(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[#09090c] border border-white/[0.12] text-sm text-zinc-100 focus:outline-none focus:border-zinc-400 cursor-pointer"
                >
                  {letters.map((item) => (
                    <option key={item} value={item}>{item}:</option>
                  ))}
                </select>
                <p className="text-[11px] text-zinc-400">Defaults to T: (auto-picks the next free letter if busy).</p>
              </div>
              <Field label="Drive label in File Explorer" value={label} maxLength={64} onChange={(e) => setLabel(e.target.value)} />
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-zinc-300">Upload / cache mode</span>
                <label className="flex items-start gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input type="radio" name="drive-cache-mode" className="mt-0.5 accent-white" checked={cacheMode === 'off'} onChange={() => setCacheMode('off')} />
                  <span><strong>Direct upload (recommended)</strong> — no disk cache, saves C: drive space.</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input type="radio" name="drive-cache-mode" className="mt-0.5 accent-white" checked={cacheMode === 'full'} onChange={() => setCacheMode('full')} />
                  <span><strong>Disk cache</strong> — keeps local copies for faster repeat reads and in-place editing.</span>
                </label>
                {cacheMode === 'full' && (
                  <div className="pl-6 flex flex-col gap-2.5 pt-1">
                    <Field
                      label="Cache size limit (GB)"
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      value={cacheSizeGb}
                      onChange={(e) => setCacheSizeGb(e.target.value)}
                    />
                    <Field
                      label="Custom cache folder (optional)"
                      value={cacheDir}
                      onChange={(e) => setCacheDir(e.target.value)}
                      placeholder="Default: server/data/drive/rclone-cache"
                      hint="Use another drive (e.g. D:\Tele2Drive-cache) to keep C: free."
                    />
                  </div>
                )}
              </div>
              <ErrorNote>{error}</ErrorNote>
              <button type="button" className={`${PRIMARY} self-start`} disabled={busy || !status.drive} onClick={doMount}>
                {busy ? 'Mounting…' : `Mount at ${letter}:`}
              </button>
            </div>
          )}
          {mount.mounted && <ErrorNote>{error}</ErrorNote>}
        </>
      )}
    </Panel>
  );
}

function Overview({ status, onStatus, onTab }: Props & { onTab: (tab: SettingsTab) => void }) {
  const { account, drive, stats, sync, encryption, settings, phase } = status;
  const online = phase === 'ready';
  const encLabel = !encryption.has_vault ? 'Off' : encryption.unlocked ? 'Unlocked' : 'Locked';
  const encTone = !encryption.has_vault ? 'text-zinc-300' : encryption.unlocked ? 'text-emerald-300' : 'text-amber-300';
  const [logLines, setLogLines] = useState<string[] | null>(null);
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const loadLog = async () => {
    setLogLoading(true);
    setLogError(null);
    try {
      const res = await driveApi.logs(60);
      setLogLines(res.lines);
    } catch (err) {
      setLogError(errorText(err));
    } finally {
      setLogLoading(false);
    }
  };

  return (
    <Panel
      title="Drive overview"
      description={`Active channel: ${drive?.title || '—'}${account ? ` · ${account.name}` : ''}`}
      badge={<StatusPill tone={online ? 'ok' : 'warn'}>{online ? 'Connected' : 'Offline'}</StatusPill>}
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard label="Files" value={stats.files} hint={plural(stats.folders, 'folder')} />
        <StatCard label="Total size" value={formatSize(stats.bytes)} hint="Across all folders" />
        <StatCard label="Backup" value={SYNC_LABEL[sync.state]} tone={sync.state === 'saved' ? 'text-emerald-300' : sync.state === 'error' || sync.state === 'conflict' ? 'text-amber-300' : 'text-zinc-200'} hint={sync.last_saved_at ? formatDate(sync.last_saved_at) : 'Not saved yet'} />
        <StatCard label="Encryption" value={encLabel} tone={encTone} hint={encryption.has_vault && encryption.encrypt_new ? 'Encrypting new uploads' : 'Optional AES-256'} />
        <StatCard label="Part size" value={`${settings.part_size_mb} MB`} hint="For large uploads" />
        <StatCard label="Connection" value={online ? 'Ready' : 'Offline'} tone={online ? 'text-emerald-300' : 'text-amber-300'} hint={account?.phone_masked || 'Telegram session'} />
      </div>
      <ErrorNote>{error || logError}</ErrorNote>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className={PRIMARY} disabled={busy || !online || sync.state === 'saving'} onClick={() => void run(async () => onStatus(await driveApi.sync()))}>
          <Icon name="refresh" className="w-3.5 h-3.5" /> {busy ? 'Backing up…' : 'Back up now'}
        </button>
        <button type="button" className={SECONDARY} onClick={() => onTab('security')}>
          <Icon name="shield" className="w-3.5 h-3.5" /> Security settings
        </button>
        <button type="button" className={SECONDARY} onClick={() => onTab('import')}>
          <Icon name="download" className="w-3.5 h-3.5" /> Import from chat
        </button>
        <button type="button" className={SECONDARY} onClick={() => onTab('account')}>
          <Icon name="user" className="w-3.5 h-3.5" /> Switch drive
        </button>
        <button type="button" className={SECONDARY} disabled={logLoading} onClick={() => void loadLog()}>
          {logLoading ? 'Loading log…' : logLines ? 'Refresh log' : 'View activity log'}
        </button>
      </div>
      {logLines && (
        <div className="p-3 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-semibold text-zinc-300">Activity log</span>
            <span>{logLines.length} lines</span>
          </div>
          <pre className="max-h-40 overflow-auto text-[11px] font-mono text-zinc-300 whitespace-pre-wrap break-words">
            {logLines.length ? logLines.join('\n') : 'No log entries yet.'}
          </pre>
        </div>
      )}
    </Panel>
  );
}

function Account({ status, onStatus }: Props) {
  const [switching, setSwitching] = useState(false);
  const online = status.phase === 'ready';
  const { account, drive, stats } = status;
  const initial = (account?.name || 'T').trim().charAt(0).toUpperCase();

  return (
    <Panel title="Drive and account" description="Manage your active Telegram channel, session, and API key.">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-white/[0.08] border border-white/[0.14] text-zinc-200 flex items-center justify-center font-bold text-sm shrink-0">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{account?.name || 'Not signed in'}</p>
            <p className="text-xs text-zinc-400 truncate">
              {[account?.username ? `@${account.username.replace(/^@/, '')}` : null, account?.phone_masked].filter(Boolean).join(' · ') || 'No account details'}
            </p>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#09090c] border border-white/[0.08] flex flex-col justify-center min-w-0">
          <span className="text-[11px] text-zinc-400">Active drive channel</span>
          <p className="text-sm font-bold text-white truncate">{drive?.title || 'None selected'}</p>
          <p className="text-xs text-zinc-500">{plural(stats.files, 'file')} · {plural(stats.folders, 'folder')} · {formatSize(stats.bytes)}</p>
        </div>
      </div>

      {online && (
        <div className="flex flex-col gap-3">
          <button type="button" className={`${SECONDARY} self-start`} aria-expanded={switching} onClick={() => setSwitching(!switching)}>
            {switching ? 'Hide drive picker' : 'Switch or create drive'}
          </button>
          {switching && (
            <div className="p-4 rounded-xl bg-[#09090c] border border-white/[0.08]">
              <DrivePicker onStatus={onStatus} />
            </div>
          )}
        </div>
      )}

      <div className="p-4 rounded-xl bg-rose-500/[0.04] border border-rose-400/20 flex flex-col gap-2.5">
        <div>
          <h4 className="text-xs font-bold text-rose-200">Session & API key</h4>
          <p className="text-[11px] text-zinc-400">
            {status.api_key_saved
              ? `${status.api_key_source === 'env' ? 'API key loaded from environment' : 'API key saved on this computer'}${status.api_id_hint ? ` (api_id ${status.api_id_hint})` : ''}. `
              : ''}
            Signing out or removing your key never deletes files stored in Telegram.
          </p>
        </div>
        <AccountActions status={status} onStatus={onStatus} />
      </div>
    </Panel>
  );
}

export default function DriveSettings({ status, onStatus, folder, onClose, initialTab = 'overview' }: Props & {
  folder: { id: string; name: string };
  onClose: () => void;
  initialTab?: SettingsTab;
}) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const props = { status, onStatus };
  const online = status.phase === 'ready';

  return (
    <Modal title="Drive settings" onClose={onClose} wide>
      {!online && (
        <p role="status" className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
          Telegram is not connected, so some settings do not work right now.
        </p>
      )}
      <div className="flex flex-col md:flex-row gap-5 min-h-[22rem]">
        <nav aria-label="Settings sections" className="flex md:flex-col gap-1 overflow-x-auto md:w-48 shrink-0 pb-2 md:pb-0 md:pr-4 border-b md:border-b-0 md:border-r border-white/[0.07]">
          {TABS.map((item) => {
            const active = tab === item.id;
            const alert =
              (item.id === 'backup' && (status.sync.state === 'conflict' || status.sync.state === 'error')) ||
              (item.id === 'security' && status.encryption.has_vault && !status.encryption.unlocked);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Icon name={item.icon} className="w-3.5 h-3.5" />
                <span className="flex-1 text-left">{item.label}</span>
                {alert && <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-label="Needs attention" />}
              </button>
            );
          })}
        </nav>
        <div className="flex-1 min-w-0">
          {tab === 'overview' && <Overview {...props} onTab={setTab} />}
          {tab === 'mount' && <MountPanel status={status} />}
          {tab === 'backup' && <Backup {...props} />}
          {tab === 'security' && <Encryption {...props} />}
          {tab === 'import' && <ImportFiles {...props} folder={folder} />}
          {tab === 'storage' && <PartSize {...props} />}
          {tab === 'account' && <Account {...props} />}
        </div>
      </div>
    </Modal>
  );
}
