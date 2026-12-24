import React, { useState, useMemo, useRef, useEffect } from 'react';
import { consoleLogger } from '@workspace/logger';
import PageHeader, { HeaderSearch, HeaderTabs, HeaderToolbar } from '../../../components/PageHeader';
import { useDocGuides } from '../../../services/workspaceCatalog';

export interface DocsDashboardProps {
  onSelectGuide: (guideId: string) => void;
  onBackToOverview?: () => void;
  projectsCount: number;
  packagesCount: number;
}

export type DocsHubViewProps = DocsDashboardProps;

export default function DocsDashboard({ onSelectGuide, onBackToOverview, projectsCount, packagesCount }: DocsDashboardProps) {
  const [query, setQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'rules' | 'design' | 'ports' | 'techstack' | 'cheatsheet'>('all');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const docGuides = useDocGuides();

  // Shortcut key listener: '/' focuses search input, 'Escape' clears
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
        if (query) {
          setQuery('');
        } else {
          searchInputRef.current?.blur();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [query]);

  const filteredGuides = useMemo(() => {
    return docGuides.filter((guide) => {
      const matchesCategory = selectedCategory === 'all' || guide.category === selectedCategory;
      if (!matchesCategory) return false;

      if (!query.trim()) return true;

      const searchableText = [
        guide.title,
        guide.description,
        guide.filename,
        guide.badge,
        guide.targetAudience,
        ...guide.topics,
        ...guide.keyHighlights,
      ]
        .join(' ')
        .toLowerCase();

      return searchableText.includes(query.trim().toLowerCase());
    });
  }, [query, selectedCategory, docGuides]);

  return (
    <article className="w-full flex flex-col gap-6 pb-12 animate-in fade-in duration-300 portal-stagger" aria-label="Documentation Hub & Architecture Specifications">
      {/* Hero Header with Merged Toolbar */}
      <PageHeader
        title="Docs"
        icon="📚"
        onBack={onBackToOverview}
        stats={[
          { label: 'guides', value: docGuides.length },
          { label: 'projects covered', value: projectsCount },
          { label: 'packages covered', value: packagesCount },
        ]}
      >
        <HeaderToolbar>
          <HeaderSearch
            inputRef={searchInputRef}
            value={query}
            onChange={setQuery}
            placeholder="Search guides, rules, ports and topics"
            label="Filter documentation guides"
          />
          <HeaderTabs
            label="Filter documentation guides by category"
            active={selectedCategory}
            onSelect={setSelectedCategory}
            tabs={[
              { id: 'all', label: 'All', count: docGuides.length },
              { id: 'rules', label: 'Projects' },
              { id: 'design', label: 'Packages' },
              { id: 'ports', label: 'Ports' },
              { id: 'cheatsheet', label: 'Cheatsheet' },
            ]}
          />
        </HeaderToolbar>
      </PageHeader>

      {/* Guides Grid / Showcase Area */}
      <section className="w-full flex flex-col gap-4" aria-label="Available Architecture Guides">
        {filteredGuides.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 rounded-2xl neu-card bg-[#111115] gap-4">
            <span className="text-4xl">🔍</span>
            <h3 className="text-sm font-bold text-white">No documentation guides matched &ldquo;{query}&rdquo;</h3>
            <p className="text-xs text-zinc-400 max-w-sm">Try searching for topics like &ldquo;ports&rdquo;, &ldquo;rules&rdquo;, &ldquo;sqlite&rdquo;, &ldquo;logger&rdquo;, or &ldquo;react 19&rdquo;.</p>
            <button
              type="button"
              className="neu-btn px-4 py-2 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 transition-all cursor-pointer"
              onClick={() => {
                setQuery('');
                setSelectedCategory('all');
                searchInputRef.current?.focus();
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : filteredGuides.length === 1 ? (
          /* ── Featured Wide Showcase Layout When 1 Guide Matches (Eliminating Blank Void) ── */
          <div className="w-full rounded-2xl neu-card neu-card-interactive bg-[#111115] flex flex-col lg:flex-row items-start justify-between gap-8 group portal-card-hover portal-header-sheen">
            {/* Left Column: Full Identity, Description & Key Standards */}
            <div className="flex-1 flex flex-col gap-5 min-w-0">
              <div className="flex items-start gap-4">
                <div className="neu-inset w-16 h-16 rounded-2xl bg-[#09090c] border border-white/[0.08] flex items-center justify-center shrink-0 text-3xl portal-emblem-hover">
                  {filteredGuides[0].icon}
                </div>
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold tracking-wider uppercase bg-[#09090c] border border-white/[0.08] text-zinc-300">
                      {filteredGuides[0].badge}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#16161c] border border-white/[0.08] text-zinc-200">
                      v{filteredGuides[0].version}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold tracking-wider uppercase bg-[#09090c] border border-white/[0.08] text-zinc-300">
                      {filteredGuides[0].category.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="text-2xl font-extrabold text-white tracking-tight group-hover:text-zinc-100 transition-colors">
                    {filteredGuides[0].title}
                  </h3>
                  <code className="text-xs font-mono text-zinc-500">{filteredGuides[0].filename}</code>
                </div>
              </div>

              <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">
                {filteredGuides[0].description}
              </p>

              <div className="neu-inset flex flex-col gap-2.5 p-4 rounded-xl bg-[#09090c] border border-white/[0.08]">
                <strong className="text-[11px] font-mono font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                  <span>⭐</span>
                  <span>KEY MANDATORY STANDARDS &amp; SPECIFICATIONS:</span>
                </strong>
                <ul className="flex flex-col gap-2 text-xs text-zinc-300 pl-4 list-disc">
                  {filteredGuides[0].keyHighlights.map((hl, i) => (
                    <li key={i} className="leading-relaxed">{hl}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Column: Telemetry, Covered Topics, and Direct Launch */}
            <div className="neu-tile w-full lg:w-96 flex flex-col gap-4 shrink-0 p-5 rounded-xl bg-[#16161c] border border-white/[0.08]">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.06] text-xs">
                <span className="text-zinc-500 font-mono font-semibold">EST. READ TIME</span>
                <strong className="text-white font-mono font-bold text-sm">{filteredGuides[0].readTime}</strong>
              </div>

              <div className="flex items-center justify-between pb-3 border-b border-white/[0.06] text-xs">
                <span className="text-zinc-500 font-mono font-semibold">SPECIFICATION DEPTH</span>
                <strong className="text-white font-mono font-bold text-sm">{filteredGuides[0].sectionsCount} Headings</strong>
              </div>

              <div className="flex flex-col gap-1 pb-3 border-b border-white/[0.06] text-xs">
                <span className="text-zinc-500 font-mono font-semibold">TARGET AUDIENCE</span>
                <span className="text-zinc-200 font-medium">{filteredGuides[0].targetAudience}</span>
              </div>

              <div className="flex flex-col gap-2 pb-2">
                <span className="text-zinc-500 font-mono text-xs font-semibold">COVERED TOPICS</span>
                <div className="flex flex-wrap gap-1.5">
                  {filteredGuides[0].topics.map((t) => (
                    <span key={t} className="px-2 py-1 rounded-md bg-[#09090c] border border-white/[0.08] text-[11px] font-mono text-zinc-300">
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  className="neu-btn w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  onClick={() => onSelectGuide(filteredGuides[0].id)}
                >
                  <span>Read Full Specification</span>
                  <span className="portal-arrow-glide">→</span>
                </button>
                {selectedCategory !== 'all' && (
                  <button
                    type="button"
                    className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white bg-[#09090c] hover:bg-[#121216] border border-white/[0.08] transition-all cursor-pointer"
                    onClick={() => setSelectedCategory('all')}
                  >
                    View all 5 architecture guides
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ── Standard 3-Column Responsive Grid When Multiple Guides Match ── */
          <div key={selectedCategory} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 portal-grid-stagger">
            {filteredGuides.map((guide) => (
              <article
                key={guide.id}
                className="group flex flex-col justify-between p-5 rounded-2xl neu-card neu-card-interactive bg-[#121216] border border-white/[0.08] gap-4 cursor-pointer h-full portal-card-hover"
                onClick={() => {
                  consoleLogger.action('DOCS', `Selected guide: ${guide.title}`, { guideId: guide.id, slug: guide.slug });
                  onSelectGuide(guide.id);
                }}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl portal-emblem-hover" aria-hidden="true">{guide.icon}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase bg-[#09090c] border border-white/[0.08] text-zinc-300">
                        {guide.badge}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-zinc-500">{guide.readTime}</span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-bold text-white group-hover:text-zinc-100 transition-colors">
                      {guide.title}
                    </h3>
                    <code className="text-[11px] font-mono text-zinc-500">{guide.filename}</code>
                    <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed min-h-[36px]">
                      {guide.description}
                    </p>
                  </div>

                  <div className="neu-inset flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs">
                    <strong className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-wider">KEY STANDARDS:</strong>
                    <ul className="flex flex-col gap-1 text-[11px] text-zinc-300 pl-3 list-disc">
                      {guide.keyHighlights.slice(0, 3).map((hl, i) => (
                        <li key={i} className="line-clamp-1">{hl}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {guide.topics.slice(0, 4).map((topic) => (
                      <span key={topic} className="px-2 py-0.5 rounded-md bg-[#09090c] border border-white/[0.08] text-[10px] font-mono text-zinc-400">
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] text-xs font-mono">
                  <span className="text-zinc-400">📑 {guide.sectionsCount} Sections</span>
                  <button
                    type="button"
                    className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 transition-all cursor-pointer"
                  >
                    <span>Read Guide</span>
                    <span className="portal-arrow-glide">→</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}
