export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface GlowState {
  stage: string;
  action: string;
  active: boolean;
}

export interface AvatarToolsState {
  visible: boolean;
  x: number;
  y: number;
  action: string;
  active_tool?: 'keyboard' | 'mouse' | '';
  source?: 'ai' | 'user' | '';
  clicking: boolean;
  button: string;
  scroll_dy?: number;
  typing: boolean;
  last_key: string;
  key_events?: Array<{ seq: number; key: string }>;
  seq: number;
  mouse_seq?: number;
  key_seq?: number;
  pinned?: boolean;
  typed_text?: string;
}

export interface WorldState {
  area: { x: number; y: number; width: number; height: number };
  robot: { x: number; y: number };
  cursor: { x: number; y: number };
  away: boolean;
  stayPut: boolean;
  emerged?: boolean;
}

export interface OverlayBridge {
  ready: () => void;
  moveTo: (x: number, y: number) => void;
  drop: () => void;
  flying: (value: boolean) => void;
  menu: () => void;
  glow: (stage: string, action?: string) => void;
  tools: (state: Partial<AvatarToolsState> | null) => void;
  focusTopbar: () => void;
  onWorld: (cb: (world: WorldState) => void) => () => void;
  onAct: (cb: (name: string) => void) => () => void;

  focusInput: (value: boolean) => void;
  wakeAvatar: (kind?: string) => void;
  onFocusInput: (cb: () => void) => () => void;

  onTools: (cb: (state: AvatarToolsState) => void) => () => void;
  onGlow: (cb: (state: GlowState) => void) => () => void;

  solid: (value: boolean) => void;
  openPortal: () => void;
  api: <T = Record<string, unknown>>(path: string, body?: unknown, method?: string) => Promise<ApiResult<T>>;
}

declare global {
  interface Window {
    soulOverlay?: OverlayBridge;
  }
}

export function getOverlayBridge(): OverlayBridge | undefined {
  return typeof window !== 'undefined' ? window.soulOverlay : undefined;
}
