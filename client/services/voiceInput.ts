/**
 * Production browser speech-to-text with:
 * - continuous listening (never cuts off on short pauses)
 * - locked finalized segments + live interim transcript (zero duplicates / dropped words)
 * - natural 1600ms silence auto-finalize after the last spoken word
 * - automatic graceful restart if the browser drops the recognition stream mid-utterance
 */

interface RecognitionResultItem {
  transcript: string;
  confidence?: number;
}

interface RecognitionResult extends ArrayLike<RecognitionResultItem> {
  isFinal: boolean;
}

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex?: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this page in the browser’s site settings.',
  'service-not-allowed': 'This browser does not allow speech recognition here.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'Nothing was heard. Click the microphone and try again.',
  network: 'The browser’s speech service could not be reached.',
};

/** False in browsers without it, and in the desktop app, where the browser's speech service does not work. */
export function isVoiceSupported(): boolean {
  const w = window as SpeechWindow & { soulDesktop?: { isDesktop?: boolean } };
  return !w.soulDesktop?.isDesktop && Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface VoiceHandlers {
  onText: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface VoiceSession {
  /** Stop listening and use what was heard. */
  stop: () => void;
  /** Stop listening and ignore it; no handler is called afterwards. */
  cancel: () => void;
}

const SILENCE_AUTO_STOP_MS = 1600;
const INITIAL_NO_SPEECH_MS = 8500;

function joinClean(parts: string[]): string {
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function listen({ onText, onError, onEnd }: VoiceHandlers, language = ''): VoiceSession {
  const w = window as SpeechWindow;
  const Recognizer = (w.SpeechRecognition || w.webkitSpeechRecognition)!;
  const lang = language || (navigator.language?.startsWith('en') ? navigator.language : 'en-US');

  let recognition: Recognition | null = null;
  let committed: string[] = [];
  let currentSessionFinals: string[] = [];
  let currentInterim = '';
  let heardAnything = false;
  let stoppedByUser = false;
  let ended = false;
  let fatalError = false;
  let silenceTimer: number | null = null;
  let initialTimer: number | null = null;

  const clearTimers = () => {
    if (silenceTimer !== null) {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (initialTimer !== null) {
      window.clearTimeout(initialTimer);
      initialTimer = null;
    }
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimers();
    const finalText = joinClean([...committed, ...currentSessionFinals, currentInterim]);
    if (finalText) onText(finalText, true);
    onEnd();
  };

  const scheduleSilenceStop = () => {
    if (silenceTimer !== null) window.clearTimeout(silenceTimer);
    silenceTimer = window.setTimeout(() => {
      if (!stoppedByUser && !ended) {
        stoppedByUser = true;
        try { recognition?.stop(); } catch { finish(); }
      }
    }, SILENCE_AUTO_STOP_MS);
  };

  const startAttempt = () => {
    const rec = new Recognizer();
    recognition = rec;
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    currentSessionFinals = [];
    currentInterim = '';

    rec.onresult = ({ results }) => {
      const finals: string[] = [];
      const interims: string[] = [];
      for (let i = 0; i < results.length; i += 1) {
        const res = results[i];
        const phrase = (res?.[0]?.transcript || '').trim();
        if (!phrase) continue;
        if (res.isFinal) finals.push(phrase);
        else interims.push(phrase);
      }
      currentSessionFinals = finals;
      currentInterim = joinClean(interims);
      const combined = joinClean([...committed, ...currentSessionFinals, currentInterim]);
      if (!combined) return;
      heardAnything = true;
      if (initialTimer !== null) {
        window.clearTimeout(initialTimer);
        initialTimer = null;
      }
      onText(combined, currentInterim.length === 0 && results.length > 0);
      scheduleSilenceStop();
    };

    rec.onerror = ({ error }) => {
      if (error === 'aborted') return;
      if (error === 'no-speech' && heardAnything) return;
      fatalError = error !== 'no-speech';
      clearTimers();
      onError(ERRORS[error] || `Speech recognition failed (${error}).`);
    };

    rec.onend = () => {
      if (currentSessionFinals.length > 0) {
        committed = [...committed, ...currentSessionFinals];
        currentSessionFinals = [];
      }
      // If Chrome ended early during a natural pause after hearing speech, restart seamlessly
      if (!stoppedByUser && !fatalError && !ended && heardAnything && silenceTimer !== null) {
        try {
          startAttempt();
          return;
        } catch {
          // fall through to finish cleanly
        }
      }
      finish();
    };

    rec.start();
  };

  initialTimer = window.setTimeout(() => {
    if (!heardAnything && !stoppedByUser && !ended) {
      stoppedByUser = true;
      try { recognition?.stop(); } catch { finish(); }
    }
  }, INITIAL_NO_SPEECH_MS);

  startAttempt();

  return {
    stop: () => {
      stoppedByUser = true;
      clearTimers();
      try { recognition?.stop(); } catch { finish(); }
    },
    cancel: () => {
      ended = true;
      stoppedByUser = true;
      clearTimers();
      if (recognition) {
        recognition.onresult = recognition.onerror = recognition.onend = null;
        try { recognition.abort(); } catch { /* ignore */ }
      }
    },
  };
}
