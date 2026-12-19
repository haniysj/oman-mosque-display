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
