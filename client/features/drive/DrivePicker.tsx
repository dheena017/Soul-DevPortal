import React, { useEffect, useState } from 'react';
import { driveApi, errorCode, errorText } from './driveApi';
import type { DriveChannel, DriveStatus } from './driveTypes';
import { ErrorNote, Field, Skeleton, PRIMARY, SECONDARY, useAction, useForce } from './driveUi';
import { isActive } from './driveUtils';
import { uploads, useUploads } from './uploadStore';

/** Choose one of the user's private channels, or make a new one. */
export default function DrivePicker({ onStatus }: { onStatus: (status: DriveStatus) => void }) {
  const [channels, setChannels] = useState<DriveChannel[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [title, setTitle] = useState('');
  const [lockedId, setLockedId] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const { attempt, dialog } = useForce();
  const uploading = useUploads().some((item) => isActive(item.status));

  useEffect(() => {
    const stop = new AbortController();
    setLoadError(null);
    driveApi
      .channels(stop.signal)
      .then((answer) => setChannels(answer.items))
      .catch((err) => {
        if (!stop.signal.aborted) setLoadError(errorText(err));
      });
    return () => stop.abort();
  }, [reload]);

  const finish = (status: DriveStatus) => {
    onStatus(status);
    setReload((n) => n + 1);
  };

  const select = (id: string, secret?: string) =>
    run(async () => {
      try {
        const status = await uploads.leaveDrive<DriveStatus>(() => attempt((force) => driveApi.selectChannel(id, force, secret)));
        setLockedId(null);
        finish(status);
      } catch (err) {
        if (errorCode(err) !== 'locked' || secret) throw err;
        setLockedId(id);
      }
    });

  const create = (event: React.FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    void run(async () => {
      const status = await uploads.leaveDrive<DriveStatus>(() => attempt((force) => driveApi.createChannel(name, force)));
      setTitle('');
      finish(status);
    });
  };

  const unlock = (event: React.FormEvent) => {
    event.preventDefault();
    const secret = password;
    setPassword('');
    if (lockedId) void select(lockedId, secret);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-300">A drive is a private Telegram channel that only you can see. Pick one you already have, or make a new one.</p>
      {uploading && <p className="text-xs text-amber-200">Files are still uploading. Changing the drive stops them.</p>}
      <form onSubmit={create} className="flex flex-col gap-3">
        <Field label="Name for a new drive" placeholder="My files" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={128} autoComplete="off" />
        <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !title.trim()}>{busy ? 'Please wait…' : 'Create drive'}</button>
      </form>

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold text-zinc-300">Your private channels</h3>
        {loadError ? (
          <div className="flex flex-col items-start gap-2">
            <ErrorNote>{loadError}</ErrorNote>
            <button type="button" className={SECONDARY} onClick={() => setReload((n) => n + 1)}>Try again</button>
          </div>
        ) : !channels ? (
          <div className="rounded-xl border border-white/[0.08] overflow-hidden"><Skeleton rows={3} label="Loading your channels" /></div>
        ) : !channels.length ? (
          <p className="text-xs text-zinc-400">You have no private channels yet. Type a name above to make your first drive.</p>
        ) : (
          <ul className="max-h-64 overflow-y-auto rounded-xl border border-white/[0.08] divide-y divide-white/[0.06]">
            {channels.map((channel) => (
              <li key={channel.id} className="flex flex-col gap-3 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-zinc-100 truncate" title={channel.title}>{channel.title}</span>
                  {channel.is_current ? (
                    <span className="text-xs text-emerald-300 shrink-0">In use</span>
                  ) : (
                    <button type="button" className={`${SECONDARY} shrink-0`} disabled={busy} aria-label={`Use ${channel.title}`} onClick={() => void select(channel.id)}>Use</button>
                  )}
                </div>
                {lockedId === channel.id && (
                  <form onSubmit={unlock} className="flex flex-col gap-3">
                    <Field label="Encryption password of this drive" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} hint="The file list of this drive is encrypted." />
                    <button type="submit" className={`${PRIMARY} self-start`} disabled={busy || !password}>Open drive</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
      {dialog}
    </div>
  );
}
