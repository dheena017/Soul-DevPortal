import React, { useState, useEffect, useCallback } from 'react';
import { SoulLogoIcon } from './SoulLogo';

export interface LoadingScreenProps {
  onComplete?: () => void;
  minDurationMs?: number;
  appName?: string;
}

function getStatusLabel(progress: number): string {
  if (progress < 40) return 'Starting Workspace...';
  if (progress < 85) return 'Loading Apps & Packages...';
  return 'Ready';
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  onComplete,
  minDurationMs = 550,
  appName = 'Soul DevPortal',
}) => {
  const [progress, setProgress] = useState<number>(15);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  const handleSkip = useCallback(() => {
    setProgress(100);
    setIsFadingOut(true);
    setTimeout(() => {
      onComplete?.();
    }, 150);
  }, [onComplete]);

  useEffect(() => {
    const startTime = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const ratio = Math.min(1, elapsed / minDurationMs);
      const eased = Math.min(100, Math.round(100 * (1 - Math.pow(1 - ratio, 2))));
      setProgress((prev) => Math.max(prev, eased));

      if (elapsed >= minDurationMs) {
        setProgress(100);
        clearInterval(timer);
        setTimeout(() => {
          setIsFadingOut(true);
          setTimeout(() => {
            onComplete?.();
          }, 250);
        }, 100);
      }
    }, 25);

    return () => clearInterval(timer);
  }, [minDurationMs, onComplete]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleSkip]);

  return (
    <div
      className={`fixed inset-0 z-[95] flex flex-col items-center justify-center bg-[#070708] text-white select-none transition-all duration-300 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none scale-[1.01]' : 'opacity-100'
      }`}
      role="progressbar"
      aria-valuenow={progress}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Loading ${appName}`}
    >
      <div className="relative z-10 w-full max-w-xs px-6 flex flex-col items-center gap-6">
        <div className="w-16 h-16 rounded-2xl neu-card bg-[#121216] border border-white/[0.08] flex items-center justify-center">
          <SoulLogoIcon size={36} />
        </div>

        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-lg font-bold tracking-tight text-white">
            {appName}
          </h1>
          <p className="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">
            Workspace &amp; System Portal
          </p>
        </div>

        <div className="w-full flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-zinc-400">{getStatusLabel(progress)}</span>
            <span className="text-sky-400 font-semibold">{progress}%</span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#16161c] border border-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-75 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="neu-btn px-3 py-1 rounded-lg bg-[#121216] border border-white/[0.08] text-[11px] font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer"
          title="Skip loading screen (Press ESC)"
        >
          Skip (ESC) →
        </button>
      </div>
    </div>
  );
};

export default LoadingScreen;
