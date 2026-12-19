import { describe, expect, it } from 'vitest';
import { activeAnnouncement } from './announcements';
import { muscatTimestamp } from './time';
import type { Announcement } from '../domain/types';

const a = (p: Partial<Announcement> = {}): Announcement => ({ id: 'a', enabled: true, kind: 'text', title: 'محاضرة', text: 'بعد العشاء', image: '', times: ['20:00', '21:30'], days: 'all', fromDate: '', toDate: '', durationMin: 3, ...p });
const at = (d: string, t: string) => muscatTimestamp(d, +t.slice(0, 2) * 60 + +t.slice(3));

describe('announcements', () => {
  it('shows at each set time for its length', () => {
    expect(activeAnnouncement([a()], at('2026-12-19', '19:59'))).toBeNull();
    expect(activeAnnouncement([a()], at('2026-12-19', '20:00'))?.a.id).toBe('a');
    expect(activeAnnouncement([a()], at('2026-12-19', '20:02'))).not.toBeNull();
    expect(activeAnnouncement([a()], at('2026-12-19', '20:03'))).toBeNull();
    expect(activeAnnouncement([a()], at('2026-12-19', '21:31'))).not.toBeNull();
  });
  it('respects days, dates, fractions of a minute and switching off', () => {
    expect(activeAnnouncement([a({ days: [5] })], at('2026-12-19', '20:01'))).toBeNull(); // 19 Dec 2026 is a Saturday
    expect(activeAnnouncement([a({ days: [6] })], at('2026-12-19', '20:01'))).not.toBeNull();
    expect(activeAnnouncement([a({ fromDate: '2026-12-20' })], at('2026-12-19', '20:01'))).toBeNull();
    expect(activeAnnouncement([a({ durationMin: 0.5 })], at('2026-12-19', '20:00')))?.not.toBeNull();
    expect(activeAnnouncement([a({ durationMin: 0.5 })], at('2026-12-19', '20:01'))).toBeNull();
    expect(activeAnnouncement([a({ enabled: false })], at('2026-12-19', '20:01'))).toBeNull();
    expect(activeAnnouncement([a({ kind: 'image', image: '' })], at('2026-12-19', '20:01'))).toBeNull();
  });
  it('a long one continues past midnight', () => {
    expect(activeAnnouncement([a({ times: ['23:58'], durationMin: 5 })], at('2026-12-20', '00:01'))).not.toBeNull();
  });
});

describe('announcements around the prayers', () => {
  const anchors = { fajr: { adhan: 0, iqamah: 0, afterAdhkar: 0 }, dhuhr: { adhan: at('2026-12-19', '12:10'), iqamah: at('2026-12-19', '12:30'), afterAdhkar: at('2026-12-19', '12:45') },
    asr: { adhan: at('2026-12-19', '15:20'), iqamah: at('2026-12-19', '15:40'), afterAdhkar: at('2026-12-19', '15:55') }, maghrib: { adhan: 0, iqamah: 0, afterAdhkar: 0 }, isha: { adhan: 0, iqamah: 0, afterAdhkar: 0 } };
  const p = (x: Partial<Announcement>) => a({ mode: 'prayer', prayers: ['dhuhr', 'asr'], durationMin: 3, ...x });
  it('after the adhkar / before the iqamah / before & after the adhan', () => {
    expect(activeAnnouncement([p({ anchor: 'afterAdhkar', offsetMin: 0 })], at('2026-12-19', '12:46'), anchors)).not.toBeNull();
    expect(activeAnnouncement([p({ anchor: 'afterAdhkar', offsetMin: 0 })], at('2026-12-19', '12:44'), anchors)).toBeNull();
    expect(activeAnnouncement([p({ anchor: 'beforeIqamah', offsetMin: 10 })], at('2026-12-19', '15:31'), anchors)).not.toBeNull();
    expect(activeAnnouncement([p({ anchor: 'beforeAdhan', offsetMin: 5 })], at('2026-12-19', '12:06'), anchors)).not.toBeNull();
    expect(activeAnnouncement([p({ anchor: 'afterAdhan', offsetMin: 2 })], at('2026-12-19', '15:23'), anchors)).not.toBeNull();
  });
  it('only for the chosen prayers', () => {
    expect(activeAnnouncement([p({ anchor: 'afterAdhkar', prayers: ['asr'] })], at('2026-12-19', '12:46'), anchors)).toBeNull();
  });
});

describe('several moments, each with its own length', () => {
  const anchors = { fajr: { adhan: 0, iqamah: 0, afterAdhkar: 0 }, dhuhr: { adhan: at('2026-12-19', '12:10'), iqamah: at('2026-12-19', '12:30'), afterAdhkar: at('2026-12-19', '12:45') },
    asr: { adhan: 0, iqamah: 0, afterAdhkar: 0 }, maghrib: { adhan: 0, iqamah: 0, afterAdhkar: 0 }, isha: { adhan: 0, iqamah: 0, afterAdhkar: 0 } };
  const x = a({ mode: 'prayer', prayers: ['dhuhr'], slots: [{ anchor: 'beforeIqamah', offsetMin: 10, durationMin: 2 }, { anchor: 'afterAdhkar', offsetMin: 0, durationMin: 6 }] });
  it('before the iqamah for 2 min and after the adhkar for 6 min', () => {
    expect(activeAnnouncement([x], at('2026-12-19', '12:21'), anchors)).not.toBeNull();
    expect(activeAnnouncement([x], at('2026-12-19', '12:22'), anchors)).toBeNull();
    expect(activeAnnouncement([x], at('2026-12-19', '12:50'), anchors)).not.toBeNull();
    expect(activeAnnouncement([x], at('2026-12-19', '12:51'), anchors)).toBeNull();
  });
});
