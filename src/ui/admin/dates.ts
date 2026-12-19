/** Dates in the control panel are always shown day/month/year: 19/12/2026. */
const MUSCAT = 'Asia/Muscat';
const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-19" → "19/12/2026" (any other text is returned as it is). */
export function dmy(key: string | null | undefined): string {
  if (!key) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.slice(0, 10));
  return m && key.length === 10 ? `${m[3]}/${m[2]}/${m[1]}` : key;
}

/** A timestamp (ISO) → "19/12/2026" in Muscat time; withTime adds "08:15". */
export function dmyAt(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(+d)) return '—';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: MUSCAT, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year}${withTime ? ` ${p.hour}:${p.minute}` : ''}`;
}

/** "19/12/2026" (or 19-12-2026, 19.12.26, Arabic digits) → "2026-12-19"; null if not a real date. */
export function parseDmy(text: string): string | null {
  const t = text.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).trim();
  const m = /^(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3], mo = +m[2], d = +m[1];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
