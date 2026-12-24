import type { PickedFile } from './uploadStore';

export interface DroppedFiles {
  files: PickedFile[];
  folders: string[];
  /** Entries the browser could not read. */
  unreadable: number;
}

/** Reads dropped files and whole folders. Call it directly in the drop event: the browser empties the data afterwards. */
export async function readDrop(data: DataTransfer): Promise<DroppedFiles> {
  const entries = [...data.items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return { files: [...data.files].map((file) => ({ file, path: file.name })), folders: [], unreadable: 0 };

  const found: DroppedFiles = { files: [], folders: [], unreadable: 0 };
  const tryVisit = (entry: FileSystemEntry, parent: string): Promise<void> =>
    visit(entry, parent).catch(() => {
      found.unreadable += 1;
    });
  const visit = async (entry: FileSystemEntry, parent: string) => {
    const path = parent + entry.name;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      found.files.push({ file, path });
      return;
    }
    found.folders.push(path);
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // One call returns at most 100 entries.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await tryVisit(child, `${path}/`);
    }
  };
  for (const entry of entries) await tryVisit(entry, '');
  return found;
}
