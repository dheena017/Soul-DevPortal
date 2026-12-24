import React from 'react';
import CopyButton from '../../components/CopyButton';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import { usePortalInfo } from '../../services/workspaceCatalog';
import { PortalHubTab } from './portalHubConstants';

export interface PortalHubHeaderProps {
  packageCount: number;
  activeTab: PortalHubTab;
  onSelectTab: (tab: PortalHubTab) => void;
  onNavigate: (viewId: string) => void;
  onBack?: () => void;
  onOpenShortcuts?: () => void;
}

const HUB_TABS: Array<{ id: PortalHubTab; label: string }> = [
  { id: 'github', label: 'GitHub' },
  { id: 'leetcode', label: 'LeetCode' },
  { id: 'gcloud', label: 'Google Cloud' },
  { id: 'ai', label: 'AI Consoles' },
  { id: 'devops', label: 'DevOps & Cloud' },
  { id: 'docsref', label: 'Docs & Refs' },
  { id: 'design', label: 'Design & UI' },
  { id: 'apidb', label: 'API & DB' },
  { id: 'security', label: 'Security & QA' },
  { id: 'containers', label: 'Containers' },
  { id: 'learning', label: 'System Design' },
  { id: 'media3d', label: 'Media & 3D' },
  { id: 'cli', label: 'CLI & Terminal' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'pkgmgrs', label: 'Build & Tooling' },
];

export default function PortalHubHeader({
  packageCount,
  activeTab,
  onSelectTab,
  onNavigate,
  onBack,
  onOpenShortcuts,
}: PortalHubHeaderProps) {
  const { repositoryUrl } = usePortalInfo();
  return (
    <PageHeader
      title="Developer Hub"
      icon="🔗"
      onBack={() => (onBack ? onBack() : onNavigate('overview'))}
      stats={[
        { label: 'link groups', value: HUB_TABS.length },
        { label: 'packages', value: packageCount },
      ]}
      actions={
        <>
          {onOpenShortcuts && (
            <button type="button" onClick={onOpenShortcuts} className={HEADER_BUTTON}>
              Desktop app
            </button>
          )}
          <CopyButton text={`git clone ${repositoryUrl}.git`} label="Copy clone command" copiedLabel="Copied!" className="h-8" />
          <a href={repositoryUrl} target="_blank" rel="noopener noreferrer" className={HEADER_BUTTON}>
            GitHub ↗
          </a>
        </>
      }
    >
      <HeaderTabs label="Developer hub sections" active={activeTab} onSelect={onSelectTab} tabs={HUB_TABS} />
    </PageHeader>
  );
}
