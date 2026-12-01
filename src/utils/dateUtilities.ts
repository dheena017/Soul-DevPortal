/**
 * Pure local-date calculation utilities used by GlobalStatusBar,
 * EverydayUtilitiesPage, and the Date Utilities toolkit.
 */

export type DateOffsetUnit = 'days' | 'weeks' | 'months' | 'years' | 'businessDays';

export interface DateMetadata {
  iso: string;
  weekdayLong: string;
  weekdayShort: string;
  fullReadable: string;
  isoWeek: number;
  dayOfYear: number;
  daysInYear: number;
  quarter: number;
  isLeapYear: boolean;
  daysInMonth: number;
  daysLeftInMonth: number;
  daysLeftInYear: number;
  diffDaysFromToday: number;
  relativeLabel: string;
}

export interface DateDifference {
  totalDays: number;
  absDays: number;
  businessDays: number;
  weekendDays: number;
  weeks: number;
  remainingDays: number;
  years: number;
  months: number;
  days: number;
  totalHours: number;
  totalMinutes: number;
  direction: 'future' | 'past' | 'same';
}

export function formatIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalTodayIso(): string {
  return formatIsoDateLocal(new Date());
}

export function parseIsoDateLocal(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getIsoWeekNumber(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const base = parseIsoDateLocal(iso) || new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays, 12, 0, 0, 0);
  return formatIsoDateLocal(next);
}

export function shiftIsoDateByUnit(iso: string, amount: number, unit: DateOffsetUnit): string {
  const base = parseIsoDateLocal(iso) || new Date();
  if (unit === 'days') {
    return shiftIsoDate(iso, amount);
  }
  if (unit === 'weeks') {
    return shiftIsoDate(iso, amount * 7);
  }
  if (unit === 'months') {
    const targetMonth = base.getMonth() + amount;
    const desiredDay = base.getDate();
    const probe = new Date(base.getFullYear(), targetMonth, 1, 12, 0, 0, 0);
    const maxDays = new Date(probe.getFullYear(), probe.getMonth() + 1, 0).getDate();
    probe.setDate(Math.min(desiredDay, maxDays));
    return formatIsoDateLocal(probe);
  }
  if (unit === 'years') {
    const targetYear = base.getFullYear() + amount;
    const desiredDay = base.getDate();
    const probe = new Date(targetYear, base.getMonth(), 1, 12, 0, 0, 0);
    const maxDays = new Date(probe.getFullYear(), probe.getMonth() + 1, 0).getDate();
    probe.setDate(Math.min(desiredDay, maxDays));
    return formatIsoDateLocal(probe);
  }
  // businessDays
  const step = amount >= 0 ? 1 : -1;
  let remaining = Math.abs(Math.trunc(amount));
  const cursor = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0, 0);
  while (remaining > 0) {
    cursor.setDate(cursor.getDate() + step);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      remaining -= 1;
    }
  }
  return formatIsoDateLocal(cursor);
}

export function getDateMetadata(iso: string, todayIso = getLocalTodayIso()): DateMetadata {
  const d = parseIsoDateLocal(iso) || new Date();
  const today = parseIsoDateLocal(todayIso) || new Date();
  const year = d.getFullYear();
  const month = d.getMonth();
  const day = d.getDate();

  const leap = isLeapYear(year);
  const daysInYear = leap ? 366 : 365;
  const startOfYear = new Date(year, 0, 1, 12, 0, 0, 0);
  const dayOfYear = Math.round((d.getTime() - startOfYear.getTime()) / 86400000) + 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const quarter = Math.floor(month / 3) + 1;
  const isoWeek = getIsoWeekNumber(d);

  const dUtc = Date.UTC(year, month, day);
  const tUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDaysFromToday = Math.round((dUtc - tUtc) / 86400000);

  let relativeLabel = 'Today';
  if (diffDaysFromToday === 1) relativeLabel = 'Tomorrow';
  else if (diffDaysFromToday === -1) relativeLabel = 'Yesterday';
  else if (diffDaysFromToday > 1) relativeLabel = `In ${diffDaysFromToday} days`;
  else if (diffDaysFromToday < -1) relativeLabel = `${Math.abs(diffDaysFromToday)} days ago`;

  return {
    iso: formatIsoDateLocal(d),
    weekdayLong: d.toLocaleDateString(undefined, { weekday: 'long' }),
    weekdayShort: d.toLocaleDateString(undefined, { weekday: 'short' }),
    fullReadable: d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    isoWeek,
    dayOfYear,
    daysInYear,
    quarter,
    isLeapYear: leap,
    daysInMonth,
    daysLeftInMonth: daysInMonth - day,
    daysLeftInYear: daysInYear - dayOfYear,
    diffDaysFromToday,
    relativeLabel,
  };
}

export function getDateDifference(startIso: string, endIso: string): DateDifference {
  const start = parseIsoDateLocal(startIso) || new Date();
  const end = parseIsoDateLocal(endIso) || new Date();

  const sUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const eUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const totalDays = Math.round((eUtc - sUtc) / 86400000);
  const absDays = Math.abs(totalDays);
  const direction: DateDifference['direction'] =
    totalDays > 0 ? 'future' : totalDays < 0 ? 'past' : 'same';

  const earlier = totalDays >= 0 ? start : end;
  const later = totalDays >= 0 ? end : start;

  // Calendar Y/M/D breakdown
  let years = later.getFullYear() - earlier.getFullYear();
  let months = later.getMonth() - earlier.getMonth();
  let days = later.getDate() - earlier.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(later.getFullYear(), later.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  // Count business days (Mon-Fri) and weekend days between earlier (exclusive) and later (inclusive)
  let businessDays = 0;
  let weekendDays = 0;
  const cursor = new Date(earlier.getFullYear(), earlier.getMonth(), earlier.getDate(), 12, 0, 0, 0);
  for (let i = 0; i < absDays; i += 1) {
    cursor.setDate(cursor.getDate() + 1);
    const dow = cursor.getDay();
    if (dow === 0 || dow === 6) weekendDays += 1;
    else businessDays += 1;
  }

  return {
    totalDays,
    absDays,
    businessDays,
    weekendDays,
    weeks: Math.floor(absDays / 7),
    remainingDays: absDays % 7,
    years,
    months,
    days,
    totalHours: absDays * 24,
    totalMinutes: absDays * 1440,
    direction,
  };
}

export function formatRfc2822(d: Date): string {
  return d.toUTCString();
}
