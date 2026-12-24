import React, { Component, Suspense, lazy, useEffect } from 'react';

const AvatarOverlay = lazy(() => import('./AvatarOverlay'));
const TopbarOverlay = lazy(() => import('./TopbarOverlay'));
const AvatarToolsOverlay = lazy(() => import('./AvatarToolsOverlay'));
const ScreenGlowOverlay = lazy(() => import('./ScreenGlowOverlay'));

export interface OverlayRootProps {
  mode: string;
}

interface OverlayBoundaryProps {
  mode: string;
  children: React.ReactNode;
}

class OverlayErrorBoundary extends Component<OverlayBoundaryProps, { failed: boolean }> {
  declare props: OverlayBoundaryProps;
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error(`[Soul Overlay:${this.props.mode}]`, err);
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/**
 * Single React + TypeScript entrypoint for all floating Windows overlay windows.
 * Each overlay is lazy-loaded independently so one issue can never crash another.
 */
export default function OverlayRoot({ mode }: OverlayRootProps) {
  useEffect(() => {
    document.documentElement.classList.add('soul-overlay-mode');
    return () => document.documentElement.classList.remove('soul-overlay-mode');
  }, []);

  let node: React.ReactNode = null;
  switch (mode) {
    case 'avatar':
      node = <AvatarOverlay />;
      break;
    case 'topbar':
      node = <TopbarOverlay />;
      break;
    case 'tools':
      node = <AvatarToolsOverlay />;
      break;
    case 'glow':
      node = <ScreenGlowOverlay />;
      break;
    default:
      return null;
  }

  return (
    <OverlayErrorBoundary mode={mode}>
      <Suspense fallback={null}>{node}</Suspense>
    </OverlayErrorBoundary>
  );
}
