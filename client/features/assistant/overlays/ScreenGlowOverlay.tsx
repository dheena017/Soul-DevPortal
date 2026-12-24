import React, { useEffect, useState } from 'react';
import { type GlowState, getOverlayBridge } from './bridge';

const STAGE_COLORS: Record<string, { border: string; glow: string }> = {
  off: { border: 'rgba(255,255,255,0)', glow: 'rgba(0,0,0,0)' },
  listening: { border: 'rgba(16,185,129,0.7)', glow: 'rgba(16,185,129,0.22)' },
  thinking: { border: 'rgba(167,139,250,0.62)', glow: 'rgba(167,139,250,0.2)' },
  acting: { border: 'rgba(56,189,248,0.78)', glow: 'rgba(56,189,248,0.24)' },
  waiting: { border: 'rgba(245,158,11,0.72)', glow: 'rgba(245,158,11,0.2)' },
  speaking: { border: 'rgba(228,228,231,0.52)', glow: 'rgba(255,255,255,0.14)' },
  done: { border: 'rgba(52,211,153,0.62)', glow: 'rgba(52,211,153,0.18)' },
  error: { border: 'rgba(239,68,68,0.7)', glow: 'rgba(239,68,68,0.22)' },
};

/**
 * Restrained pure-neutral screen-edge hairline glow shown while Soul works on Windows.
 * Replaces the raw electron/screen-glow.html overlay.
 */
export default function ScreenGlowOverlay() {
  const [state, setState] = useState<GlowState>({ stage: 'off', action: '', active: false });

  useEffect(() => {
    const bridge = getOverlayBridge();
    if (!bridge) return;
    return bridge.onGlow((next) => setState(next));
  }, []);

  const palette = STAGE_COLORS[state.active ? state.stage : 'off'] ?? STAGE_COLORS.acting;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 transition-opacity duration-300"
      style={{
        opacity: state.active ? 1 : 0,
        boxShadow: `inset 0 0 0 3px ${palette.border}, inset 0 0 34px ${palette.glow}`,
        transitionProperty: 'opacity, box-shadow',
        transitionDuration: '260ms',
      }}
    />
  );
}
