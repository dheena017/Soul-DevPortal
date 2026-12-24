import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PackageData, ProjectData } from '../types';
import { EVERYDAY_TABS } from '../features/everyday/everydayTabsRegistry';
import { formatProjectTitle } from '../features/projects/projectsConstants';
import { LaptopItem, fetchLaptopItems, runConfirmed } from '../services/laptopStore';
import { fetchProjectsRuntime, startProject, stopProject } from '../services/projectRuntimeStore';
import {
  Command,
  PageAction,
  blockedReason,
  confirmation,
  loadWorkflows,
  parseCommand,
  saveWorkflows,
  stepLabel,
  tidySpeech,
} from '../services/portalCommands';
import { useSyncedWorkspaceState } from '../services/workspaceStateStore';
import { HumanTask, parseSmartTaskInput, todayIso } from '../features/everyday/taskTypes';
import type { HumanNote } from '../features/everyday/NotesJournalTab';
import { VoiceSession, isVoiceSupported, listen } from '../services/voiceInput';
import { useDocGuides } from '../services/workspaceCatalog';
import type { GuideMeta } from '../features/docs/docsConstants';

interface PaletteItem {
  route: string;
  title: string;
  group: string;
  detail: string;
  /** Lowercase text that the query is matched against. */
  text: string;
  /** Set on the row that runs the typed command. */
  command?: Command;
  /** Set on a saved workflow: choosing it types this, so its steps are shown before anything runs. */
  fill?: string;
}

const PAGES: Array<[route: string, title: string, keywords: string]> = [
  ['overview', 'Overview', 'home dashboard'],
  ['projects', 'Projects', 'apps games'],
  ['packages', 'Packages', 'libraries'],
  ['docs', 'Docs', 'guides documentation'],
  ['everyday/overview', 'Everyday Utilities', 'daily personal'],
  ['terminal', 'Terminal', 'shell command line powershell'],
  ['assistant', 'AI Assistant', 'ai avatar voice soul robot desktop control ollama routines'],
  ['scripts', 'Scripts & Runners', 'commands npm'],
  ['drive', 'Telegram Drive', 'cloud storage files upload download backup'],
  ['github', 'GitHub Monitor', 'repositories find report watch download code'],
  ['media', 'Media Vault', 'televault movies series music songs images books telegram'],
  ['apis', 'Free API Hub', 'public free apis endpoints developer'],
  ['computer', 'Computer & Performance', 'system monitor cpu ram battery'],
  ['portal', 'Developer Hub', 'github links consoles'],
  ['code-updates', 'Code Updates', 'git commits changes'],
  ['changelog', 'Changelog', 'releases versions'],
  ['profile', 'Profile', 'settings preferences'],
];

const MAX_RESULTS = 30;

/** What "again" repeats. Kept while the portal is open, because the palette closes after each command. */
let lastCommand = '';

function controlPage(action: PageAction) {
  if (action === 'back') {
    window.history.back();
    return;
  }
  const main = document.querySelector('main');
  if (!main) return;
  const page = main.clientHeight * 0.8;
  const top = { down: main.scrollTop + page, up: main.scrollTop - page, top: 0, bottom: main.scrollHeight }[action];
  main.scrollTo({ top, behavior: 'smooth' });
}

function buildItems(projects: ProjectData[], packages: PackageData[], docGuides: GuideMeta[]): PaletteItem[] {
  const item = (route: string, title: string, group: string, detail = '', extra = ''): PaletteItem => ({
    route,
    title,
    group,
    detail,
    text: `${title} ${route} ${detail} ${extra}`.toLowerCase(),
  });
  return [
    ...PAGES.map(([route, title, keywords]) => item(route, title, 'Page', '', keywords)),
    ...projects.map((p) =>
      item(
        `projects/${p.id}`,
        formatProjectTitle(p),
        p.kind === 'game' ? 'Game' : 'App',
        p.frontendPort ? `:${p.frontendPort}` : '',
        `${p.description || ''} ${p.framework || ''} ${p.backendPort || ''}`
      )
    ),
    ...EVERYDAY_TABS.filter((t) => t.id !== 'overview').map((t) =>
      item(`everyday/${t.id}`, t.label, 'Everyday', '', `${t.subtitle} ${t.keywords.join(' ')}`)
    ),
    ...docGuides.map((g) => item(`docs/${g.slug}`, g.title, 'Guide', '', g.topics.join(' '))),
    ...packages.map((p) => item(`packages/${p.id}`, p.displayName || p.name, 'Package', '', p.description)),
  ];
}

/** Title matches first, then matches anywhere else. Every typed word must match. */
function search(items: PaletteItem[], query: string): PaletteItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items.filter((i) => i.group !== 'Package').slice(0, MAX_RESULTS);
  const rank = (i: PaletteItem) => {
    const title = i.title.toLowerCase();
    if (title.startsWith(words[0])) return 0;
    return words.every((w) => title.includes(w)) ? 1 : 2;
  };
  return items
    .filter((i) => words.every((w) => i.text.includes(w)))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_RESULTS);
}

export interface CommandPaletteProps {
  projects: ProjectData[];
  packages: PackageData[];
  onNavigate: (route: string) => void;
  onClose: () => void;
}

export default function CommandPalette({ projects, packages, onNavigate, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [workflows, setWorkflows] = useState(loadWorkflows);
  const [confirming, setConfirming] = useState('');
  const [status, setStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setTasks, tasksSync] = useSyncedWorkspaceState<HumanTask[]>('tasks', []);
  const [, setNotes, notesSync] = useSyncedWorkspaceState<HumanNote[]>('notes', []);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const docGuides = useDocGuides();
  const items = useMemo(() => buildItems(projects, packages, docGuides), [projects, packages, docGuides]);
  const [listening, setListening] = useState(false);
  const [laptop, setLaptop] = useState<LaptopItem[]>([]);
  const voiceRef = useRef<VoiceSession | null>(null);
  const micRef = useRef<HTMLButtonElement>(null);
  const context = useMemo(
    () => ({
      apps: projects.map((p) => ({ id: p.id, title: formatProjectTitle(p) })),
      pages: PAGES.map(([id, title]) => ({ id, title })),
      workflows,
      laptop,
      last: lastCommand,
    }),
    [projects, workflows, laptop]
  );
  const command = useMemo(() => parseCommand(query, context), [query, context]);
  const results = useMemo<PaletteItem[]>(() => {
    if (command) {
      if (command.kind === 'error') return [];
      return [{ route: 'command', title: command.label, group: 'Run', detail: '', text: '', command }];
    }
    const saved = Object.keys(workflows).map((name) => ({
      route: `workflow/${name}`,
      title: `Run “${name}”`,
      group: 'Workflow',
      detail: '',
      text: `run workflow ${name} ${workflows[name]}`.toLowerCase(),
      fill: `run workflow ${name}`,
    }));
    return search([...saved, ...items], query);
  }, [command, items, query, workflows]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => {
      voiceRef.current?.cancel();
      opener?.focus?.();
    };
  }, []);

  // Laptop commands appear once the backend has answered; until then everything else works as before
  useEffect(() => {
    let alive = true;
    fetchLaptopItems().then(
      (catalog) => alive && setLaptop(catalog.items),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    listRef.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const changeQuery = (text: string) => {
    setQuery(text);
    setSelected(0);
    setConfirming('');
    setStatus(null);
  };

  const cancelVoice = () => {
    voiceRef.current?.cancel();
    voiceRef.current = null;
    setListening(false);
  };

  const toggleVoice = () => {
    if (voiceRef.current) {
      voiceRef.current.stop();
      return;
    }
    changeQuery('');
    setStatus({ text: 'Listening… Your browser may send the audio to its maker to turn it into text.' });
    let failed = false;
    let heard = false;
    try {
      voiceRef.current = listen({
        onText: (text, isFinal) => {
          heard = true;
          changeQuery(isFinal ? tidySpeech(text, context) : text);
          setStatus({ text: isFinal ? 'Check the text, then press Enter.' : 'Listening…' });
        },
        onError: (message) => {
          failed = true;
          setStatus({ text: message, isError: true });
        },
        onEnd: () => {
          voiceRef.current = null;
          setListening(false);
          if (!failed && !heard) setStatus({ text: 'Nothing was heard. Click the microphone and try again.', isError: true });
          inputRef.current?.focus();
        },
      });
      setListening(true);
    } catch (err) {
      setStatus({ text: `The microphone could not start: ${(err as Error).message}`, isError: true });
    }
  };

  const run = async (next: Command) => {
    const question = confirmation(next);
    if (question && confirming !== query) {
      setConfirming(query);
      setStatus({ text: question });
      return;
    }
    setConfirming('');
    if (next.kind === 'page') {
      lastCommand = next.label;
      onClose();
      // After the palette has handed focus back, which can move the page
      window.setTimeout(() => controlPage(next.action), 0);
      return;
    }
    if (next.kind === 'web') {
      window.open(next.url, '_blank', 'noopener');
      onClose();
      return;
    }
    if (next.kind === 'add') {
      const sync = next.what === 'task' ? tasksSync : notesSync;
      if (!sync.hydratedFromServer) {
        // Adding to a list that has not loaded yet could replace the saved one
        setStatus({ text: `Your ${next.what}s are still loading. Press Enter again in a moment.`, isError: true });
        return;
      }
      const id = `${next.what}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      let saved = 'Saved the note.';
      if (next.what === 'task') {
        const parsed = parseSmartTaskInput(next.text);
        const task: HumanTask = {
          id,
          title: parsed.cleanTitle || next.text,
          done: false,
          status: 'todo',
          priority: parsed.priority || 'medium',
          category: parsed.category || 'Personal',
          dueDate: parsed.dueDate ?? todayIso(),
          dueTime: parsed.dueTime,
          repeat: parsed.repeat || 'none',
          starred: parsed.priority === 'high',
          estimateMin: parsed.estimateMin ?? 25,
          energy: parsed.energy || 'normal',
          tags: parsed.tags,
          notes: '',
          subtasks: [],
          createdAt: now,
        };
        setTasks((prev) => [task, ...prev]);
        saved = `Added “${task.title}” for ${task.dueDate}${task.dueTime ? ` at ${task.dueTime}` : ''}.`;
      } else {
        const title = next.text.length > 60 ? `${next.text.slice(0, 57)}…` : next.text;
        const note: HumanNote = {
          id,
          title,
          content: next.text,
          notebook: 'Quick Captures',
          tags: [],
          pinned: false,
          accent: 'sky',
          updatedAt: now,
          createdAt: now,
        };
        setNotes((prev) => [note, ...prev]);
      }
      setQuery('');
      setStatus({ text: sync.failed ? `${saved} The backend is off, so it is only in this browser for now.` : saved });
      return;
    }
    setBusy(true);
    const done: string[] = [];
    try {
      if (next.kind === 'laptop') {
        setStatus({ text: `${next.label}…` });
        const message = await runConfirmed(next.item.id);
        lastCommand = next.label;
        setStatus({ text: message });
      } else if (next.kind === 'save') {
        const updated = { ...loadWorkflows(), [next.name]: next.body };
        saveWorkflows(updated);
        setWorkflows(updated);
        setQuery('');
        setStatus({ text: `Saved. Type “run ${next.name}” to use it.` });
      } else if (next.kind === 'delete') {
        const { [next.name]: _removed, ...updated } = loadWorkflows();
        saveWorkflows(updated);
        setWorkflows(updated);
        setQuery('');
        setStatus({ text: `Deleted “${next.name}”.` });
      } else if (next.kind === 'stop-all') {
        const runtime = await fetchProjectsRuntime();
        const ours = context.apps.filter((app) => Object.values(runtime[app.id] || {}).some((role) => role?.managed));
        const failed: string[] = [];
        for (const app of ours) {
          setStatus({ text: `Stop ${app.title}…` });
          // One app that will not stop must not keep the others running
          await stopProject(app.id).then(
            () => done.push(app.title),
            (err: Error) => failed.push(`${app.title}: ${err.message}`)
          );
        }
        if (failed.length) throw new Error(`Could not stop ${failed.join('; ')}`);
        setStatus({ text: ours.length ? `Stopped ${done.join(', ')}.` : 'No app started by the portal is running.' });
      } else if (next.kind === 'steps') {
        let leaveTo = '';
        for (const step of next.steps) {
          setStatus({ text: `${stepLabel(step)}…` });
          if (step.verb === 'go') {
            leaveTo = step.target.id;
          } else {
            const runtime = (await fetchProjectsRuntime())[step.target.id];
            const reason = blockedReason(step, runtime);
            if (reason) throw new Error(reason);
            if (step.verb === 'start') await startProject(step.target.id);
            else if (step.verb === 'stop') await stopProject(step.target.id);
            else window.open(`http://localhost:${runtime.frontend!.port}`, '_blank', 'noopener');
          }
          done.push(stepLabel(step));
        }
        lastCommand = next.steps.map(stepLabel).join(', ');
        const wait = next.steps.some((s) => s.verb === 'start') ? ' A started app needs a moment before it is ready.' : '';
        setStatus({ text: `Done: ${done.join(', ')}.${wait}` });
        if (leaveTo) {
          onClose();
          onNavigate(leaveTo);
        }
      }
    } catch (err) {
      const before = done.length ? ` Already done: ${done.join(', ')}.` : '';
      setStatus({ text: `${(err as Error).message}${before}`, isError: true });
    } finally {
      setBusy(false);
    }
  };

  const open = (item?: PaletteItem) => {
    if (!item || busy || listening) return; // wait for the final words before acting on them
    if (item.fill) {
      changeQuery(item.fill);
      inputRef.current?.focus();
      return;
    }
    if (item.command) {
      void run(item.command);
      return;
    }
    onClose();
    onNavigate(item.route);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const onMic = e.target === micRef.current;
    if (onMic && (e.key === 'Enter' || e.key === ' ')) return; // the button's own click
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      if (results.length) setSelected((s) => (s + step + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      open(results[selected]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault(); // keep focus in the dialog: the input and, when there is one, the microphone
      (onMic ? inputRef : micRef).current?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black/60 flex justify-center items-start p-3 pt-[10vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the workspace"
        className="w-full max-w-xl rounded-2xl bg-[#111115] border border-white/[0.14] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center border-b border-white/[0.08]">
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results.length ? `palette-${selected}` : undefined}
            aria-label="Search the workspace or type a command"
            value={query}
            onChange={(e) => {
              cancelVoice();
              changeQuery(e.target.value);
            }}
            readOnly={busy}
            placeholder="Search, or type a command like “start sonikoma”"
            className="flex-1 min-w-0 h-12 px-4 bg-transparent text-sm text-white placeholder-zinc-500 !outline-none focus:outline-none"
          />
          {isVoiceSupported() && (
            <button
              ref={micRef}
              type="button"
              disabled={busy}
              aria-pressed={listening}
              aria-label={listening ? 'Stop listening' : 'Speak a command'}
              title={listening ? 'Stop listening' : 'Speak a command'}
              onClick={toggleVoice}
              className={`shrink-0 mr-2 h-8 w-8 inline-flex items-center justify-center rounded-lg cursor-pointer disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                listening ? 'bg-rose-500/20 text-rose-300 animate-pulse' : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
              </svg>
            </button>
          )}
        </div>
        <ul id="palette-results" ref={listRef} role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto p-1.5">
          {results.map((item, index) => (
            <li
              key={item.route}
              id={`palette-${index}`}
              role="option"
              aria-selected={index === selected}
              onMouseMove={() => setSelected(index)}
              onClick={() => open(item)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer text-sm ${
                index === selected ? 'bg-white/[0.09] text-white' : 'text-zinc-300'
              }`}
            >
              <span className="flex-1 truncate">{item.title}</span>
              {item.detail && <span className="text-xs font-mono text-zinc-500">{item.detail}</span>}
              <span className="text-xs text-zinc-500 w-16 text-right">{item.group}</span>
            </li>
          ))}
        </ul>
        {results.length === 0 && (
          <p className="px-4 pb-4 text-sm text-zinc-400">
            {command?.kind === 'error' ? command.message : `Nothing matches “${query}”.`}
          </p>
        )}
        <p
          role="status"
          className={`px-4 py-2.5 border-t border-white/[0.08] text-xs ${
            status?.isError ? 'text-rose-300' : status ? 'text-zinc-200' : 'text-zinc-500'
          }`}
        >
          {status?.text || 'Commands: start, stop or open an app, open a laptop app or folder, lock laptop, go to a page, add task, add note, scroll down, again, stop everything'}
        </p>
      </div>
    </div>
  );
}
