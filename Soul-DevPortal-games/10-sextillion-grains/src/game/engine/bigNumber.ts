export const GOAL_GRAINS = 1e22; // 10 Sextillion

const SUFFIXES: ReadonlyArray<{ value: number; symbol: string }> = [
  { value: 1e27, symbol: 'Oc' },
  { value: 1e24, symbol: 'Sp' },
  { value: 1e21, symbol: 'Sx' },
  { value: 1e18, symbol: 'Qi' },
  { value: 1e15, symbol: 'Qa' },
  { value: 1e12, symbol: 'T' },
  { value: 1e9, symbol: 'B' },
  { value: 1e6, symbol: 'M' },
  { value: 1e3, symbol: 'K' },
];

export function safeNumber(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return value;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, safeNumber(value, min)));
}

/**
 * Formats a rice count in compact human-readable form (e.g. 14,502 | 1.25M | 10.0Sx).
 */
export function formatRiceCompact(raw: number): string {
  const n = Math.max(0, Math.floor(safeNumber(raw, 0)));
  if (n < 10_000) {
    return n.toLocaleString('en-US');
  }
  for (const s of SUFFIXES) {
    if (n >= s.value) {
      const scaled = n / s.value;
      const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      return `${scaled.toFixed(digits)}${s.symbol}`;
    }
  }
  return n.toLocaleString('en-US');
}

/**
 * Formats a rice count with full grouped digits (up to 10^24+), avoiding scientific notation.
 */
export function formatRiceFull(raw: number): string {
  const n = Math.max(0, safeNumber(raw, 0));
  if (n < 1e15) {
    return Math.floor(n).toLocaleString('en-US');
  }
  // Use BigInt conversion from scientific notation for exact grouped integer formatting
  const expStr = n.toExponential(12);
  const match = expStr.match(/^(\d+)(?:\.(\d+))?e\+(\d+)$/);
  if (!match) {
    return formatRiceCompact(n);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exp = Number(match[3]);
  const allDigits = intPart + fracPart;
  const totalLen = exp + 1;
  let padded: string;
  if (allDigits.length >= totalLen) {
    padded = allDigits.slice(0, totalLen);
  } else {
    padded = allDigits + '0'.repeat(totalLen - allDigits.length);
  }
  // Clean floating point trailing noise for exact round powers like 1e22
  if (exp >= 18) {
    const mantissaRounded = Number(`${intPart}.${fracPart}`);
    const nearest = Math.round(mantissaRounded);
    if (Math.abs(mantissaRounded - nearest) < 1e-6) {
      padded = `${nearest}${'0'.repeat(exp)}`;
    }
  }
  return padded.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatRice(raw: number, mode: 'compact' | 'full'): string {
  return mode === 'full' ? formatRiceFull(raw) : formatRiceCompact(raw);
}

/**
 * Computes normalized stage progress [0, 1] using a gentle linear ratio inside the active stage.
 */
export function computeStageProgress(stageRice: number, stageTarget: number): number {
  if (stageTarget <= 0) return 1;
  return clamp(safeNumber(stageRice, 0) / stageTarget, 0, 1);
}

/**
 * Computes logarithmic progress [0, 1] toward 10^22 for the grand milestone feel.
 */
export function computeGrandLogProgress(totalRice: number): number {
  const n = Math.max(0, safeNumber(totalRice, 0));
  if (n <= 1) return 0;
  return clamp(Math.log10(n) / Math.log10(GOAL_GRAINS), 0, 1);
}
