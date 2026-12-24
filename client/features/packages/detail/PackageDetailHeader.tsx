import React from 'react';
import CopyButton from '../../../components/CopyButton';
import PageHeader, { HeaderTabs } from '../../../components/PageHeader';
import { PackageData } from '../../../types';

export type PackageDetailTab = 'docs' | 'api' | 'playground' | 'manifest' | 'previous';

export interface PackageDetailHeaderProps {
  pkg: PackageData;
  activeTab: PackageDetailTab;
  onTabChange: (tab: PackageDetailTab) => void;
  totalExports: number;
  onBack?: () => void;
}

export function PackageIconSvg({ pkg }: { pkg: PackageData }) {
  if (pkg.pythonModule || pkg.hasPythonManifest) {
    return (
      <div className="neu-inset w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.08] flex items-center justify-center shrink-0 portal-emblem-hover" title="Python Package">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M11.91 2C6.91 2 7.23 4.17 7.23 4.17L7.24 6.42H12V7.1H5.16S2 6.74 2 11.75c0 5 2.76 4.83 2.76 4.83H6.4v-2.31s-.15-2.76 2.71-2.76h4.63s2.59.04 2.59-2.52V4.56S16.92 2 11.91 2zm-2.07 1.54a.88.88 0 1 1 0 1.76.88.88 0 0 1 0-1.76z"
            fill="url(#py-grad-neutral)"
          />
          <path
            d="M12.09 22c5 0 4.68-2.17 4.68-2.17l-.01-2.25H12v-.68h6.84S22 17.26 22 12.25c0-5-2.76-4.83-2.76-4.83h-1.64v2.31s.15 2.76-2.71 2.76H10.26s-2.59-.04-2.59 2.52v4.43S7.08 22 12.09 22zm2.07-1.54a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76z"
            fill="url(#py-grad-yellow)"
          />
          <defs>
            <linearGradient id="py-grad-neutral" x1="2" y1="2" x2="16.92" y2="16.58" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38bdf8" />
              <stop offset="1" stopColor="#2563eb" />
            </linearGradient>
            <linearGradient id="py-grad-yellow" x1="7.08" y1="7.42" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fde047" />
              <stop offset="1" stopColor="#eab308" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  if (pkg.name?.includes('config')) {
    return (
      <div className="neu-inset w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.08] flex items-center justify-center shrink-0 text-zinc-300 portal-emblem-hover" title="Configuration Package">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="neu-inset w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.08] flex items-center justify-center shrink-0 text-zinc-300 portal-emblem-hover" title="NPM Workspace Package">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16.5 9.4 7.55 4.24a1.78 1.78 0 0 0-2.5 1.55v12.42a1.78 1.78 0 0 0 2.5 1.55L16.5 14.6a1.78 1.78 0 0 0 0-3.2z" />
        <polyline points="3.29 7 12 12 20.71 7" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    </div>
  );
}

export default function PackageDetailHeader({
  pkg,
  activeTab,
  onTabChange,
  totalExports,
  onBack,
}: PackageDetailHeaderProps) {
  return (
    <PageHeader
      title={pkg.name || pkg.id}
      icon={<PackageIconSvg pkg={pkg} />}
      subtitle={pkg.description || 'Shared workspace package.'}
      onBack={onBack ?? (() => { window.location.hash = 'packages'; })}
      backLabel="Back to Packages"
      stats={[
        { label: 'version', value: pkg.version || '1.0.0' },
        { label: 'exports', value: totalExports },
        { label: 'license', value: pkg.license || 'MIT' },
        ...(pkg.relativeTime ? [{ label: 'updated', value: pkg.relativeTime, title: pkg.updatedAt }] : []),
      ]}
      actions={
        <>
          <CopyButton text={pkg.name || ''} label="Copy name" copiedLabel="Copied!" className="h-8" />
          <CopyButton text={window.location.href} label="Share link" copiedLabel="Link copied!" className="h-8" />
        </>
      }
    >
      <HeaderTabs
        label="Package sections"
        active={activeTab}
        onSelect={onTabChange}
        tabs={[
          { id: 'docs', label: 'Documentation' },
          { id: 'api', label: 'API & Exports', count: totalExports },
          { id: 'playground', label: 'Code Generator' },
          { id: 'manifest', label: 'Manifest' },
          { id: 'previous', label: 'Preview' },
        ]}
      />
    </PageHeader>
  );
}
