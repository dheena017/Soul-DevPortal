import React, { useState, useMemo, useRef, useEffect } from 'react';
import ScrollRow from '../../components/ScrollRow';
import { consoleLogger } from '@workspace/logger';
import CopyButton from '../../components/CopyButton';
import PageHeader from '../../components/PageHeader';
import { useWorkspaceCommands } from '../../services/workspaceCatalog';
import { ScriptDefinition, toScriptDefinition } from './scriptsConstants';

export interface ScriptsViewProps {
  rootScripts?: Record<string, string>;
  onNavigate: (viewId: string) => void;
}

/** Cards shown before "Show all". */
const FIRST_PAGE = 24;

export default function ScriptsView({ rootScripts = {}, onNavigate }: ScriptsViewProps) {
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [activeRuntime, setActiveRuntime] = useState<string>('npm');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Root package.json scripts as /api/workspace sent them; none until it answers
  const commands = useWorkspaceCommands();
  const allScripts = useMemo(() => commands.map(toScriptDefinition), [commands]);

  // Keyboard shortcut: '/' focuses search, 'Escape' clears
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement !== searchInputRef.current &&
        !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery('');
        } else {
          searchInputRef.current?.blur();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedCards((prev) => {
      const isNowExpanded = !prev[id];
      consoleLogger.action('SCRIPTS', `${isNowExpanded ? 'Inspecting' : 'Collapsed'} command drawer: ${id}`);
      return { ...prev, [id]: isNowExpanded };
    });
  };

  const categories = [
    { id: 'all', label: 'All Commands', count: allScripts.length },
    { id: 'orchestration', label: 'Orchestration', count: allScripts.filter((s) => s.category === 'orchestration').length },
    { id: 'apps', label: 'Applications', count: allScripts.filter((s) => s.category === 'apps').length },
    { id: 'portal', label: 'Developer Portal', count: allScripts.filter((s) => s.category === 'portal').length },
    { id: 'pipeline', label: 'Build & Quality', count: allScripts.filter((s) => s.category === 'pipeline').length },
    { id: 'setup', label: 'Dependencies', count: allScripts.filter((s) => s.category === 'setup').length },
    { id: 'automation', label: 'Automation Scripts', count: allScripts.filter((s) => s.category === 'automation').length },
  ];

  const filteredScripts = useMemo(() => {
    return allScripts.filter((s) => {
      const matchesCategory = filterCategory === 'all' || s.category === filterCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.command.toLowerCase().includes(query) ||
        s.description.toLowerCase().includes(query) ||
        s.id.toLowerCase().includes(query) ||
        (s.ports && s.ports.toLowerCase().includes(query));
      return matchesCategory && matchesQuery;
    });
  }, [allScripts, filterCategory, searchQuery]);

  const shownScripts = showAll || searchQuery.trim() ? filteredScripts : filteredScripts.slice(0, FIRST_PAGE);

  const formatCommand = (script: ScriptDefinition) => {
    if (activeRuntime === 'pnpm') {
      return script.name.replace(/^npm run /, 'pnpm ');
    } else if (activeRuntime === 'yarn') {
      return script.name.replace(/^npm run /, 'yarn ');
    } else if (activeRuntime === 'bun') {
      return script.name.replace(/^npm run /, 'bun run ');
    }
    return script.name;
  };

  return (
    <div className="w-full flex flex-col gap-6 pb-12 animate-in fade-in duration-300 portal-stagger">
      <PageHeader
        title="Commands"
        icon="⌨️"
        onBack={() => onNavigate('overview')}
        stats={[
          { label: 'commands', value: allScripts.length },
          { label: 'for apps', value: allScripts.filter((s) => s.category === 'apps').length },
          { label: 'to start everything', value: allScripts.filter((s) => s.category === 'orchestration').length },
          { label: 'for automation', value: allScripts.filter((s) => s.category === 'automation').length },
        ]}
        actions={
          <CopyButton
            text="python Soul-DevPortal-Packages/runner/external/run_all.py --kill-port"
            label="Copy start-all command"
            className="h-8"
          />
        }
      />

      {/* ── Search & View Mode Toolbar ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 neu-card bg-[#111115] border border-white/[0.08] rounded-xl">
        {/* Search Box */}
        <div className="relative flex-1 min-w-[260px] flex items-center">
          <svg className="absolute left-3 w-4 h-4 text-zinc-500 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search scripts, flags, ports (:5173, :8000)... (Press '/' to focus)"
            aria-label="Filter command scripts"
            className="w-full h-10 pl-9 pr-9 rounded-lg bg-[#09090c] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 transition-all font-mono"
          />
          {searchQuery ? (
            <button
              type="button"
              className="absolute right-3 text-xs text-zinc-400 hover:text-white p-1 cursor-pointer"
              onClick={() => setSearchQuery('')}
              aria-label="Clear script filter"
              title="Clear search"
            >
              ✕
            </button>
          ) : (
            <kbd className="absolute right-3 px-1.5 py-0.5 rounded bg-[#16161c] border border-white/[0.08] text-[10px] text-zinc-400 font-mono">
              /
            </kbd>
          )}
        </div>

        {/* View Mode Segmented Controls */}
        <div className="neu-tray inline-flex p-1 bg-[#09090c] border border-white/[0.08] rounded-lg gap-1" role="tablist" aria-label="View mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'grid'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'grid'
                ? 'text-white border border-white/20 font-bold'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
            }`}
            onClick={() => {
              consoleLogger.action('SCRIPTS', 'Switched view mode to Deck Grid');
              setViewMode('grid');
            }}
          >
            Deck View
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'table'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'table'
                ? 'text-white border border-white/20 font-bold'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
            }`}
            onClick={() => {
              consoleLogger.action('SCRIPTS', 'Switched view mode to Dense Table');
              setViewMode('table');
            }}
          >
            Table View
          </button>
        </div>
      </div>

      {/* ── Category Filter Pills & Runtime Selector Row ── */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <ScrollRow role="tablist" aria-label="Filter scripts by category" className="neu-tray p-1 bg-[#09090c] border border-white/[0.08] rounded-xl">
          {categories.map((cat) => {
            const isActive = filterCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'text-white font-bold border border-white/20'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent font-medium'
                }`}
                onClick={() => setFilterCategory(cat.id)}
              >
                <span>{cat.label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${isActive ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35 font-bold' : 'bg-[#16161c] text-zinc-400 border border-white/[0.08]'}`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </ScrollRow>

        {/* Runtime Selector */}
        <div className="flex items-center gap-2 text-xs text-zinc-400 self-end md:self-auto">
          <span className="font-medium">Package Manager:</span>
          <select
            value={activeRuntime}
            onChange={(e) => setActiveRuntime(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-zinc-400 font-medium cursor-pointer"
            aria-label="Select package manager runtime"
          >
            <option value="npm">npm</option>
            <option value="pnpm">pnpm</option>
            <option value="yarn">yarn</option>
            <option value="bun">bun</option>
          </select>
        </div>
      </div>

      {/* ── Command Deck Cards Grid ── */}
      {viewMode === 'grid' ? (
        <div key={`${viewMode}-${filterCategory}`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 portal-grid-stagger">
          {shownScripts.map((script) => {
            const formattedRunCmd = formatCommand(script);
            const isExpanded = Boolean(expandedCards[script.id]);

            return (
              <div
                key={script.id}
                className="group flex flex-col justify-between p-4 sm:p-5 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] gap-3.5 portal-card-hover"
              >
                {/* Card Top: Code Pill, Category Badge, Copy Button */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <div className="neu-inset inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09090c] border border-white/[0.08] min-w-0">
                      <span className="text-amber-400 font-mono font-bold text-xs select-none">$</span>
                      <code className="text-xs font-mono font-bold text-white truncate max-w-[190px]">
                        {formattedRunCmd}
                      </code>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-[#09090c] border border-white/[0.08] text-zinc-400 shrink-0">
                      {script.badge}
                    </span>
                  </div>
                  <CopyButton text={formattedRunCmd} variant="compact" label="Copy" />
                </div>

                {/* Description */}
                <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed min-h-[36px]">
                  {script.description}
                </p>

                {/* Ports, and whether it frees them first */}
                <div className="flex items-center gap-2 flex-wrap">
                  {script.ports ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#09090c] border border-white/[0.08] text-[11px] font-mono text-emerald-400">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400"></span>
                      </span>
                      <span>{script.ports}</span>
                    </span>
                  ) : null}
                  {script.command.includes('--kill-port') && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#09090c] border border-white/[0.08] text-[11px] font-mono text-zinc-300">
                      <svg className="w-3.5 h-3.5 text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                      <span>Frees the port first</span>
                    </span>
                  )}
                </div>

                {/* Execution Details Toggle & Category Footer */}
                <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 min-h-8 text-[11px] font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    onClick={() => toggleExpand(script.id)}
                    aria-expanded={isExpanded}
                  >
                    <span>{isExpanded ? 'Hide implementation details' : 'Inspect execution details'}</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-white' : 'text-zinc-500'}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                    {script.category}
                  </span>
                </div>

                {/* Drawer with full raw command and copy option */}
                {isExpanded && (
                  <div className="neu-inset flex flex-col gap-2.5 p-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs font-mono animate-in fade-in duration-150">
                    <div className="flex flex-col gap-1">
                      <span className="text-zinc-400 font-semibold text-[10px] uppercase tracking-wider">
                        Raw Execution String:
                      </span>
                      <div className="neu-tile flex items-center justify-between gap-2 p-2 rounded-lg bg-[#16161c] border border-white/[0.08]">
                        <code className="text-zinc-200 text-[11px] break-all">
                          {rootScripts[script.id] || script.command}
                        </code>
                        <CopyButton text={rootScripts[script.id] || script.command} variant="compact" label="Copy" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-0.5">
                      <span>Target: <strong className="text-white uppercase">{script.category}</strong></span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ── Dense Table View ── */
        <div className="w-full neu-inset bg-[#121216] border border-white/[0.08] rounded-2xl overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs font-sans">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#09090c] text-zinc-400">
                <th className="py-3 px-4 font-semibold">Command</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Allocated Ports</th>
                <th className="py-3 px-4 font-semibold">Description</th>
                <th className="py-3 px-4 font-semibold">Execution String</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {shownScripts.map((script) => (
                <tr key={script.id} className="border-b border-white/[0.06] hover:bg-[#16161c] transition-colors">
                  <td className="py-3 px-4">
                    <code className="font-mono text-white font-bold">{formatCommand(script)}</code>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#09090c] border border-white/[0.08] text-zinc-300">
                      {script.category}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono">
                    <span className={script.ports ? 'text-emerald-400 font-bold' : 'text-zinc-600'}>
                      {script.ports || '—'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-zinc-300 max-w-sm truncate">{script.description}</td>
                  <td className="py-3 px-4">
                    <code className="font-mono text-[11px] text-zinc-300">{script.command}</code>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <CopyButton text={formatCommand(script)} variant="compact" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {shownScripts.length < filteredScripts.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="neu-btn self-center h-10 px-4 rounded-xl bg-[#16161c] border border-white/[0.1] text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer"
        >
          Show all {filteredScripts.length} commands
        </button>
      )}
    </div>
  );
}
