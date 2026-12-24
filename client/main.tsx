import React, { Suspense, lazy, useEffect, useMemo, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { fetchWorkspaceData, fetchProjectsLive, triggerWorkspaceRefresh, WorkspaceApiResponse } from './services/api';
import { initLiveLogsCollector } from './services/liveLogsStore';

initLiveLogsCollector();

// 1. Consume @workspace/logger (Universal DevTools & Terminal logging)
import { consoleLogger } from '@workspace/logger';

// 2. Consume @workspace/config (Design tokens & color hierarchy)
import { tokens } from '@workspace/config/tailwind/tokens';

// Core Navigation & Layout
import Sidebar from './components/Sidebar';
import Overview from './components/Overview';
import { Header } from './components/Header';
import { SoulLogoIcon } from './components/SoulLogo';
import TabLoadingState from './components/TabLoadingState';
import ShortcutsModal from './components/ShortcutsModal';
import CommandPalette from './components/CommandPalette';
import EmptyState from './components/EmptyState';
import GlobalStatusBar from './components/GlobalStatusBar';

import { canonicalRoute } from './utils/routes';

// Lazy-loaded Pillar Feature Views (code-split cleanly)
const PortalHubView = lazy(() => import('./features/portal-hub/PortalHubView'));
const ChangelogView = lazy(() => import('./features/changelog/ChangelogView'));
const CodeUpdatesView = lazy(() => import('./features/changelog/CodeUpdatesView'));
const ProjectsView = lazy(() => import('./features/projects/ProjectsView'));
const ProjectDetailView = lazy(() => import('./features/projects/ProjectDetailView'));
const PackagesView = lazy(() => import('./features/packages/PackagesView'));
const PackageDetailView = lazy(() => import('./features/packages/PackageDetailView'));
const DocsView = lazy(() => import('./features/docs/DocsView'));
const ScriptsView = lazy(() => import('./features/scripts/ScriptsView'));
const SystemView = lazy(() => import('./features/system/SystemView'));
const EverydayUtilitiesPage = lazy(() => import('./features/everyday/EverydayUtilitiesPage'));
const ProfileView = lazy(() => import('./features/profile/ProfileView'));
const DriveView = lazy(() => import('./features/drive/DriveView'));
const isGitHubSection = (id: string) => ['feed', 'explorer', 'find', 'watchlist', 'people'].includes(id);
const GitHubMonitorView = lazy(() => import('./features/github-monitor/GitHubMonitorView'));
const MediaView = lazy(() => import('./features/media/MediaView'));
const ApiHubView = lazy(() => import('./features/api-hub/ApiHubView'));
const TerminalView = lazy(() => import('./features/terminal/TerminalView'));
const AssistantView = lazy(() => import('./features/assistant/AssistantView'));
const OverlayRoot = lazy(() => import('./features/assistant/overlays/OverlayRoot'));

import { loadDeveloperProfile } from './features/profile/profileStore';

import { findGuideMeta } from './features/docs/docsConstants';
import { setWorkspaceCatalog, useDocGuides } from './services/workspaceCatalog';
import {
  getEverydayTabMeta,
  isEverydayRoute,
  resolveEverydayRouteToTab,
} from './features/everyday/everydayTabsRegistry';

import './styles.css';

interface PortalErrorBoundaryProps {
  routeKey: string;
  onRecover: () => void;
  children: React.ReactNode;
}

class PortalErrorBoundary extends React.Component<
  PortalErrorBoundaryProps,
  { error: Error | null }
> {
  declare props: PortalErrorBoundaryProps;
  declare setState: (state: { error: Error | null }) => void;
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: PortalErrorBoundaryProps) {
    if (prevProps.routeKey !== this.props.routeKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-6 md:p-8 rounded-2xl neu-card bg-[#111115] border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-400">
              VIEW RENDER INTERRUPTED
            </span>
            <h2 className="text-base font-bold text-white">Unable to mount workspace view</h2>
            <p className="text-xs text-zinc-400 font-mono">{this.state.error.message}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null });
              this.props.onRecover();
            }}
            className="px-4 py-2 rounded-xl bg-white text-zinc-950 text-xs font-bold hover:bg-zinc-200 transition-colors cursor-pointer shrink-0"
          >
            Return to Overview
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Nothing is shown until the backend answers: the API is the only source of workspace data. */
const EMPTY_WORKSPACE: WorkspaceApiResponse = {
  meta: { generator: '', version: '', scannedAt: '' },
  packages: [],
  projects: [],
  rootWorkspaces: [],
  rootScripts: {},
  guideBlocks: [],
  portGuideBlocks: [],
  techStackBlocks: [],
  projectRulesBlocks: [],
  cheatsheetBlocks: [],
  docsHierarchy: [],
  stats: undefined as unknown as WorkspaceApiResponse['stats'],
};

/** How often to ask again while the backend is not answering. */
const WORKSPACE_RETRY_MS = 3000;

const toRoute = (id: string) => canonicalRoute(id, {
  guide: (name) => {
    const meta = findGuideMeta(name);
    return meta && (meta.slug || meta.id);
  },
  everyday: (route) => (route !== 'everyday' && isEverydayRoute(route) ? resolveEverydayRouteToTab(route) : undefined),
});

function App() {
  const [panelMode, setPanelMode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('panel');
  });
  const [active, setRoute] = useState<string>(() => {
    if (typeof window === 'undefined') return 'overview';
    return toRoute(window.location.hash.slice(1) || new URLSearchParams(window.location.search).get('panel') || loadDeveloperProfile().defaultLandingView || 'overview');
  });
  const setActive = (id: string) => setRoute(toRoute(id));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [terminalDrawerOpen, setTerminalDrawerOpen] = useState<boolean>(false);
  const [hasOpenedTerminalDrawer, setHasOpenedTerminalDrawer] = useState<boolean>(false);
  const [terminalDrawerHeight, setTerminalDrawerHeight] = useState<number>(() => {
    if (typeof window === 'undefined') return 380;
    try {
      const saved = Number(window.localStorage.getItem('soul-terminal-drawer-height-v1'));
      return Number.isFinite(saved) && saved >= 240 && saved <= 760 ? saved : 380;
    } catch {
      return 380;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('soul-terminal-drawer-height-v1', String(terminalDrawerHeight));
    } catch {
      // ignore
    }
  }, [terminalDrawerHeight]);

  useEffect(() => {
    if (terminalDrawerOpen) {
      setHasOpenedTerminalDrawer(true);
    }
  }, [terminalDrawerOpen]);
  const reloadWorkspaceRef = useRef<() => Promise<boolean>>(async () => false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [liveWorkspace, setLiveWorkspace] = useState<WorkspaceApiResponse>(EMPTY_WORKSPACE);
  // 'loading' until the first answer, 'offline' while the backend does not answer
  const [workspaceStatus, setWorkspaceStatus] = useState<'loading' | 'ready' | 'offline'>('loading');
  const docGuides = useDocGuides();
  const packagesList = liveWorkspace?.packages || [];
  const projectsList = liveWorkspace?.projects || [];
  const stats = liveWorkspace?.stats;

  const [canScrollTop, setCanScrollTop] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    let loadedProjectIds = '';
    let rescanTimer: number | undefined;
    let retryTimer: number | undefined;
    async function loadWorkspaceFromApi() {
      const data = await fetchWorkspaceData();
      if (!isMounted) return Boolean(data);
      window.clearTimeout(retryTimer);
      if (!data) {
        // Keep what the API last sent; show nothing made up. Ask again shortly.
        setWorkspaceStatus((prev) => (prev === 'ready' ? prev : 'offline'));
        retryTimer = window.setTimeout(loadWorkspaceFromApi, WORKSPACE_RETRY_MS);
        return false;
      }
      loadedProjectIds = (data.projects || []).map((p) => p.id).join();
      // This was the last saved scan; a new one is running, so ask again
      window.clearTimeout(rescanTimer);
      if (data.meta?.refreshing) rescanTimer = window.setTimeout(loadWorkspaceFromApi, 4000);
      setLiveWorkspace({ ...EMPTY_WORKSPACE, ...data });
      setWorkspaceCatalog({
        projects: data.projects || [],
        guides: data.guides || [],
        commands: data.commands || [],
        ...(data.portal ? { portal: data.portal } : {}),
      });
      // The profile's name and links start from the portal's author and repository
      window.dispatchEvent(new CustomEvent('soul-profile-updated'));
      setWorkspaceStatus('ready');
      consoleLogger.success('API', 'Workspace loaded from the API', {
        packagesCount: data.packages?.length || 0,
        projectsCount: data.projects?.length || 0,
      });
      return true;
    }
    void loadWorkspaceFromApi();
    // Scan the folders again, then show the result
    reloadWorkspaceRef.current = async () => (await triggerWorkspaceRefresh()) && loadWorkspaceFromApi();

    const intervalId = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const live = await fetchProjectsLive();
      if (!live || !isMounted) return;
      // Projects were added or removed, or the backend was not up when the page opened
      if (live.map((p) => p.id).join() !== loadedProjectIds) {
        void loadWorkspaceFromApi();
        return;
      }
      setLiveWorkspace((prev) => {
        const states = new Map(live.map((p) => [p.id, p]));
        let changed = false;
        const projects = prev.projects.map((p) => {
          const next = states.get(p.id);
          if (!next || (p.frontend?.isLive === next.frontend?.isLive && p.backend?.isLive === next.backend?.isLive)) return p;
          changed = true;
          return { ...p, frontend: next.frontend, backend: next.backend };
        });
        return changed ? { ...prev, projects } : prev;
      });
    }, 30000);

    return () => {
      isMounted = false;
      window.clearTimeout(rescanTimer);
      window.clearTimeout(retryTimer);
      clearInterval(intervalId);
    };
  }, []);

  // Warm lazy-loaded views after initial boot so route transitions never wait on chunk compilation
  useEffect(() => {
    const prefetch = (loader: () => Promise<unknown>) => {
      void loader().catch(() => {
        // Ignore transient dev-server reloads or offline chunk fetches during background warm-up
      });
    };
    const timer = window.setTimeout(() => {
      prefetch(() => import('./features/portal-hub/PortalHubView'));
      prefetch(() => import('./features/changelog/ChangelogView'));
      prefetch(() => import('./features/changelog/CodeUpdatesView'));
      prefetch(() => import('./features/projects/ProjectsView'));
      prefetch(() => import('./features/packages/PackagesView'));
      prefetch(() => import('./features/docs/DocsView'));
      prefetch(() => import('./features/scripts/ScriptsView'));
      prefetch(() => import('./features/system/SystemView'));
      prefetch(() => import('./features/everyday/EverydayUtilitiesPage'));
      prefetch(() => import('./features/profile/ProfileView'));
      prefetch(() => import('./features/terminal/TerminalView'));
      prefetch(() => import('./features/assistant/AssistantView'));
      prefetch(() => import('./features/drive/DriveView'));
      prefetch(() => import('./features/github-monitor/GitHubMonitorView'));
      prefetch(() => import('./features/media/MediaView'));
      prefetch(() => import('./features/api-hub/ApiHubView'));
    }, 950);

    const onBeforeInstall = (evt: Event) => {
      evt.preventDefault();
      setDeferredInstallPrompt(evt as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      !window.soulDesktop?.isDesktop &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore non-fatal SW registration issues
      });
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleSidebarToggle = () => {
    setMenuOpen((prev) => !prev);
  };

  useEffect(() => {
    // Announce portal initialization via @workspace/logger
    consoleLogger.installGlobalErrorHandlers();
    consoleLogger.printDevBanner();
    consoleLogger.success('APP', 'Soul Workspace Portal connected (4 Pillars Architecture)', {
      packagesCount: packagesList.length,
      projectsCount: projectsList.length,
      brandPrimary: tokens.colors.brand?.DEFAULT || '#2459d8',
      accentColor: tokens.colors.accent?.DEFAULT || '#7457cf',
    });

    const syncHash = () => {
      const initialPanel = new URLSearchParams(window.location.search).get('panel');
      const typed = window.location.hash.slice(1);
      const hashView = toRoute(typed || initialPanel || loadDeveloperProfile().defaultLandingView || 'overview');
      // An older name in the address bar becomes the page's own address, without an extra step for "Back"
      if (typed && typed !== hashView) window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${hashView}`);
      setRoute(hashView);
      consoleLogger.action('ROUTER', `Navigated to view: #${hashView}`);
    };

    syncHash();
    window.addEventListener('hashchange', syncHash);
    const desktopNavCleanup = (window as any).soulDesktop?.onNavigate?.((hash: string) => {
      if (hash) {
        window.location.hash = toRoute(hash);
        setMenuOpen(false);
        mainRef.current?.scrollTo({ top: 0, behavior: 'instant' });
      }
    });
    return () => {
      window.removeEventListener('hashchange', syncHash);
      desktopNavCleanup?.();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditableTarget =
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl?.tagName || '') ||
        Boolean(activeEl?.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setShowShortcuts(false);
        consoleLogger.action('SHORTCUT', 'Ctrl+B: Toggled sidebar drawer');
        handleSidebarToggle();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setShowShortcuts(false);
        setPaletteOpen(true);
      } else if (event.key === '/' && !isEditableTarget && !['projects', 'packages', 'docs'].includes(active)) {
        // Projects, Packages and Docs use '/' for the filter box on their own page
        event.preventDefault();
        setShowShortcuts(false);
        setPaletteOpen(true);
      } else if (event.key === '?' && !isEditableTarget) {
        event.preventDefault();
        consoleLogger.action('SHORTCUT', '?: Toggled keyboard shortcuts modal');
        setShowShortcuts((prev) => !prev);
      } else if (event.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false);
          consoleLogger.action('SHORTCUT', 'Escape: Closed shortcuts modal');
        } else if (menuOpen) {
          setMenuOpen(false);
          consoleLogger.action('SHORTCUT', 'Escape: Closed sidebar drawer');
        }
      } else if ((event.ctrlKey || event.metaKey) && event.key === '`') {
        event.preventDefault();
        setShowShortcuts(false);
        if (active === 'terminal') {
          return;
        }
        setTerminalDrawerOpen((prev) => !prev);
      } else if ((event.ctrlKey || event.metaKey) && ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(event.key)) {
        const keyMap: Record<string, string> = {
          '0': 'profile',
          '1': 'overview',
          '2': 'projects',
          '3': 'packages',
          '4': 'docs',
          '5': 'computer',
          '6': 'portal',
          '7': 'everyday',
          '8': 'everyday/notes',
          '9': 'everyday/focus',
        };
        const target = keyMap[event.key];
        if (target) {
          event.preventDefault();
          setShowShortcuts(false);
          setActive(target);
          window.location.hash = target;
          mainRef.current?.scrollTo({ top: 0, behavior: 'instant' });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, menuOpen, showShortcuts]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (!menuOpen) return undefined;

    root.classList.add('sidebar-open');
    body.classList.add('sidebar-open');
    return () => {
      root.classList.remove('sidebar-open');
      body.classList.remove('sidebar-open');
    };
  }, [menuOpen]);

  const mainRef = useRef<HTMLElement>(null);

  const EVERYDAY_LAST_TAB_KEY = 'soul-everyday-last-tab-v1';

  const navigate = (id: string) => {
    let targetId = id === 'everyday' ? id : toRoute(id);
    if (targetId === 'everyday') {
      if (isEverydayRoute(active)) {
        // Already inside Everyday Utilities: keep the current active utility tab instead of snapping to Overview
        targetId = active;
      } else {
        try {
          const savedTab = window.sessionStorage.getItem(EVERYDAY_LAST_TAB_KEY);
          if (savedTab && savedTab !== 'overview') {
            targetId = `everyday/${savedTab}`;
          }
        } catch {
          // ignore storage errors
        }
      }
    }

    if (panelMode) {
      if (targetId === 'changelog' || targetId === 'code-updates') {
        setPanelMode(targetId);
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `${window.location.pathname}?panel=${targetId}#${targetId}`);
        }
      } else if (targetId !== panelMode) {
        setPanelMode(null);
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', `${window.location.pathname}#${targetId}`);
        }
      }
    }
    setActive(targetId);
    window.location.hash = targetId;
    mainRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    consoleLogger.action('UI', `Selected package navigation: ${targetId}`);
  };

  const activeTitle = useMemo(() => {
    if (active === 'overview' || active === '' || active === '#') return null;
    if (isEverydayRoute(active)) {
      const tab = getEverydayTabMeta(resolveEverydayRouteToTab(active));
      return tab.id === 'overview' ? 'Everyday Utilities' : `Everyday Utilities — ${tab.label}`;
    }
    if (['changelog', 'catalog', 'portfolio', 'showcase'].includes(active)) return 'Changelog';
    if (['code-updates', 'codebase-updates', 'git-updates', 'updates'].includes(active)) return 'Codebase Updates by Date';
    if (active === 'portal' || active === 'hub') return 'Developer Hub & GitHub Links';
    if (active === 'profile') return 'Developer Profile';
    if (active === 'terminal') return 'Workspace Terminal';
    if (active === 'assistant') return 'AI Assistant';
    if (active === 'drive') return 'Telegram Drive';
    if (active === 'github') return 'GitHub Monitor';
    if (active.startsWith('github/')) return active.includes('/', 7) ? active.slice(7) : `GitHub ${active[7].toUpperCase()}${active.slice(8)}`;
    if (active === 'media' || active.startsWith('media/')) return 'Media Vault';
    if (active === 'apis' || active.startsWith('apis/')) return 'Free API Hub';
    if (['scripts', 'commands', 'runners'].includes(active)) return 'Scripts & Runners';
    if (active === 'computer' || active === 'system') return 'Computer & Performance';
    if (active === 'projects') return 'Projects & Applications';
    if (active.startsWith('projects/') || active.startsWith('project/')) {
      const pId = active.replace(/^projects?\//, '');
      const proj = projectsList.find((p) => p.id === pId);
      return proj ? proj.title : pId;
    }
    if (active === 'packages' || active === 'packages-dashboard') return 'Shared Packages';
    if (active.startsWith('packages/') || active.startsWith('package/')) {
      const pkgId = active.replace(/^packages?\//, '');
      const pkg = packagesList.find((p) => p.id === pkgId);
      return pkg ? (pkg.displayName || pkg.name) : `@workspace/${pkgId}`;
    }
    if (active === 'logger') return '@workspace/logger';
    if (active === 'runner') return '@workspace/runner';
    if (active === 'config') return '@workspace/config';
    if (active === 'docs' || active === 'docs-dashboard') return 'Documentation Hub';
    if (active.startsWith('docs/') || active.startsWith('doc/')) {
      const dId = active.replace(/^docs?\//, '');
      const guide = findGuideMeta(dId.split('/')[0]);
      if (guide) return guide.title;
      return dId.replace(/-/g, ' ');
    }
    const legacyGuide = findGuideMeta(active);
    if (legacyGuide && (legacyGuide.id === active || (legacyGuide.aliases && legacyGuide.aliases.includes(active)))) {
      return legacyGuide.title;
    }
    return active;
  }, [active, projectsList, packagesList, docGuides]);

  useEffect(() => {
    if (activeTitle) {
      document.title = `${activeTitle} · Soul DevPortal`;
    } else {
      document.title = 'Soul Workspace Developer Portal';
    }
  }, [activeTitle]);

  const isKnownRoute = useMemo(() => {
    const [section, id] = active.split('/');
    if (['package', 'packages'].includes(section) && id && id !== 'dashboard') return packagesList.some((p) => p.id === id);
    if (['project', 'projects'].includes(section) && id) return projectsList.some((p) => p.id === id);
    if (['doc', 'docs'].includes(section) && id && !['hub', 'dashboard'].includes(id)) return Boolean(findGuideMeta(id));
    if (['project', 'projects', 'package', 'packages', 'doc', 'docs'].includes(section)) return true;
    if (section === 'github' && id) return active.split('/').length === 3 || (!active.includes('/', 7) && isGitHubSection(id));
    if (section === 'media' && id) return ['media/chats', 'media/downloads', 'media/folders'].includes(active);
    if (section === 'apis' && id) return active.split('/').length === 2;
    return (
      isEverydayRoute(active) ||
      [
        'overview', 'portal', 'changelog', 'code-updates', 'scripts', 'computer', 'profile', 'terminal', 'assistant', 'drive', 'github', 'media', 'apis',
      ].includes(active) ||
      packagesList.some((p) => p.id === active) ||
      docGuides.some((g) => g.id === active || g.slug === active || g.aliases?.includes(active))
    );
  }, [active, packagesList, projectsList, docGuides]);

  const routeViewKey = useMemo(() => {
    if (isEverydayRoute(active)) return 'everyday';
    if (active === 'computer' || active === 'system') return 'computer';
    // One view each, so a search is still there after looking at a result
    if (active.startsWith('github/')) return 'github';
    if (active.startsWith('media/')) return 'media';
    if (active.startsWith('apis/')) return 'apis';
    if (active.startsWith('projects/') || active.startsWith('project/')) {
      return `project/${active.replace(/^projects?\//, '')}`;
    }
    if (active.startsWith('packages/') || active.startsWith('package/')) {
      return `package/${active.replace(/^packages?\//, '')}`;
    }
    if (active.startsWith('docs/') || active.startsWith('doc/')) {
      const primaryPath = active.replace(/^docs?\//, '').split('/')[0];
      return `docs/${findGuideMeta(primaryPath)?.id || primaryPath}`;
    }
    return active;
  }, [active]);

  const breadcrumbs = useMemo(() => {
    const crumbs: { label: string; id?: string }[] = [{ label: 'soul', id: 'overview' }];
    if (!active || active === 'overview') {
      return crumbs;
    }
    if (active === 'projects') {
      crumbs.push({ label: 'projects' });
    } else if (active.startsWith('projects/') || active.startsWith('project/')) {
      const pId = active.replace(/^projects?\//, '');
      const proj = projectsList.find((p) => p.id === pId);
      crumbs.push({ label: 'projects', id: 'projects' });
      crumbs.push({ label: proj ? proj.title : pId });
    } else if (active === 'packages' || active === 'packages-dashboard') {
      crumbs.push({ label: 'packages' });
    } else if (active.startsWith('packages/') || active.startsWith('package/')) {
      const pkgId = active.replace(/^packages?\//, '');
      const pkg = packagesList.find((p) => p.id === pkgId);
      crumbs.push({ label: 'packages', id: 'packages' });
      crumbs.push({ label: pkg ? (pkg.displayName || pkg.name) : `@workspace/${pkgId}` });
    } else if (['logger', 'runner', 'config'].includes(active)) {
      crumbs.push({ label: 'packages', id: 'packages' });
      crumbs.push({ label: `@workspace/${active}` });
    } else if (active === 'docs' || active === 'docs-dashboard') {
      crumbs.push({ label: 'docs' });
    } else if (active.startsWith('docs/') || active.startsWith('doc/')) {
      const dId = active.replace(/^docs?\//, '');
      const guide = docGuides.find((g) => g.id === dId || g.slug === dId);
      crumbs.push({ label: 'docs', id: 'docs' });
      crumbs.push({ label: guide ? guide.title : dId.replace(/-/g, ' ') });
    } else if (['rules', 'projects-rules', 'design', 'packages-design', 'guide', 'ports', 'port-architecture', 'ports-guide', 'techstack', 'tech-stack', 'cheatsheet', 'compliance-cheatsheet'].includes(active)) {
      crumbs.push({ label: 'docs', id: 'docs' });
      crumbs.push({ label: activeTitle || active });
    } else if (active === 'scripts' || active === 'commands' || active === 'runners') {
      crumbs.push({ label: 'scripts & runners' });
    } else if (active === 'computer' || active === 'system') {
      crumbs.push({ label: 'computer & performance' });
    } else if (isEverydayRoute(active)) {
      const tab = getEverydayTabMeta(resolveEverydayRouteToTab(active));
      if (tab.id === 'overview') {
        crumbs.push({ label: 'everyday utilities' });
      } else {
        crumbs.push({ label: 'everyday utilities', id: 'everyday' });
        crumbs.push({ label: tab.shortLabel.toLowerCase() });
      }
    } else if (['changelog', 'catalog', 'portfolio', 'showcase'].includes(active)) {
      crumbs.push({ label: 'changelog' });
    } else if (['code-updates', 'codebase-updates', 'git-updates', 'updates'].includes(active)) {
      crumbs.push({ label: 'codebase updates' });
    } else if (active === 'portal' || active === 'hub') {
      crumbs.push({ label: 'developer hub & github' });
    } else if (active === 'profile') {
      crumbs.push({ label: 'profile' });
    } else if (active === 'terminal') {
      crumbs.push({ label: 'terminal' });
    } else if (active === 'drive') {
      crumbs.push({ label: 'telegram drive' });
    } else if (active.startsWith('github/')) {
      crumbs.push({ label: 'github monitor', id: 'github' });
      crumbs.push({ label: active.slice(7) });
    } else if (active.startsWith('media/')) {
      crumbs.push({ label: 'media vault', id: 'media' });
      crumbs.push({ label: active.slice(6) });
    } else if (active.startsWith('apis/')) {
      crumbs.push({ label: 'free api hub', id: 'apis' });
      crumbs.push({ label: active.slice(5) });
    } else {
      crumbs.push({ label: activeTitle || active });
    }
    return crumbs;
  }, [active, activeTitle, projectsList, packagesList, docGuides]);

  return (
    <div className="h-screen h-[100dvh] bg-[#070708] text-neutral-200 flex flex-row overflow-hidden font-sans relative">
      <div className="portal-doodle-canvas" aria-hidden="true" />

      {!panelMode && (
        <Sidebar
          active={active}
          packages={packagesList}
          projects={projectsList}
          menuOpen={menuOpen}
          onNavigate={navigate}
          onClose={() => setMenuOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative z-10">

      {panelMode ? (
        <header
          className="w-full h-14 bg-[#0d0d10]/[0.97] border-b border-white/[0.08] sticky top-0 z-30 shrink-0"
          role="banner"
        >
          <div className="w-full max-w-[1800px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <SoulLogoIcon className="w-6 h-6 shrink-0" />
              <span className="text-sm font-extrabold text-white tracking-tight truncate">
                {panelMode === 'code-updates' ? 'Codebase Updates by Date' : 'Workspace Changelog'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-sky-500/15 border border-sky-400/30 text-sky-300 shrink-0">
                {typeof window !== 'undefined' && window.soulDesktop?.isDesktop
                  ? 'Desktop Panel'
                  : 'Standalone Tab'}
              </span>
              <div className="hidden sm:flex items-center gap-1 ml-2 p-0.5 rounded-lg neu-tray bg-[#16161c] border border-white/[0.08]" role="tablist" aria-label="Changelog views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelMode === 'changelog'}
                  onClick={() => navigate('changelog')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    panelMode === 'changelog' ? 'text-white font-bold border-white/20' : 'border-transparent text-zinc-400 hover:text-white'
                  }`}
                >
                  Release Notes
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelMode === 'code-updates'}
                  onClick={() => navigate('code-updates')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    panelMode === 'code-updates' ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-200 font-bold' : 'border-transparent text-zinc-400 hover:text-white'
                  }`}
                >
                  🧬 Code Updates by Date
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('overview')}
                className="px-3 py-1.5 rounded-lg bg-[#16161c] border border-white/[0.1] hover:border-white/[0.25] text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
              >
                Open Full Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  window.close();
                  navigate('overview');
                }}
                className="px-3 py-1.5 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold cursor-pointer"
              >
                Close Panel
              </button>
            </div>
          </div>
        </header>
      ) : (
        <Header
          active={active}
          menuOpen={menuOpen}
          onToggleSidebar={handleSidebarToggle}
          breadcrumbs={breadcrumbs}
          onNavigate={navigate}
          onOpenSearch={() => setPaletteOpen(true)}
          projectsCount={projectsList.length}
          packagesCount={packagesList.length}
          docsCount={docGuides.length}
          onOpenShortcuts={() => setShowShortcuts(true)}
          onTriggerReload={() => reloadWorkspaceRef.current()}
        />
      )}

      <main
        ref={mainRef}
        onScroll={(e) => {
          const next = e.currentTarget.scrollTop > 160;
          setCanScrollTop((prev) => (prev === next ? prev : next));
        }}
        className="main w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col"
      >
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-4 pb-5 box-border">
          {workspaceStatus !== 'ready' && (
            <div
              role="status"
              className={`mb-4 rounded-lg border px-4 py-2.5 text-xs font-mono ${
                workspaceStatus === 'offline'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-zinc-700 bg-zinc-900/60 text-zinc-400'
              }`}
            >
              {workspaceStatus === 'offline'
                ? `The backend is not answering on /api, so projects, packages and docs cannot be shown. Trying again every ${WORKSPACE_RETRY_MS / 1000}s…`
                : 'Loading projects, packages and docs from the backend…'}
            </div>
          )}
          <PortalErrorBoundary routeKey={active} onRecover={() => navigate('overview')}>
            <Suspense
              fallback={
                <TabLoadingState
                  title="Loading Workspace View"
                  subtitle="Soul DevPortal · Preparing Module"
                  badgeText="v0.0.1"
                  backdropSrc="/visuals/hero-overview-mesh.jpg"
                />
              }
            >
              <div key={routeViewKey} className="portal-page-enter">
              {active === 'overview' && (
            <Overview
              packages={packagesList}
              projects={projectsList}
              rootWorkspaces={liveWorkspace?.rootWorkspaces || []}
              rootScripts={liveWorkspace?.rootScripts || {}}
              stats={stats}
              onNavigate={navigate}
            />
          )}

          {active === 'portal' && (
            <PortalHubView
              projects={projectsList}
              packages={packagesList}
              onNavigate={navigate}
              onBack={() => navigate('overview')}
              onOpenShortcuts={() => setShowShortcuts(true)}
            />
          )}

          {active === 'changelog' && (
            <ChangelogView
              projects={projectsList}
              packages={packagesList}
              stats={stats}
              rootScripts={liveWorkspace?.rootScripts || {}}
              onNavigate={navigate}
              onBack={() => navigate('overview')}
            />
          )}

          {active === 'code-updates' && (
            <CodeUpdatesView
              projects={projectsList}
              packages={packagesList}
              onNavigate={navigate}
              onBack={() => navigate('changelog')}
            />
          )}

          {/* Pillar 1: Projects Hub */}
          {active === 'projects' && (
            <ProjectsView
              projects={projectsList}
              onSelectProject={(projectId) => navigate(`projects/${projectId}`)}
              onBack={() => navigate('overview')}
            />
          )}

          {/* Pillar 1: Project Detail */}
          {active.startsWith('projects/') && (
            (() => {
              const projectId = active.replace(/^projects?\//, '');
              const project = projectsList.find((p) => p.id === projectId);
              if (!project) return null;
              return (
                <ProjectDetailView
                  key={project.id}
                  project={project}
                  onBack={() => navigate('projects')}
                />
              );
            })()
          )}

          {/* Pillar 2: Packages Dashboard */}
          {active === 'packages' && (
            <PackagesView
              packages={packagesList}
              onSelectPackage={(id) => navigate(`packages/${id}`)}
              onBack={() => navigate('overview')}
            />
          )}

          {/* Pillar 2: Package Detail */}
          {(() => {
            let pkgId = '';
            if (active.startsWith('packages/')) pkgId = active.replace('packages/', '');
            else if (active.startsWith('package/')) pkgId = active.replace('package/', '');
            else if (packagesList.some((p) => p.id === active)) pkgId = active;

            if (!pkgId) return null;
            const pkg = packagesList.find((p) => p.id === pkgId);
            if (!pkg) return null;

            return (
              <PackageDetailView
                key={pkg.id}
                pkg={pkg}
                allPackages={packagesList}
                projects={projectsList}
                onSelectPackage={(id) => navigate(`packages/${id}`)}
                onBack={() => navigate('packages')}
              />
            );
          })()}

          {/* Pillar 3: Docs Dashboard Hub */}
          {active === 'docs' && (
            <DocsView
              projectsCount={projectsList.length}
              packagesCount={packagesList.length}
              blocks={liveWorkspace?.guideBlocks || []}
              portGuideBlocks={liveWorkspace?.portGuideBlocks || []}
              techStackBlocks={liveWorkspace?.techStackBlocks || []}
              projectRulesBlocks={liveWorkspace?.projectRulesBlocks || []}
              cheatsheetBlocks={liveWorkspace?.cheatsheetBlocks || []}
              docsHierarchy={liveWorkspace?.docsHierarchy || []}
              activeGuideId="hub"
              onBack={() => navigate('overview')}
              onSelectGuide={(guideId) => {
                const targetGuide = docGuides.find((g) => g.id === guideId);
                navigate(`docs/${targetGuide?.slug || guideId}`);
              }}
            />
          )}

          {/* Pillar 3: Docs Detail Guides */}
          {(() => {
            const isDocRoute =
              active.startsWith('docs/') ||
              active.startsWith('doc/') ||
              ['rules', 'projects-rules', 'design', 'packages-design', 'ports', 'port-architecture', 'techstack', 'tech-stack', 'cheatsheet', 'compliance-cheatsheet'].includes(active) ||
              docGuides.some((g) => g.id === active || g.slug === active || (g.aliases && g.aliases.includes(active)));

            if (!isDocRoute) return null;

            const rawPath = active.startsWith('docs/')
              ? active.replace('docs/', '')
              : active.startsWith('doc/')
              ? active.replace('doc/', '')
              : active;

            const pathParts = rawPath.split('/');
            const primaryPath = pathParts[0];
            const subModuleParam = pathParts.slice(1).join('/');

            if (!primaryPath || primaryPath === 'hub' || primaryPath === 'dashboard') return null;

            const matchedGuide = findGuideMeta(primaryPath);
            if (!matchedGuide) return null; // the "not found" message is shown instead
            const guideId = matchedGuide.id;

            return (
              <DocsView
                projectsCount={projectsList.length}
                packagesCount={packagesList.length}
                blocks={liveWorkspace?.guideBlocks || []}
                portGuideBlocks={liveWorkspace?.portGuideBlocks || []}
                techStackBlocks={liveWorkspace?.techStackBlocks || []}
                projectRulesBlocks={liveWorkspace?.projectRulesBlocks || []}
                cheatsheetBlocks={liveWorkspace?.cheatsheetBlocks || []}
                docsHierarchy={liveWorkspace?.docsHierarchy || []}
                activeGuideId={guideId}
                initialSubModule={subModuleParam}
                onBack={() => navigate('docs')}
                onSelectGuide={(id) => {
                  const targetGuide = docGuides.find((g) => g.id === id);
                  navigate(`docs/${targetGuide?.slug || id}`);
                }}
              />
            );
          })()}

          {/* Dedicated Feature View: Scripts & Automation Command Runners */}
          {active === 'scripts' && (
            <ScriptsView
              rootScripts={liveWorkspace?.rootScripts || {}}
              onNavigate={navigate}
            />
          )}

            {active === 'computer' && (
              <SystemView onNavigate={navigate} />
            )}

            {isEverydayRoute(active) && (
              <EverydayUtilitiesPage
                initialTab={resolveEverydayRouteToTab(active)}
                onSelectTab={(tab) => navigate(`everyday/${tab}`)}
                onNavigate={navigate}
              />
            )}

            {active === 'profile' && (
              <ProfileView
                projects={projectsList}
                packages={packagesList}
                stats={stats}
                onNavigate={navigate}
                onBack={() => navigate('overview')}
              />
            )}

            {active === 'terminal' && (
              <TerminalView
                projects={projectsList}
                packages={packagesList}
                onNavigate={navigate}
                onBack={() => navigate('overview')}
              />
            )}
            {active === 'assistant' && <AssistantView onNavigate={navigate} />}
            {active === 'drive' && <DriveView onNavigate={navigate} onBack={() => navigate('overview')} />}
            {isKnownRoute && (active === 'github' || active.startsWith('github/')) && <GitHubMonitorView active={active} onNavigate={navigate} />}
            {isKnownRoute && (active === 'media' || active.startsWith('media/')) && <MediaView active={active} onNavigate={navigate} />}
            {isKnownRoute && (active === 'apis' || active.startsWith('apis/')) && <ApiHubView active={active} onNavigate={navigate} />}
            {!isKnownRoute && workspaceStatus === 'ready' && (
              <EmptyState
                title="Page not found"
                description={`Nothing in the workspace matches "${active}".`}
                actionLabel="Go to Overview"
                onAction={() => navigate('overview')}
              />
            )}
            </div>
          </Suspense>
          </PortalErrorBoundary>
        </div>
      </main>

      {hasOpenedTerminalDrawer && active !== 'terminal' && (
        <section
          aria-label="Bottom Terminal Drawer"
          aria-hidden={!terminalDrawerOpen}
          style={{ height: `${terminalDrawerHeight}px` }}
          className={
            terminalDrawerOpen
              ? 'w-full shrink-0 bg-[#0d0d10] border-t border-white/[0.12] flex flex-col z-30 shadow-[0_-12px_36px_rgba(0,0,0,0.55)]'
              : 'hidden'
          }
        >
          {/* Drag-to-resize handle */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              const startY = e.clientY;
              const startH = terminalDrawerHeight;
              const onMove = (ev: MouseEvent) => {
                const delta = startY - ev.clientY;
                const next = Math.max(240, Math.min(window.innerHeight * 0.78, startH + delta));
                setTerminalDrawerHeight(Math.round(next));
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            title="Drag to resize terminal drawer"
            className="h-1.5 w-full cursor-ns-resize bg-white/[0.03] hover:bg-sky-400/40 transition-colors shrink-0"
          />

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <Suspense fallback={<div className="text-xs font-mono text-zinc-400 p-4">Loading Terminal...</div>}>
              <TerminalView
                compact
                paneHeightClass="h-full"
                projects={projectsList}
                packages={packagesList}
                onExpandFullView={() => {
                  setTerminalDrawerOpen(false);
                  navigate('terminal');
                }}
                onCloseDrawer={() => setTerminalDrawerOpen(false)}
                onNavigate={(viewId) => {
                  setTerminalDrawerOpen(false);
                  navigate(viewId);
                }}
              />
            </Suspense>
          </div>
        </section>
      )}

      <GlobalStatusBar
        active={active}
        onNavigate={navigate}
        canScrollTop={canScrollTop}
        onScrollTop={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        projectsCount={projectsList.length}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onFocusSearch={() => setPaletteOpen(true)}
        terminalDrawerOpen={terminalDrawerOpen}
        hasActiveTerminalDrawer={hasOpenedTerminalDrawer}
        onToggleTerminalDrawer={() => setTerminalDrawerOpen((prev) => !prev)}
      />
      </div>

      {paletteOpen && (
        <CommandPalette
          projects={projectsList}
          packages={packagesList}
          onNavigate={navigate}
          onClose={() => setPaletteOpen(false)}
        />
      )}

      {/* Global Desktop App, Shortcuts & Commands Modal */}
      <ShortcutsModal
        open={showShortcuts}
        onClose={() => setShowShortcuts(false)}
        onNavigate={navigate}
        projectsCount={projectsList.length}
        packagesCount={packagesList.length}
        docsCount={docGuides.length}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        onInstallPwa={async () => {
          if (!deferredInstallPrompt) return;
          await deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
          setDeferredInstallPrompt(null);
        }}
        onToggleSidebar={handleSidebarToggle}
        onFocusSearch={() => setPaletteOpen(true)}
      />
    </div>
  );
}

const rootElement = document.getElementById('root');
const overlayMode = new URLSearchParams(window.location.search).get('overlay');
if (rootElement) {
  createRoot(rootElement).render(
    overlayMode ? (
      <Suspense fallback={null}>
        <OverlayRoot mode={overlayMode} />
      </Suspense>
    ) : (
      <App />
    )
  );
}
