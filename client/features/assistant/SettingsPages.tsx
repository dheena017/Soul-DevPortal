import React, { useCallback, useEffect, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import {
  callMcpTool, deleteRoutine, downloadWhisperModel, fetchAudioStatus, fetchBrain, fetchLocalAi, fetchMcpStatus, fetchMcpTools, fetchRoutines,
  forgetBrain, listenBackendAudio, saveAudioConfig, saveRoutine, setBrainDaily, setBrainModel,
  testAssistantConnection,
  type AssistantRoutines, type AudioMode, type AudioStatus, type AudioSttEngine, type WhisperModelName, type BrainState, type LocalAiState,
  type McpStatus, type McpToolInfo,
} from '../../services/assistantStore';
import { fetchLocalModels, type LocalModel } from '../../services/localModelsStore';
import { fetchRobotRunning, launchRobot, stopRobot } from '../../services/laptopStore';
import Switch from './Switch';
import { FIELD, GROUP, PRIMARY_BUTTON } from './settingsStyles';
import { SPEECH_LANGUAGES, speakAloud, type Assistant, type VoiceOptions } from './useAssistant';

export interface PageProps {
  assistant: Assistant;
  attempt: (work: Promise<unknown>) => Promise<boolean | void>;
  open: (page: string) => void;
  close: () => void;
}

const DOT = { good: 'bg-emerald-400', warn: 'bg-amber-400', off: 'bg-zinc-600', wait: 'bg-zinc-600 animate-pulse motion-reduce:animate-none' };

function Check({ tone, title, text, children }: { tone: keyof typeof DOT; title: string; text: string; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[tone]}`} />
      <span className="min-w-[180px] flex-1">
        <span className="block text-sm font-semibold text-zinc-100">{title}</span>
        <span className="block break-words text-xs leading-relaxed text-zinc-400">{text}</span>
      </span>
      {children}
    </li>
  );
}

/** A button that needs a second click, for things that cannot be undone. */
function Sure({ label, sure, disabled, onYes }: { label: string; sure: string; disabled?: boolean; onYes: () => void }) {
  const [asked, setAsked] = useState(false);
  if (!asked) return <button type="button" disabled={disabled} className={HEADER_BUTTON} onClick={() => setAsked(true)}>{label}</button>;
  return (
    <span className="flex gap-2">
      <button type="button" className={`${HEADER_BUTTON} !border-rose-400/50 !bg-rose-500/20 !text-rose-100`} onClick={() => { setAsked(false); onYes(); }}>{sure}</button>
      <button type="button" autoFocus className={HEADER_BUTTON} onClick={() => setAsked(false)}>Keep</button>
    </span>
  );
}

/** Whether everything the assistant needs is working, each with a way to fix it. */
export function StatusPage({ assistant: a, attempt, open }: PageProps) {
  const [local, setLocal] = useState<LocalAiState | null>(null);
  const [robot, setRobot] = useState<boolean | null>(null);
  const [test, setTest] = useState<{ tone: 'good' | 'warn' | 'wait'; text: string } | null>(null);

  const checkStatus = useCallback(() => {
    setLocal(null);
    setRobot(null);
    fetchLocalAi().then(setLocal, () => setLocal({ state: 'stopped', problem: 'The portal backend is not running.', models: [] }));
    fetchRobotRunning().then(setRobot, () => setRobot(false));
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const tryAi = async () => {
    setTest({ tone: 'wait', text: 'Waiting for an answer…' });
    try {
      const res = await testAssistantConnection({ provider: a.provider, model: a.model, base_url: a.baseUrl });
      setTest({ tone: 'good', text: `Answered in ${(res.ms / 1000).toFixed(1)} seconds.` });
    } catch (err) {
      setTest({ tone: 'warn', text: err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message });
    }
  };

  const installed = local?.models.filter((m) => m.installed).length ?? 0;
  const mic = {
    granted: ['good', 'Allowed.'], prompt: ['warn', 'Your browser asks when you press Start. Choose Allow.'],
    denied: ['warn', 'Blocked. Click the icon left of the web address and allow the microphone.'],
    unsupported: ['off', 'Voice does not work in this window. Use Chrome or Edge to talk.'],
  }[a.mic] as [keyof typeof DOT, string];
  return (
    <ul className={GROUP}>
      <Check tone={a.online ? 'good' : 'warn'} title="Portal backend" text={a.online ? 'Running.' : 'Not running. Start the portal with npm run dev.'}>
        <button type="button" className={HEADER_BUTTON} onClick={() => { a.refresh(); checkStatus(); }}>{a.online ? 'Refresh' : 'Try again'}</button>
      </Check>
      <Check tone={test?.tone ?? (!a.model ? 'wait' : a.providerProblem ? 'warn' : 'good')} title={a.providerLabel || 'AI'} text={test?.text ?? (a.providerProblem || (a.model ? `Chosen: ${a.model}. Press Test to check that it answers.` : 'No AI model is chosen yet.'))}>
        <button type="button" className={HEADER_BUTTON} disabled={!a.online || test?.tone === 'wait'} onClick={() => void tryAi()}>Test</button>
        <button type="button" className={HEADER_BUTTON} onClick={() => open('ai')}>Change</button>
      </Check>
      <Check tone={!local ? 'wait' : local.state === 'ready' && installed ? 'good' : 'warn'} title="Local AI" text={!local ? 'Checking…' : local.state !== 'ready' ? local.problem : installed ? `${installed} ${installed === 1 ? 'model' : 'models'} installed. Soul's own brain and the backup use them.` : 'No model is installed yet, so Soul has no brain of its own.'}>
        <button type="button" className={HEADER_BUTTON} onClick={() => open('models')}>Models</button>
      </Check>
      <Check tone={mic[0]} title="Microphone" text={mic[1]} />
      <Check tone={a.control ? (a.previewOnly ? 'warn' : 'good') : 'off'} title="Desktop control" text={!a.control ? 'Off. The assistant and Soul can answer, but not use your mouse and keyboard.' : a.previewOnly ? 'On, but Preview only is on too, so nothing is really done.' : 'On.'}>
        {a.control && a.previewOnly
          ? <button type="button" className={HEADER_BUTTON} onClick={() => a.setPreviewOnly(false)}>Let it work</button>
          : <button type="button" className={HEADER_BUTTON} disabled={!a.online} onClick={() => void attempt(a.setControl(!a.control))}>{a.control ? 'Turn off' : 'Turn on'}</button>}
      </Check>
      <Check tone={robot === null ? 'wait' : robot ? 'good' : 'off'} title="Soul on the desktop" text={robot === null ? 'Checking…' : robot ? 'The robot is on your desktop.' : 'The robot is not open.'}>
        {robot === false && <button type="button" className={HEADER_BUTTON} disabled={!a.online} onClick={() => void attempt(launchRobot().then(() => setRobot(true)))}>Open</button>}
        {robot === true && <button type="button" className={HEADER_BUTTON} disabled={!a.online} onClick={() => void attempt(stopRobot().then(() => setRobot(false)))}>Return to website</button>}
      </Check>
    </ul>
  );
}

/** The robot's own free time and memory. */
export function SoulPage({ assistant: a, attempt }: PageProps) {
  const [brain, setBrain] = useState<BrainState | null>(null);
  const [localModels, setLocalModels] = useState<LocalModel[]>([]);
  const change = useCallback((work: Promise<BrainState>) => void attempt(work.then(setBrain)), [attempt]);
  useEffect(() => {
    void attempt(fetchBrain().then(setBrain));
    fetchLocalModels().then((res) => setLocalModels(res.models.filter((m) => m.installed)), () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!brain) return <p className="text-sm text-zinc-400">Reading Soul&apos;s memory…</p>;
  const selectedBrainModel = brain.brain_model ?? '';
  return (
    <>
      <div className={GROUP}>
        <Switch flat checked={brain.daily} onChange={(on) => change(setBrainDaily(on))} label="Free time every day" hint="Once a day, while the desktop robot is open and nobody uses the laptop." />
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <p id="soul-minutes" className="min-w-0 flex-1 text-sm font-semibold text-zinc-100">Length of its free time</p>
          <div role="group" aria-labelledby="soul-minutes" className="flex gap-1.5">
            {([5, 10, 15] as const).map((m) => (
              <button key={m} type="button" aria-pressed={brain.minutes === m} onClick={() => change(setBrainDaily(brain.daily, m))} className={`${HEADER_BUTTON} ${brain.minutes === m ? '!border-[#7c9cff] !bg-[#7c9cff]/20 !text-white' : ''}`}>{m} min</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <label htmlFor="soul-brain-model" className="min-w-[180px] flex-1 text-sm">
            <strong className="block font-semibold text-zinc-100">Soul&apos;s local brain model</strong>
            <span className="text-xs text-zinc-400">Used for free time and planning simple jobs on this computer.</span>
          </label>
          <select
            id="soul-brain-model"
            aria-label="Soul's local brain model"
            disabled={!a.online}
            value={localModels.some((m) => m.name === selectedBrainModel) ? selectedBrainModel : ''}
            onChange={(e) => change(setBrainModel(e.target.value))}
            className={`${FIELD} !w-auto min-w-[180px]`}
          >
            <option value="" className="bg-zinc-950 text-zinc-100">Auto (smallest installed)</option>
            {localModels.map((m) => (
              <option key={m.name} value={m.name} className="bg-zinc-950 text-zinc-100">{m.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <p className="min-w-[200px] flex-1 text-sm"><strong className="block font-semibold text-zinc-100">Memory</strong><span className="text-xs text-zinc-400">{brain.fact_count} things learned in {brain.days} {brain.days === 1 ? 'day' : 'days'}, {brain.topics.length} topics</span></p>
          <Sure label="Forget everything" sure="Yes, forget all" disabled={!brain.fact_count && !brain.topics.length} onYes={() => change(forgetBrain(''))} />
        </div>
      </div>
      <h4 className="mb-2 mt-6 text-sm font-semibold text-zinc-200">How Soul works</h4>
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-400">
        <li>In its free time it reads Wikipedia, thinks and plays. It does not touch your apps or files then.</li>
        <li>When you give it a job, it opens things, changes sound and brightness, searches and types by itself.</li>
        <li>For work inside an app it looks at the screen with the AI you chose for the assistant.</li>
        <li>Risky steps ask you first, and Esc twice stops it.</li>
      </ul>
    </>
  );
}

export function VoicePage({ assistant: a, attempt }: PageProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingSample, setSpeakingSample] = useState(false);
  const [audio, setAudio] = useState<AudioStatus | null>(a.audioStatus);
  const [sttEngine, setSttEngine] = useState<AudioSttEngine>(a.audioStatus?.config.stt_engine ?? 'auto');
  const [whisperUrl, setWhisperUrl] = useState(a.audioStatus?.config.whisper_url ?? 'http://127.0.0.1:8178/v1');
  const [micTest, setMicTest] = useState('');
  const [testingMic, setTestingMic] = useState(false);
  const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return undefined;
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.('voiceschanged', read);
    return () => synth.removeEventListener?.('voiceschanged', read);
  }, []);
  useEffect(() => {
    fetchAudioStatus().then((st) => {
      setAudio(st);
      setSttEngine(st.config.stt_engine);
      setWhisperUrl(st.config.whisper_url);
    }, () => {});
  }, []);
  const set = (change: Partial<VoiceOptions>) => a.setVoiceOptions({ ...a.voiceOptions, ...change });
  const micNote = {
    granted: ['text-emerald-300', 'Microphone allowed.'],
    prompt: ['text-zinc-400', 'Your browser will ask for microphone permission when you start listening.'],
    denied: ['text-amber-300', 'Microphone blocked. Click the icon left of the web address to allow it.'],
    unsupported: ['text-amber-300', 'Browser Speech unavailable here — use the Backend Audio Engine (VAD + STT) below.'],
  }[a.mic];

  const playSample = async () => {
    setSpeakingSample(true);
    try {
      await speakAloud('Hello, I am Soul. This is how I sound.', a.voiceOptions);
    } finally {
      setSpeakingSample(false);
    }
  };

  const stopSample = () => {
    window.speechSynthesis?.cancel();
    setSpeakingSample(false);
  };

  const whisper = audio?.engines?.whisper;
  const pickWhisperModel = (model: WhisperModelName) => {
    void attempt(saveAudioConfig({ whisper_model: model }).then((res) => setAudio(res.status)));
  };
  useEffect(() => {
    if (!whisper?.downloading) return undefined;
    const id = window.setInterval(() => {
      fetchAudioStatus().then(setAudio, () => {});
    }, 3000);
    return () => window.clearInterval(id);
  }, [whisper?.downloading]);

  const startWhisperDownload = () => {
    void attempt(downloadWhisperModel().then((res) => setAudio(res.status)));
  };

  const saveBackendAudio = () => {
    void attempt(
      saveAudioConfig({ mode: a.voiceSource, stt_engine: sttEngine, whisper_url: whisperUrl.trim() }).then((res) => {
        setAudio(res.status);
        a.refresh();
      })
    );
  };

  const testBackendMic = async () => {
    setTestingMic(true);
    setMicTest('Listening for 3 seconds… speak now');
    try {
      const res = await listenBackendAudio({ max_seconds: 3.5, silence_timeout_s: 3.0 });
      setMicTest(
        res.heard_speech
          ? `Heard (${res.engine}, ${res.ms}ms): "${res.text || '(empty)'}"`
          : `No speech detected (peak ${res.peak_db} dBFS).`
      );
    } catch (err) {
      setMicTest((err as Error).message);
    } finally {
      setTestingMic(false);
    }
  };

  return (
    <>
      <p className={`mb-4 text-xs ${micNote[0]}`}>{micNote[1]}</p>
      <div className={GROUP}>
        <Switch flat checked={a.keepListening} onChange={a.setKeepListening} label="Keep listening" hint="After each answer it listens for the next request, until you say “stop”." />
        <Switch flat checked={a.speakReplies} onChange={a.setSpeakReplies} label="Read answers aloud" />
      </div>

      {/* Backend Audio Engine (EnergyVAD + pluggable STT) */}
      <div className="mt-5 space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-zinc-100">Backend Audio Engine (VAD + STT)</h4>
            <p className="text-xs text-zinc-400">
              {audio
                ? `Mic: ${audio.mic_available ? 'Detected' : 'Missing'} · Active STT: ${audio.stt_ready ? audio.active_engine : 'None ready'}`
                : 'Checking audio hardware…'}
            </p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            audio?.mic_available && audio?.stt_ready
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
          }`}>
            {audio?.mic_available && audio?.stt_ready ? 'Ready' : 'Needs STT'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-zinc-200">Voice input source
            <select
              value={a.voiceSource}
              onChange={(e) => a.setVoiceSource(e.target.value as AudioMode)}
              className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
            >
              <option value="auto" className="bg-zinc-950 text-zinc-100">Auto (Browser or Backend)</option>
              <option value="browser" className="bg-zinc-950 text-zinc-100">Browser Speech API</option>
              <option value="backend" className="bg-zinc-950 text-zinc-100">Backend Mic + VAD + STT</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-zinc-200">Backend STT engine
            <select
              value={sttEngine}
              onChange={(e) => setSttEngine(e.target.value as AudioSttEngine)}
              className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
            >
              <option value="auto" className="bg-zinc-950 text-zinc-100">Auto (best ready)</option>
              <option value="whisper" className="bg-zinc-950 text-zinc-100">Whisper on this laptop (free)</option>
              <option value="groq" className="bg-zinc-950 text-zinc-100">Groq Whisper</option>
              <option value="gemini" className="bg-zinc-950 text-zinc-100">Gemini Audio</option>
              <option value="whisper-local" className="bg-zinc-950 text-zinc-100">Local Whisper Server</option>
              <option value="openai" className="bg-zinc-950 text-zinc-100">OpenAI Whisper API</option>
              <option value="deepseek" className="bg-zinc-950 text-zinc-100">DeepSeek ASR</option>
              <option value="local" className="bg-zinc-950 text-zinc-100">On-Device ONNX</option>
              <option value="off" className="bg-zinc-950 text-zinc-100">Off</option>
            </select>
          </label>
        </div>

        {whisper && (sttEngine === 'whisper' || sttEngine === 'auto') && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {whisper.models && (
              <select
                value={whisper.model}
                disabled={!a.online || whisper.downloading}
                onChange={(e) => pickWhisperModel(e.target.value as WhisperModelName)}
                className={`${FIELD} !h-8 !w-auto text-xs font-normal`}
              >
                {(Object.keys(whisper.models) as WhisperModelName[]).map((name) => { const m = whisper.models![name]; return (
                  <option key={name} value={name} className="bg-zinc-950 text-zinc-100">
                    {m.label}{m.downloaded ? '' : ` · ${m.size} download`}
                  </option>
                ); })}
              </select>
            )}
            <span className={whisper.ready ? 'text-emerald-300' : 'text-amber-300'}>{whisper.detail}</span>
            {whisper.downloadable && !whisper.downloading && (
              <button type="button" className={HEADER_BUTTON} disabled={!a.online} onClick={startWhisperDownload}>
                Download {whisper.model && whisper.models ? whisper.models[whisper.model].size : ''}
              </button>
            )}
          </div>
        )}

        {sttEngine === 'whisper-local' && (
          <label className="block text-xs font-semibold text-zinc-200">Local Whisper URL (loopback only)
            <input
              value={whisperUrl}
              onChange={(e) => setWhisperUrl(e.target.value)}
              placeholder="http://127.0.0.1:8178/v1"
              className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
            />
          </label>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={PRIMARY_BUTTON} disabled={!a.online} onClick={saveBackendAudio}>Save audio settings</button>
          <button type="button" className={HEADER_BUTTON} disabled={!a.online || testingMic || !audio?.mic_available} onClick={() => void testBackendMic()}>
            {testingMic ? 'Listening…' : 'Test backend mic (3s)'}
          </button>
          {micTest && <span className="text-xs text-zinc-300">{micTest}</span>}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-zinc-200">You speak
          <select value={a.voiceOptions.language} onChange={(e) => set({ language: e.target.value })} className={`${FIELD} mt-1.5 font-normal`}>
            {SPEECH_LANGUAGES.map(([code, name]) => <option key={code} value={code} className="bg-zinc-950 text-zinc-100">{name}</option>)}
          </select>
          <span className="mt-1.5 block text-xs font-normal text-zinc-400">Choose your accent, so fewer words are misheard.</span>
        </label>
        <label className="text-sm font-semibold text-zinc-200">Soul&apos;s voice
          <select value={a.voiceOptions.voice} disabled={!hasSynth} onChange={(e) => set({ voice: e.target.value })} className={`${FIELD} mt-1.5 font-normal disabled:opacity-50`}>
            <option value="" className="bg-zinc-950 text-zinc-100">{hasSynth ? 'Standard voice' : 'Speech not supported'}</option>
            {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI} className="bg-zinc-950 text-zinc-100">{v.name}</option>)}
          </select>
          {hasSynth && voices.length === 0 && <span className="mt-1.5 block text-xs font-normal text-zinc-400">Using the browser&apos;s default voice.</span>}
        </label>
        <label className="text-sm font-semibold text-zinc-200">
          <span className="flex justify-between">Speed <span className="font-normal tabular-nums text-zinc-400">{a.voiceOptions.rate.toFixed(1)}×</span></span>
          <input type="range" min={0.6} max={1.8} step={0.1} value={a.voiceOptions.rate} onChange={(e) => set({ rate: Number(e.target.value) })} className="mt-2.5 w-full cursor-pointer accent-[#7c9cff]" />
        </label>
        <div className="flex items-end gap-2">
          <button type="button" disabled={!hasSynth || speakingSample} className={HEADER_BUTTON} onClick={() => void playSample()}>
            {speakingSample ? 'Speaking…' : 'Play a sample'}
          </button>
          {speakingSample && (
            <button type="button" className={HEADER_BUTTON} onClick={stopSample}>Stop</button>
          )}
        </div>
      </div>
    </>
  );
}

const SAFE_MCP_RUN = new Set(['desktop_status', 'desktop_displays', 'audio_status', 'laptop_list_items', 'workspace_projects']);

/** MCP 2025-03-26 server status, client config, and interactive tool explorer. */
export function McpPage({ assistant: a }: PageProps) {
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [tools, setTools] = useState<McpToolInfo[]>([]);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [output, setOutput] = useState<{ tool: string; text: string; isError: boolean } | null>(null);
  const [runningTool, setRunningTool] = useState('');

  useEffect(() => {
    fetchMcpStatus().then(setStatus, () => {});
    fetchMcpTools().then(setTools, () => {});
  }, []);

  const filtered = tools.filter((t) => {
    const q = query.trim().toLowerCase();
    return !q || `${t.name} ${t.category} ${t.description}`.toLowerCase().includes(q);
  });

  const configJson = status ? JSON.stringify(status.client_config, null, 2) : '';

  const copyConfig = () => {
    if (!configJson) return;
    void navigator.clipboard?.writeText(configJson).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const runTool = async (name: string) => {
    setRunningTool(name);
    try {
      const res = await callMcpTool(name, {});
      const text = res.content.map((c) => c.text || `[${c.type}]`).join('\n');
      setOutput({ tool: name, text, isError: res.isError });
    } catch (err) {
      setOutput({ tool: name, text: (err as Error).message, isError: true });
    } finally {
      setRunningTool('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div>
          <p className="text-sm font-semibold text-zinc-100">
            {status ? `${status.server_name} · MCP ${status.protocol_version}` : 'Loading MCP server…'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {status
              ? `${status.tool_count} tools · ${status.resource_count} resources · HTTP: ${status.endpoint}`
              : 'Connecting to backend…'}
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
          status?.enabled ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : 'border-zinc-600 bg-zinc-800 text-zinc-400'
        }`}>
          {status?.enabled ? 'Online' : 'Offline'}
        </span>
      </div>

      {status && (
        <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0b0d14] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-300">Client config (stdio: <code className="text-sky-300">{status.stdio_command}</code>)</span>
            <button type="button" className={HEADER_BUTTON} onClick={copyConfig}>{copied ? 'Copied' : 'Copy JSON'}</button>
          </div>
          <pre className="custom-scrollbar max-h-28 overflow-auto rounded-lg bg-black/50 p-2.5 text-[11px] text-sky-200">{configJson}</pre>
        </div>
      )}

      {output && (
        <div className={`rounded-xl border p-3 ${output.isError ? 'border-rose-400/40 bg-rose-500/10' : 'border-emerald-400/30 bg-emerald-500/5'}`}>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-200">Output · <code>{output.tool}</code></span>
            <button type="button" className="cursor-pointer text-xs text-zinc-400 hover:text-white" onClick={() => setOutput(null)}>Clear</button>
          </div>
          <pre className="custom-scrollbar max-h-40 overflow-auto whitespace-pre-wrap break-words text-[11px] text-zinc-300">{output.text}</pre>
        </div>
      )}

      <input
        type="search"
        aria-label="Search MCP tools"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Filter ${tools.length} tools (e.g. desktop, audio, github)…`}
        className={FIELD}
      />

      <ul className={GROUP}>
        {filtered.map((t) => (
          <li key={t.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
            <div className="min-w-[200px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <code className="text-xs font-semibold text-sky-300">{t.name}</code>
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300">{t.category}</span>
                {t.requires_control && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">Desktop Control</span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">{t.description}</p>
            </div>
            {SAFE_MCP_RUN.has(t.name) && (
              <button
                type="button"
                className={HEADER_BUTTON}
                disabled={!a.online || runningTool === t.name}
                onClick={() => void runTool(t.name)}
              >
                {runningTool === t.name ? 'Running…' : 'Run'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Several requests under one name. */
export function RoutinesPage({ assistant: a, attempt, close }: PageProps) {
  const [routines, setRoutines] = useState<AssistantRoutines | null>(null);
  const [name, setName] = useState('');
  const [steps, setSteps] = useState('');
  useEffect(() => {
    void attempt(fetchRoutines().then(setRoutines));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lines = steps.split('\n').map((s) => s.trim()).filter(Boolean);
  const names = Object.keys(routines ?? {});
  return (
    <>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(saveRoutine(name.trim(), lines).then((saved) => { setRoutines(saved); setName(''); setSteps(''); }));
        }}
      >
        <input aria-label="Name of the routine" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Name, for example morning" className={FIELD} />
        <textarea aria-label="Steps, one on each line" rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'One request on each line:\nopen Visual Studio Code\nvolume 30\nopen Downloads'} className={`${FIELD} !h-auto resize-y py-2 leading-relaxed`} />
        <div className="flex items-center justify-end gap-3">
          {lines.length > 12 && <span className="text-xs text-amber-300">12 steps at most.</span>}
          <button type="submit" disabled={!name.trim() || !lines.length || lines.length > 12} className={PRIMARY_BUTTON}>{names.includes(name.trim().toLowerCase()) ? 'Replace' : 'Save routine'}</button>
        </div>
      </form>
      {routines && (names.length === 0 ? <p className="mt-4 text-sm text-zinc-400">No routines yet. Run one by saying “run” and its name.</p> : (
        <ul className={`${GROUP} mt-5`}>
          {names.map((n) => (
            <li key={n} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
              <span className="min-w-[180px] flex-1 break-words"><strong className="block capitalize">{n}</strong><span className="text-xs text-zinc-400">{routines[n].join(' → ')}</span></span>
              <button type="button" className={HEADER_BUTTON} disabled={a.busy} onClick={() => { a.submit(`run ${n}`); close(); }}>Run</button>
              <button type="button" className={HEADER_BUTTON} onClick={() => { setName(n); setSteps(routines[n].join('\n')); }}>Edit</button>
              <Sure label="Delete" sure="Yes, delete" onYes={() => void attempt(deleteRoutine(n).then(setRoutines))} />
            </li>
          ))}
        </ul>
      ))}
    </>
  );
}

/** Export or remove saved history, app notes, and local preferences. */
export function DataPage({ assistant: a, attempt }: PageProps) {
  const noteCount = Object.keys(a.appNotes).length;
  const saveHistory = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(a.history, null, 2)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'soul-assistant-history.json' });
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  return (
    <>
      <div className={GROUP}>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <p className="min-w-[200px] flex-1 text-sm">
            <strong className="block font-semibold text-zinc-100">History</strong>
            <span className="text-xs text-zinc-400">{a.history.length} saved requests on this computer. Passwords and keys are removed before saving.</span>
          </p>
          <button type="button" className={HEADER_BUTTON} disabled={!a.history.length} onClick={saveHistory}>Save as file</button>
          <Sure label="Delete history" sure="Yes, delete all" disabled={!a.history.length} onYes={() => void attempt(a.removeHistory())} />
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <p className="min-w-[200px] flex-1 text-sm">
            <strong className="block font-semibold text-zinc-100">App notes</strong>
            <span className="text-xs text-zinc-400">{noteCount} {noteCount === 1 ? 'note' : 'notes'} saved in this browser.</span>
          </p>
          <Sure label="Clear notes" sure="Yes, clear all" disabled={!noteCount} onYes={() => a.setAppNotes({})} />
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <p className="min-w-[200px] flex-1 text-sm">
            <strong className="block font-semibold text-zinc-100">Voice and behaviour</strong>
            <span className="text-xs text-zinc-400">Resets listening, voice, and Preview only back to their defaults.</span>
          </p>
          <Sure label="Reset" sure="Yes, reset" onYes={a.resetPreferences} />
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-zinc-400">
        History, routines, and Soul&apos;s memory stay in the portal&apos;s data folder. Your app notes and voice choices stay in this browser.
      </p>
    </>
  );
}
