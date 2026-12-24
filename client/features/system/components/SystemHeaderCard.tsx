import React, { useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../../components/PageHeader';
import { HistoryWindowSec, SystemLiveSnapshot, SystemSpecs } from '../../../types';
import {
  buildDiagnosticReportMarkdown,
  formatUptime,
  HISTORY_WINDOW_OPTIONS,
  POLL_INTERVAL_OPTIONS,
  SystemSubTabId,
} from '../systemConstants';

export interface SystemHeaderCardProps {
  specs: SystemSpecs;
  live: SystemLiveSnapshot;
  activeTab: SystemSubTabId;
  onSelectTab: (tab: SystemSubTabId) => void;
  isPaused: boolean;
  isTabHidden: boolean;
  pollIntervalMs: number;
  historyWindowSec: HistoryWindowSec;
  streamMode: 'sse' | 'poll';
  isRescanning: boolean;
  onTogglePause: () => void;
  onChangePollInterval: (ms: number) => void;
  onChangeHistoryWindow: (sec: HistoryWindowSec) => void;
  onRescanHardware: () => void;
}

export default function SystemHeaderCard({
  specs,
  live,
  activeTab,
  onSelectTab,
  isPaused,
  isTabHidden,
  pollIntervalMs,
  historyWindowSec,
  streamMode,
  isRescanning,
  onTogglePause,
  onChangePollInterval,
  onChangeHistoryWindow,
  onRescanHardware,
}: SystemHeaderCardProps) {
  const [exportFlash, setExportFlash] = useState<'json' | 'md' | null>(null);

  const triggerDownload = (filename: string, content: string, mime: string, tag: 'json' | 'md') => {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportFlash(tag);
      window.setTimeout(() => setExportFlash(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleExportJson = () => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), specs, live }, null, 2);
    triggerDownload(`system-report-${specs.host.hostname}-${stamp}.json`, payload, 'application/json', 'json');
  };

  const handleExportMarkdown = () => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const md = buildDiagnosticReportMarkdown(specs, live);
    triggerDownload(`system-report-${specs.host.hostname}-${stamp}.md`, md, 'text/markdown;charset=utf-8', 'md');
  };
  const { host } = specs;
  const battery = live.battery;
  const posture = live.healthPosture;

  const postureCls =
    posture.severity === 'critical'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : posture.severity === 'warn'
        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300';

  const statusActive = !isPaused && !isTabHidden;
  const hardwareCount =
    1 +
    specs.memory.modules.length +
    specs.graphics.length +
    specs.physicalDisks.length;
  const devicesCount =
    specs.displays.length +
    specs.peripherals.audio.length +
    specs.peripherals.usbControllers.length +
    specs.peripherals.cameras.length +
    specs.peripherals.bluetooth.length +
    (specs.peripherals.keyboards?.length || 0) +
    (specs.peripherals.pointingDevices?.length || 0);
  const storageNetCount = live.disk.volumes.length + live.networkAdapters.filter((n) => n.isUp).length;
  const startupServicesCount =
    (specs.startupApps?.length || 0) +
    (specs.services?.filter((s) => s.status === 'Running').length || 0);
  const envCount = (specs.environment?.pathEntries.length || 0) + (specs.environment?.totalEnvCount || 0);

  return (
    <PageHeader
      title={`${host.manufacturer} ${host.model}`}
      icon="🖥️"
      badge={
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[10px] font-mono font-bold ${postureCls}`}
                title={posture.reasons.join(' · ')}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${posture.severity === 'critical' ? 'bg-rose-400' : posture.severity === 'warn' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                <span>{posture.label}</span>
              </span>
      }
      stats={[
        { label: 'uptime', value: formatUptime(live.uptimeSeconds) },
        { label: host.osName, value: host.hostname },
      ]}
      onBack={() => { window.location.hash = 'overview'; }}
      actions={
        <>
          <button
            type="button"
            onClick={onTogglePause}
            className={HEADER_BUTTON}
            title={statusActive ? 'Pause live updates' : 'Resume live updates'}
          >
            <span className={`w-2 h-2 rounded-full ${statusActive ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {isTabHidden ? 'Tab hidden' : isPaused ? 'Paused' : `${streamMode === 'sse' ? 'Stream' : 'Live'} ${pollIntervalMs / 1000}s`}
          </button>
          <div className="inline-flex items-center rounded-lg bg-[#16161c] border border-white/[0.08] p-0.5" title="Sample cadence">
            {POLL_INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.ms}
                type="button"
                onClick={() => onChangePollInterval(opt.ms)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  pollIntervalMs === opt.ms
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-lg bg-[#16161c] border border-white/[0.08] p-0.5" title="Sparkline time window">
            {HISTORY_WINDOW_OPTIONS.map((w) => (
              <button
                key={w.sec}
                type="button"
                onClick={() => onChangeHistoryWindow(w.sec)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                  historyWindowSec === w.sec
                    ? 'bg-purple-500/20 text-purple-200 border border-purple-400/35'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onRescanHardware} disabled={isRescanning} className={HEADER_BUTTON}>
            {isRescanning ? 'Scanning...' : 'Rescan'}
          </button>
          <div className="inline-flex items-center rounded-lg bg-[#16161c] border border-white/[0.1] p-0.5">
            <button
              type="button"
              onClick={handleExportMarkdown}
              title="Download diagnostic summary as Markdown"
              className="px-2 py-1 rounded-md text-[11px] font-mono font-bold text-zinc-300 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              {exportFlash === 'md' ? 'Saved .md' : 'Export .md'}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              title="Download full sanitized telemetry bundle as JSON"
              className="px-2 py-1 rounded-md text-[11px] font-mono font-bold text-sky-300 hover:text-sky-200 hover:bg-sky-500/15 cursor-pointer"
            >
              {exportFlash === 'json' ? 'Saved .json' : '.json'}
            </button>
          </div>
        </>
      }
    >
      <HeaderTabs
        label="Computer & Performance sections"
        active={activeTab}
        onSelect={onSelectTab}
        tabs={[
          { id: 'performance', label: 'Performance', count: `${Math.round(live.cpu.totalPercent)}%` },
          { id: 'hardware', label: 'Hardware', count: hardwareCount },
          { id: 'storage-network', label: 'Storage & Network', count: storageNetCount },
          { id: 'power-health', label: 'Power & Firmware', count: battery ? `${Math.round(battery.percent)}%` : undefined },
          { id: 'peripherals', label: 'Input / Output', count: devicesCount },
          { id: 'startup-services', label: 'OS & Drivers', count: startupServicesCount },
          { id: 'processes', label: 'Apps & Ports', count: live.totalProcessesCount || live.activePorts.length },
          { id: 'environment', label: 'Env & SDKs', count: envCount },
        ]}
      />
    </PageHeader>
  );
}
