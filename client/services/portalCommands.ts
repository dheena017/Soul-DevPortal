/**
 * Typed commands for the Ctrl+K palette. A small fixed grammar, so no AI model, key or network is used.
 *
 *   start <app> [and <app>]      stop <app>      open <app>      go to <page>
 *   save workflow <name>: <command>; <command>
 *   run <name>                   delete workflow <name>
 *   scroll down / up             go to top / bottom             go back
 *   again                        stop everything
 *   add task <what> [today | tomorrow | next week] [at 5pm]       add note <text>
 *   open <laptop app, folder or settings page>      open <project> in <editor>
 *   open <web address>
 *   lock laptop      sleep laptop      restart laptop      shut down laptop      cancel shutdown
 *
 * Ideas taken from the repos in Soul-DevPortal-Reference-Repos (written from scratch for the portal):
 *   Freefall - match simple phrases locally; anything unrecognised is left alone; page control, "again"
 *              and one command that stops everything
 *   DeskDive - hold destructive steps until the user confirms
 *   Opensky  - save a checked list of commands as a named workflow
 */

import type { ProjectRuntime } from './projectRuntimeStore';

export type Verb = 'start' | 'stop' | 'open' | 'go';

export interface CommandTarget {
  id: string;
  title: string;
}

export interface Step {
  verb: Verb;
  target: CommandTarget;
}

export type Workflows = Record<string, string>;

/** A laptop item from the backend's catalog. Only its id is ever sent back. */
export interface LaptopTarget extends CommandTarget {
  kind: string;
  risky: boolean;
}

export interface CommandContext {
  apps: CommandTarget[];
  /** `id` is the route. */
  pages: CommandTarget[];
  workflows: Workflows;
  /** Laptop items; empty or missing until the backend has answered. */
  laptop?: LaptopTarget[];
  /** The last command that can be repeated, for "again". */
  last?: string;
}

export type PageAction = 'down' | 'up' | 'top' | 'bottom' | 'back';

export type Command =
  | { kind: 'steps'; steps: Step[]; label: string }
  | { kind: 'save'; name: string; body: string; label: string }
  | { kind: 'delete'; name: string; label: string }
  | { kind: 'page'; action: PageAction; label: string }
  | { kind: 'stop-all'; label: string }
  | { kind: 'laptop'; item: LaptopTarget; label: string }
  | { kind: 'web'; url: string; label: string }
  | { kind: 'add'; what: 'task' | 'note'; text: string; label: string }
  /** Clearly a command, but it cannot run as typed. */
  | { kind: 'error'; message: string };

export const MAX_STEPS = 12;

const VERB_LABEL: Record<Verb, string> = { start: 'Start', stop: 'Stop', open: 'Open', go: 'Go to' };
const STEP = /^(start|launch|stop|open|go to)\s+(.+)$/i;
const VERBS: Record<string, Verb> = { start: 'start', launch: 'start', stop: 'stop', open: 'open', 'go to': 'go' };
const SEPARATOR = /(?:\s*[;,]\s*|\s+(?=(?:and|then)\s))(?:(?:and|then)\s+)*/i;
const SCROLL = /^(?:scroll|page) (down|up)$/i;
const JUMP = /^(?:scroll|go) to (?:the )?(top|bottom)$/i;
const STOP_ALL = /^stop (?:everything|all(?: (?:the )?apps)?)$/i;
const ADD = /^(?:(?:add|create|new)(?: an?| new)? (task|note)|(remind me) to)\b[\s:]*(.*)$/i;
const AGAIN = /^(?:again|do (?:it|that) again|a (?:little|bit) more)$/i;
const PAGE_LABEL: Record<PageAction, string> = {
  down: 'Scroll down',
  up: 'Scroll up',
  top: 'Go to the top',
  bottom: 'Go to the bottom',
  back: 'Go back',
};
const WORKFLOW_NAME = /^[a-z0-9][a-z0-9 _-]{0,39}$/;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The exact name if there is one, otherwise every name that contains all the typed words. */
function findMatches<T extends CommandTarget>(text: string, targets: T[]): T[] {
  const wanted = normalize(text);
  const exact = targets.find((t) => normalize(t.title) === wanted || normalize(t.id) === wanted);
  if (exact) return [exact];
  const words = wanted.split(' ');
  return targets.filter((t) => {
    const name = normalize(`${t.title} ${t.id}`).split(' ');
    return words.every((w) => name.some((part) => part.startsWith(w)));
  });
}

function resolve(text: string, targets: CommandTarget[]): CommandTarget | string {
  if (!normalize(text)) return 'Type a name after the command.';
  const matches = findMatches(text, targets);
  if (matches.length === 1) return matches[0];
  if (matches.length === 0) return `Nothing is called “${text.trim()}”.`;
  return `“${text.trim()}” could be ${matches.slice(0, 4).map((m) => m.title).join(', ')}. Type more of the name.`;
}

/** Turns a plain day and time at the end of a task into the @tokens that the task form understands. */
export function taskTokens(text: string): string {
  let rest = text;
  const tokens: string[] = [];
  for (let i = 0; i < 2; i++) {
    const time = /\s+at (\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?m\.?)?$/i.exec(rest);
    if (time && (time[2] || time[3])) {
      const typed = Number(time[1]);
      const hour = time[3] ? (typed % 12) + (time[3].toLowerCase() === 'p' ? 12 : 0) : typed;
      if (hour > 23 || Number(time[2] || 0) > 59 || (time[3] && (typed < 1 || typed > 12))) break;
      tokens.push(`@${hour}:${time[2] || '00'}`);
      rest = rest.slice(0, time.index);
      continue;
    }
    const day = /\s+(today|tomorrow|next week)$/i.exec(rest);
    if (!day) break;
    tokens.push(`@${day[1].toLowerCase().replace(' ', '')}`);
    rest = rest.slice(0, day.index);
  }
  return [rest, ...tokens].join(' ');
}

export const stepLabel = (step: Step) => `${VERB_LABEL[step.verb]} ${step.target.title}`;

function parseSteps(text: string, ctx: CommandContext): Step[] | string | null {
  const steps: Step[] = [];
  let verb: Verb | undefined;
  for (const part of text.split(SEPARATOR)) {
    if (!part.trim()) continue;
    const match = STEP.exec(part.trim());
    if (match) verb = VERBS[match[1].toLowerCase()];
    // "start a and b": the second name keeps the first verb
    if (!verb) return null;
    const target = resolve(match ? match[2] : part, verb === 'go' ? ctx.pages : ctx.apps);
    if (typeof target === 'string') return target;
    steps.push({ verb, target });
  }
  if (steps.length > MAX_STEPS) return `Use at most ${MAX_STEPS} steps.`;
  return steps.length ? steps : null;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The one target that sounds close to `text` ("sonic coma" for Sonikoma), or null when none or several do. */
function nearest(text: string, targets: CommandTarget[]): CommandTarget | null {
  const squash = (s: string) => normalize(s).replace(/ /g, '');
  const wanted = squash(text);
  const scored = targets
    .map((target) => ({
      target,
      score: Math.min(...[target.title, target.id].map((n) => editDistance(wanted, squash(n)) / Math.max(wanted.length, squash(n).length, 1))),
    }))
    .sort((a, b) => a.score - b.score);
  if (!scored.length || scored[0].score > 0.35) return null;
  return scored[1] && scored[1].score - scored[0].score < 0.1 ? null : scored[0].target;
}

/**
 * Cleans up recognised speech for the command box: drops polite words and the final full stop, and
 * corrects misheard app and page names. The user still reads the result and presses Enter.
 */
export function tidySpeech(spoken: string, ctx: CommandContext): string {
  const text = spoken
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .replace(/^(?:(?:hey|okay|ok|please|can you|could you)[, ]+)+/i, '')
    .replace(/ please$/i, '');
  let verb: Verb | undefined;
  const parts: string[] = [];
  for (const part of text.split(SEPARATOR)) {
    if (!part.trim()) continue;
    const match = STEP.exec(part.trim());
    if (match) verb = VERBS[match[1].toLowerCase()];
    if (!verb) return text; // a search, or a workflow name
    const name = match ? match[2] : part.trim();
    const targets = verb === 'go' ? ctx.pages : ctx.apps;
    // An ambiguous name is left as heard, so the palette asks instead of guessing
    const onLaptop = verb === 'open' && findMatches(name, ctx.laptop || []).length > 0;
    const fixed = findMatches(name, targets).length === 0 && !onLaptop ? nearest(name, targets) : null;
    parts.push(`${match ? `${match[1].toLowerCase()} ` : ''}${fixed ? fixed.title : name}`);
  }
  return parts.join(', ');
}

const EDITORS: Array<[key: string, spoken: RegExp]> = [
  ['vscode', /^(?:vs ?code|visual studio code|code)$/],
  ['cursor', /^cursor$/],
  ['antigravity', /^(?:anti ?gravity|antigravity ide)$/],
];
const EDITOR_TITLE: Record<string, string> = { vscode: 'VS Code', cursor: 'Cursor', antigravity: 'Antigravity' };
const OPEN_IN = /^open\s+(.+?)\s+(?:in|with)\s+(.+)$/i;
const DEVICE = '(?:the |my )?(?:laptop|computer|pc)';
const POWER: Array<[id: string, phrase: RegExp]> = [
  ['power:lock', new RegExp(`^lock (?:${DEVICE}|the screen)$`, 'i')],
  ['power:sleep', new RegExp(`^(?:sleep|hibernate)(?: ${DEVICE})?$`, 'i')],
  ['power:restart', new RegExp(`^restart ${DEVICE}$`, 'i')],
  ['power:shutdown', new RegExp(`^(?:shut ?down|turn off|power off) ${DEVICE}$`, 'i')],
  ['power:cancel', /^cancel (?:the )?(?:shut ?down|restart)$/i],
];
const WEB = /^open ((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?)$/i;
const OPENABLE = new Set(['app', 'folder', 'settings']);

export const laptopLabel = (item: LaptopTarget) => (OPENABLE.has(item.kind) ? `Open ${item.title}` : item.title);

/** Laptop commands: power phrases, "open <project> in <editor>" and "open <laptop item>". Null when not one. */
function parseLaptop(text: string, ctx: CommandContext): Command | null {
  const laptop = ctx.laptop || [];
  const byId = (id: string) => laptop.find((i) => i.id === id);
  const make = (item: LaptopTarget): Command => ({ kind: 'laptop', item, label: laptopLabel(item) });

  for (const [id, phrase] of POWER) {
    const item = byId(id);
    if (item && phrase.test(text)) return make(item);
  }

  const inEditor = OPEN_IN.exec(text);
  if (inEditor) {
    const editor = EDITORS.find(([, spoken]) => spoken.test(normalize(inEditor[2])));
    if (editor) {
      const project = resolve(inEditor[1], ctx.apps);
      if (typeof project === 'string') return { kind: 'error', message: project };
      const item = byId(`project:${project.id}:${editor[0]}`);
      return item ? make(item) : { kind: 'error', message: `${EDITOR_TITLE[editor[0]]} was not found on this computer.` };
    }
  }

  // A portal app of that name wins; several words such as "open a and b" stay with the app commands
  const open = /^open\s+(.+)$/i.exec(text);
  if (!open || text.split(SEPARATOR).length > 1 || findMatches(open[1], ctx.apps).length > 0) return null;
  const matches = findMatches(open[1], laptop.filter((i) => OPENABLE.has(i.kind)));
  if (matches.length === 1) return make(matches[0]);
  if (matches.length > 1) {
    return { kind: 'error', message: `“${open[1].trim()}” could be ${matches.slice(0, 4).map((m) => m.title).join(', ')}. Type more of the name.` };
  }
  return null;
}

/** Returns the command that `input` asks for, or null when it is an ordinary search. */
export function parseCommand(input: string, ctx: CommandContext): Command | null {
  const typed = input.trim().replace(/\s+/g, ' ');
  const text = AGAIN.test(typed) && ctx.last ? ctx.last : typed;

  const move = SCROLL.exec(text) || JUMP.exec(text);
  const action = move ? (move[1].toLowerCase() as PageAction) : /^go back$/i.test(text) ? 'back' : null;
  if (action) return { kind: 'page', action, label: PAGE_LABEL[action] };
  if (STOP_ALL.test(text)) return { kind: 'stop-all', label: 'Stop every app the portal started' };

  const add = ADD.exec(text);
  if (add) {
    const what = add[1]?.toLowerCase() === 'note' ? 'note' : 'task';
    const body = add[3].trim();
    if (!body) return { kind: 'error', message: `Type the ${what} after the command, like: add ${what} call Ravi` };
    return { kind: 'add', what, text: what === 'task' ? taskTokens(body) : body, label: `Add ${what}: ${body}` };
  }

  const save = /^save workflow\b\s*([^:]*)(?::\s*(.*))?$/i.exec(text);
  if (save) {
    const name = save[1].trim().toLowerCase();
    const body = (save[2] || '').trim();
    if (!name || !body) return { kind: 'error', message: 'Type it like: save workflow morning: start Sonikoma; go to Docs' };
    if (!WORKFLOW_NAME.test(name)) return { kind: 'error', message: 'Use letters, numbers, spaces or dashes in the name (40 at most).' };
    const steps = parseSteps(body, ctx);
    if (steps === null) return { kind: 'error', message: 'Each step must begin with start, stop, open or go to.' };
    if (typeof steps === 'string') return { kind: 'error', message: steps };
    const verb = Object.hasOwn(ctx.workflows, name) ? 'Replace' : 'Save';
    return { kind: 'save', name, body, label: `${verb} workflow “${name}” (${steps.map(stepLabel).join(', ')})` };
  }

  const named = /^(run|delete)\s+(?:workflow\s+)?(.+)$/i.exec(text);
  if (named) {
    const name = named[2].toLowerCase();
    const explicit = /^(run|delete)\s+workflow\s/i.test(text);
    if (!Object.hasOwn(ctx.workflows, name)) {
      return explicit ? { kind: 'error', message: `There is no workflow called “${name}”.` } : null;
    }
    if (named[1].toLowerCase() === 'delete') return { kind: 'delete', name, label: `Delete workflow “${name}”` };
    const steps = parseSteps(ctx.workflows[name], ctx);
    if (!Array.isArray(steps)) return { kind: 'error', message: `Workflow “${name}” no longer works: ${steps || 'it has no steps.'}` };
    return { kind: 'steps', steps, label: `Run “${name}”: ${steps.map(stepLabel).join(', ')}` };
  }

  const onLaptop = parseLaptop(text, ctx);
  if (onLaptop) return onLaptop;

  const web = WEB.exec(text);
  if (web && findMatches(web[1], ctx.apps).length === 0) {
    const url = /^https?:/i.test(web[1]) ? web[1] : `https://${web[1]}`;
    return { kind: 'web', url, label: `Open website ${url}` };
  }

  // "open" and "go to" are also ordinary searches, so an unknown name is not an error there
  const steps = parseSteps(text, ctx);
  if (steps === null) return null;
  if (typeof steps === 'string') return /^(start|launch|stop)\s/i.test(text) ? { kind: 'error', message: steps } : null;
  return { kind: 'steps', steps, label: steps.map(stepLabel).join(', ') };
}

/** The question to ask before running, or null when the command is harmless. */
export function confirmation(command: Command): string | null {
  if (command.kind === 'delete') return `Delete “${command.name}”? Press Enter again to confirm.`;
  if (command.kind === 'save' && command.label.startsWith('Replace')) {
    return `“${command.name}” already exists. Press Enter again to replace it.`;
  }
  if (command.kind === 'laptop') {
    return command.item.risky ? `${command.label}? Press Enter again to confirm.` : null;
  }
  if (command.kind === 'stop-all') return 'This stops every app the portal started. Press Enter again to confirm.';
  if (command.kind !== 'steps') return null;
  const stops = command.steps.filter((s) => s.verb === 'stop').map((s) => s.target.title);
  return stops.length ? `This stops ${stops.join(', ')}. Press Enter again to confirm.` : null;
}

/** Why a step cannot run now, or null. Checked against live status right before the step runs. */
export function blockedReason(step: Step, runtime: ProjectRuntime | undefined): string | null {
  if (step.verb === 'go') return null;
  const { title } = step.target;
  if (!runtime) return `${title} has no start command in projects.json.`;
  const roles = Object.values(runtime);
  if (step.verb === 'stop' && !roles.some((r) => r?.managed)) {
    return roles.some((r) => r?.state === 'running')
      ? `${title} was started outside the portal, so stop it where you started it.`
      : `${title} is not running.`;
  }
  if (step.verb === 'open' && runtime.frontend?.state === 'starting') {
    return `${title} is still starting. Press Enter to try again in a moment.`;
  }
  if (step.verb === 'open' && runtime.frontend?.state !== 'running') {
    return `${title} is not running yet. Type “start ${title}” first.`;
  }
  return null;
}

const STORAGE_KEY = 'soul-portal-workflows-v1';

export function loadWorkflows(): Workflows {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, body]) => typeof body === 'string'));
  } catch {
    return {};
  }
}

export function saveWorkflows(workflows: Workflows): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows));
}
