import type { LaptopItem } from '../../services/laptopStore';

export const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** "Hey Soul, could you please open Notepad?" -> "open Notepad" */
export function tidyRequest(text: string): string {
  return text
    .trim()
    .replace(/^(?:(?:hey|hi|ok|okay)\s+)?soul\b[\s,.!:]*/i, '')
    .replace(/^(?:(?:please|can you|could you|would you|will you)\b[\s,]*)+/i, '')
    .replace(/[\s,]*\bplease\b[\s.!?]*$/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

/** Words that end the conversation instead of asking for something. */
export const isGoodbye = (text: string) =>
  /^(?:stop|stop listening|stop it|cancel|quit|exit|goodbye|bye|that s all|thats all|never mind|nevermind)$/.test(normalize(tidyRequest(text)));

/** The one app, folder, setting or power action the words ask for; null when none or several fit. */
export function matchLaptopCommand(text: string, items: LaptopItem[]): LaptopItem | null {
  const clean = normalize(text);
  if (!clean) return null;
  if (/^(?:lock|sleep|restart|shut ?down|cancel shutdown)\b/.test(clean)) {
    const compact = clean.replace(/\bshutdown\b/g, 'shut down');
    const exact = items.find((i) => normalize(i.title) === compact || normalize(i.title).startsWith(compact));
    if (exact) return exact;
  }
  const m = /^(?:open|launch|start|run)\s+(?:(?:the|my)\s+)?(.+)$/.exec(clean);
  const wanted = (m ? m[1] : clean).trim();
  const exact = items.find((i) => normalize(i.title) === wanted);
  if (exact || !m) return exact || null;
  const words = wanted.split(' ');
  const matches = items.filter((i) => {
    const title = normalize(i.title).split(' ');
    return words.every((w) => title.some((part) => part.startsWith(w)));
  });
  return matches.length === 1 ? matches[0] : null;
}

const FILE_EXT_RE = /\.(?:pdf|md|txt|py|ts|tsx|js|jsx|json|csv|xlsx|docx|pptx|png|jpg|jpeg|gif|svg|webp|mp3|mp4|wav|zip|rar|7z|tar|gz|exe|msi|bat|cmd|ps1|sh|log|yml|yaml|toml|ini|env|sql|db|sqlite)$/i;

export function matchWebCommand(text: string): string | null {
  const m = /^(?:open|go to|visit)\s+(https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?)$/i.exec(text.trim());
  if (!m) return null;
  if (/^https?:\/\//i.test(m[1])) return m[1];
  if (FILE_EXT_RE.test(m[1].split(/[?#]/, 1)[0])) return null;
  return `https://${m[1]}`;
}

const SEARCH_PAGES: Record<string, string> = {
  google: 'https://www.google.com/search?q=',
  youtube: 'https://www.youtube.com/results?search_query=',
};

/** "search in Google for cats", "go to YouTube and search cats" or "search cats on Google" -> the page with the results. */
export function matchWebSearch(text: string): string | null {
  const said = tidyRequest(text);
  const first = /^(?:(?:open|go to|visit)\s+(?:the\s+)?(google|youtube)\s+(?:and|then)\s+(?:search|look up|look|find)|search\s+(?:(?:in|on)\s+)?(?:the\s+)?(google|youtube))\s+(?:(?:for|about)\s+)?(.+)$/i.exec(said);
  const last = /^(?:search|look up|find)\s+(?:(?:for|about)\s+)?(.+?)\s+(?:in|on)\s+(?:the\s+)?(google|youtube)$/i.exec(said);
  const site = first ? first[1] ?? first[2] : last?.[2];
  const query = first ? first[3] : last?.[1];
  return site && query ? SEARCH_PAGES[site.toLowerCase()] + encodeURIComponent(query) : null;
}

/** Whether it may be a plain request for sound, music or brightness; the backend decides. */
export const mayBeControl = (text: string) =>
  text.length <= 60 && /\b(?:volume|sound|brightness|louder|quieter|mute|unmute|play|pause|resume|skip|next|previous|last|desktop|dim|minimi[sz]e)\b/i.test(text);

export const isScreenshotCommand = (text: string) => /^(?:capture|take|show)(?:\s+(?:a|my|the))?\s+screen(?:\s?shot)?$/i.test(text.trim());

/** Whether the words ask for something to be done on the desktop, rather than for an answer. */
export function needsDesktop(text: string): boolean {
  const clean = normalize(tidyRequest(text));
  // The AI decides whether this is for the GitHub Monitor or for the desktop
  if (/\b(?:git ?hub|repos?|repository|repositories)\b/.test(clean)) return false;
  const mentionsScreen = /\b(?:on|in) (?:my|the|this) (?:screen|desktop|laptop|computer|window|browser)\b/.test(clean);
  const mentionsApp = /\b(?:in|into|with|using) (?:notepad|word|excel|chrome|edge|firefox|explorer|file explorer|paint|vs ?code|visual studio code)$/.test(clean);
  if (/^(?:what|why|how|who|when|where|which|explain|tell me|is|are|do|does)\b/.test(clean)) {
    return mentionsScreen;
  }
  if (!mentionsScreen && !mentionsApp && /\b(?:code|function|class|component|script|python|javascript|typescript|css|html|sql|regex|bug|async|refactor)\b/.test(clean)) {
    return false;
  }
  return (
    /^(?:open|launch|start|close|click|double click|right click|press|type|scroll|minimi[sz]e|maximi[sz]e|switch|go to|go back|navigate|visit|search|play|pause|mute|unmute|drag|select|copy|paste|move|rename|save|fill|turn (?:on|off)|change|set)\b/.test(clean) ||
    mentionsScreen ||
    mentionsApp
  );
}
