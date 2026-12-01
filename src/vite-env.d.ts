/// <reference types="vite/client" />

declare module 'virtual:workspace-packages' {
  import { WorkspaceData } from './types';
  const data: WorkspaceData;
  export default data;
}

declare module '@workspace/logger' {
  export const consoleLogger: any;
  export const serverLogger: any;
}

declare module '@workspace/config/tailwind/tokens' {
  export const tokens: {
    colors: {
      brand?: { DEFAULT?: string };
      accent?: { DEFAULT?: string };
      [key: string]: any;
    };
    [key: string]: any;
  };
}

interface SoulDesktopRuntimeInfo {
  isDesktop: boolean;
  isDev: boolean;
  backendPort: number;
  clientPort: number;
  workspaceRoot: string;
  alwaysOnTop: boolean;
  platform: string;
  arch: string;
  versions: {
    electron?: string;
    chrome?: string;
    node?: string;
  };
}

interface SoulDesktopBridge {
  isDesktop: boolean;
  platform: string;
  versions?: {
    electron?: string;
    chrome?: string;
    node?: string;
  };
  navigate?: (route: string) => void;
  onNavigate?: (cb: (route: string) => void) => () => void;
  openExternal?: (url: string) => void;
  openPanel?: (hash: string, title?: string, panelKey?: string) => Promise<void> | void;
  getRuntimeInfo?: () => Promise<SoulDesktopRuntimeInfo>;
  toggleAlwaysOnTop?: () => Promise<boolean>;
  openPath?: (targetPath?: string) => Promise<boolean>;
  openInVSCode?: (targetPath?: string) => Promise<boolean>;
  restartBackend?: () => Promise<{ restarted: boolean; port: number }>;
  showNotification?: (payload: { title?: string; body?: string; route?: string }) => Promise<boolean>;
  copyText?: (text: string) => Promise<boolean>;
  windowAction?: (action: 'minimize' | 'maximize' | 'devtools') => Promise<boolean>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface Window {
  soulDesktop?: SoulDesktopBridge;
}
