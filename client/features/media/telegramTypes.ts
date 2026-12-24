import { API_BASE } from '../../services/api';

export interface Chat {
  id: string;
  title: string;
  kind: 'saved' | 'user' | 'group' | 'channel';
  username?: string;
  unread?: number;
  pinned?: boolean;
  archived?: boolean;
  members?: number | null;
  /** When the last message came; empty when the chat has none. */
  at?: string;
  preview?: string;
  /** Telegram does not allow saving from this chat. */
  protected?: boolean;
  picture?: boolean;
}

export interface ChatFile {
  name: string;
  size: number;
  mime: string;
  kind: 'photo' | 'video' | 'gif' | 'voice' | 'music' | 'file';
  seconds: number;
  /** "saved", or the state of its download; empty when it was never downloaded. */
  state: string;
}

export interface Message {
  id: number;
  at: string;
  text: string;
  sender: string;
  out: boolean;
  views: number | null;
  album: string;
  protected: boolean;
  file: ChatFile | null;
}

export interface Job {
  id: number;
  chat_id: string;
  msg_id: number;
  chat: string;
  name: string;
  size: number;
  done: number;
  speed: number;
  state: 'waiting' | 'running' | 'paused' | 'done' | 'failed' | 'cancelled';
  message: string;
}

/** `wait` is how many seconds Telegram asked to wait. */
export interface Queue { items: Job[]; workers: number; folder: string; wait: number }

export interface ChatFilters { kind: string; q: string; after: string; until: string; min_mb: number }
export const NO_CHAT_FILTERS: ChatFilters = { kind: 'all', q: '', after: '', until: '', min_mb: 0 };

export const chatUrl = (id: string, rest: string) => `${API_BASE}/media/telegram/chats/${id}/${rest}`;

/** "1:02:03" or "4:05". */
export function clock(seconds: number): string {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
