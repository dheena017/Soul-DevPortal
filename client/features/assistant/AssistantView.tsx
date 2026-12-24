import React, { useEffect, useRef, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import type { AssistantStage } from '../../services/assistantStore';
import AssistantHistory from './AssistantHistory';
import { shortProviderLabel } from './assistantModels';
import AssistantSettings, { type SettingsPageId } from './AssistantSettings';
import AvatarDock from './AvatarDock';
import BrainPanel from './BrainPanel';
import { AVATAR_NAME, AvatarState, STATE_META, SoulBotAvatar } from './AvatarStage';
import Switch from './Switch';
import { Assistant, Question, useAssistant } from './useAssistant';

export interface AssistantViewProps {
  onNavigate: (viewId: string) => void;
}

const LOOK: Record<AssistantStage, { face: AvatarState; title: string }> = {
  off: { face: 'idle', title: 'Ready' },
  listening: { face: 'listening', title: 'Listening' },
  thinking: { face: 'thinking', title: 'Thinking' },
  acting: { face: 'acting', title: 'Working' },
  waiting: { face: 'confirm', title: 'Waiting for you' },
  speaking: { face: 'success', title: 'Answering' },
  done: { face: 'success', title: 'Done' },
  error: { face: 'error', title: 'Error' },
};
const STAGES: Array<{ label: string; on: AssistantStage[] }> = [
  { label: 'Listen', on: ['listening'] },
  { label: 'Think', on: ['thinking'] },
  { label: 'Work', on: ['acting', 'waiting'] },
  { label: 'Answer', on: ['speaking', 'done', 'error'] },
];
const CARD = 'neu-card rounded-2xl border border-white/[0.08] bg-[#111115]';
const PRIMARY = 'inline-flex h-8 cursor-pointer items-center justify-center rounded-lg bg-white px-3.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 disabled:cursor-default disabled:opacity-40 whitespace-nowrap';
const PLAIN = 'neu-btn inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.1] bg-[#16161c] px-4 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/[0.22] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30';

/** Counts the seconds of the stage it was shown for. */
function Seconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const begun = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.round((Date.now() - begun) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return seconds > 1 ? <span aria-hidden="true" className="tabular-nums text-zinc-500">{seconds}s</span> : null;
}

/** Single unified header combining navigation, live robot status, active model chip, and actions. */
function CommandBar({
  a,
  onBack,
  onOpenSettings,
}: {
  a: Assistant;
  onBack: () => void;
  onOpenSettings: (page?: SettingsPageId) => void;
}) {
  const look = LOOK[a.stage];
  const color = STATE_META[look.face].color;
  const active = STAGES.findIndex((s) => s.on.includes(a.stage));
  const line = a.stage === 'listening' ? a.heard || 'Speak now' : a.status || `Talk to ${AVATAR_NAME} or type below`;
  const hasIssue = !a.online || Boolean(a.providerProblem);
  const chipLabel = !a.online
    ? 'Offline'
    : a.providerLabel
      ? `${shortProviderLabel(a.providerLabel)}${a.model ? ` · ${a.model}` : ''}`
      : 'Choose AI';

  return (
    <header className={`${CARD} shrink-0 px-3 py-2`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_220px] items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            title="Back to Overview"
            aria-label="Back to Overview"
            className="neu-btn flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.08] bg-[#16161c] text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          {a.hudRunning ? (
            <div
              aria-hidden="true"
              title={`${AVATAR_NAME} is active on Windows`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090c] shadow-[inset_2px_2px_6px_rgba(0,0,0,0.9)]"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${a.busy || a.controlling ? 'animate-pulse motion-reduce:animate-none' : ''}`}
                style={{ backgroundColor: a.busy || a.controlling ? '#10b981' : '#e4e4e7' }}
              />
            </div>
          ) : (
            <div className="shrink-0 lg:hidden">
              <SoulBotAvatar state={look.face} size={42} mode="head" action={a.activeAction} controlling={a.controlling} decorative />
            </div>
          )}
          <div className="min-w-0 flex-1" role="status">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
              <h1 className="text-sm font-bold tracking-tight text-white">AI Assistant</h1>
              <span className="inline-flex items-baseline gap-1 text-xs font-semibold" style={{ color }}>
                {look.title}
                {(a.stage === 'thinking' || a.stage === 'acting') && <Seconds key={a.stage} />}
              </span>
            </div>
            <p className={`truncate text-xs ${a.stage === 'listening' && a.heard ? 'text-white' : 'text-zinc-400'}`} title={line}>
              {line}
            </p>
          </div>
        </div>

        <ol aria-label="Progress" className="hidden shrink-0 items-center gap-2 xl:flex">
          {STAGES.map((s, i) => {
            const now = i === active;
            return (
              <li key={s.label} aria-current={now ? 'step' : undefined} className="flex flex-col items-center gap-0.5">
                <span
                  className={`block h-1 w-10 rounded-full ${now && a.busy ? 'animate-pulse motion-reduce:animate-none' : ''}`}
                  style={{ backgroundColor: now ? color : i < active ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.08)' }}
                />
                <span className={`text-[10px] leading-none ${now ? 'font-semibold text-white' : 'text-zinc-500'}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSettings('ai')}
            title={a.providerProblem || 'Change AI provider or model'}
            className={`neu-btn inline-flex h-8 max-w-[300px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-white/30 ${
              hasIssue
                ? 'border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                : 'border-white/[0.08] bg-[#16161c] text-zinc-300 hover:border-white/20 hover:text-white'
            }`}
          >
            <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${hasIssue ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            <span className="truncate">{chipLabel}</span>
          </button>

          {a.busy || a.inVoice ? (
            <button
              type="button"
              className="h-8 cursor-pointer rounded-lg border border-rose-400/50 bg-rose-500/20 px-3.5 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 focus-visible:outline-2 focus-visible:outline-rose-300"
              onClick={a.stop}
            >
              Stop
            </button>
          ) : (
            <button type="button" className={PRIMARY} onClick={a.start}>
              Start AI assistant
            </button>
          )}

          <button type="button" className={HEADER_BUTTON} onClick={() => onOpenSettings('status')}>
            <span>Settings</span>
            {hasIssue && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </button>
        </div>
      </div>
    </header>
  );
}

/** What the assistant is waiting for: a yes or no, or an answer in words. */
const QuestionCard: React.FC<{ question: Question; a: Assistant }> = ({ question: q, a }) => {
  const [text, setText] = useState('');
  const [edited, setEdited] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  useEffect(() => (field.current ?? no.current)?.focus(), []);
  useEffect(() => {
    if (a.heard && !edited) setText(a.heard);
  }, [a.heard, edited]);

  return (
    <form
      role="alertdialog"
      aria-labelledby="assistant-question"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.kind === 'text' && text.trim()) a.answer(text.trim());
      }}
      className="neu-card space-y-2.5 rounded-2xl border border-amber-300/40 bg-[#111115] p-4"
    >
      <div>
        <h2 id="assistant-question" className="break-words text-sm font-semibold text-amber-100">{q.text}</h2>
        {q.reason && <p className="mt-0.5 break-words text-xs text-zinc-300">{q.reason}</p>}
      </div>
      {q.kind === 'text' && (
        <input
          ref={field}
          aria-label="Your answer"
          value={text}
          onChange={(e) => {
            setEdited(true);
            setText(e.target.value);
          }}
          maxLength={500}
          placeholder={a.inVoice ? 'Say or type your answer' : 'Type your answer'}
          className="h-9 w-full rounded-xl border border-white/15 bg-zinc-950 px-3 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-amber-300"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type={q.kind === 'text' ? 'submit' : 'button'}
          disabled={q.kind === 'text' && !text.trim()}
          onClick={q.kind === 'text' ? undefined : () => a.answer('yes')}
          className="h-9 cursor-pointer rounded-xl bg-amber-300 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-default disabled:opacity-40"
        >
          {q.yes}
        </button>
        <button ref={no} type="button" className={PLAIN} onClick={() => a.answer(null)}>{q.no}</button>
      </div>
    </form>
  );
};

interface Need {
  text: string;
  action?: string;
  run?: () => void;
}

/** Real blockers the user has to resolve; empty when everything is ready. */
function missing(a: Assistant, openSettings: (page?: SettingsPageId) => void): Need[] {
  if (!a.online) return [{ text: 'The portal backend is not running. Start it, then press Try again.', action: 'Try again', run: a.refresh }];
  const list: Need[] = [];
  if (a.mic === 'denied') list.push({ text: 'Microphone is blocked. Allow it in the browser address bar to use voice.' });
  if (a.control && a.previewOnly) list.push({ text: 'Preview only is on, so desktop actions are simulated.', action: 'Let it work', run: () => a.setPreviewOnly(false) });
  if (a.providerProblem) list.push({ text: a.providerProblem, action: 'Choose an AI', run: () => openSettings('ai') });
  return list;
}

export default function AssistantView({ onNavigate }: AssistantViewProps) {
  const a = useAssistant();
  const [settingsPage, setSettingsPage] = useState<SettingsPageId | null>(null);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const openSettings = (page: SettingsPageId = 'status') => setSettingsPage(page);
  const needs = missing(a, openSettings);

  return (
    <div className="flex w-full flex-col gap-3 lg:h-[calc(100dvh-132px)] lg:min-h-[520px] lg:overflow-hidden">
      <CommandBar a={a} onBack={() => onNavigate('overview')} onOpenSettings={openSettings} />

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          {a.question && <div className="shrink-0"><QuestionCard key={a.question.id} question={a.question} a={a} /></div>}

          <section aria-label="Soul's own space" className={`${CARD} flex min-h-0 flex-1 flex-col overflow-hidden`}>
            <BrainPanel
              assistant={a}
              embedded
              refreshKey={settingsVersion}
              onOpenSettings={openSettings}
            />
          </section>
        </div>

        <aside className="flex min-h-0 min-w-0 flex-col gap-3">
          <AvatarDock
            assistant={a}
            face={LOOK[a.stage].face}
            stageTitle={LOOK[a.stage].title}
          />
          <div className={`${CARD} shrink-0 divide-y divide-white/[0.06] overflow-hidden`}>
            <Switch
              flat
              compact
              checked={a.control}
              disabled={!a.online}
              onChange={(on) => void a.setControl(on).catch(a.refresh)}
              label="Desktop control"
              hint={a.control ? 'Screen, mouse & keyboard active' : 'Answers only; control off'}
            />
            <Switch
              flat
              compact
              checked={a.internet}
              disabled={!a.online}
              onChange={(on) => void a.setInternet(on).catch(a.refresh)}
              label="Internet access"
              hint={a.internet ? 'Web search, news & weather' : 'Offline; web lookups blocked'}
            />
          </div>
          {needs.length > 0 && (
            <section aria-labelledby="assistant-needs-title" className={`${CARD} shrink-0 p-3.5`}>
              <h2 id="assistant-needs-title" className="text-xs font-semibold uppercase tracking-wide text-amber-200">Needed from you</h2>
              <ul className="mt-2 space-y-2.5">
                {needs.map((n) => (
                  <li key={n.text} className="text-xs leading-relaxed text-zinc-300">
                    {n.text}
                    {n.action && <button type="button" onClick={n.run} className={`${HEADER_BUTTON} mt-1.5 block`}>{n.action}</button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className={`${CARD} flex min-h-[240px] flex-1 flex-col overflow-hidden`}>
            <AssistantHistory assistant={a} embedded />
          </div>
        </aside>
      </div>

      {settingsPage && (
        <AssistantSettings
          assistant={a}
          initialPage={settingsPage}
          onClose={() => {
            setSettingsPage(null);
            setSettingsVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
