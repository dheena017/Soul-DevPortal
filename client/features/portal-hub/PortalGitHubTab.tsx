import React from 'react';
import PortalResourceSection from './PortalResourceSection';
import { githubResources } from './portalHubConstants';
import { usePortalInfo } from '../../services/workspaceCatalog';

export default function PortalGitHubTab() {
  const portal = usePortalInfo();
  return (
    <PortalResourceSection
      eyebrow="SOURCE CONTROL · PACKAGES · CI/CD"
      title="GitHub Workspace & Package Registry"
      subtitle={`Used for hosting Soul-DevPortal and Soul-DevPortal-Packages, publishing private @${portal.owner}/* npm packages, and running GitHub Actions CI workflows.`}
      accent="purple"
      primaryUrl={portal.repositoryUrl}
      primaryLabel="Open GitHub"
      items={githubResources(portal)}
    />
  );
}
