const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];

export type CoinTier = 'copper' | 'silver' | 'gold' | 'royal';

export function formatNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value < 1000) {
    if (value >= 100) return Math.floor(value).toString();
    if (Number.isInteger(value)) return value.toString();
    return value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.floor(value).toString();
  }

  const tier = Math.floor(Math.log10(value) / 3);
  if (tier >= SUFFIXES.length) {
    return value.toExponential(2);
  }
  const scale = Math.pow(10, tier * 3);
  const scaled = value / scale;
  const formatted =
    scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${formatted.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}${SUFFIXES[tier]}`;
}

/** Numeric coin amount without unit suffix (pair with Coin icon). */
export function formatGold(value: number): string {
  return formatNumber(Math.floor(value));
}

/**
 * Proper fantasy currency string using spaced GP (Gold Pieces) —
 * never produces ambiguous "Kg" or "Mg" labels.
 */
export function formatCurrency(value: number): string {
  return `${formatNumber(Math.floor(value))} GP`;
}

/** Classifies a coin drop into its visual metallic tier. */
export function getCoinTier(value: number): CoinTier {
  if (value >= 1200) return 'royal';
  if (value >= 140) return 'gold';
  if (value >= 25) return 'silver';
  return 'copper';
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatPercent(multiplier: number): string {
  return `${Math.round(multiplier * 100)}%`;
}
