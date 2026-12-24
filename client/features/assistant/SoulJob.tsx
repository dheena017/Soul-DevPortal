import React, { useEffect, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { answerSoulJob, giveSoulJob, stopSoulJob, type BrainState } from '../../services/assistantStore';
import { FIELD, PRIMARY_BUTTON } from './settingsStyles';
import type { Assistant } from './useAssistant';

const EXAMPLES = ['Open Notepad and type hello', 'Volume 30', 'Search YouTube for relaxing music'];
const STATUS_META: Record<string, { label: string; pill: string; reply: string }> = {
  working: { label: 'Working', pill: 'bg-sky-500/20 text-sky-200 border-sky-400/30', reply: 'text-zinc-200' },
  asking: { label: 'Waiting', pill: 'bg-amber-500/20 text-amber-200 border-amber-400/30', reply: 'text-amber-100' },
  done: { label: 'Done', pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30', reply: 'text-emerald-200' },
  failed: { label: 'Failed', pill: 'bg-rose-500/20 text-rose-200 border-rose-400/30', reply: 'text-rose-200' },
  stopped: { label: 'Stopped', pill: 'bg-amber-500/20 text-amber-200 border-amber-400/30', reply: 'text-amber-200' },
};

/** Gives Soul itself something to do on the laptop, and shows how it goes. */
export default function SoulJob({ assistant: a, job, attempt }: { assistant: Assistant; job: BrainState['job']; attempt: (work: Promise<BrainState>) => Promise<void> }) {
  const [wish, setWish] = useState('');
  const [said, setSaid] = useState('');
  const [dismissedId, setDismissedId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const active = job?.status === 'working' || job?.status === 'asking';
  const visibleJob = job && (active || (Boolean(job.id) && job.id !== dismissedId)) ? job : null;
  const meta = visibleJob ? STATUS_META[visibleJob.status] ?? STATUS_META.working : null;

  useEffect(() => {
    setSaid('');
  }, [visibleJob?.ask_id]);

  const give = async (request: string, clearInput = false) => {
    const trimmed = request.trim();
    if (!trimmed || active || submitting || !a.online) return;
    setSubmitting(true);
    setLocalError('');
    try {
      await attempt(giveSoulJob(trimmed, a.previewOnly));
      if (clearInput) setWish('');
      setDismissedId('');
    } catch (err) {
      setLocalError((err as Error).message || 'Could not start job.');
    } finally {
      setSubmitting(false);
    }
  };

  const replyAnswer = async (askId: string, value: string, clearText = false) => {
    if (!askId || submitting || !a.online) return;
    setSubmitting(true);
    setLocalError('');
    try {
      await attempt(answerSoulJob(askId, value));
      if (clearText) setSaid('');
    } catch (err) {
      setLocalError((err as Error).message || 'Could not send answer.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!a.control) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300">
          <p className="min-w-[180px] flex-1">Soul needs desktop control to open apps, type, or change settings for you.</p>
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={!a.online || submitting}
            onClick={() => {
              setSubmitting(true);
              setLocalError('');
              void a.setControl(true)
                .catch((err) => setLocalError(err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message))
                .finally(() => setSubmitting(false));
            }}
          >
            Turn on
          </button>
        </div>
        {localError && <p role="alert" className="text-xs text-amber-300">{localError}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void give(wish, true); }}>
        <input
          id="soul-job-input"
          name="soul-job-input"
          aria-label="Job for Soul"
          value={wish}
          maxLength={1000}
          disabled={active || submitting || !a.online}
          onChange={(e) => setWish(e.target.value)}
          placeholder="Give Soul a job on this laptop…"
          className={`${FIELD} !h-9 text-xs`}
        />
        {active
          ? <button type="button" disabled={submitting} onClick={() => void attempt(stopSoulJob())} className="h-9 shrink-0 cursor-pointer rounded-lg border border-rose-400/50 bg-rose-500/20 px-3.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30 focus-visible:outline-2 focus-visible:outline-rose-300 disabled:opacity-40">Stop</button>
          : <button type="submit" disabled={!wish.trim() || submitting || !a.online} className={`${PRIMARY_BUTTON} !h-9`}>Do it</button>}
      </form>
      {localError && <p role="alert" className="text-xs text-amber-300">{localError}</p>}
      {!visibleJob && (
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((text) => (
            <button
              key={text}
              type="button"
              disabled={submitting || !a.online}
              onClick={() => void give(text, false)}
              className="neu-btn min-h-7 cursor-pointer rounded-full border border-white/[0.09] bg-[#16161c] px-3 py-1 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-white/30 disabled:opacity-40"
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {visibleJob && meta && (
        <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 flex-1 break-words font-medium text-zinc-100">{visibleJob.request}</p>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.pill}`}>
              {visibleJob.status === 'working' && visibleJob.thinking ? 'Thinking…' : meta.label}
            </span>
          </div>
          {visibleJob.steps.length > 0 && (
            <ol className="custom-scrollbar max-h-32 space-y-1 overflow-y-auto pr-1 text-zinc-400">
              {visibleJob.steps.map((step, i) => <li key={`${i}-${step}`} className="break-words">{i + 1}. {step}</li>)}
            </ol>
          )}
          {visibleJob.status === 'asking' && (
            <div className="rounded-lg border border-amber-300/40 bg-amber-300/10 p-2.5">
              <p className="break-words font-medium text-amber-100">{visibleJob.question}</p>
              {visibleJob.kind === 'text' ? (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (said.trim()) void replyAnswer(visibleJob.ask_id, said.trim(), true); }}>
                  <input id="soul-job-answer" name="soul-job-answer" autoFocus aria-label="Your answer" value={said} maxLength={500} disabled={submitting} onChange={(e) => setSaid(e.target.value)} className={`${FIELD} !h-8 text-xs`} />
                  <button type="submit" disabled={!said.trim() || submitting || !a.online} className={PRIMARY_BUTTON}>Send</button>
                </form>
              ) : (
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={submitting || !a.online} className={PRIMARY_BUTTON} onClick={() => void replyAnswer(visibleJob.ask_id, 'yes')}>Yes, do it</button>
                  <button type="button" disabled={submitting || !a.online} className={HEADER_BUTTON} onClick={() => void replyAnswer(visibleJob.ask_id, 'no')}>No</button>
                </div>
              )}
            </div>
          )}
          {visibleJob.reply && <p className={`break-words leading-relaxed ${meta.reply}`}>{visibleJob.reply}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-zinc-500">
            <span className="min-w-0 truncate">{visibleJob.source}</span>
            {!active && (
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={submitting || !a.online}
                  onClick={() => void give(visibleJob.request, false)}
                  className="inline-flex min-h-6 cursor-pointer items-center rounded px-2 text-xs text-zinc-300 hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                >
                  Run again
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedId(visibleJob.id)}
                  className="inline-flex min-h-6 cursor-pointer items-center rounded px-2 text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                >
                  Dismiss
                </button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
