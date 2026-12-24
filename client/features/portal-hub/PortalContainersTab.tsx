import React from 'react';
import PortalResourceSection from './PortalResourceSection';
import { containersResources } from './portalHubConstants';
import { usePortalInfo } from '../../services/workspaceCatalog';

export default function PortalContainersTab() {
  const portal = usePortalInfo();
  return (
    <PortalResourceSection
      eyebrow="DOCKER · KUBERNETES · GHCR · PAAS"
      title="Containers, Orchestration & PaaS"
      subtitle="Container registries, Docker Compose specs, Kubernetes orchestration, and cloud PaaS dashboards."
      accent="sky"
      primaryUrl="https://hub.docker.com/"
      primaryLabel="Open Docker Hub"
      items={containersResources(portal)}
    />
  );
}
