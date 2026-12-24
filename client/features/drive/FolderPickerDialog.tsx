import React, { useEffect, useState } from 'react';
import { driveApi, errorCode, errorText } from './driveApi';
import { plural, ROOT_ID, sortItems } from './driveUtils';
import type { DriveItem, FolderListing, OnConflict } from './driveTypes';
import { ErrorNote, Icon, INPUT, Modal, PRIMARY, SECONDARY, Skeleton, useAction } from './driveUi';
import Breadcrumbs from './Breadcrumbs';

export default function FolderPickerDialog({ mode, items, startId, onDone, onClose }: {
  mode: 'move' | 'copy';
  items: DriveItem[];
  startId: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [folderId, setFolderId] = useState(startId);
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clash, setClash] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();
  const verb = mode === 'move' ? 'Move' : 'Copy';
  const moving = new Set(items.map((item) => item.id));

  useEffect(() => {
    const stop = new AbortController();
    setNewName(null);
    setLoadError(null);
    setClash(null);
    setError(null);
    driveApi
      .list(folderId, stop.signal)
      .then(setListing)
      .catch((err) => {
        if (!stop.signal.aborted) setLoadError(errorText(err));
      });
    return () => stop.abort();
  }, [folderId, setError]);

  const submit = async (onConflict: OnConflict) => {
    setClash(null);
    let done = false;
    await run(async () => {
      try {
        await driveApi.transfer(mode, items.map((item) => item.id), folderId, onConflict);
        done = true;
      } catch (err) {
        if (errorCode(err) !== 'exists' || onConflict !== 'error') throw err;
        setClash(errorText(err));
      }
    });
    if (done) onDone();
  };

  const createFolder = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName?.trim();
    if (!name) return;
    void run(async () => {
      setFolderId((await driveApi.createFolder(folderId, name)).id);
    });
  };

  const ready = listing?.folder.id === folderId;
  const folders = listing && ready ? sortItems(listing.items.filter((item) => item.kind === 'folder'), { key: 'name', desc: false }) : [];
  const samePlace = mode === 'move' && items.every((item) => item.parent_id === folderId);

  return (
    <Modal title={`${verb} ${items.length === 1 ? `“${items[0].name}”` : plural(items.length, 'item')}`} onClose={onClose} locked={busy}>
      {listing && <Breadcrumbs crumbs={listing.breadcrumbs} onOpen={setFolderId} disabled={busy} />}
      <div className="h-56 overflow-y-auto rounded-xl border border-white/[0.08]">
        {loadError ? (
          <div className="p-3 flex flex-col items-start gap-2">
            <ErrorNote>{loadError}</ErrorNote>
            {folderId !== ROOT_ID && <button type="button" className={SECONDARY} onClick={() => setFolderId(ROOT_ID)}>Go to My files</button>}
          </div>
        ) : !ready ? (
          <Skeleton rows={4} label="Loading folders" />
        ) : !folders.length ? (
          <p className="p-3 text-xs text-zinc-400">No folders inside this one.</p>
        ) : (
          <ul>
            {folders.map((folder) => (
              <li key={folder.id}>
                <button
                  type="button"
                  disabled={busy || moving.has(folder.id)}
                  onClick={() => setFolderId(folder.id)}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm text-zinc-200 hover:bg-white/[0.05] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Icon name="folder" className="w-4 h-4 text-zinc-200" />
                  <span className="truncate">{folder.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {newName === null ? (
        <button type="button" className={`${SECONDARY} self-start`} disabled={busy || !ready} onClick={() => setNewName('')}>
          <Icon name="folderPlus" className="w-3.5 h-3.5" /> New folder here
        </button>
      ) : (
        <form onSubmit={createFolder} className="flex gap-2">
          <input className={`${INPUT} flex-1 min-w-0`} autoFocus aria-label="Name of the new folder" placeholder="Folder name" maxLength={255} autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" className={SECONDARY} disabled={busy || !newName.trim()}>Create</button>
        </form>
      )}
      <ErrorNote>{error}</ErrorNote>
      {clash && (
        <div role="alert" className="flex flex-col gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
          <span>{clash}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY} onClick={() => void submit('rename')}>Keep both</button>
            <button type="button" className={SECONDARY} onClick={() => void submit('replace')}>Replace files</button>
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY} onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className={PRIMARY} onClick={() => void submit('error')} disabled={busy || !ready || Boolean(loadError) || samePlace || clash !== null}>
          {busy ? 'Working…' : samePlace ? 'Already here' : `${verb} here`}
        </button>
      </div>
    </Modal>
  );
}
