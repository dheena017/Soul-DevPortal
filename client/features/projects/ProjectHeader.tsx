import React from 'react';
import PageHeader, { HeaderSearch, HeaderTabs, HeaderToolbar } from '../../components/PageHeader';

export type ProjectCategory = 'all' | 'apps' | 'games' | 'running';

const CATEGORIES: Array<[ProjectCategory, string]> = [
  ['all', 'All'],
  ['apps', 'Apps'],
  ['games', 'Games'],
  ['running', 'Running'],
];

export interface ProjectHeaderProps {
  totalCount: number;
  fullstackCount: number;
  runningCount: number;
  gamesCount: number;
  collisionsCount: number;
  query: string;
  onQueryChange: (q: string) => void;
  category: ProjectCategory;
  onCategoryChange: (category: ProjectCategory) => void;
  categoryCounts: Record<ProjectCategory, number>;
  onBack?: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

export default function ProjectHeader({
  totalCount,
  fullstackCount,
  runningCount,
  gamesCount,
  collisionsCount,
  query,
  onQueryChange,
  category,
  onCategoryChange,
  categoryCounts,
  onBack,
  searchInputRef,
}: ProjectHeaderProps) {
  return (
    <PageHeader
      title="Projects"
      icon="💻"
      onBack={onBack}
      stats={[
        { label: 'total', value: totalCount },
        { label: 'running', value: runningCount, tone: runningCount ? 'text-emerald-400' : undefined },
        { label: 'full-stack', value: fullstackCount },
        { label: 'games', value: gamesCount },
        ...(collisionsCount ? [{ label: 'port conflicts', value: collisionsCount, tone: 'text-rose-400' }] : []),
      ]}
    >
      <HeaderToolbar>
        <HeaderSearch
          inputRef={searchInputRef}
          value={query}
          onChange={onQueryChange}
          placeholder={`Search ${totalCount} projects by name, port or stack`}
          label="Filter applications"
        />
        <HeaderTabs
          label="Filter projects"
          active={category}
          onSelect={onCategoryChange}
          tabs={CATEGORIES.map(([id, label]) => ({ id, label, count: categoryCounts[id] }))}
        />
      </HeaderToolbar>
    </PageHeader>
);
}
