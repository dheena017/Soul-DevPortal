/**
 * Shared key normalization, display formatting, and virtual keyboard layout
 * for Soul's keyboard & typing action visualizer (desktop overlay + Avatar Studio).
 */

export interface KeyDef {
  id: string;
  label: string;
  sub?: string;
  cls?: string;
}

export const KEY_ROWS: KeyDef[][] = [
  [
    { id: 'escape', label: 'Esc', cls: 'min-w-[38px]' },
    { id: 'f1', label: 'F1' },
    { id: 'f2', label: 'F2' },
    { id: 'f3', label: 'F3' },
    { id: 'f4', label: 'F4' },
    { id: 'f5', label: 'F5' },
    { id: 'f6', label: 'F6' },
    { id: 'f7', label: 'F7' },
    { id: 'f8', label: 'F8' },
    { id: 'f9', label: 'F9' },
    { id: 'f10', label: 'F10' },
    { id: 'f11', label: 'F11' },
    { id: 'f12', label: 'F12' },
    { id: 'delete', label: 'Del', cls: 'min-w-[36px]' },
  ],
  [
    { id: '`', label: '`' },
    { id: '1', label: '1' },
    { id: '2', label: '2' },
    { id: '3', label: '3' },
    { id: '4', label: '4' },
    { id: '5', label: '5' },
    { id: '6', label: '6' },
    { id: '7', label: '7' },
    { id: '8', label: '8' },
    { id: '9', label: '9' },
    { id: '0', label: '0' },
    { id: '-', label: '-' },
    { id: '=', label: '=' },
    { id: 'backspace', label: 'Bksp', cls: 'min-w-[54px]' },
  ],
  [
    { id: 'tab', label: 'Tab', cls: 'min-w-[44px]' },
    { id: 'q', label: 'Q' },
    { id: 'w', label: 'W' },
    { id: 'e', label: 'E' },
    { id: 'r', label: 'R' },
    { id: 't', label: 'T' },
    { id: 'y', label: 'Y' },
    { id: 'u', label: 'U' },
    { id: 'i', label: 'I' },
    { id: 'o', label: 'O' },
    { id: 'p', label: 'P' },
    { id: '[', label: '[' },
    { id: ']', label: ']' },
    { id: '\\', label: '\\', cls: 'min-w-[34px]' },
  ],
  [
    { id: 'caps', label: 'Caps', cls: 'min-w-[52px]' },
    { id: 'a', label: 'A' },
    { id: 's', label: 'S' },
    { id: 'd', label: 'D' },
    { id: 'f', label: 'F' },
    { id: 'g', label: 'G' },
    { id: 'h', label: 'H' },
    { id: 'j', label: 'J' },
    { id: 'k', label: 'K' },
    { id: 'l', label: 'L' },
    { id: ';', label: ';' },
    { id: "'", label: "'" },
    { id: 'enter', label: 'Enter', cls: 'min-w-[60px]' },
  ],
  [
    { id: 'shift', label: 'Shift', cls: 'min-w-[62px]' },
    { id: 'z', label: 'Z' },
    { id: 'x', label: 'X' },
    { id: 'c', label: 'C' },
    { id: 'v', label: 'V' },
    { id: 'b', label: 'B' },
    { id: 'n', label: 'N' },
    { id: 'm', label: 'M' },
    { id: ',', label: ',' },
    { id: '.', label: '.' },
    { id: '/', label: '/' },
    { id: 'arrowup', label: '↑', cls: 'min-w-[30px]' },
    { id: 'shift_r', label: 'Shift', cls: 'min-w-[46px]' },
  ],
  [
    { id: 'ctrl', label: 'Ctrl', cls: 'min-w-[44px]' },
    { id: 'meta', label: 'Win', cls: 'min-w-[38px]' },
    { id: 'alt', label: 'Alt', cls: 'min-w-[38px]' },
    { id: 'space', label: 'Space', cls: 'flex-1 min-w-[120px]' },
    { id: 'numpad_decimal', label: 'Num .', cls: 'min-w-[48px]' },
    { id: 'arrowleft', label: '←', cls: 'min-w-[30px]' },
    { id: 'arrowdown', label: '↓', cls: 'min-w-[30px]' },
    { id: 'arrowright', label: '→', cls: 'min-w-[30px]' },
  ],
];

export const COMPACT_KEY_ROWS: KeyDef[][] = [
  [
    { id: '1', label: '1' }, { id: '2', label: '2' }, { id: '3', label: '3' }, { id: '4', label: '4' },
    { id: '5', label: '5' }, { id: '6', label: '6' }, { id: '7', label: '7' }, { id: '8', label: '8' },
    { id: '9', label: '9' }, { id: '0', label: '0' }, { id: 'backspace', label: 'Bksp', cls: 'min-w-[48px]' },
  ],
  [
    { id: 'tab', label: 'Tab', cls: 'min-w-[36px]' },
    { id: 'q', label: 'Q' }, { id: 'w', label: 'W' }, { id: 'e', label: 'E' }, { id: 'r', label: 'R' },
    { id: 't', label: 'T' }, { id: 'y', label: 'Y' }, { id: 'u', label: 'U' }, { id: 'i', label: 'I' },
    { id: 'o', label: 'O' }, { id: 'p', label: 'P' },
  ],
  [
    { id: 'a', label: 'A' }, { id: 's', label: 'S' }, { id: 'd', label: 'D' }, { id: 'f', label: 'F' },
    { id: 'g', label: 'G' }, { id: 'h', label: 'H' }, { id: 'j', label: 'J' }, { id: 'k', label: 'K' },
    { id: 'l', label: 'L' }, { id: 'enter', label: 'Enter', cls: 'min-w-[48px]' },
  ],
  [
    { id: 'shift', label: 'Shift', cls: 'min-w-[46px]' },
    { id: 'z', label: 'Z' }, { id: 'x', label: 'X' }, { id: 'c', label: 'C' }, { id: 'v', label: 'V' },
    { id: 'b', label: 'B' }, { id: 'n', label: 'N' }, { id: 'm', label: 'M' },
    { id: '.', label: '.' }, { id: 'arrowup', label: '↑' },
  ],
  [
    { id: 'ctrl', label: 'Ctrl', cls: 'min-w-[42px]' },
    { id: 'alt', label: 'Alt', cls: 'min-w-[34px]' },
    { id: 'space', label: 'Space', cls: 'flex-1 max-w-[160px]' },
    { id: 'numpad_decimal', label: 'Num .' },
    { id: 'arrowleft', label: '←' }, { id: 'arrowdown', label: '↓' }, { id: 'arrowright', label: '→' },
  ],
];

const KEY_ALIAS: Record<string, string> = {
  control: 'ctrl',
  controlleft: 'ctrl',
  controlright: 'ctrl',
  option: 'alt',
  altleft: 'alt',
  altright: 'alt',
  shiftleft: 'shift',
  shiftright: 'shift',
  capslock: 'caps',
  return: 'enter',
  numpadenter: 'enter',
  esc: 'escape',
  win: 'meta',
  super: 'meta',
  cmd: 'meta',
  command: 'meta',
  os: 'meta',
  del: 'delete',
  bksp: 'backspace',
  ' ': 'space',
  spacebar: 'space',
  '\n': 'enter',
  '\t': 'tab',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  numpaddecimal: 'numpad_decimal',
  'numpad_decimal': 'numpad_decimal',
  'numpad.': 'numpad_decimal',
  'num.': 'numpad_decimal',
  decimal: 'numpad_decimal',
};

const DISPLAY_LABEL: Record<string, string> = {
  numpad_decimal: 'NUM .',
  numpad_add: 'NUM +',
  numpad_subtract: 'NUM -',
  numpad_multiply: 'NUM *',
  numpad_divide: 'NUM /',
  numpad_enter: 'NUM ↵',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  backspace: 'BKSP',
  escape: 'ESC',
  enter: 'ENTER',
  space: 'SPACE',
  tab: 'TAB',
  ctrl: 'CTRL',
  alt: 'ALT',
  shift: 'SHIFT',
  meta: 'WIN',
  caps: 'CAPS',
  delete: 'DEL',
};

/** Normalize a key or shortcut combo (e.g. "Ctrl+Shift+A", "NumPad_Decimal", " ") into key IDs. */
export function normalizeKeyIds(raw: string): string[] {
  if (!raw) return [];
  if (raw === ' ') return ['space'];
  if (raw === '\n') return ['enter'];
  if (raw === '\t') return ['tab'];

  const trimmed = raw.trim();
  if (!trimmed) return ['space'];

  const lower = trimmed.toLowerCase();
  // Handle single NumPad_* style names before splitting on '+'
  if (lower.startsWith('numpad')) {
    if (lower.includes('decimal') || lower.includes('.')) return ['numpad_decimal'];
    const digit = lower.replace(/[^0-9]/g, '');
    if (digit) return [digit];
    return [lower];
  }

  return lower
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      if (KEY_ALIAS[part]) return KEY_ALIAS[part];
      if (part.startsWith('numpad')) {
        if (part.includes('decimal') || part.includes('.')) return 'numpad_decimal';
        const digit = part.replace(/[^0-9]/g, '');
        if (digit) return digit;
      }
      if (part.startsWith('key') && part.length === 4) return part.slice(3);
      if (part.startsWith('digit') && part.length === 6) return part.slice(5);
      return part;
    });
}

/** Friendly badge text for a raw key name such as "NumPad_Decimal" -> "NUM .". */
export function formatKeyLabel(raw: string): string {
  const ids = normalizeKeyIds(raw);
  if (ids.length === 0) return '—';
  return ids
    .map((id) => {
      if (DISPLAY_LABEL[id]) return DISPLAY_LABEL[id];
      if (id.startsWith('numpad_')) return `NUM ${id.slice(7).toUpperCase()}`;
      return id.toUpperCase();
    })
    .join(' + ');
}

export const DEMO_TYPING_PHRASES = [
  'Hello! I am Soul — watching your keys and controlling the mouse.',
  'npm run build && echo "Ready to ship!"',
  'Testing keyboard actions: 1 2 3 4 5 + Num . Enter!',
  'Playing lo-fi beats while coding together.',
];
