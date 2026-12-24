import React from 'react';
import PageHeader, { HeaderSearch, HeaderTabs, HeaderToolbar } from '../../../components/PageHeader';

export interface PackagesHeaderProps {
  packagesCount: number;
  symbolsCount: number;
  pythonCount: number;
  query: string;
  onQueryChange: (query: string) => void;
  ecosystemFilter: 'all' | 'npm' | 'python' | 'config';
  onEcosystemFilterChange: (filter: 'all' | 'npm' | 'python' | 'config') => void;
  sortBy: 'name' | 'exports' | 'version';
  onSortByChange: (sort: 'name' | 'exports' | 'version') => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onBack?: () => void;
}

export default function PackagesHeader({
  packagesCount,
  symbolsCount,
  pythonCount,
  query,
  onQueryChange,
  ecosystemFilter,
  onEcosystemFilterChange,
  sortBy,
  onSortByChange,
  searchInputRef,
  onBack,
}: PackagesHeaderProps) {
  return (
    <PageHeader
      title="Packages"
      icon="📦"
      onBack={onBack}
      stats={[
        { label: 'libraries', value: packagesCount },
        { label: 'exported APIs', value: symbolsCount },
        { label: 'with Python', value: pythonCount },
      ]}
    >
      <HeaderToolbar>
        <HeaderSearch
          inputRef={searchInputRef}
          value={query}
          onChange={onQueryChange}
          placeholder="Search packages by API, module or tag"
          label="Filter packages"
        />
        <HeaderTabs
          label="Filter packages by ecosystem"
          active={ecosystemFilter}
          onSelect={onEcosystemFilterChange}
          tabs={[
            { id: 'all', label: 'All', count: packagesCount },
            { id: 'npm', label: 'TypeScript' },
            { id: 'python', label: 'Python' },
            { id: 'config', label: 'Config' },
          ]}
        />
        <select
          value={sortBy}
          onChange={(e) => onSortByChange(e.target.value as typeof sortBy)}
          aria-label="Sort packages"
          className="h-9 px-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-zinc-400 cursor-pointer"
        >
          <option value="name">Sort: Name</option>
          <option value="exports">Sort: Exports</option>
          <option value="version">Sort: Version</option>
        </select>
      </HeaderToolbar>
    </PageHeader>
  );
}
