import React from 'react';
import CopyButton from '../../../components/CopyButton';
import { ProjectLogoImage } from '../../../components/PortalVisuals';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../../components/PageHeader';
import ProjectRunControls from '../../../components/ProjectRunControls';
import { ProjectData } from '../../../types';

export type ProjectDetailTab = 'overview' | 'files' | 'api' | 'scripts' | 'database' | 'env' | 'readme';

export interface ProjectDetailHeaderProps {
  project: ProjectData;
  activeTab: ProjectDetailTab;
  onTabChange: (tab: ProjectDetailTab) => void;
  portTesting: boolean;
  portStatus: { fe: string; be: string; latency: number } | null;
  onTestPorts: () => void;
  fileTreeCount: number;
  tablesCount: number;
  scriptsCount: number;
  envCount: number;
  onBack?: () => void;
}

export default function ProjectDetailHeader({
  project,
  activeTab,
  onTabChange,
  portTesting,
  portStatus,
  onTestPorts,
  fileTreeCount,
  tablesCount,
  scriptsCount,
  envCount,
  onBack,
}: ProjectDetailHeaderProps) {
  const logoSrc = project.logo;
  const usedPackages = Object.keys({ ...project.dependencies, ...project.devDependencies })
    .filter((name) => name.startsWith('@workspace/'))
    .map((name) => name.replace('@workspace/', ''));

  return (
    <PageHeader
      title={project.title}
      icon={
        <ProjectLogoImage
          src={logoSrc}
          alt=""
          fallbackIcon={project.brand?.icon || '⚡'}
          className="w-full h-full object-contain"
        />
      }
      subtitle={project.description || `${project.title} (${project.framework || 'frontend'} app)`}
      onBack={onBack ?? (() => { window.location.hash = 'projects'; })}
      backLabel="Back to Projects"
      stats={[
        { label: 'version', value: project.version || '0.0.0' },
        ...(project.relativeTime ? [{ label: 'updated', value: project.relativeTime, title: project.updatedAt }] : []),
      ]}
      actions={
        <>
          <ProjectRunControls project={project} />
          <button type="button" className={HEADER_BUTTON} onClick={onTestPorts} disabled={portTesting} title="Check whether this app's ports answer">
            {portTesting ? 'Checking ports...' : 'Check ports'}
          </button>
          <CopyButton text={window.location.href} label="Share link" copiedLabel="Link copied!" className="h-8" />
        </>
      }
    >
      {(portStatus || usedPackages.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
          {usedPackages.length > 0 && (
            <span>
              Uses{' '}
              {usedPackages.map((id, i) => (
                <React.Fragment key={id}>
                  {i > 0 && ', '}
                  <a href={`#packages/${id}`} className="font-mono text-sky-300 hover:text-sky-200 hover:underline">{id}</a>
                </React.Fragment>
              ))}
            </span>
          )}
          {portStatus && (
            <span role="status" className="font-mono">
              Client :{project.frontendPort} <strong className="text-zinc-100">{portStatus.fe}</strong> · Server :{project.backendPort}{' '}
              <strong className="text-zinc-100">{portStatus.be}</strong> · {portStatus.latency}ms
            </span>
          )}
        </div>
      )}
      <HeaderTabs
        label="Project sections"
        active={activeTab}
        onSelect={onTabChange}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'files', label: 'Files', count: fileTreeCount },
          { id: 'api', label: 'API' },
          { id: 'database', label: 'Database', count: tablesCount },
          { id: 'scripts', label: 'Scripts', count: scriptsCount },
          { id: 'env', label: 'Environment', count: envCount },
          { id: 'readme', label: 'Documentation' },
        ]}
      />
    </PageHeader>
  );
}
