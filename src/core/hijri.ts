/**
 * Offline Hijri date conversion.
 *
 * Primary: the browser's built-in Umm al-Qura calendar (Intl, no network needed).
 * Fallback: tabular (arithmetical) Islamic calendar for older TV browsers without it.
 * Oman's official Hijri dates follow local moon sighting, so the administrator's
 * adjustment (± days) is applied on top of either method. The adjustment only changes
 * the DISPLAYED Hijri date — never the Gregorian date or the prayer timetable.
 */
import { addDays, parseDateKey, toDigits } from './time';
import type { DigitStyle } from '../domain/types';

export const HIJRI_MONTHS_AR = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
];

export interface HijriDate {
  year: number;
  month: number; // 1-12
  day: number;
  method: 'umalqura' | 'tabular';
}

let intlFormatter: Intl.DateTimeFormat | null | undefined;
function getIntl(): Intl.DateTimeFormat | null {
  if (intlFormatter !== undefined) return intlFormatter;
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric',
    });
    const cal = f.resolvedOptions().calendar;
    intlFormatter = cal === 'islamic-umalqura' ? f : null;
  } catch {
    intlFormatter = null;
  }
  return intlFormatter;
}

/** For tests: force the tabular fallback. */
export function _forceTabular(on: boolean) {
  intlFormatter = on ? null : undefined;
}

function gregorianToJD(y: number, m: number, d: number): number {
  if (m < 3) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}
function islamicToJD(y: number, m: number, d: number): number {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + 1948439.5 - 1;
}
function tabular(y: number, m: number, d: number): HijriDate {
  const jd = Math.floor(gregorianToJD(y, m, d)) + 0.5;
  const year = Math.floor((30 * (jd - 1948439.5) + 10646) / 10631);
  const month = Math.min(12, Math.ceil((jd - (29 + islamicToJD(year, 1, 1))) / 29.5) + 1);
  const day = jd - islamicToJD(year, month, 1) + 1;
  return { year, month, day, method: 'tabular' };
}

export function toHijri(dateKey: string, adjustment = 0): HijriDate {
  const key = adjustment ? addDays(dateKey, adjustment) : dateKey;
  const p = parseDateKey(key);
  if (!p) throw new Error(`Invalid date ${dateKey}`);
  const f = getIntl();
  if (f) {
    try {
      const parts = f.formatToParts(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)));
      const get = (t: string) => Number(parts.find((x) => x.type === t)?.value);
      const year = get('year'), month = get('month'), day = get('day');
      if (year > 1300 && month >= 1 && month <= 12 && day >= 1 && day <= 30) {
        return { year, month, day, method: 'umalqura' };
      }
    } catch {
      /* fall through */
    }
  }
  return tabular(p.y, p.m, p.d);
}

export function formatHijriAr(h: HijriDate, digits: DigitStyle): string {
  return `${toDigits(h.day, digits)} ${HIJRI_MONTHS_AR[h.month - 1]} ${toDigits(h.year, digits)}هـ`;
}

// ---------------------------------------------------------------- month length (29 / 30) set by the mosque

/** A Hijri month key, e.g. "1448-06". */
export const hijriMonthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;
const nextMonth = (y: number, m: number): [number, number] => (m === 12 ? [y + 1, 1] : [y, m + 1]);
const dayDiff = (a: string, b: string) => { // b − a in days
  const pa = parseDateKey(a)!, pb = parseDateKey(b)!;
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86_400_000);
};

export interface HijriRules { adjustment: number; monthStarts?: Record<string, string> }

/**
 * The displayed Hijri date: the calendar (+ the ± days adjustment), then the month starts the
 * administrator fixed (so a month can be 29 or 30 days as announced). After a fixed month the
 * calendar takes over again from its next month start.
 */
export function hijriFor(dateKey: string, rules: HijriRules): HijriDate {
  const base = (k: string) => toHijri(k, rules.adjustment);
  const b = base(dateKey);
  const starts = rules.monthStarts;
  if (!starts) return b;
  let best: { y: number; m: number; s: string } | null = null;
  for (const [k, s] of Object.entries(starts)) {
    const mm = /^(\d{4})-(\d{2})$/.exec(k);
    if (!mm || !parseDateKey(s) || s > dateKey) continue;
    if (!best || s > best.s) best = { y: +mm[1], m: +mm[2], s };
  }
  if (!best || dayDiff(best.s, dateKey) > 70) return b;
  let { y, m, s } = best;
  for (let i = 0; i < 3; i++) {
    const [ny, nm] = nextMonth(y, m);
    const fixedNext = starts[hijriMonthKey(ny, nm)];
    let len: number;
    if (fixedNext && parseDateKey(fixedNext) && fixedNext > s) len = Math.min(30, Math.max(29, dayDiff(s, fixedNext)));
    else { const c = base(addDays(s, 29)); len = c.year === ny && c.month === nm ? 29 : 30; }
    const n = dayDiff(s, dateKey);
    if (n < len) return { year: y, month: m, day: n + 1, method: b.method };
    s = addDays(s, len); y = ny; m = nm;
    // back in step with the calendar (and nothing fixed for this month) → the calendar decides
    if (!starts[hijriMonthKey(y, m)]) { const c = base(s); if (c.year === y && c.month === m && c.day === 1) return b; }
  }
  return b;
}

/** The first day (Gregorian) and length of the Hijri month that contains dateKey. */
export function hijriMonthOf(dateKey: string, rules: HijriRules): { y: number; m: number; start: string; length: number } {
  const h = hijriFor(dateKey, rules);
  const start = addDays(dateKey, -(h.day - 1));
  const end29 = hijriFor(addDays(start, 29), rules);
  return { y: h.year, m: h.month, start, length: end29.month === h.month ? 30 : 29 };
}

/** Sets the length of the Hijri month that contains dateKey (29 or 30); returns the new month starts. */
export function setHijriMonthLength(dateKey: string, rules: HijriRules, length: 29 | 30): Record<string, string> {
  const cur = hijriMonthOf(dateKey, rules);
  const [ny, nm] = nextMonth(cur.y, cur.m);
  const keep = Object.fromEntries(Object.entries(rules.monthStarts ?? {}).filter(([, s]) => dayDiff(s, dateKey) < 400));
  return { ...keep, [hijriMonthKey(cur.y, cur.m)]: cur.start, [hijriMonthKey(ny, nm)]: addDays(cur.start, length) };
}
