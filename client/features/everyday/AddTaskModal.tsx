import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCatalogProjects } from '../../services/workspaceCatalog';
import { formatProjectTitle } from '../projects/projectsConstants';
import {
  TaskEnergy,
  TaskPriority,
  TaskRepeat,
  TaskTemplate,
  offsetDateIso,
  parseSmartTaskInput,
  todayIso,
} from './taskTypes';

export interface AddTaskModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  newTitle: string;
  setNewTitle: (v: string) => void;
  addWarning: boolean;
  setAddWarning: (v: boolean) => void;
  newPriority: TaskPriority;
  setNewPriority: (v: TaskPriority) => void;
  newCategory: string;
  setNewCategory: (v: string) => void;
  categories: string[];
  newRepeat: TaskRepeat;
  setNewRepeat: (v: TaskRepeat) => void;
  newEstimate: number;
  setNewEstimate: (v: number) => void;
  newDueDate: string;
  setNewDueDate: (v: string) => void;
  newNotes: string;
  setNewNotes: (v: string) => void;
  showAdvancedAdd: boolean;
  setShowAdvancedAdd: React.Dispatch<React.SetStateAction<boolean>>;
  newDueTime: string;
  setNewDueTime: (v: string) => void;
  newEnergy: TaskEnergy;
  setNewEnergy: (v: TaskEnergy) => void;
  newProjectId: string;
  setNewProjectId: (v: string) => void;
  templates: TaskTemplate[];
  onApplyTemplate: (tpl: TaskTemplate) => void;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  open,
  onClose,
  onSubmit,
  newTitle,
  setNewTitle,
  addWarning,
  setAddWarning,
  newPriority,
  setNewPriority,
  newCategory,
  setNewCategory,
  categories,
  newRepeat,
  setNewRepeat,
  newEstimate,
  setNewEstimate,
  newDueDate,
  setNewDueDate,
  newNotes,
  setNewNotes,
  showAdvancedAdd,
  setShowAdvancedAdd,
  newDueTime,
  setNewDueTime,
  newEnergy,
  setNewEnergy,
  newProjectId,
  setNewProjectId,
  templates,
  onApplyTemplate,
}) => {
  // Projects as the API listed them
  const catalogProjects = useCatalogProjects();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const smartPreview = parseSmartTaskInput(newTitle, categories);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Add New Task"
    >
      <form
        onSubmit={onSubmit}
        className="neu-card w-full max-w-2xl rounded-2xl bg-[#111115] border border-white/[0.12] p-5 sm:p-6 flex flex-col gap-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">New Task</h2>
            <p className="text-[11px] font-mono text-zinc-400">
              Supports smart syntax: !high, @tomorrow, ~30m, *daily, ^deep, #Tag
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.1] hover:border-white/25 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Title Input */}
        <input
          ref={inputRef}
          type="text"
          value={newTitle}
          onChange={(e) => {
            setNewTitle(e.target.value);
            if (addWarning && e.target.value.trim()) setAddWarning(false);
          }}
          placeholder={
            addWarning
              ? 'Please type a task title here first...'
              : 'e.g. Review PR #42 !high @tomorrow ~30m #Work'
          }
          aria-label="New task title"
          className={`w-full h-11 px-3.5 rounded-xl bg-[#09090c] border focus:outline-none text-sm text-white placeholder-zinc-500 ${
            addWarning ? 'border-amber-400/70' : 'border-white/[0.12] focus:border-sky-400/60'
          }`}
        />

        {/* Live Smart Token Preview */}
        {(smartPreview.priority ||
          smartPreview.dueDate ||
          smartPreview.dueTime ||
          smartPreview.estimateMin ||
          smartPreview.category ||
          smartPreview.repeat ||
          smartPreview.energy ||
          smartPreview.tags.length > 0) && (
          <div className="neu-inset flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090c] border border-sky-400/25 text-[11px] font-mono">
            <span className="text-sky-300 font-bold">Smart Parsed:</span>
            {smartPreview.priority && <span className="text-rose-300">!{smartPreview.priority}</span>}
            {smartPreview.dueDate && <span className="text-emerald-300">@{smartPreview.dueDate}</span>}
            {smartPreview.dueTime && <span className="text-emerald-300">@{smartPreview.dueTime}</span>}
            {smartPreview.estimateMin && <span className="text-amber-300">~{smartPreview.estimateMin}m</span>}
            {smartPreview.repeat && <span className="text-purple-300">*{smartPreview.repeat}</span>}
            {smartPreview.energy && <span className="text-sky-200">^{smartPreview.energy}</span>}
            {smartPreview.category && <span className="text-zinc-200">#{smartPreview.category}</span>}
            {smartPreview.tags.map((t) => (
              <span key={t} className="text-sky-300">
                #{t}
              </span>
            ))}
          </div>
        )}

        {/* Core Fields */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Priority</span>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
              className="h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-xs font-mono text-zinc-100"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Category</span>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-xs font-mono text-zinc-100"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Repeat</span>
            <select
              value={newRepeat}
              onChange={(e) => setNewRepeat(e.target.value as TaskRepeat)}
              className="h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-xs font-mono text-zinc-100"
            >
              <option value="none">Once</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Estimate</span>
            <select
              value={newEstimate}
              onChange={(e) => setNewEstimate(Number(e.target.value))}
              className="h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-xs font-mono text-zinc-100"
            >
              <option value={10}>10m</option>
              <option value={15}>15m</option>
              <option value={25}>25m</option>
              <option value={45}>45m</option>
              <option value={60}>1h</option>
              <option value={120}>2h</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-mono uppercase text-zinc-400">Due Date</span>
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-xs font-mono text-zinc-200"
            />
          </label>
        </div>

        {/* Notes & Quick Date Chips */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Optional details or reminder note..."
            aria-label="Optional task note"
            className="flex-1 h-9 px-3 rounded-xl bg-[#09090c] border border-white/[0.08] focus:border-white/[0.2] focus:outline-none text-xs text-zinc-300 placeholder-zinc-600"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono shrink-0">
            <div className="neu-tray inline-flex items-center h-9 p-0.5 rounded-xl bg-[#09090c] border border-white/[0.08] gap-0.5">
              {[
                { label: 'Today', val: todayIso() },
                { label: 'Tomorrow', val: offsetDateIso(1) },
                { label: '+7d', val: offsetDateIso(7) },
                { label: 'No Date', val: '' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setNewDueDate(p.val)}
                  className={`h-full px-2.5 rounded-lg border transition-all cursor-pointer whitespace-nowrap ${
                    newDueDate === p.val
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200 font-bold'
                      : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowAdvancedAdd((v) => !v)}
              className={`neu-btn h-9 px-3 rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                showAdvancedAdd
                  ? 'bg-[#212126] border-white/20 text-white font-bold'
                  : 'bg-[#16161c] border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              {showAdvancedAdd ? 'Less −' : 'More +'}
            </button>
          </div>
        </div>

        {showAdvancedAdd && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/[0.07] text-xs font-mono">
            <label className="flex items-center gap-2">
              <span className="text-zinc-400 shrink-0">Time:</span>
              <input
                type="time"
                value={newDueTime}
                onChange={(e) => setNewDueTime(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-zinc-200"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-zinc-400 shrink-0">Energy:</span>
              <select
                value={newEnergy}
                onChange={(e) => setNewEnergy(e.target.value as TaskEnergy)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-zinc-200"
              >
                <option value="deep">Deep Focus</option>
                <option value="normal">Normal</option>
                <option value="low">Low Energy</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-zinc-400 shrink-0">Project:</span>
              <select
                value={newProjectId}
                onChange={(e) => setNewProjectId(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-[#09090c] border border-white/[0.1] text-zinc-200"
              >
                <option value="">None</option>
                {catalogProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.brand?.shortName || formatProjectTitle(project)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Quick Templates */}
        {templates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.07]">
            <span className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-zinc-400 mr-1">
              Templates:
            </span>
            {templates.slice(0, 5).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onApplyTemplate(tpl);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[#16161c] border border-white/[0.08] hover:border-white/[0.22] hover:bg-[#212126] text-[11px] font-medium text-zinc-200 hover:text-white cursor-pointer transition-all whitespace-nowrap"
              >
                <span>{tpl.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={onClose}
            className="neu-btn h-10 px-4 rounded-xl bg-[#16161c] border border-white/[0.1] text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="neu-btn inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-white text-zinc-950 hover:bg-sky-100 font-extrabold text-xs cursor-pointer"
          >
            <span>+ Add Task</span>
          </button>
        </div>
      </form>
    </div>
  );

  return createPortal(modalContent, document.body);
};
