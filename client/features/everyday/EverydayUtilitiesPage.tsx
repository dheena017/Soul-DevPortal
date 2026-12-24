import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import { useSyncedWorkspaceState } from '../../services/workspaceStateStore';
import { BudgetExpensesTab, type ExpensesWorkspaceState } from './BudgetExpensesTab';
import {
  BookmarksSecurityTab,
  CalculatorsUnitsTab,
  WorldClockTab,
} from './CalculatorsClockVaultTabs';
import { DailyOverviewTab } from './DailyOverviewTab';
import { getDateMetadata, shiftIsoDate } from '../../utils/dateUtilities';
import { useSelectedDate } from '../../utils/selectedDateStore';
import {
  ChecklistsAndReadingTab,
  type ChecklistsWorkspaceState,
  SchedulePlannerTab,
  type ScheduleWorkspaceState,
} from './DayPlannerAndChecklistsTabs';
import {
  FocusBreathingTab,
  GoalsCountdownTab,
  HabitsMoodTab,
  LIVE_POMODORO_STORAGE_KEY,
  LIVE_STOPWATCH_STORAGE_KEY,
  type LivePomodoroState,
  type LiveStopwatchState,
  type PersonalGoal,
} from './FocusHabitsGoalsTabs';
import NotesJournalTab, { type HumanNote } from './NotesJournalTab';
import TasksPlannerTab from './TasksPlannerTab';
import type { HumanTask } from './taskTypes';
import { HealthWellnessTab, MoneyFinanceLabTab } from './WellnessAndFinanceTabs';
import {
  DEFAULT_HABITS_STATE,
  EVERYDAY_TABS,
  EverydayTabId,
  FocusState,
  getLocalDateIso,
  HabitsState,
} from './everydayTabsRegistry';

export interface EverydayUtilitiesPageProps {
  initialTab?: EverydayTabId;
  onSelectTab?: (tab: EverydayTabId) => void;
  onNavigate: (viewId: string) => void;
}

export default function EverydayUtilitiesPage({
  initialTab = 'overview',
  onSelectTab,
  onNavigate,
}: EverydayUtilitiesPageProps) {
  const [activeTab, setActiveTab] = useState<EverydayTabId>(initialTab);
  const EVERYDAY_LAST_TAB_KEY = 'soul-everyday-last-tab-v1';


  const [liveClockTick, setLiveClockTick] = useState<number>(() => Date.now());
  const readLiveTimers = useCallback(() => {
    let pomoStr = '';
    let swStr = '';
    try {
      const pRaw = window.localStorage.getItem(LIVE_POMODORO_STORAGE_KEY);
      if (pRaw) {
        const p = JSON.parse(pRaw) as Partial<LivePomodoroState>;
        if (p.running && p.targetEndMs && p.targetEndMs > Date.now()) {
          const sec = Math.max(0, Math.ceil((p.targetEndMs - Date.now()) / 1000));
          const mm = String(Math.floor(sec / 60)).padStart(2, '0');
          const ss = String(sec % 60).padStart(2, '0');
          pomoStr = `${mm}:${ss}`;
        }
      }
      const sRaw = window.localStorage.getItem(LIVE_STOPWATCH_STORAGE_KEY);
      if (sRaw) {
        const sw = JSON.parse(sRaw) as Partial<LiveStopwatchState>;
        if (sw.running && sw.startedAtMs) {
          const ms = (sw.accumulatedMs || 0) + Math.max(0, Date.now() - sw.startedAtMs);
          const mm = String(Math.floor(ms / 60000)).padStart(2, '0');
          const ss = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
          swStr = `${mm}:${ss}`;
        }
      }
    } catch {
      // ignore storage errors
    }
    return { pomoStr, swStr };
  }, []);

  const liveTimers = useMemo(
    () => readLiveTimers(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readLiveTimers, liveClockTick]
  );

  useEffect(() => {
    const refresh = () => setLiveClockTick(Date.now());
    window.addEventListener('soul-everyday-timer-sync', refresh);
    const id = window.setInterval(refresh, 1000);
    return () => {
      window.removeEventListener('soul-everyday-timer-sync', refresh);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
    try {
      window.sessionStorage.setItem(EVERYDAY_LAST_TAB_KEY, initialTab);
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab]);

  const selectTab = useCallback(
    (tab: EverydayTabId) => {
      setActiveTab(tab);
      try {
        window.sessionStorage.setItem(EVERYDAY_LAST_TAB_KEY, tab);
      } catch {
        // ignore storage errors
      }
      if (onSelectTab) {
        onSelectTab(tab);
      }
    },
    [onSelectTab]
  );

  // Keyboard Alt+[ and Alt+] to cycle smoothly across Everyday Utility tabs
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.altKey && (e.key === '[' || e.key === ']')) {
        e.preventDefault();
        const idx = EVERYDAY_TABS.findIndex((t) => t.id === activeTab);
        if (idx < 0) return;
        const nextIdx =
          e.key === ']'
            ? (idx + 1) % EVERYDAY_TABS.length
            : (idx - 1 + EVERYDAY_TABS.length) % EVERYDAY_TABS.length;
        selectTab(EVERYDAY_TABS[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, selectTab]);

  const today = getLocalDateIso(0);
  const [selectedDate, setSelectedDate, resetToToday] = useSelectedDate();
  const activeDayMeta = useMemo(() => getDateMetadata(selectedDate, today), [selectedDate, today]);
  const monthPrefix = selectedDate.slice(0, 7);
  const [tasks] = useSyncedWorkspaceState<HumanTask[]>('tasks', []);
  const [notes] = useSyncedWorkspaceState<HumanNote[]>('notes', []);
  const [habitsState] = useSyncedWorkspaceState<HabitsState>('habits', DEFAULT_HABITS_STATE);
  const [focusStats] = useSyncedWorkspaceState<FocusState>('focus', {
    sessionsToday: 0,
    minutesToday: 0,
    lastDate: today,
  });
  const [goals] = useSyncedWorkspaceState<PersonalGoal[]>('goals', []);
  const [expenses] = useSyncedWorkspaceState<ExpensesWorkspaceState>('expenses', {
    currency: '₹',
    monthlyBudget: 15000,
    entries: [],
  });
  const [schedule] = useSyncedWorkspaceState<ScheduleWorkspaceState>('schedule', {
    blocksByDate: {},
    weeklyRoutine: {},
  });
  const [checklists] = useSyncedWorkspaceState<ChecklistsWorkspaceState>('checklists', {
    lists: [],
    mediaQueue: [],
  });

  const nonArchivedTasks = useMemo(
    () => (Array.isArray(tasks) ? tasks.filter((t) => !t.archived) : []),
    [tasks]
  );
  const openTaskCount = useMemo(
    () => nonArchivedTasks.filter((t) => !t.done).length,
    [nonArchivedTasks]
  );
  const activeNoteCount = useMemo(
    () => (Array.isArray(notes) ? notes.filter((n) => !n.trashed).length : 0),
    [notes]
  );

  const habitsDoneToday = useMemo(
    () => habitsState.habits.filter((h) => h.completedDates.includes(selectedDate)).length,
    [habitsState.habits, selectedDate]
  );
  const focusMinToday = focusStats.lastDate === today ? focusStats.minutesToday : 0;
  const openScheduleBlocksToday = useMemo(
    () => (schedule.blocksByDate?.[selectedDate] || []).filter((b) => !b.done).length,
    [schedule.blocksByDate, selectedDate]
  );

  const checklistStats = useMemo(() => {
    const lists = checklists.lists || [];
    let total = 0;
    let checked = 0;
    for (const l of lists) {
      total += l.items.length;
      checked += l.items.filter((i) => i.checked).length;
    }
    return { unchecked: total - checked, total, pct: total > 0 ? Math.round((checked / total) * 100) : 0 };
  }, [checklists.lists]);

  const badgeByTab: Partial<Record<EverydayTabId, string>> = useMemo(
    () => ({
      tasks: openTaskCount > 0 ? String(openTaskCount) : undefined,
      notes: activeNoteCount > 0 ? String(activeNoteCount) : undefined,
      schedule: openScheduleBlocksToday > 0 ? String(openScheduleBlocksToday) : undefined,
      habits: `${habitsDoneToday}/${habitsState.habits.length}`,
      focus: focusMinToday > 0 ? `${focusMinToday}m` : undefined,
      goals: goals.length > 0 ? String(goals.length) : undefined,
      budget: expenses.entries.length > 0 ? String(expenses.entries.length) : undefined,
      checklists: checklistStats.unchecked > 0 ? String(checklistStats.unchecked) : undefined,
    }),
    [
      openTaskCount,
      activeNoteCount,
      openScheduleBlocksToday,
      habitsDoneToday,
      habitsState.habits.length,
      focusMinToday,
      goals.length,
      expenses.entries.length,
      checklistStats.unchecked,
    ]
  );

  return (
    <div className="w-full py-1 flex flex-col gap-5 pb-10 fade-in-up">
      <PageHeader
        title="Everyday Utilities"
        icon="🧰"
        onBack={() => onNavigate('overview')}
        stats={[
          { label: 'open tasks', value: openTaskCount },
          { label: 'habits done', value: `${habitsDoneToday}/${habitsState.habits.length}` },
        ]}
        actions={
          <>
            {(liveTimers.pomoStr || liveTimers.swStr) && activeTab !== 'focus' && (
              <button type="button" onClick={() => selectTab('focus')} title="Go to the running timer" className={HEADER_BUTTON}>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                {[liveTimers.pomoStr && `Focus ${liveTimers.pomoStr}`, liveTimers.swStr && `Stopwatch ${liveTimers.swStr}`]
                  .filter(Boolean)
                  .join(' · ')}
              </button>
            )}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#09090c] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, -1))}
                className="w-6 h-6 rounded hover:bg-white/[0.08] text-zinc-400 hover:text-white text-xs font-mono cursor-pointer"
                title="Previous day"
                aria-label="Previous day"
              >
                ‹
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                aria-label="Active Everyday Utilities date"
                title={`Active Day: ${activeDayMeta.fullReadable} (W${activeDayMeta.isoWeek})`}
                className="h-6 px-1.5 rounded bg-transparent text-[11px] font-mono text-sky-300 font-semibold focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftIsoDate(prev, 1))}
                className="w-6 h-6 rounded hover:bg-white/[0.08] text-zinc-400 hover:text-white text-xs font-mono cursor-pointer"
                title="Next day"
                aria-label="Next day"
              >
                ›
              </button>
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={resetToToday}
                  className="px-1.5 h-6 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-mono font-bold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
          </>
        }
      >
        <HeaderTabs
          label="Everyday Utilities sections"
          active={activeTab}
          onSelect={selectTab}
          tabs={EVERYDAY_TABS.map((tab) => ({
            id: tab.id,
            label: tab.shortLabel,
            icon: tab.icon,
            title: tab.subtitle,
            count: badgeByTab[tab.id],
          }))}
        />
      </PageHeader>

      {/* Straight Into Full-Width Active Tool Content (Matched to SystemView) */}
      <div key={activeTab} className="tab-content-animate w-full min-w-0">
        {activeTab === 'overview' && <DailyOverviewTab onSelectTab={selectTab} />}
        {activeTab === 'tasks' && <TasksPlannerTab embedded onNavigate={onNavigate} />}
        {activeTab === 'notes' && <NotesJournalTab embedded onNavigate={onNavigate} />}
        {activeTab === 'schedule' && <SchedulePlannerTab />}
        {activeTab === 'focus' && <FocusBreathingTab onSelectTab={selectTab} />}
        {activeTab === 'habits' && <HabitsMoodTab />}
        {activeTab === 'goals' && <GoalsCountdownTab />}
        {activeTab === 'health' && <HealthWellnessTab />}
        {activeTab === 'budget' && <BudgetExpensesTab />}
        {activeTab === 'finance' && <MoneyFinanceLabTab />}
        {activeTab === 'calculators' && <CalculatorsUnitsTab />}
        {activeTab === 'worldtime' && <WorldClockTab />}
        {activeTab === 'vault' && <BookmarksSecurityTab />}
        {activeTab === 'checklists' && <ChecklistsAndReadingTab />}
      </div>
    </div>
  );
}
