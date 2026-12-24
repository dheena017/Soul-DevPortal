import React, { useEffect, useState } from 'react';
import { contentProblem, contentUrl, downloadFile, errorText, readText } from './driveApi';
import { formatDate, formatSize, plural } from './driveUtils';
import type { DriveItem } from './driveTypes';
import { ErrorNote, Icon, isTyping, Modal, PRIMARY, SECONDARY } from './driveUi';

const TEXT_LIMIT = 1024 * 1024;

function TextPreview({ item, onProblem }: { item: DriveItem; onProblem: (text: string) => void }) {
  const [text, setText] = useState<string | null>(item.size ? null : '');
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!item.size) return;
    const stop = new AbortController();
    readText(item.id, TEXT_LIMIT, stop.signal)
      .then(setText)
      .catch((err) => {
        if (!stop.signal.aborted) onProblem(errorText(err));
      });
    return () => stop.abort();
  }, [item.id, item.size, onProblem]);

  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  if (text === null) return <Loading />;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-400">
          {text ? `${text.split('\n').length} lines` : 'Empty file'}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" className={SECONDARY} onClick={() => setWrap(!wrap)}>
            {wrap ? 'No wrap' : 'Wrap lines'}
          </button>
          {text && (
            <button type="button" className={SECONDARY} onClick={() => void copy()}>
              <Icon name={copied ? 'check' : 'copy'} className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy text'}
            </button>
          )}
        </div>
      </div>
      <pre
        tabIndex={0}
        aria-label={`Text of ${item.name}`}
        className={`max-h-[60vh] overflow-auto p-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs text-zinc-200 font-mono ${wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'}`}
      >
        {text || 'This file is empty.'}
      </pre>
      {item.size > TEXT_LIMIT && <p className="text-xs text-zinc-400">Only the first 1 MB is shown. Download the file to see all of it.</p>}
    </div>
  );
}

/** A frame would show a raw error answer, so check the file first. */
function PdfPreview({ item, onProblem }: { item: DriveItem; onProblem: (text: string) => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    void contentProblem(item.id).then((problem) => {
      if (!current) return;
      if (problem) onProblem(problem);
      else setReady(true);
    });
    return () => {
      current = false;
    };
  }, [item.id, onProblem]);
  if (!ready) return <Loading />;
  return <iframe src={contentUrl(item.id)} title={item.name} className="w-full h-[65vh] rounded-lg bg-white" />;
}

function Loading() {
  return <div role="status" aria-label="Loading the file" className="h-64 rounded-xl bg-white/[0.05] animate-pulse motion-reduce:animate-none" />;
}

function ImagePreview({ url, name, onError }: { url: string; name: string; onError: () => void }) {
  const [ready, setReady] = useState(false);
  return (
    <>
      {!ready && <Loading />}
      <img src={url} alt={name} onLoad={() => setReady(true)} onError={onError} className={ready ? 'max-h-[65vh] max-w-full object-contain self-center rounded-lg' : 'sr-only'} />
    </>
  );
}

function Content({ item }: { key?: string; item: DriveItem }) {
  const [problem, setProblem] = useState<string | null>(null);
  if (problem) return <ErrorNote>{problem}</ErrorNote>;

  const url = contentUrl(item.id);
  const failed = async () => setProblem((await contentProblem(item.id)) || 'This file cannot be shown here. Download it to open it.');
  switch (item.preview) {
    case 'image':
      return <ImagePreview url={url} name={item.name} onError={failed} />;
    case 'video':
      return <video src={url} controls onError={failed} className="max-h-[65vh] w-full rounded-lg bg-black" aria-label={item.name} />;
    case 'audio':
      return <audio src={url} controls onError={failed} className="w-full" aria-label={item.name} />;
    case 'pdf':
      return <PdfPreview item={item} onProblem={setProblem} />;
    case 'text':
      return <TextPreview item={item} onProblem={setProblem} />;
    default:
      return (
        <div className="p-8 rounded-xl bg-[#09090c] border border-white/[0.08] text-center flex flex-col items-center gap-2">
          <Icon name="file" className="w-8 h-8 text-zinc-500" />
          <p className="text-sm text-zinc-300">There is no preview for this kind of file.</p>
          <p className="text-xs text-zinc-500">{item.mime || 'Binary file'} · {formatSize(item.size)}</p>
        </div>
      );
  }
}

export default function PreviewDialog({ item, previous, next, canDownload, onOpen, onClose }: {
  item: DriveItem;
  previous?: DriveItem;
  next?: DriveItem;
  canDownload: boolean;
  onOpen: (item: DriveItem) => void;
  onClose: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [item.id]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // In a player the arrows seek, and in a text they scroll.
      if (isTyping() || ['VIDEO', 'AUDIO', 'PRE'].includes(document.activeElement?.tagName || '')) return;
      if (event.key === 'ArrowLeft' && previous) {
        event.preventDefault();
        onOpen(previous);
      } else if (event.key === 'ArrowRight' && next) {
        event.preventDefault();
        onOpen(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previous, next, onOpen]);

  return (
    <Modal title={item.name} onClose={onClose} wide>
      <Content key={item.id} item={item} />
      <ErrorNote>{problem}</ErrorNote>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
          <span>{formatSize(item.size)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDate(item.modified_at)}</span>
          {item.mime && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-zinc-500">{item.mime}</span>
            </>
          )}
          {item.part_count > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{plural(item.part_count, 'part')}</span>
            </>
          )}
          {item.encrypted && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200">
              <Icon name="lock" className="w-3 h-3" /> Encrypted
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY} disabled={!previous} onClick={() => previous && onOpen(previous)} title="Previous file (←)">
            Previous
          </button>
          <button type="button" className={SECONDARY} disabled={!next} onClick={() => next && onOpen(next)} title="Next file (→)">
            Next
          </button>
          {item.preview && (
            <a href={contentUrl(item.id)} target="_blank" rel="noreferrer" className={SECONDARY}>
              <Icon name="external" className="w-3.5 h-3.5" /> Open
            </a>
          )}
          <button type="button" className={PRIMARY} disabled={!canDownload} onClick={() => void downloadFile(item.id, item.name).then(setProblem)}>
            <Icon name="download" className="w-3.5 h-3.5" /> Download
          </button>
        </div>
      </div>
    </Modal>
  );
}
