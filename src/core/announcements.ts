/** Which announcement (if any) is on screen now. Times are Muscat local time. */
import type { Announcement, PrayerKey } from '../domain/types';
import { addDays, MINUTE, muscatDateKey, muscatTimestamp, parseHHMM, weekdayOf } from './time';

export interface ActiveAnnouncement { a: Announcement; start: number; end: number; key: string }

const dayOk = (a: Announcement, date: string) =>
  (!a.fromDate || date >= a.fromDate) && (!a.toDate || date <= a.toDate) &&
  (a.days === 'all' || (Array.isArray(a.days) && a.days.includes(weekdayOf(date))));

export type Anchors = Record<PrayerKey, { adhan: number; iqamah: number; afterAdhkar: number }>;

/** Start times of an announcement set around the prayers (for one day's anchors). */
export function prayerStarts(a: Announcement, anchors: Anchors): number[] {
  const off = Math.max(0, a.offsetMin ?? 0) * MINUTE;
  const out: number[] = [];
  for (const p of a.prayers?.length ? a.prayers : (Object.keys(anchors) as PrayerKey[])) {
    const x = anchors[p];
    if (!x) continue;
    switch (a.anchor ?? 'afterAdhkar') {
      case 'beforeAdhan': out.push(x.adhan - off); break;
      case 'afterAdhan': out.push(x.adhan + off); break;
      case 'beforeIqamah': out.push(x.iqamah - off); break;
      default: out.push(x.afterAdhkar + off);
    }
  }
  return out;
}

export function activeAnnouncement(list: Announcement[] | undefined, now: number, anchors?: Anchors | null): ActiveAnnouncement | null {
  if (!list?.length) return null;
  const today = muscatDateKey(now);
  let best: ActiveAnnouncement | null = null;
  for (const a of list) {
    if (!a.enabled || !(a.durationMin > 0) || (a.kind === 'image' ? !a.image : !a.text.trim() && !a.title.trim())) continue;
    if (a.mode === 'prayer') {
      if (!anchors || !dayOk(a, today)) continue;
      for (const start of prayerStarts(a, anchors)) {
        const end = start + a.durationMin * MINUTE;
        if (now >= start && now < end && (!best || start > best.start)) best = { a, start, end, key: `${a.id}@${start}` };
      }
      continue;
    }
    for (const d of [addDays(today, -1), today]) { // a long announcement may continue past midnight
      if (!dayOk(a, d)) continue;
      for (const t of a.times) {
        const m = parseHHMM(t);
        if (m === null) continue;
        const start = muscatTimestamp(d, m), end = start + a.durationMin * MINUTE;
        if (now >= start && now < end && (!best || start > best.start)) best = { a, start, end, key: `${a.id}@${start}` };
      }
    }
  }
  return best;
}
