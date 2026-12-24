import React from 'react';
import { AVATAR_NAME, type AvatarState, STATE_META, SoulBotAvatar } from './AvatarStage';
import type { Assistant } from './useAssistant';

interface AvatarDockProps {
  assistant: Assistant;
  face: AvatarState;
  stageTitle: string;
}

/**
 * Compact horizontal dark-neumorphic companion dock for Soul's full-body AI avatar.
 * Displays Soul's articulated body, legs, and hands, and lets it step out to Windows and return.
 */
export default function AvatarDock({ assistant: a, face, stageTitle }: AvatarDockProps) {
  const { portalPhase } = a;
  const color = STATE_META[face].color;
  const onDesktop = portalPhase === 'on-desktop';
  const emerging = portalPhase === 'emerging';
  const returning = portalPhase === 'returning';
  const subline = onDesktop
    ? a.activeActionLabel || a.status || 'Active on your Windows desktop'
    : a.status || `${stageTitle} · Click avatar to pop out`;

  return (
    <section
      aria-label="Soul Avatar Dock"
      className="neu-card shrink-0 rounded-2xl border border-white/[0.08] bg-[#111115] p-3"
    >
      <style>{`
        @keyframes soulStepOut {
          0% { opacity: 1; transform: translateY(0) scale(1); }
          30% { opacity: 1; transform: translateY(4px) scale(0.94); }
          100% { opacity: 0; transform: translateY(-34px) scale(1.12); }
        }
        @keyframes soulStepIn {
          0% { opacity: 0; transform: translateY(-28px) scale(0.86); }
          72% { opacity: 1; transform: translateY(3px) scale(1.03); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes soulPortalRing {
          0% { opacity: 0.65; transform: scale(0.6); }
          100% { opacity: 0; transform: scale(1.55); }
        }
        @media (prefers-reduced-motion: reduce) {
          .soul-dock-anim { animation: none !important; }
        }
      `}</style>

      <div className="flex items-center gap-3">
        <div
          ref={a.registerDockElement}
          className="neu-inset relative flex h-[76px] w-[72px] shrink-0 items-end justify-center overflow-hidden rounded-xl border border-white/[0.07] bg-[#09090c] pb-0.5"
        >
          {onDesktop ? (
            <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.1] bg-[#111115] shadow-[3px_4px_10px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full animate-pulse motion-reduce:animate-none"
                style={{ backgroundColor: a.busy || a.controlling ? '#10b981' : '#e4e4e7' }}
              />
            </div>
          ) : (
            <>
              {emerging && (
                <span
                  aria-hidden="true"
                  className="soul-dock-anim pointer-events-none absolute h-14 w-14 rounded-full border border-white/35"
                  style={{ animation: 'soulPortalRing 0.36s ease-out forwards' }}
                />
              )}
              <div
                className="soul-dock-anim flex items-center justify-center"
                style={
                  emerging
                    ? { animation: 'soulStepOut 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards' }
                    : returning
                      ? { animation: 'soulStepIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards' }
                      : undefined
                }
              >
                <SoulBotAvatar
                  state={face}
                  size={56}
                  mode="full"
                  action={a.activeAction}
                  controlling={a.controlling}
                  onClick={() => void a.launchHud()}
                  title={`Click to send ${AVATAR_NAME} out to your Windows desktop`}
                />
              </div>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: onDesktop ? '#10b981' : color }}
              />
              <span className="truncate text-xs font-semibold text-zinc-100">
                {onDesktop ? `${AVATAR_NAME} · On Windows` : `${AVATAR_NAME} · In Portal`}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-zinc-400" title={subline}>
              {subline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onDesktop ? (
              <button
                type="button"
                onClick={() => void a.recallHud()}
                className="neu-btn inline-flex h-7 w-fit cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#16161c] px-3 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-white/[0.22] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30"
              >
                Return to Website
              </button>
            ) : (
              <button
                type="button"
                disabled={!a.online || emerging}
                onClick={() => void a.launchHud()}
                className="neu-btn inline-flex h-7 w-fit cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#16161c] px-3 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-white/[0.22] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30 disabled:cursor-default disabled:opacity-40"
              >
                {emerging ? 'Stepping out…' : 'Step Out to Windows'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
