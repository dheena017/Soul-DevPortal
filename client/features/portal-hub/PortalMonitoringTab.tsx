import React from 'react';
import PortalResourceSection from './PortalResourceSection';
import { monitoringResources } from './portalHubConstants';
import { usePortalInfo } from '../../services/workspaceCatalog';

export default function PortalMonitoringTab() {
  const portal = usePortalInfo();
  return (
    <PortalResourceSection
      eyebrow="OPENTELEMETRY · GRAFANA · PROMETHEUS · SENTRY"
      title="Monitoring, Telemetry & Logs"
      subtitle="Observability platforms, error tracking, live Portal SSE telemetry, and @workspace/logger runners."
      accent="rose"
      primaryUrl="/api/system/overview?window_sec=300"
      primaryLabel="Open Local Telemetry"
      items={monitoringResources(portal)}
    />
  );
}
