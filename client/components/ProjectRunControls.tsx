import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProjectData } from '../types';
import {
  ProjectRuntime,
  RoleState,
  fetchProjectLogs,
  startProject,
  stopProject,
  useProjectsRuntime,
} from '../services/projectRuntimeStore';

const DOT: Record<RoleState, string> = {
  running: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]',
  starting: 'bg-amber-400 animate-pulse',
  failed: 'bg-rose-400',
  stopped: 'bg-zinc-600',
};

const LABEL: Record<RoleState, string> = {
  running: 'Running',
  starting: 'Starting',
  failed: 'Failed to start',
  stopped: 'Stopped',
};

const BUTTON =
  'neu-btn inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

/** Client and server ports, coloured by whether something is really listening. */
export function ProjectPortBadges({ project }: { project: ProjectData }) {
  const runtime = useProjectsRuntime()?.[project.id];
  const roles = [
    { key: 'frontend' as const, name: 'Client', port: project.frontendPort },
    { key: 'backend' as const, name: 'Server', port: project.backendPort },
  ].filter((role) => role.port);

  return (
    <div className="flex flex-col items-end gap-1 shrink-0 font-mono text-[11px]">
      {roles.map(({ key, name, port }) => {
        const state = runtime?.[key]?.state;
        return (
          <span
            key={key}
            title={`${name} port ${port}: ${state ? LABEL[state] : 'status unknown'}`}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-bold ${
              state === 'running'
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-[#16161c] border-white/[0.08] text-zinc-400'
            }`}
          >
            <span className={`rounded-full h-1.5 w-1.5 ${DOT[state || 'stopped']}`} />:{port}
          </span>
        );
      })}
    </div>
  );
}

function overallState(runtime?: ProjectRuntime): RoleState {
  const states = Object.values(runtime || {}).map((role) => role!.state);
  return (['failed', 'starting', 'running'] as const).find((s) => states.includes(s)) || 'stopped';
}

function LogDialog({ project, onClose }: { project: ProjectData; onClose: () => void }) {
  const [logs, setLogs] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchProjectLogs(project.id).then(setLogs, (err: Error) => setError(err.message));
  }, [project.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${project.title} log`}
        className="w-full max-w-3xl max-h-[80vh] flex flex-col rounded-2xl bg-[#111115] border border-white/[0.12] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
          <strong className="text-sm text-white">{project.title} log</strong>
          <button type="button" autoFocus className={`${BUTTON} bg-[#16161c] border-white/[0.1] text-zinc-200`} onClick={onClose}>
            Close
          </button>
        </div>
        <div className="overflow-auto p-4 flex flex-col gap-4 text-xs font-mono text-zinc-300">
          {error && <p className="text-rose-300">{error}</p>}
          {!error && !logs && <p>Loading log…</p>}
          {logs && Object.keys(logs).length === 0 && <p>This app has not been started from the portal yet.</p>}
          {Object.entries<string>(logs || {}).map(([role, text]) => (
            <section key={role}>
              <h3 className="text-zinc-500 mb-1">{role === 'frontend' ? 'Client' : 'Server'}</h3>
              {/* Terminal colour codes are noise in plain text */}
              <pre className="whitespace-pre-wrap break-words">{text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim() || '(no output)'}</pre>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Start, stop and open a project. Status always comes from the backend, never assumed. */
export default function ProjectRunControls({ project }: { project: ProjectData }) {
  const projects = useProjectsRuntime();
  const runtime = projects?.[project.id];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showLog, setShowLog] = useState(false);

  const roles = Object.values(runtime || {});
  const state = overallState(runtime);
  const managed = roles.some((role) => role!.managed);
  const missingPart = roles.some((role) => role!.state === 'stopped' || role!.state === 'failed');
  const isOpenable = runtime?.frontend?.state === 'running';

  const run = async (action: (id: string) => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action(project.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const statusText = !projects ? 'Status unknown' : !runtime ? 'No start command' : LABEL[state];

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400" aria-live="polite">
        <span className={`rounded-full h-2 w-2 ${DOT[runtime ? state : 'stopped']}`} />
        {statusText}
      </span>
      {missingPart && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(startProject)}
          className={`${BUTTON} bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25`}
        >
          Start
        </button>
      )}
      {isOpenable && (
        <a
          href={`http://localhost:${project.frontendPort}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BUTTON} bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25`}
        >
          Open ↗
        </a>
      )}
      {managed && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(stopProject)}
          className={`${BUTTON} bg-[#16161c] border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.25]`}
        >
          Stop
        </button>
      )}
      {(managed || state === 'failed') && (
        <button
          type="button"
          onClick={() => setShowLog(true)}
          className={`${BUTTON} bg-transparent border-transparent text-zinc-400 hover:text-white`}
        >
          Log
        </button>
      )}
      {error && <span role="alert" className="basis-full text-xs text-rose-300">{error}</span>}
      {showLog && <LogDialog project={project} onClose={() => setShowLog(false)} />}
    </div>
  );
}
