/**
 * Locale-aware formatters.
 *
 * Every screen renders figures through these helpers so that English and Tamil
 * share one number system (Indian digit grouping) and never disagree about how
 * a loss amount or a timestamp is displayed. Missing values render as an em
 * dash rather than "0" or "NaN": a complaint with no reported loss is not a
 * complaint with a loss of zero.
 */

export const EMPTY = '—';

export function formatNumber(value: number | null | undefined, locale = 'en-IN'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

/** Full Indian rupee amount, e.g. ₹12,34,567 */
export function formatCurrencyINR(value: number | null | undefined, locale = 'en-IN'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

/** Compact Indian rupee amount for stat tiles, e.g. ₹12.3 L, ₹1.2 Cr */
export function formatCompactINR(value: number | null | undefined, locale = 'en-IN'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY;
  if (value === 0) return '₹0';
  if (value < 100000) {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
  }
  if (value < 10000000) {
    return `₹${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value / 100000)} L`;
  }
  return `₹${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value / 10000000)} Cr`;
}

export function formatDate(iso: string | null | undefined, locale = 'en-IN'): string {
  if (!iso) return EMPTY;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

export function formatDateTime(iso: string | null | undefined, locale = 'en-IN'): string {
  if (!iso) return EMPTY;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** "3 hours ago" / "3 மணிநேரம் முன்பு" */
export function formatRelative(iso: string | null | undefined, locale = 'en-IN'): string {
  if (!iso) return EMPTY;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY;

  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;

  if (abs < minute) return rtf.format(Math.round(diffMs / 1000), 'second');
  if (abs < hour) return rtf.format(Math.round(diffMs / minute), 'minute');
  if (abs < day) return rtf.format(Math.round(diffMs / hour), 'hour');
  if (abs < week) return rtf.format(Math.round(diffMs / day), 'day');
  if (abs < month) return rtf.format(Math.round(diffMs / week), 'week');
  if (abs < year) return rtf.format(Math.round(diffMs / month), 'month');
  return rtf.format(Math.round(diffMs / year), 'year');
}

/** Day key (YYYY-MM-DD) for grouping complaint intake by date. */
export function dayKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

/** Title-cases an API enum such as `cyber_patrolling_officer`. */
export function humanise(value: string | null | undefined): string {
  if (!value) return EMPTY;
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase());
}
