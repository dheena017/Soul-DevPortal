const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function short(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
  let tier = Math.floor(Math.log10(n) / 3);
  if (tier >= UNITS.length) return n.toExponential(2);
  let v = n / 1000 ** tier;
  if (v >= 999.95 && tier < UNITS.length - 1) { tier++; v /= 1000; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${UNITS[tier]}`;
}
export const full = (n: number): string => (n < 1e7 ? Math.floor(n).toLocaleString('en-US') : short(n));
export const money = (n: number): string => `$${full(n)}`;
export const cash = (n: number): string => `$${short(n)}`;
export function clock(sec: number): string {
  const t = Math.max(0, Math.ceil(sec));
  if (t >= 86400) return `${Math.floor(t / 86400)}d ${Math.floor((t % 86400) / 3600)}h`;
  if (t >= 3600) return `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m`;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
