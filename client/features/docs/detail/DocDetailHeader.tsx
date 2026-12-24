import React from 'react';
import CopyButton from '../../../components/CopyButton';
import PageHeader, { HeaderTabs } from '../../../components/PageHeader';
import { GuideMeta } from '../docsConstants';

export type DocDetailTab = 'spec' | 'highlights' | 'snippets' | 'tables';

export interface DocDetailHeaderProps {
  guideMeta: GuideMeta;
  activeTab: DocDetailTab;
  onTabChange: (tab: DocDetailTab) => void;
  headingsCount: number;
  codeBlocksCount: number;
  tablesCount: number;
  activeTitle?: string;
  activeDescription?: string;
  activeIcon?: string;
  activeFilename?: string;
  onBack?: () => void;
}

export default function DocDetailHeader({
  guideMeta,
  activeTab,
  onTabChange,
  headingsCount,
  codeBlocksCount,
  tablesCount,
  activeTitle,
  activeDescription,
  activeIcon,
  activeFilename,
  onBack,
}: DocDetailHeaderProps) {
  const displayTitle = activeTitle || guideMeta.title;
  const displayDescription = activeDescription || guideMeta.description;
  const displayIcon = activeIcon || guideMeta.icon || '📜';
  const displayFilename = activeFilename || guideMeta.filename;

  return (
    <PageHeader
      title={displayTitle}
      icon={displayIcon}
      subtitle={displayDescription}
      onBack={onBack ?? (() => { window.location.hash = 'docs'; })}
      backLabel="Back to Docs"
      stats={[
        { label: '', value: guideMeta.readTime, title: `Soul-DevPortal-Docs/${displayFilename}` },
        ...(guideMeta.relativeTime ? [{ label: 'updated', value: guideMeta.relativeTime, title: guideMeta.updatedAt }] : []),
      ]}
      actions={
        <CopyButton text={window.location.href} label="Share link" copiedLabel="Link copied!" className="h-8" />
      }
    >
      <HeaderTabs
        label="Documentation guide sections"
        active={activeTab}
        onSelect={onTabChange}
        tabs={[
          { id: 'spec', label: 'Full guide', count: headingsCount },
          { id: 'highlights', label: 'Key rules', count: guideMeta.keyHighlights.length },
          { id: 'snippets', label: 'Code', count: codeBlocksCount },
          { id: 'tables', label: 'Tables', count: tablesCount },
        ]}
      />
    </PageHeader>
  );
}
