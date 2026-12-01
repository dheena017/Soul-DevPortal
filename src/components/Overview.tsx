import React, { useState, useMemo } from 'react';
import { usePersistedTab } from '../utils/usePersistedTab';
import { consoleLogger } from '@workspace/logger';
import CopyButton from './CopyButton';
import StatsCards from './StatsCards';
import EmptyState from './EmptyState';
import { PackageData, ProjectData, StatsData } from '../types';
import { PACKAGE_METADATA_MAP } from '../features/packages/packagesConstants';
import { DOCUMENTATION_GUIDES_REGISTRY } from '../features/docs/docsConstants';
import { PROJECT_LOGOS, PROJECT_BRAND_MAP, formatProjectTitle } from '../features/projects/projectsConstants';
import { EVERYDAY_TABS } from '../features/everyday/everydayTabsRegistry';
import { HeroArtworkBackdrop, ProjectLogoImage } from './PortalVisuals';
import { openChangelogPanel } from '../utils/openStandalonePanel';

function getPackageInstallCommand(pkg: PackageData): string {
  if (pkg.id === 'logger') return 'npm install @workspace/logger';
  if (pkg.id === 'runner') return 'npm install @workspace/runner';
  return 'npm install @workspace/config';
}

function getPackagePythonInstallCommand(pkg: PackageData): string {
  if (pkg.id === 'logger') return 'pip install -e Soul-DevPortal-Packages/logger';
  if (pkg.id === 'runner') return 'pip install -e Soul-DevPortal-Packages/runner';
  if (pkg.id === 'config') return 'pip install -e Soul-DevPortal-Packages/config';
  return '';
}

export interface OverviewProps {
  packages?: PackageData[];
  projects?: ProjectData[];
  rootWorkspaces?: string[];
  rootScripts?: Record<string, string>;
  stats?: StatsData;
  onNavigate: (id: string) => void;
  onClearSearch?: () => void;
}

export default function Overview({
  packages = [],
  projects = [],
  rootWorkspaces = [],
  rootScripts = {},
  stats,
  onNavigate,
  onClearSearch,
}: OverviewProps) {
  const [activeTab, setActiveTab] = usePersistedTab<'apps' | 'packages' | 'docs'>(
    'soul-tab-overview',
    'apps',
    ['apps', 'packages', 'docs']
  );
  const [ecosystemFilter, setEcosystemFilter] = useState<'all' | 'npm' | 'python' | 'config'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'exports' | 'version'>('name');

  const filteredPackages = useMemo(() => {
    return packages
      .filter((pkg) => {
        if (ecosystemFilter === 'npm') return pkg.hasNpmManifest && !pkg.name.includes('config');
        if (ecosystemFilter === 'python') return pkg.hasPythonManifest || pkg.pythonModule;
        if (ecosystemFilter === 'config') return pkg.name?.includes('config') || pkg.id?.includes('config');
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return (a.displayName || a.name).localeCompare(b.displayName || b.name);
        if (sortBy === 'exports') {
          const aCount = (a.exports || []).length + (a.pythonExports || []).length;
          const bCount = (b.exports || []).length + (b.pythonExports || []).length;
          return bCount - aCount;
        }
        if (sortBy === 'version') return (b.version || '').localeCompare(a.version || '');
        return 0;
      });
  }, [packages, ecosystemFilter, sortBy]);

  const previewProjects = useMemo(() => {
    return projects || [];
  }, [projects]);

  return (
    <article className="w-full flex flex-col gap-8 pb-12 animate-in fade-in duration-300 portal-stagger">
      {/* ── Standardized Hero Header matching Pillar Dashboards ── */}
      <header className="neu-card w-full bg-[#111115] border border-white/[0.08] rounded-2xl p-5 md:p-6 flex flex-col gap-6 portal-header-sheen">
        <HeroArtworkBackdrop src="/visuals/hero-overview-mesh.jpg" alt="Soul Monorepo Mesh Visual" />
        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2 text-xs">
              <span className="neu-tile inline-flex items-center px-3 py-1.5 rounded-full bg-[#16161c] border border-white/[0.08] text-zinc-300 font-medium">Soul Workspace</span>
              <span className="text-zinc-600 font-bold px-0.5" aria-hidden="true">›</span>
              <strong className="neu-tile inline-flex items-center px-3 py-1.5 rounded-full bg-[#1c1c21] border border-white/15 text-white font-semibold">Overview Dashboard</strong>
            </div>

            <div className="neu-tile inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#16161c] border border-white/[0.1] text-xs font-semibold text-zinc-200 select-none">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
              </span>
              <span>Live Ecosystem · 3 Pillars · {projects.length || 9} Apps · {packages.length || 3} Packages</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">Soul Workspace Developer Portal</h1>
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold tracking-wider uppercase bg-[#16161c] border border-white/[0.1] text-zinc-200">
                  Enterprise Monorepo
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('code-updates')}
                  className="neu-btn group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#16161c] border border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/15 hover:text-white hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                  title="Open Automatic Codebase Updates by Date (#code-updates)"
                >
                  <span>🧬 Code Updates</span>
                </button>
                <button
                  type="button"
                  onClick={() => openChangelogPanel()}
                  className="neu-btn group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#16161c] border border-sky-400/35 text-sky-200 hover:bg-sky-500/15 hover:text-white hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
                  title="Open Workspace Changelog in New Tab / Desktop Panel"
                >
                  <span>Changelog</span>
                  <span className="portal-arrow-glide">↗</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('portal')}
                  className="neu-btn group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 hover:-translate-y-0.5 active:translate-y-0 transition-all shrink-0 cursor-pointer"
                  title="Open full Developer Portal Hub with GitHub links & live endpoints"
                >
                  <span>Developer Hub &amp; GitHub Links</span>
                  <span className="portal-arrow-glide">→</span>
                </button>
              </div>
            </div>
            <p className="text-xs md:text-sm text-zinc-300 leading-relaxed max-w-4xl">
              Unified command center, runtime telemetry, live port topology, and SDK catalog for all applications and shared libraries in the monorepo.
            </p>
          </div>

          {/* Dashboard Key Metrics Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1 portal-grid-stagger">
            <div className="neu-tile flex flex-col p-3.5 rounded-xl bg-[#16161c] border border-white/[0.08] hover:border-white/[0.2] portal-card-hover">
              <span className="text-xl font-extrabold text-white font-mono">3</span>
              <span className="text-xs font-semibold text-zinc-300 mt-0.5">Core Pillars</span>
            </div>
            <div className="neu-tile flex flex-col p-3.5 rounded-xl bg-[#16161c] border border-white/[0.08] hover:border-white/[0.2] portal-card-hover">
              <span className="text-xl font-extrabold text-emerald-400 font-mono">{projects.length || 8}</span>
              <span className="text-xs font-semibold text-zinc-300 mt-0.5">Integrated Apps</span>
            </div>
            <div className="neu-tile flex flex-col p-3.5 rounded-xl bg-[#16161c] border border-white/[0.08] hover:border-white/[0.2] portal-card-hover">
              <span className="text-xl font-extrabold text-purple-300 font-mono">{packages.length || 3}</span>
              <span className="text-xs font-semibold text-zinc-300 mt-0.5">Shared Packages</span>
            </div>
            <div className="neu-tile flex flex-col p-3.5 rounded-xl bg-[#16161c] border border-white/[0.08] hover:border-white/[0.2] portal-card-hover">
              <span className="text-xl font-extrabold text-sky-300 font-mono">5</span>
              <span className="text-xs font-semibold text-zinc-300 mt-0.5">Architecture Specs</span>
            </div>
            <div className="neu-tile flex flex-col p-3.5 rounded-xl bg-[#16161c]/95 border border-white/[0.08] hover:border-white/[0.2] portal-card-hover">
              <span className="text-xl font-extrabold text-emerald-400 font-mono">0</span>
              <span className="text-xs font-semibold text-zinc-300 mt-0.5">Port Collisions</span>
            </div>
          </div>
        </div>
      </header>

      {/* ── 3 Pillars Gateway Navigation ── */}
      <section className="w-full flex flex-col gap-4" aria-label="Monorepo 3 Pillars Navigation">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 portal-grid-stagger">
          <div
            className="group flex flex-col justify-between p-6 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] cursor-pointer gap-4 h-full portal-card-hover portal-header-sheen"
            onClick={() => onNavigate('projects')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') onNavigate('projects'); }}
          >
            <HeroArtworkBackdrop src="/visuals/pillar-projects-topology.jpg" alt="" opacityClass="opacity-50 sm:opacity-65" />
            <div className="relative z-10 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-xl neu-inset bg-[#16161c]/90 border border-white/[0.1] flex items-center justify-center text-2xl portal-emblem-hover">
                  💻
                </span>
                <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-[#16161c]/90 border border-white/[0.1] text-zinc-200">
                  Pillar 1
                </span>
              </div>
              <h3 className="text-lg font-bold text-white group-hover:text-white transition-colors">
                Projects &amp; Applications
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {projects.length || 8} fullstack applications, strict client &amp; server port allocations (:5173-:5180 / :8000-:8008), and SQLite datastores.
              </p>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 text-xs font-bold text-zinc-200 pt-3 border-t border-white/[0.06] group-hover:text-white transition-colors">
              <span>Explore {projects.length || 8} Apps</span>
              <span className="portal-arrow-glide">→</span>
            </div>
          </div>

          <div
            className="group flex flex-col justify-between p-6 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] cursor-pointer gap-4 h-full portal-card-hover portal-header-sheen"
            onClick={() => onNavigate('packages')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') onNavigate('packages'); }}
          >
            <HeroArtworkBackdrop src="/visuals/pillar-packages-core.jpg" alt="" opacityClass="opacity-50 sm:opacity-65" />
            <div className="relative z-10 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-xl neu-inset bg-[#16161c]/90 border border-white/[0.1] flex items-center justify-center text-2xl portal-emblem-hover">
                  📦
                </span>
                <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-[#16161c]/90 border border-white/[0.1] text-zinc-200">
                  Pillar 2
                </span>
              </div>
              <h3 className="text-lg font-bold text-white group-hover:text-white transition-colors">
                Shared Packages
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Core reusable libraries: @workspace/logger (universal logging), @workspace/runner (CLI supervisor), and @workspace/config (design tokens).
              </p>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 text-xs font-bold text-zinc-200 pt-3 border-t border-white/[0.06] group-hover:text-white transition-colors">
              <span>Inspect {packages.length || 3} Packages</span>
              <span className="portal-arrow-glide">→</span>
            </div>
          </div>

          <div
            className="group flex flex-col justify-between p-6 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] cursor-pointer gap-4 h-full portal-card-hover portal-header-sheen"
            onClick={() => onNavigate('docs')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter') onNavigate('docs'); }}
          >
            <HeroArtworkBackdrop src="/visuals/pillar-docs-blueprint.jpg" alt="" opacityClass="opacity-50 sm:opacity-65" />
            <div className="relative z-10 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="w-12 h-12 rounded-xl neu-inset bg-[#16161c]/90 border border-white/[0.1] flex items-center justify-center text-2xl portal-emblem-hover">
                  📚
                </span>
                <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider bg-[#16161c]/90 border border-white/[0.1] text-zinc-200">
                  Pillar 3
                </span>
              </div>
              <h3 className="text-lg font-bold text-white group-hover:text-white transition-colors">
                Docs &amp; Specifications
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                5 authoritative architecture guides: mandatory golden rules, port matrices, tech stack standards, and compliance cheatsheets.
              </p>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 text-xs font-bold text-zinc-200 pt-3 border-t border-white/[0.06] group-hover:text-white transition-colors">
              <span>Read 5 Guides</span>
              <span className="portal-arrow-glide">→</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Codebase Telemetry Metrics Cards ── */}
      <StatsCards stats={stats} packagesCount={packages.length || 3} projectsCount={projects?.length || 8} />

      {/* ── Ecosystem Tabs Navigation ── */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 neu-tray bg-[#09090c] border border-white/[0.08] rounded-xl self-start" role="tablist" aria-label="Ecosystem overview sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'apps'}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs transition-all cursor-pointer ${
            activeTab === 'apps'
              ? 'text-white font-bold border border-white/20'
              : 'text-zinc-300 hover:text-white hover:bg-white/[0.06] border border-transparent font-medium'
          }`}
          onClick={() => setActiveTab('apps')}
        >
          <svg className={`w-3.5 h-3.5 ${activeTab === 'apps' ? 'text-white' : 'text-zinc-400'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <line x1="8" y1="21" x2="16" y2="21" />
            <line x1="12" y1="17" x2="12" y2="21" />
          </svg>
          <span>Consumer Applications</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'apps' ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 font-bold' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'}`}>{projects.length || 8}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'packages'}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs transition-all cursor-pointer ${
            activeTab === 'packages'
              ? 'text-white font-bold border border-white/20'
              : 'text-zinc-300 hover:text-white hover:bg-white/[0.06] border border-transparent font-medium'
          }`}
          onClick={() => setActiveTab('packages')}
        >
          <svg className={`w-3.5 h-3.5 ${activeTab === 'packages' ? 'text-white' : 'text-zinc-400'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="16.5" y1="9.4" x2="7.55" y2="4.24" />
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
          <span>Shared Packages</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'packages' ? 'bg-purple-500/25 text-purple-200 border border-purple-500/40 font-bold' : 'bg-purple-500/15 text-purple-400 border border-purple-500/30'}`}>{packages.length || 3}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'docs'}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs transition-all cursor-pointer ${
            activeTab === 'docs'
              ? 'text-white font-bold border border-white/20'
              : 'text-zinc-300 hover:text-white hover:bg-white/[0.06] border border-transparent font-medium'
          }`}
          onClick={() => setActiveTab('docs')}
        >
          <svg className={`w-3.5 h-3.5 ${activeTab === 'docs' ? 'text-white' : 'text-zinc-400'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
          <span>Architecture Specifications</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${activeTab === 'docs' ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40 font-bold' : 'bg-sky-500/15 text-sky-400 border border-sky-500/30'}`}>5</span>
        </button>
      </div>

      {/* ── Tab 1: Integrated Consumer Applications ── */}
      {activeTab === 'apps' && projects && projects.length > 0 && (
        <section key="tab-apps" className="w-full flex flex-col gap-4 tab-content-animate min-w-0" aria-label="Integrated monorepo applications">
          <div className="neu-card flex flex-wrap items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-[#111115] border border-white/[0.08]">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400">PILLAR 1: APPLICATIONS</span>
              <h2 className="text-lg font-bold text-white">Integrated Consumer Applications</h2>
            </div>
            <button
              type="button"
              className="neu-btn group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#16161c] border border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.2] hover:bg-white/[0.06] transition-all cursor-pointer shrink-0"
              onClick={() => onNavigate('projects')}
            >
              <span>View all {projects.length} apps &amp; ports</span>
              <span className="portal-arrow-glide">→</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 portal-grid-stagger min-w-0">
            {previewProjects.map((p) => {
              const brand = PROJECT_BRAND_MAP[p.id];
              const displayTitle = formatProjectTitle(p.id, p.title);
              const logoSrc = p.logo || PROJECT_LOGOS[p.id];
              const hasAi = Boolean(p.aiEngine && p.aiEngine !== 'N/A');
              const aiSummary = hasAi ? p.aiEngine!.split('+')[0].trim() : null;
              const emblemColor = brand?.themeColor || '#38bdf8';
              const emblemBg = brand?.accentBg || 'rgba(56, 189, 248, 0.1)';

              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between p-5 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] cursor-pointer gap-4 h-full min-w-0 portal-card-hover"
                  onClick={() => onNavigate(`projects/${p.id}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onNavigate(`projects/${p.id}`); }}
                >
                  <div className="flex flex-col gap-3.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3 min-w-0">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className="neu-inset w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border overflow-hidden portal-emblem-hover"
                          style={{
                            borderColor: `${emblemColor}33`,
                            background: emblemBg,
                          }}
                        >
                          <ProjectLogoImage
                            src={logoSrc}
                            alt={`${displayTitle} logo`}
                            fallbackIcon={brand?.icon || '⚡'}
                            className="w-full h-full object-cover"
                            fallbackClassName="text-base"
                          />
                        </div>
                        <div className="flex flex-col min-w-0 flex-1">
                          <strong className="text-sm font-bold text-white group-hover:text-white transition-colors truncate">
                            {displayTitle}
                          </strong>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <code className="text-[11px] font-mono text-zinc-400 truncate">{p.id}</code>
                            {brand?.tag && <span className="text-[10px] font-mono text-zinc-500 truncate">· {brand.tag}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0 font-mono text-[11px]">
                        {p.frontendPort && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold shadow-[0_0_8px_rgba(16,185,129,0.12)]">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400"></span>
                            </span>
                            <span>FE :{p.frontendPort}</span>
                          </span>
                        )}
                        {p.backendPort && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 font-bold shadow-[0_0_8px_rgba(99,102,241,0.12)]">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-400"></span>
                            </span>
                            <span>BE :{p.backendPort}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="neu-inset flex flex-col justify-start gap-2 p-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-zinc-300 min-w-0">
                        <span className="text-zinc-500 shrink-0">⚡</span>
                        <span className="truncate">{p.framework || 'React 19 + Vite 8 + Tailwind v4'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-zinc-300 min-w-0">
                        <span className="text-zinc-500 shrink-0">🗄️</span>
                        <span className="truncate">{p.dbInfo || 'SQLite datastore'}</span>
                      </div>
                      {hasAi && (
                        <div className="flex items-center gap-2 text-zinc-200 font-medium min-w-0">
                          <span className="shrink-0">✨</span>
                          <span className="truncate">{aiSummary}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] text-xs font-semibold text-zinc-300 group-hover:text-white transition-colors">
                    <span>Inspect Application</span>
                    <span className="portal-arrow-glide">→</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Tab 2: Core Monorepo Packages ── */}
      {activeTab === 'packages' && (
        <section key="tab-packages" className="w-full flex flex-col gap-4 tab-content-animate" aria-label="Shared packages explorer">
          <div className="neu-card flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-[#111115] border border-white/[0.08]">
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-500">PILLAR 2: SHARED LIBRARIES</span>
              <h2 className="text-lg font-bold text-white">Core Monorepo Packages</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="neu-tray flex flex-wrap items-center gap-1 p-1 bg-[#151519] border border-[#212126] rounded-xl text-xs" role="tablist" aria-label="Filter packages by ecosystem">
                {(['all', 'npm', 'python', 'config'] as const).map((eco) => {
                  const label = eco === 'all' ? `All (${packages.length})` : eco === 'npm' ? 'TypeScript / Node' : eco === 'python' ? 'Python Modules' : 'Config';
                  const isActive = ecosystemFilter === eco;
                  return (
                    <button
                      key={eco}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                        isActive ? 'text-neutral-200 border border-[#212126]' : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                      }`}
                      onClick={() => setEcosystemFilter(eco)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-8 px-2.5 rounded-lg bg-[#151519] border border-[#212126] text-xs text-neutral-200 focus:outline-none focus:border-sky-500 font-medium"
              >
                <option value="name">Name (A-Z)</option>
                <option value="exports">Most Exports</option>
                <option value="version">Version</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 portal-grid-stagger">
            {filteredPackages.map((pkg) => {
              const meta = PACKAGE_METADATA_MAP[pkg.id] || {
                icon: '📦',
                theme: 'neutral' as const,
                role: 'Workspace Shared Library',
                tags: ['Shared Library', 'TypeScript'],
                scope: 'Monorepo Core',
              };
              const installCmd = getPackageInstallCommand(pkg);
              const pyInstallCmd = getPackagePythonInstallCommand(pkg);
              const exportsCount = (pkg.exports || []).length + (pkg.pythonExports || []).length + (pkg.typeScriptExports || []).length;

              return (
                <article
                  key={pkg.id}
                  className="group flex flex-col justify-between p-5 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] gap-4 portal-card-hover"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="neu-inset w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border border-white/[0.08] bg-[#09090c] text-xl portal-emblem-hover">
                          {meta.icon}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-mono font-bold text-zinc-200">v{pkg.version}</span>
                          <span className="text-[10px] font-mono text-zinc-500">packages/{pkg.id}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {pkg.hasNpmManifest && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#09090c] border border-white/[0.08] text-zinc-300 inline-flex items-center gap-1">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-sky-400"></span>
                            </span>
                            <span>npm</span>
                          </span>
                        )}
                        {pkg.hasPythonManifest && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#09090c] border border-white/[0.08] text-amber-300 inline-flex items-center gap-1">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-400"></span>
                            </span>
                            <span>python</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h3 className="text-base font-bold font-mono text-white group-hover:text-zinc-100 transition-colors">
                        {pkg.displayName || pkg.name}
                      </h3>
                      <span className="text-xs text-zinc-300 font-semibold">{meta.role}</span>
                      {pkg.description && (
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed min-h-[36px]">{pkg.description}</p>
                      )}
                    </div>

                    <div className="neu-inset grid grid-cols-3 gap-2 p-2 rounded-xl bg-[#09090c] border border-white/[0.08] text-center font-mono text-xs">
                      <div>
                        <span className="text-[10px] text-zinc-500 uppercase">EXPORTS</span>
                        <strong className="block text-xs font-bold text-white mt-0.5">{exportsCount} APIs</strong>
                      </div>
                      <div className="border-x border-white/[0.06]">
                        <span className="text-[10px] text-zinc-500 uppercase">LICENSE</span>
                        <strong className="block text-xs font-bold text-zinc-200 mt-0.5">{pkg.license || 'MIT'}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-500 uppercase">PYTHON</span>
                        <strong className="block text-xs font-bold text-zinc-300 mt-0.5 truncate">{pkg.pythonModule ? 'yes' : 'N/A'}</strong>
                      </div>
                    </div>

                    <div className="neu-inset flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#09090c] border border-white/[0.08] font-mono text-xs">
                      <code className="text-[11px] text-zinc-200 truncate">$ {installCmd}</code>
                      <CopyButton text={installCmd} variant="compact" label="" copiedLabel="Copied!" />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      className="neu-btn w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      onClick={() => onNavigate(`packages/${pkg.id}`)}
                    >
                      <span>Inspect Package API</span>
                      <span className="portal-arrow-glide">→</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Tab 3: Documentation Hub Overview ── */}
      {activeTab === 'docs' && (
        <section key="tab-docs" className="w-full flex flex-col gap-4 tab-content-animate" aria-label="Docs Dashboard and architectural specifications">
          <div className="neu-card flex flex-wrap items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-[#111115] border border-white/[0.08]">
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">PILLAR 3: SPECIFICATIONS</span>
              <h2 className="text-lg font-bold text-white">Official Architecture Documentation</h2>
            </div>
            <button
              type="button"
              className="neu-btn group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#16161c] border border-white/[0.08] text-zinc-200 hover:text-white hover:border-white/[0.2] hover:bg-white/[0.06] transition-all cursor-pointer"
              onClick={() => onNavigate('docs')}
            >
              <span>Open Docs Dashboard</span>
              <span className="portal-arrow-glide">→</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 portal-grid-stagger">
            {DOCUMENTATION_GUIDES_REGISTRY.map((guide) => (
              <div
                className="group flex flex-col justify-between p-5 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] cursor-pointer gap-4 portal-card-hover"
                key={guide.id}
                onClick={() => onNavigate(`docs/${guide.slug || guide.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') onNavigate(`docs/${guide.slug || guide.id}`); }}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-2xl portal-emblem-hover">{guide.icon}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#09090c] border border-white/[0.08] text-zinc-300">
                      {guide.badge}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white group-hover:text-zinc-100 transition-colors">
                    {guide.title}
                  </h3>
                  <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">{guide.description}</p>
                </div>
                <div className="flex items-center gap-1 text-xs font-bold text-zinc-300 pt-2 border-t border-white/[0.06] group-hover:text-white transition-colors">
                  <span>Read Specification</span>
                  <span className="portal-arrow-glide">→</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Unified Everyday Utilities Hub ── */}
      <section className="w-full flex flex-col gap-3" aria-label="Everyday Utilities Unified Hub">
        <div className="neu-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-[#111115] border border-white/[0.08]">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
              Everyday Utilities
            </h2>
            <p className="text-xs text-zinc-400">
              One unified personal &amp; daily workspace with {EVERYDAY_TABS.length} horizontal tabbed tools synced via SQLite WAL.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('everyday')}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 text-xs font-bold text-emerald-200 cursor-pointer self-start sm:self-auto"
          >
            <span>Open Everyday Utilities →</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/35 text-emerald-300">Ctrl+7</span>
          </button>
        </div>

        <div className="p-5 rounded-2xl neu-card bg-[#121216] border border-emerald-500/25 hover:border-emerald-400/40 transition-colors flex flex-col gap-4 portal-card-hover">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
            {EVERYDAY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id === 'overview' ? 'everyday' : `everyday/${tab.id}`)}
                className="p-3 rounded-xl neu-tile bg-[#09090c] border border-white/[0.07] hover:border-emerald-400/35 text-left transition-all cursor-pointer flex flex-col gap-1"
              >
                <span className="text-lg">{tab.icon}</span>
                <span className="text-xs font-bold text-white leading-snug">{tab.label}</span>
                <span className="text-[10px] text-zinc-400 line-clamp-2 leading-tight">{tab.subtitle}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Command Runners & Computer Monitor Gateway Banners ── */}
      <div className="w-full grid grid-cols-1 xl:grid-cols-2 gap-5 portal-grid-stagger">
        <section className="group w-full p-6 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] flex flex-col justify-between gap-5 portal-card-hover portal-header-sheen">
          <HeroArtworkBackdrop src="/visuals/pillar-scripts-terminal.jpg" alt="" opacityClass="opacity-50 sm:opacity-65" />
          <div className="relative z-10 flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#09090c]/90 border border-white/[0.08] flex items-center justify-center text-2xl shrink-0 portal-emblem-hover">
              ⚡
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white">15 Monorepo Automation Scripts</h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#09090c]/90 border border-white/[0.08] text-zinc-300">
                  FastAPI · Vite · TS Gates
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Orchestrate all {projects.length || 8} fullstack applications concurrently, launch micro-app dev servers,
                and supervise port lifecycles from the dedicated Command Runner.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="neu-btn relative z-10 w-full sm:w-auto self-start inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 transition-all cursor-pointer"
            onClick={() => onNavigate('scripts')}
          >
            <span>Open Scripts &amp; Runners Center</span>
            <span className="portal-arrow-glide">→</span>
          </button>
        </section>

        <section className="group w-full p-6 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-sky-400/25 hover:border-sky-400/45 flex flex-col justify-between gap-5 portal-card-hover portal-header-sheen">
          <HeroArtworkBackdrop src="/visuals/pillar-computer-silicon.jpg" alt="" opacityClass="opacity-50 sm:opacity-65" />
          <div className="relative z-10 flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-sky-500/12 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0 portal-emblem-hover">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <line x1="8" y1="21" x2="16" y2="21" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white">Computer &amp; Performance Monitor</h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-sky-500/15 border border-sky-400/30 text-sky-300">
                  CPU · RAM · GPU · Wi-Fi
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Inspect live host silicon, motherboard DIMM slots, GPU displays, NVMe sector health, Wi-Fi signal strength,
                and running processes with real-time SVG telemetry gauges.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="relative z-10 w-full sm:w-auto self-start inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-sky-500/18 border border-sky-400/40 text-sky-200 hover:bg-sky-500/25 hover:text-white transition-all cursor-pointer"
            onClick={() => onNavigate('computer')}
          >
            <span>Open Computer &amp; Performance</span>
            <span className="portal-arrow-glide">→</span>
          </button>
        </section>
      </div>
    </article>
  );
}
