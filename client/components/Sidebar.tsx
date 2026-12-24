import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SoulLogo } from './SoulLogo';
import { LiveLogsModal } from './LiveLogsModal';
import { useSharedTelemetry } from '../services/telemetryStore';
import { isRunning, useProjectsRuntime } from '../services/projectRuntimeStore';
import { PackageData, ProjectData } from '../types';
import { GuideMeta } from '../features/docs/docsConstants';
import { formatProjectTitle } from '../features/projects/projectsConstants';
import { EVERYDAY_TABS, isEverydayRoute, resolveEverydayRouteToTab } from '../features/everyday/everydayTabsRegistry';
import { openChangelogPanel } from '../utils/openStandalonePanel';
import { useDocGuides, useWorkspaceCommands } from '../services/workspaceCatalog';

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5 9v11h14V9M10 20v-6h4v6',
  hub: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v6M12 16v6M2 12h6M16 12h6',
  apps: 'M4 4h16v12H4zM8 20h8M12 16v4',
  package: 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10',
  docs: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  everyday: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  drive: 'M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.1a4 4 0 0 1-.5 7.9zM12 16v-5M9.8 13.2 12 11l2.2 2.2',
  terminal: 'M5 7l5 5-5 5M12 18h7',
  assistant: 'M6 8h12v10H6zM12 4v4M9.5 12v1.500M14.500 12v1.500M3 12v3M21 12v3',
  github: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8',
  media: 'M4 5h16v14H4zM10 9v6l5-3z',
  apis: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
  scripts: 'M13 2 5 14h6l-1 8 8-12h-6z',
  computer: 'M4 12h4l2-6 4 12 2-6h4',
  updates: 'M6 8v8M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 12c0 3-6 2-10 5',
  changelog: 'M12 7v5l3 2M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 4-6 8-6s8 2 8 6',
  chevron: 'm9 6 6 6-6 6',
  external: 'M8 16 17 7M10 7h7v7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  close: 'm6 6 12 12M18 6 6 18',
} as const;

type IconName = keyof typeof ICONS;

function Icon({ name, className = 'w-4 h-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`shrink-0 ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

interface NavItem {
  key: string;
  label: string;
  route: string;
  active?: boolean;
  /** Short muted text on the right, such as a count, port or shortcut. */
  detail?: string;
  /** Set for apps only: whether one is running right now. */
  running?: boolean;
  /** Lowercase text the filter matches. */
  text: string;
}

interface PageItem extends NavItem {
  icon: IconName;
  external?: boolean;
  /** Items listed under this page. */
  children?: NavItem[];
}

const ROW =
  'no-neu w-full flex items-center gap-3 rounded-lg px-2.5 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400';
const rowColor = (active?: boolean) =>
  active ? 'bg-white/[0.09] text-white font-semibold' : 'text-zinc-300 hover:text-white hover:bg-white/[0.05]';

const ChildRow: React.FC<{ item: NavItem; onOpen: (item: NavItem) => void }> = ({ item, onOpen }) => (
  <button
    type="button"
    aria-current={item.active ? 'page' : undefined}
    className={`${ROW} min-h-8 py-1 text-[13px] ${rowColor(item.active)}`}
    onClick={() => onOpen(item)}
    title={item.label}
  >
    {item.running !== undefined && (
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${item.running ? 'bg-emerald-400' : 'bg-zinc-600'}`}
        role="img"
        aria-label={item.running ? 'Running' : 'Stopped'}
      />
    )}
    <span className="flex-1 truncate">{item.label}</span>
    {item.detail && <span className="text-[11px] tabular-nums text-zinc-500">{item.detail}</span>}
  </button>
);

function GroupTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="px-2.5 pt-4 pb-1 text-[11px] font-semibold text-zinc-500">{children}</h2>;
}

function isGuideActive(active: string, guide: GuideMeta): boolean {
  const name = active.replace(/^docs?\//, '');
  return [guide.slug, guide.id, ...(guide.aliases || [])].includes(name);
}

const OPEN_SECTIONS_KEY = 'soul-sidebar-sections-v1';

function loadOpenSections(): Record<string, boolean> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(OPEN_SECTIONS_KEY) || 'null');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch {
    // fall through to the default
  }
  return {}; // only the section you are in is open
}

export interface SidebarProps {
  active?: string;
  packages?: PackageData[];
  projects?: ProjectData[];
  menuOpen?: boolean;
  onNavigate: (id: string) => void;
  onClose: () => void;
}

interface SidebarContentProps {
  active: string;
  packages: PackageData[];
  projects: ProjectData[];
  onNavigate: (id: string) => void;
  onClose: () => void;
  onOpenLogs: () => void;
}

/** Mounted only while the sidebar is visible, so a closed sidebar costs nothing on every page update. */
function SidebarContent({ active, packages, projects, onNavigate, onClose, onOpenLogs }: SidebarContentProps) {
  const { isBackendLive, backendPort } = useSharedTelemetry(true);
  const runtime = useProjectsRuntime();
  const docGuides = useDocGuides();
  const workspaceCommands = useWorkspaceCommands();
  const [filter, setFilter] = useState('');
  const [openSections, setOpenSections] = useState(loadOpenSections);
  const inputRef = useRef<HTMLInputElement>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    // Runs before the page-wide "/" shortcut, which would open the search palette on top
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key !== '/' || e.ctrlKey || e.metaKey) return;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      e.stopPropagation();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const groups = useMemo<Array<{ title: string; pages: PageItem[] }>>(() => {
    const is = (...ids: string[]) => ids.includes(active);
    const apps: NavItem[] = projects.map((p) => {
      const label = formatProjectTitle(p);
      return {
        key: p.id,
        label,
        route: `projects/${p.id}`,
        active: is(`projects/${p.id}`, `project/${p.id}`),
        detail: p.frontendPort ? `:${p.frontendPort}` : undefined,
        running: runtime ? isRunning(runtime[p.id]) : undefined,
        text: `${label} ${p.title} ${p.id} ${p.framework || ''} ${p.description || ''} ${p.frontendPort || ''}`.toLowerCase(),
      };
    });
    // The saved list and the backend's list come in different orders
    apps.sort((a, b) => a.label.localeCompare(b.label));
    const libraries: NavItem[] = packages.map((p) => ({
      key: p.id,
      label: p.displayName || p.name,
      route: `packages/${p.id}`,
      active: is(`packages/${p.id}`, `package/${p.id}`, p.id),
      text: `${p.displayName || ''} ${p.name} ${p.id} ${p.description || ''}`.toLowerCase(),
    }));
    const guides: NavItem[] = docGuides.map((g) => ({
      key: g.id,
      label: g.title,
      route: `docs/${g.slug || g.id}`,
      active: isGuideActive(active, g),
      text: `${g.title} ${g.description} ${g.id} ${g.category || ''}`.toLowerCase(),
    }));
    const everydayTab = isEverydayRoute(active) ? resolveEverydayRouteToTab(active) : null;
    const utilities: NavItem[] = EVERYDAY_TABS.map((t) => ({
      key: t.id,
      label: t.label,
      route: `everyday/${t.id}`,
      active: everydayTab === t.id,
      text: `${t.label} ${t.subtitle} ${t.keywords.join(' ')}`.toLowerCase(),
    }));
    const page = (
      key: string,
      icon: IconName,
      label: string,
      aliases: string[],
      words: string,
      extra: Partial<PageItem> = {}
    ): PageItem => ({
      key,
      icon,
      label,
      route: key,
      active: is(key, ...aliases),
      text: `${label} ${words}`.toLowerCase(),
      ...extra,
    });
    const list = (children: NavItem[]): Partial<PageItem> => ({ detail: String(children.length), children });

    return [
      {
        title: 'Workspace',
        pages: [
          page('overview', 'home', 'Overview', [], 'home dashboard'),
          page('projects', 'apps', 'Projects', [], 'apps games', list(apps)),
          page('packages', 'package', 'Packages', ['packages-dashboard'], 'libraries', list(libraries)),
          page('docs', 'docs', 'Docs', ['docs-dashboard'], 'guides documentation', list(guides)),
          page('everyday', 'everyday', 'Everyday', [], 'utilities personal', { ...list(utilities), active: false }),
        ],
      },
      {
        title: 'Tools',
        pages: [
          page('terminal', 'terminal', 'Terminal', [], 'shell command line', { detail: 'Ctrl `' }),
          page('assistant', 'assistant', 'AI Assistant', [], 'ai avatar voice soul robot desktop control ollama routines'),
          page('scripts', 'scripts', 'Scripts', ['commands', 'runners'], 'runners npm commands'),
          page('drive', 'drive', 'Telegram Drive', [], 'cloud storage files upload download backup'),
          page('github', 'github', 'GitHub Monitor', [], 'repositories projects search report watch download', { active: active === 'github' || active.startsWith('github/') }),
          page('media', 'media', 'Media Vault', [], 'televault movies series music songs images books telegram', { active: active === 'media' || active.startsWith('media/') }),
          page('apis', 'apis', 'Free API Hub', [], 'public free apis endpoints developer', { active: active === 'apis' || active.startsWith('apis/') }),
          page('computer', 'computer', 'Computer', ['system'], 'performance monitor cpu ram battery'),
          page('portal', 'hub', 'Developer Hub', ['hub'], 'github links consoles'),
        ],
      },
      {
        title: 'Activity',
        pages: [
          page('code-updates', 'updates', 'Code Updates', [], 'git commits changes'),
          page('changelog', 'changelog', 'Changelog', ['catalog', 'portfolio', 'showcase'], 'releases versions', { external: true }),
        ],
      },
    ];
  }, [active, packages, projects, runtime, docGuides]);

  const query = filter.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return null;
    const words = query.split(/\s+/);
    const hit = (item: NavItem) => words.every((w) => item.text.includes(w));
    const pages = groups.flatMap((g) => g.pages);
    const scripts: NavItem[] = workspaceCommands.map((s) => ({
      key: s.id,
      label: s.name,
      route: 'scripts',
      text: `${s.name} ${s.command} ${s.description} ${s.badge}`.toLowerCase(),
    }));
    const lists = pages.filter((p) => p.children).map((p) => ({ title: p.label, items: p.children!.filter(hit) }));
    return [
      // Counts and shortcuts of a page mean nothing in a result list
      { title: 'Pages', items: pages.filter(hit).map((p): NavItem => ({ ...p, detail: undefined })) },
      ...lists,
      { title: 'Scripts', items: scripts.filter(hit).slice(0, 8) },
    ].filter((g) => g.items.length > 0);
  }, [groups, query, workspaceCommands]);

  const open = (item: NavItem) => {
    if (item.route === 'changelog') {
      openChangelogPanel();
    } else {
      onNavigate(item.route);
    }
  };

  const toggle = (key: string, isOpen: boolean) => {
    const next = { ...openSections, [key]: !isOpen };
    setOpenSections(next);
    try {
      window.localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(next));
    } catch {
      // the choice simply is not remembered
    }
  };

  const runningCount = projects.filter((p) => isRunning(runtime?.[p.id])).length;

  return (
    <>
      <div className="h-14 pl-4 pr-3 flex items-center justify-between shrink-0">
        <button type="button" className="cursor-pointer rounded-lg" onClick={() => onNavigate('overview')} aria-label="Go to Overview">
          <SoulLogo size="md" variant="full" />
        </button>
      </div>

      <div className="px-3 pb-2 shrink-0 relative">
        <Icon name="search" className="w-4 h-4 absolute left-6 top-2.5 text-zinc-500 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches?.length) open(matches[0].items[0]);
            if (e.key === 'Escape' && filter) {
              e.stopPropagation(); // the first Escape clears the filter, the next one closes the sidebar
              setFilter('');
            }
          }}
          placeholder="Filter"
          aria-label="Filter the sidebar"
          className="w-full h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] pl-9 pr-9 text-[13px] text-white placeholder-zinc-500 !outline-none focus:border-sky-400/60"
        />
        {filter && (
          <button
            type="button"
            className="absolute right-4 top-1 h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Clear filter"
            onClick={() => {
              setFilter('');
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <nav ref={navRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scroll px-3 pb-4" aria-label="Workspace">
        {matches?.map((group) => (
          <section key={group.title}>
            <GroupTitle>{group.title}</GroupTitle>
            {group.items.map((item) => (
              <ChildRow key={item.key} item={item} onOpen={open} />
            ))}
          </section>
        ))}
        {matches?.length === 0 && <p className="px-2.5 pt-4 text-[13px] text-zinc-400">Nothing matches “{filter.trim()}”.</p>}

        {!matches &&
          groups.map((group) => (
            <section key={group.title}>
              <GroupTitle>{group.title}</GroupTitle>
              {group.pages.map((item) => {
                const childActive = Boolean(item.children?.some((c) => c.active));
                const isOpen = openSections[item.key] ?? childActive;
                return (
                  <div key={item.key}>
                    <div className="relative">
                      <button
                        type="button"
                        aria-current={item.active ? 'page' : undefined}
                        className={`${ROW} min-h-9 py-1.5 text-sm ${item.children ? 'pr-10' : ''} ${
                          childActive && !item.active ? 'text-white font-semibold hover:bg-white/[0.05]' : rowColor(item.active)
                        }`}
                        onClick={() => open(item)}
                      >
                        <Icon name={item.icon} className={`w-4 h-4 ${item.active || childActive ? 'text-sky-300' : 'text-zinc-400'}`} />
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.detail && <span className="text-xs font-normal tabular-nums text-zinc-500">{item.detail}</span>}
                        {item.external && <Icon name="external" className="w-3.5 h-3.5 text-zinc-500" />}
                      </button>
                      {item.children && (
                        <button
                          type="button"
                          className="no-neu absolute right-1 top-1 h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? 'Hide' : 'Show'} the ${item.label} list`}
                          onClick={() => toggle(item.key, isOpen)}
                        >
                          <Icon name="chevron" className={`w-3.5 h-3.5 ${isOpen ? 'rotate-90' : ''}`} />
                        </button>
                      )}
                    </div>
                    {item.children && isOpen && (
                      <div className="ml-[17px] pl-2.5 my-1 border-l border-white/[0.08]">
                        {item.children.map((child) => (
                          <ChildRow key={child.key} item={child} onOpen={open} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          ))}
      </nav>

      <div className="shrink-0 border-t border-white/[0.08] p-3">
        <button
          type="button"
          aria-current={active === 'profile' ? 'page' : undefined}
          className={`${ROW} min-h-9 py-1.5 text-sm ${rowColor(active === 'profile')}`}
          onClick={() => onNavigate('profile')}
        >
          <Icon name="profile" className="w-4 h-4 text-zinc-400" />
          <span className="flex-1 truncate">Profile</span>
          <span className="text-xs font-normal text-zinc-500">Ctrl 0</span>
        </button>
        <button
          type="button"
          className={`${ROW} min-h-9 py-1.5 text-[13px] text-zinc-400 hover:text-white hover:bg-white/[0.05]`}
          onClick={onOpenLogs}
          title={isBackendLive ? `Backend on port ${backendPort}. Open live logs` : 'The backend does not answer. Open live logs'}
        >
          <span className="w-4 flex justify-center shrink-0">
            <span className={`h-2 w-2 rounded-full ${isBackendLive ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          </span>
          <span className="flex-1 truncate">
            {!isBackendLive ? 'Backend offline' : runtime ? `${runningCount} of ${projects.length} apps running` : 'Checking apps'}
          </span>
          <span className="text-xs text-zinc-500">Logs</span>
        </button>
      </div>
    </>
  );
}

function SidebarLogs({ onClose }: { onClose: () => void }) {
  const { isBackendLive, backendPort } = useSharedTelemetry(true);
  return <LiveLogsModal open onClose={onClose} isBackendLive={isBackendLive} backendPort={backendPort} />;
}

const NO_PACKAGES: PackageData[] = [];
const NO_PROJECTS: ProjectData[] = [];

export default function Sidebar({
  active = 'overview',
  packages = NO_PACKAGES,
  projects = NO_PROJECTS,
  menuOpen = false,
  onNavigate,
  onClose,
}: SidebarProps) {
  const [mounted, setMounted] = useState(menuOpen);
  const [logsOpen, setLogsOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  // Focus goes to the filter on open and back to where it was on close
  useLayoutEffect(() => {
    if (!menuOpen) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const drawer = asideRef.current;
    drawer?.querySelector('input')?.focus({ preventScroll: true });
    return () => {
      const focused = document.activeElement;
      if (!focused || focused === document.body || drawer?.contains(focused)) opener?.focus?.({ preventScroll: true });
    };
  }, [menuOpen]);

  // Keep the content while the drawer slides out, then drop it
  useEffect(() => {
    if (menuOpen) {
      setMounted(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setMounted(false), 350);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);

  return (
    <>
      <aside
        ref={asideRef}
        inert={!menuOpen}
        className={`shrink-0 h-full overflow-hidden bg-[#0b0b0e] flex flex-col portal-sidebar-drawer relative z-20 ${
          menuOpen ? 'w-[min(86vw,19rem)] border-r border-white/[0.08]' : 'w-0 border-r-0'
        }`}
        aria-label="Monorepo navigation sidebar"
      >
        <div className="w-[min(86vw,19rem)] h-full flex flex-col shrink-0">
          {(menuOpen || mounted) && (
            <SidebarContent
              active={active}
              packages={packages}
              projects={projects}
              onNavigate={onNavigate}
              onClose={onClose}
              onOpenLogs={() => setLogsOpen(true)}
            />
          )}
        </div>
      </aside>

      {logsOpen && <SidebarLogs onClose={() => setLogsOpen(false)} />}
    </>
  );
}
