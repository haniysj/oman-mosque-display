import { describe, expect, it } from 'vitest';
import { hijriFor, hijriMonthOf, setHijriMonthLength, toHijri } from './hijri';
import { addDays } from './time';

/** Finds the last day of a calendar month of the given length (searching from 2026-01-01). */
function lastDayOfMonthWithLength(len: 29 | 30): string {
  let d = '2026-01-01';
  for (let i = 0; i < 400; i++, d = addDays(d, 1)) {
    if (toHijri(d).day === len && toHijri(addDays(d, 1)).day === 1) return d;
  }
  throw new Error('not found');
}

describe('Hijri month of 29 or 30 days (fixed by the mosque)', () => {
  it('a 29-day month can be made 30: tomorrow becomes the 30th, not the 1st', () => {
    const last = lastDayOfMonthWithLength(29);
    const t = toHijri(last);
    const rules = { adjustment: 0, monthStarts: setHijriMonthLength(last, { adjustment: 0 }, 30) };
    expect(hijriFor(last, rules)).toMatchObject({ year: t.year, month: t.month, day: 29 });
    expect(hijriFor(addDays(last, 1), rules)).toMatchObject({ year: t.year, month: t.month, day: 30 });
    const next = hijriFor(addDays(last, 2), rules);
    expect(next.day).toBe(1);
    expect(next.month).toBe(t.month === 12 ? 1 : t.month + 1);
    expect(hijriMonthOf(last, rules).length).toBe(30);
    // the following month ends and the calendar continues; no 31st day, no skipped day afterwards
    let prev = hijriFor(addDays(last, 2), rules);
    for (let i = 3; i < 90; i++) {
      const h = hijriFor(addDays(last, i), rules);
      if (h.month === prev.month) expect(h.day).toBe(prev.day + 1); else { expect(h.day).toBe(1); expect(prev.day === 29 || prev.day === 30).toBe(true); }
      prev = h;
    }
  });
  it('a 30-day month can be made 29', () => {
    const last = lastDayOfMonthWithLength(30);
    const t = toHijri(last);
    const day29 = addDays(last, -1);
    const rules = { adjustment: 0, monthStarts: setHijriMonthLength(day29, { adjustment: 0 }, 29) };
    expect(hijriFor(day29, rules)).toMatchObject({ month: t.month, day: 29 });
    expect(hijriFor(last, rules).day).toBe(1);
    expect(hijriMonthOf(day29, rules).length).toBe(29);
  });
  it('no fixed months → the calendar (+ adjustment) as before', () => {
    expect(hijriFor('2026-12-15', { adjustment: 1 })).toEqual(toHijri('2026-12-15', 1));
  });
});
