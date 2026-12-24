import React, { useState, useEffect, useMemo } from 'react';
import { usePersistedTab } from '../../../utils/usePersistedTab';
import { MarkdownBlock } from '../../../types';
import { findGuideMeta, GuideMeta } from '../docsConstants';
import { useDocGuides } from '../../../services/workspaceCatalog';
import { fetchDocFileContent } from '../../../services/api';
import DocDetailHeader, { DocDetailTab } from './DocDetailHeader';
import DocSpecTab from './DocSpecTab';
import DocHighlightsTab from './DocHighlightsTab';
import DocSnippetsTab from './DocSnippetsTab';
import DocTablesTab from './DocTablesTab';

export type { DocDetailTab };

export interface DocDetailViewProps {
  key?: React.Key;
  guideId: string;
  blocks?: MarkdownBlock[];
  portGuideBlocks?: MarkdownBlock[];
  techStackBlocks?: MarkdownBlock[];
  projectRulesBlocks?: MarkdownBlock[];
  cheatsheetBlocks?: MarkdownBlock[];
  docsHierarchy?: any[];
  initialSubModule?: string;
  onSelectGuide?: (id: string) => void;
  onBack?: () => void;
}

/** Waits for the API's guide list, then shows the guide; there is no built-in copy to fall back to. */
export default function DocDetailView(props: DocDetailViewProps) {
  const docGuides = useDocGuides();
  const guideMeta = findGuideMeta(props.guideId || '');
  if (!guideMeta) {
    return (
      <p className="text-xs font-mono text-zinc-400 p-4">
        {docGuides.length === 0 ? 'Loading the docs guides from the backend…' : `No docs guide matches "${props.guideId}".`}
      </p>
    );
  }
  return <DocDetailContent key={guideMeta.id} {...props} guideMeta={guideMeta} />;
}

function DocDetailContent({
  guideMeta,
  blocks = [],
  portGuideBlocks = [],
  techStackBlocks = [],
  projectRulesBlocks = [],
  cheatsheetBlocks = [],
  onBack,
}: DocDetailViewProps & { guideMeta: GuideMeta }) {
  const [activeTab, setActiveTab] = usePersistedTab<DocDetailTab>(
    `soul-tab-doc-${guideMeta.id}`,
    'spec',
    ['spec', 'highlights', 'snippets', 'tables']
  );

  // Overview blocks the workspace API already sent, shown while the file itself loads
  const overviewBlocks = useMemo(() => {
    if (guideMeta.id === 'project-architecture') return projectRulesBlocks;
    if (guideMeta.id === 'cheatsheets') return cheatsheetBlocks;
    if (guideMeta.id === 'packages-architecture') return blocks;
    if (guideMeta.id === 'networking-and-ports') return portGuideBlocks;
    return blocks;
  }, [guideMeta.id, projectRulesBlocks, cheatsheetBlocks, blocks, portGuideBlocks]);

  // main.md and golden-rules.md always come from the API
  const [apiMainBlocks, setApiMainBlocks] = useState<MarkdownBlock[] | null>(null);
  const [apiRulesBlocks, setApiRulesBlocks] = useState<MarkdownBlock[] | null>(null);
  const [isLoadingMain, setIsLoadingMain] = useState<boolean>(true);
  const [isLoadingRules, setIsLoadingRules] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    setApiMainBlocks(null);
    setApiRulesBlocks(null);
    setIsLoadingMain(true);
    setIsLoadingRules(true);

    fetchDocFileContent(guideMeta.folder, 'main')
      .then((res) => isMounted && setApiMainBlocks(res?.blocks || []))
      .finally(() => isMounted && setIsLoadingMain(false));
    fetchDocFileContent(guideMeta.folder, 'golden-rules')
      .then((res) => isMounted && setApiRulesBlocks(res?.blocks || []))
      .finally(() => isMounted && setIsLoadingRules(false));

    return () => {
      isMounted = false;
    };
  }, [guideMeta.folder]);

  // 1. Full Specification Blocks (main.md)
  const mainBlocks: MarkdownBlock[] = useMemo(
    () => (apiMainBlocks && apiMainBlocks.length > 0 ? apiMainBlocks : overviewBlocks),
    [apiMainBlocks, overviewBlocks]
  );

  // 2. Key Rules & Highlights Blocks (golden-rules.md)
  const goldenRulesBlocks: MarkdownBlock[] = useMemo(() => apiRulesBlocks || [], [apiRulesBlocks]);

  // Headings for table of contents
  const mainHeadings = useMemo(() => {
    return mainBlocks.filter((b) => b.type === 'h2' || b.type === 'h3');
  }, [mainBlocks]);

  const rulesHeadings = useMemo(() => {
    return goldenRulesBlocks.filter((b) => b.type === 'h2' || b.type === 'h3');
  }, [goldenRulesBlocks]);

  // 3. Combined code blocks across both main.md and golden-rules.md
  const codeBlocks: MarkdownBlock[] = useMemo(() => {
    const combined = [...mainBlocks, ...goldenRulesBlocks];
    return combined.filter((b) => b.type === 'code' || b.type === 'pre');
  }, [mainBlocks, goldenRulesBlocks]);

  // 4. Combined table blocks across both main.md and golden-rules.md
  const tableBlocks: MarkdownBlock[] = useMemo(() => {
    const combined = [...mainBlocks, ...goldenRulesBlocks];
    return combined.filter((b) => b.type === 'table');
  }, [mainBlocks, goldenRulesBlocks]);

  // Dynamic header properties based on active tab
  const activeFilename = useMemo(() => {
    if (activeTab === 'spec') return guideMeta.mainFile;
    if (activeTab === 'highlights') return guideMeta.rulesFile;
    if (activeTab === 'snippets') return `${guideMeta.folder} (main.md & golden-rules.md)`;
    if (activeTab === 'tables') return `${guideMeta.folder} (main.md & golden-rules.md)`;
    return guideMeta.filename;
  }, [activeTab, guideMeta]);

  return (
    <div className="w-full flex flex-col gap-6 portal-stagger">
      {/* ── Master Document Header with 4 Tab Controls ── */}
      <DocDetailHeader
        guideMeta={guideMeta}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        headingsCount={mainHeadings.length}
        codeBlocksCount={codeBlocks.length}
        tablesCount={tableBlocks.length}
        activeTitle={guideMeta.title}
        activeDescription={guideMeta.description}
        activeIcon={guideMeta.icon}
        activeFilename={activeFilename}
        onBack={onBack}
      />

      {/* ── Separate Tab Panels ── */}
      <div key={activeTab} className="w-full tab-content-animate">
        {/* Tab 1: Full Specification (main.md) */}
        {activeTab === 'spec' && (
          <DocSpecTab
            headings={mainHeadings}
            finalBlocks={mainBlocks}
            guideMeta={guideMeta}
            activeTitle={`${guideMeta.title} — Full Specification`}
            activeFilename={guideMeta.mainFile}
            isLoading={isLoadingMain && mainBlocks.length === 0}
          />
        )}

        {/* Tab 2: Key Rules & Highlights (golden-rules.md) */}
        {activeTab === 'highlights' && (
          <DocHighlightsTab
            guideMeta={guideMeta}
            goldenRulesBlocks={goldenRulesBlocks}
            headings={rulesHeadings}
            activeTitle={`${guideMeta.title} — Golden Invariants & Engineering Rules`}
            activeFilename={guideMeta.rulesFile}
            isLoading={isLoadingRules && goldenRulesBlocks.length === 0}
          />
        )}

        {/* Tab 3: Code Snippets */}
        {activeTab === 'snippets' && (
          <DocSnippetsTab
            codeBlocks={codeBlocks}
            isLoading={(isLoadingMain || isLoadingRules) && codeBlocks.length === 0}
          />
        )}

        {/* Tab 4: Tables & Matrices */}
        {activeTab === 'tables' && (
          <DocTablesTab
            tables={tableBlocks}
            isLoading={(isLoadingMain || isLoadingRules) && tableBlocks.length === 0}
          />
        )}
      </div>
    </div>
  );
}
