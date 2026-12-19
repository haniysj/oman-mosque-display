/** Which announcement (if any) is on screen now. Times are Muscat local time. */
import type { Announcement } from '../domain/types';
import { addDays, MINUTE, muscatDateKey, muscatTimestamp, parseHHMM, weekdayOf } from './time';

export interface ActiveAnnouncement { a: Announcement; start: number; end: number; key: string }

const dayOk = (a: Announcement, date: string) =>
  (!a.fromDate || date >= a.fromDate) && (!a.toDate || date <= a.toDate) &&
  (a.days === 'all' || (Array.isArray(a.days) && a.days.includes(weekdayOf(date))));

export function activeAnnouncement(list: Announcement[] | undefined, now: number): ActiveAnnouncement | null {
  if (!list?.length) return null;
  const today = muscatDateKey(now);
  let best: ActiveAnnouncement | null = null;
  for (const a of list) {
    if (!a.enabled || !(a.durationMin > 0) || (a.kind === 'image' ? !a.image : !a.text.trim() && !a.title.trim())) continue;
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
