import React, { useEffect, useState } from 'react';
import { SoulLogoIcon } from './SoulLogo';

export interface LoadingStepItem {
  id: string;
  icon: string;
  label: string;
  threshold: number;
}

export interface TabLoadingStateProps {
  title?: string;
  subtitle?: string;
  variant?: 'article' | 'grid' | 'list';
  steps?: LoadingStepItem[];
  badgeText?: string;
  backdropSrc?: string;
  liveHint?: string | null;
  onRetry?: () => void;
}

export default function TabLoadingState({
  title = 'Loading Workspace View',
  subtitle = 'Preparing module...',
  liveHint,
  onRetry,
}: TabLoadingStateProps) {
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  useEffect(() => {
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 120);
    return () => window.clearInterval(id);
  }, []);

  const rawPct = 18 + Math.round(78 * (1 - Math.exp(-elapsedMs / 1700)));
  const progress = Math.min(96, Math.max(18, rawPct));
  const elapsedSec = (elapsedMs / 1000).toFixed(1);

  return (
    <div
      className="relative w-full min-h-[calc(100dvh-9.5rem)] py-10 px-6 rounded-2xl neu-card bg-[#111115] border border-white/[0.08] flex flex-col items-center justify-center fade-in-up"
      role="progressbar"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-live="polite"
    >
      <div className="w-full max-w-xs flex flex-col items-center gap-5">
        <div className="w-14 h-14 rounded-2xl neu-tile bg-[#121216] border border-white/[0.08] flex items-center justify-center">
          <SoulLogoIcon size={30} />
        </div>

        <div className="flex flex-col items-center gap-1 text-center">
          <h2 className="text-sm sm:text-base font-bold tracking-tight text-white">
            {title}
          </h2>
          <p className="text-[11px] font-mono text-zinc-400">
            {liveHint || subtitle}
          </p>
        </div>

        <div className="w-full flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="text-zinc-500">
              {elapsedMs >= 2000 ? `${elapsedSec}s` : 'Loading...'}
            </span>
            <span className="text-sky-400 font-semibold">{progress}%</span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#16161c] border border-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-150 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {elapsedMs >= 4500 && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="neu-btn px-3 py-1 rounded-lg bg-[#16161c] border border-white/[0.08] hover:border-sky-400/40 text-[11px] font-mono text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            ↻ Retry Now
          </button>
        )}
      </div>
    </div>
  );
}
