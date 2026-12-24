import { API_BASE } from './api';

export interface AssistantConfig {
  provider: string;
  model: string;
  base_url: string;
}

export interface AssistantProvider {
  id: string;
  label: string;
  kind: 'local' | 'api' | 'cli';
  default_model: string;
  default_base_url: string;
  key_env: string;
  has_key: boolean;
  status: string;
}

export interface AssistantProvidersReply {
  selected: AssistantConfig;
  providers: AssistantProvider[];
}

export interface AssistantAskReply {
  reply: string;
  provider: string;
  model: string;
  skill: string;
  ms: number;
  /** Set when the chosen AI failed and the local one answered instead. */
  note?: string;
  /** Set instead of a reply when the request has to be done on the desktop. */
  goal?: string;
  /** The web pages the answer is based on. */
  sources?: Array<{ title: string; url: string }>;
  /** A page of this portal the user asked to see, such as "github/owner/name". */
  open?: string;
  /** Set instead of a reply when the user has to agree to a download first. */
  download?: { name: string; question: string };
  /** The GitHub Monitor could not do it; the reply says why. */
  failed?: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const isLongPoll = path.startsWith('/live/commands');
  const timeoutMs = path === '/ask' || path === '/agent/plan' ? 310_000 : 90_000;
  let timer: number | undefined;
  let mergedInit = init;
  if (!isLongPoll && !init?.signal) {
    const controller = new AbortController();
    timer = window.setTimeout(() => controller.abort(), timeoutMs);
    mergedInit = { ...init, signal: controller.signal };
  }
  try {
    const res = await fetch(`${API_BASE}/assistant${path}`, mergedInit);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const detail = body?.detail;
      const text = typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((e: { msg?: string }) => e?.msg || String(e)).join('; ')
          : `The portal backend answered ${res.status}.`;
      throw new Error(text || `The portal backend answered ${res.status}.`);
    }
    const raw = await res.text();
    if (!raw) return {} as T;
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new Error('The portal backend returned an unreadable response.');
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError' && !init?.signal) {
      throw new Error('The request timed out. Check that the backend and AI provider are responding.');
    }
    throw err;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

export const fetchAssistantProviders = () => request<AssistantProvidersReply>('/providers');

export const saveAssistantConfig = (cfg: { provider: string; model?: string; base_url?: string }) =>
  request<{ selected: AssistantConfig }>('/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg),
  }).then((r) => r.selected);

export interface AssistantTestReply {
  ok: boolean;
  provider: string;
  model: string;
  ms: number;
  reply: string;
}

export const testAssistantConnection = (body: { provider?: string; model?: string; base_url?: string }) =>
  request<AssistantTestReply>('/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const askAssistant = (body: { prompt: string; provider?: string; model?: string; skill?: string }) =>
  request<AssistantAskReply>('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export type AssistantRoutines = Record<string, string[]>;

export const fetchRoutines = () =>
  request<{ routines: AssistantRoutines }>('/routines').then((r) => r.routines);

export const saveRoutine = (name: string, steps: string[]) =>
  request<{ routines: AssistantRoutines }>('/routines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, steps }),
  }).then((r) => r.routines);

export const deleteRoutine = (name: string) =>
  request<{ routines: AssistantRoutines }>(`/routines/${encodeURIComponent(name)}`, {
    method: 'DELETE',
  }).then((r) => r.routines);

export const stopAssistant = () =>
  request<{ status: string }>('/stop', { method: 'POST' });

export interface AgentStatus {
  engine: string;
  version: string;
  platform: string;
  supported: boolean;
  stopped: boolean;
  stop_reason: string | null;
  running: boolean;
  last_error: string;
  capabilities: string[];
}

export interface AgentScreenshot {
  width: number;
  height: number;
  preview_width: number;
  preview_height: number;
  image_data_url: string;
}

export const resetAgentStop = () => request<AgentStatus>('/agent/reset', { method: 'POST' });

export const captureAgentScreenshot = () =>
  request<AgentScreenshot>('/agent/screenshot', { method: 'POST' });

export const runAgentAction = (body: {
  action: 'move' | 'click' | 'double_click' | 'right_click' | 'drag' | 'scroll' | 'type' | 'key';
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  button?: string;
  text?: string;
  key?: string;
  modifiers?: string[];
  dx?: number;
  dy?: number;
  dry_run?: boolean;
}) =>
  request<{ status: string; action: string; message: string }>('/agent/act', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export interface AgentPlanReply {
  status: 'done' | 'dry-run' | 'acted' | 'confirm' | 'ask';
  plan: Record<string, unknown>;
  summary: string;
  reason: string;
  provider: string;
  model: string;
  /** Set when the chosen provider is not set up and the local model answered instead. */
  note: string;
  question: string;
  token: string;
}

export const runAgentPlanStep = (body: {
  goal: string;
  provider?: string;
  model?: string;
  dry_run?: boolean;
  history?: string[];
}) =>
  request<AgentPlanReply>('/agent/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const confirmAgentStep = (token: string) =>
  request<{ status: string; summary: string }>('/agent/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// -- Desktop control switch: kept and enforced by the backend

export const fetchDesktopControl = () => request<{ enabled: boolean }>('/control').then((r) => r.enabled);

export const saveDesktopControl = (enabled: boolean) =>
  request<{ enabled: boolean }>('/control', json('POST', { enabled })).then((r) => r.enabled);

export const fetchInternetAccess = () => request<{ enabled: boolean }>('/internet').then((r) => r.enabled);

export const saveInternetAccess = (enabled: boolean) =>
  request<{ enabled: boolean }>('/internet', json('POST', { enabled })).then((r) => r.enabled);

// -- History

export type TurnResult = 'done' | 'failed' | 'cancelled';

export interface SavedTurn {
  id: string;
  time: string;
  request: string;
  reply: string;
  result: TurnResult;
  steps: string[];
  spoken: boolean;
  source: string;
}

export const fetchTurns = () => request<{ turns: SavedTurn[] }>('/turns').then((r) => r.turns);

export const saveTurn = (turn: Omit<SavedTurn, 'id' | 'time'>) => request<SavedTurn>('/turns', json('POST', turn));

/** Deletes one request from the history, or all of them without an id. */
export const deleteTurns = (id?: string) =>
  request<{ turns: SavedTurn[] }>(id ? `/turns/${encodeURIComponent(id)}` : '/turns', { method: 'DELETE' }).then((r) => r.turns);

// -- Live stage, shared with the desktop robot

export type AssistantStage = 'off' | 'listening' | 'thinking' | 'acting' | 'waiting' | 'speaking' | 'done' | 'error';

export interface LiveState {
  page: string;
  stage: AssistantStage;
  role: string;
  text: string;
  question: string;
  ask_id: string;
  kind: '' | 'confirm' | 'text';
}

export interface LiveCommand {
  /** 'acting' comes from the backend: the step in `value` is being done now. */
  kind: 'start' | 'stop' | 'answer' | 'acting';
  ask_id: string;
  value: string;
}

export const publishLive = (live: LiveState) => request<{ ok: boolean }>('/live', json('POST', live));

/** Answers as soon as a button on the robot is pressed, or with nothing after some seconds. */
export const waitForCommands = (page: string, signal: AbortSignal) =>
  request<{ commands: LiveCommand[] }>(`/live/commands?page=${encodeURIComponent(page)}`, { signal }).then((r) => r.commands);

export const leaveLive = (page: string) =>
  request<{ ok: boolean }>(`/live/${encodeURIComponent(page)}`, { method: 'DELETE', keepalive: true });

let startWanted = false;

/** Asks the AI Assistant page to start listening as soon as it opens. */
export const requestAssistantStart = () => {
  startWanted = true;
};

export const takeAssistantStart = () => {
  const wanted = startWanted;
  startWanted = false;
  return wanted;
};

// -- Live view of the desktop

export interface LiveScreen extends AgentScreenshot {
  cursor_x: number;
  cursor_y: number;
  action?: string;
  action_label?: string;
  action_seq?: number;
  active_window?: { hwnd: number; title: string; app: string };
  displays_count?: number;
  changed?: boolean;
  diff?: number;
  seq?: number;
}

export const fetchLiveScreen = () => request<LiveScreen>('/agent/screen');

export const runInstantCommand = (phrase: string, dry_run = false) =>
  request<{ matched: boolean; summary: string; action: string; result: unknown }>('/agent/instant', json('POST', { phrase, dry_run }));

// -- Backend Audio Pipeline (VAD + STT)

export type AudioMode = 'auto' | 'browser' | 'backend';
export type AudioSttEngine = 'auto' | 'whisper' | 'groq' | 'gemini' | 'openai' | 'deepseek' | 'whisper-local' | 'local' | 'off';

export type WhisperModelName = 'base.en' | 'small.en' | 'large-v3-turbo';

export interface AudioConfig {
  mode: AudioMode;
  stt_engine: AudioSttEngine;
  language: string;
  whisper_url: string;
  whisper_model: WhisperModelName;
  vad_margin_db: number;
  hangover_ms: number;
}

export interface AudioEngineInfo {
  ready: boolean;
  label: string;
  detail: string;
  spec: string;
  downloadable?: boolean;
  downloading?: boolean;
  model?: WhisperModelName;
  models?: Record<WhisperModelName, { label: string; size: string; downloaded: boolean }>;
}

export interface AudioStatus {
  mic_available: boolean;
  listening: boolean;
  speaking: boolean;
  rms_db: number;
  stt_ready: boolean;
  active_engine: string;
  last_engine: string;
  config: AudioConfig;
  engines: Record<string, AudioEngineInfo>;
  languages: Record<string, string>;
}

export interface AudioTranscribeReply {
  text: string;
  raw_text: string;
  heard_speech: boolean;
  is_stop: boolean;
  duration_s: number;
  peak_db: number;
  engine: string;
  ms: number;
}

export interface AudioListenReply extends AudioTranscribeReply {
  cancelled: boolean;
}

export const fetchAudioStatus = () => request<AudioStatus>('/audio/status');

export const saveAudioConfig = (cfg: Partial<AudioConfig>) =>
  request<{ config: AudioConfig; status: AudioStatus }>('/audio/config', json('POST', cfg));

export const transcribeAudioBase64 = (body: { audio_base64: string; engine?: string; language?: string }) =>
  request<AudioTranscribeReply>('/audio/transcribe', json('POST', body));

export const listenBackendAudio = (body: { max_seconds?: number; silence_timeout_s?: number; engine?: string; language?: string } = {}) =>
  request<AudioListenReply>('/audio/listen', json('POST', body));

export const downloadWhisperModel = () =>
  request<{ started: boolean; status: AudioStatus }>('/audio/whisper/download', { method: 'POST' });

export const stopBackendAudio = () =>
  request<{ status: string }>('/audio/stop', { method: 'POST' });

// -- MCP Server & Tools

export interface McpStatus {
  enabled: boolean;
  server_name: string;
  version: string;
  protocol_version: string;
  endpoint: string;
  stdio_command: string;
  tool_count: number;
  resource_count: number;
  categories: Record<string, number>;
  client_config: Record<string, unknown>;
}

export interface McpToolInfo {
  name: string;
  category: string;
  description: string;
  requires_control: boolean;
  input_schema: Record<string, unknown>;
}

export interface McpCallReply {
  content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>;
  isError: boolean;
}

export const fetchMcpStatus = () => request<McpStatus>('/mcp/status');
export const fetchMcpTools = () => request<{ tools: McpToolInfo[] }>('/mcp/tools').then((r) => r.tools);
export const callMcpTool = (name: string, args: Record<string, unknown> = {}) =>
  request<McpCallReply>('/mcp/call', json('POST', { name, arguments: args }));

// -- The robot's own brain

export interface SoulJobState {
  id: string;
  request: string;
  status: 'working' | 'asking' | 'done' | 'failed' | 'stopped';
  thinking: boolean;
  steps: string[];
  question: string;
  ask_id: string;
  kind: '' | 'confirm' | 'text';
  reply: string;
  source: string;
}

export interface BrainState {
  daily: boolean;
  minutes: number;
  /** What the user asked Soul itself to do. */
  job: SoulJobState | null;
  days: number;
  running: boolean;
  seconds_left: number;
  doing: string;
  model: string;
  brain_model?: string;
  problem: string;
  topics: string[];
  facts: Array<{ id: string; time: string; kind: 'fact' | 'idea'; topic: string; text: string; source: { title: string; url: string } | null }>;
  fact_count: number;
  diary: Array<{ time: string; text: string }>;
}

export const fetchBrain = () => request<BrainState>('/brain');
export const giveFreeTime = () => request<BrainState>('/brain/free-time', { method: 'POST' });
export const stopFreeTime = () => request<BrainState>('/brain/stop', { method: 'POST' });
export const setBrainDaily = (enabled: boolean, minutes?: 5 | 10 | 15) => request<BrainState>('/brain/daily', json('POST', { enabled, minutes }));
export const setBrainModel = (model: string) => request<BrainState>('/brain/model', json('POST', { model }));
export const giveSoulJob = (wish: string, preview: boolean) => request<BrainState>('/brain/job', json('POST', { request: wish, preview }));
export const answerSoulJob = (ask_id: string, value: string) => request<BrainState>('/brain/job/answer', json('POST', { ask_id, value }));
export const stopSoulJob = () => request<BrainState>('/brain/job/stop', { method: 'POST' });

export interface LocalAiState {
  state: 'ready' | 'stopped' | 'missing';
  problem: string;
  models: Array<{ installed: boolean }>;
}

export const fetchLocalAi = () => request<LocalAiState>('/models');
export const addBrainTopic = (topic: string) => request<BrainState>('/brain/topics', json('POST', { topic }));
/** Forgets a fact by its id, or a topic by its name. */
export const forgetBrain = (what: string) => request<BrainState>(`/brain/memory?what=${encodeURIComponent(what)}`, { method: 'DELETE' });

// -- Live Internet Search & Page Reader

export interface WebSearchResult {
  title: string;
  url: string;
  text: string;
  published: string;
  kind?: string;
}

export type WebSearchKind = 'auto' | 'web' | 'news' | 'tech' | 'weather' | 'wiki' | 'define' | 'exchange';

export const searchInternet = (q: string, kind: WebSearchKind = 'auto') =>
  request<{ query: string; kind: WebSearchKind; results: WebSearchResult[] }>(
    `/search?q=${encodeURIComponent(q)}&kind=${encodeURIComponent(kind)}`,
  );

export const readWebPage = (url: string) =>
  request<WebSearchResult>('/web/read', json('POST', { url }));
