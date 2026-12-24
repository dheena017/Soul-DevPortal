import React, { useEffect, useRef, useState } from 'react';
import { copyTextSafe } from '../../utils/clipboard';

/**
 * Looks like the portal's CopyButton, but writes nothing to the log:
 * the code and answers here can hold keys the user typed.
 */
export default function CopyText({ text, label = 'Copy', title = 'Copy to clipboard' }: { text: string; label?: string; title?: string }) {
  const [state, setState] = useState<'' | 'done' | 'failed'>('');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyTextSafe(text);
    setState(ok ? 'done' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState(''), 1400);
  };
  const shown = state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed' : label;
  return (
    <button
      type="button"
      onClick={() => void copy()}
      disabled={!text}
      title={title}
      aria-label={state ? shown : title}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
        state === 'done' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
          : state === 'failed' ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            : 'neu-btn bg-[#151519] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.16]'
      }`}
    >
      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {state === 'done' ? <polyline points="20 6 9 17 4 12" /> : <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>}
      </svg>
      <span aria-live="polite">{shown}</span>
    </button>
  );
}
