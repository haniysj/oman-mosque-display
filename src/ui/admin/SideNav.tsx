/**
 * The control panel's pages in a side menu (same behaviour as the English Practice portal, mirrored for Arabic):
 * - wide screens: a fixed panel beside the page, with icons and names;
 * - phones / tablets: a thin icon rail on the right that opens with its arrow,
 *   or by swiping right→left anywhere, and closes by swiping left→right, tapping outside, or choosing a page.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface NavItem { id: string; label: string; group: string; dot?: 'warn' | 'error' }

const RAIL_MQ = () => window.innerWidth < 1024;
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const I = (d: ReactNode) => <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden {...S}>{d}</svg>;
const ICONS: Record<string, ReactNode> = {
  cloud: I(<><path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12 3.5 3.5 0 0 0 6 19z" /><path d="M12 12v5M9.5 14.5 12 12l2.5 2.5" /></>),
  timetable: I(<><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18M8 14h2M14 14h2M8 18h2M14 18h2" /></>),
  mosqueTimes: I(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></>),
  iqamah: I(<><path d="M12 3c-3 2.5-5 4.6-5 7.5a5 5 0 0 0 10 0C17 7.6 15 5.5 12 3z" /><path d="M4 21h16M6 21v-5M18 21v-5" /></>),
  friday: I(<><path d="M4 21V11l8-6 8 6v10" /><path d="M9 21v-5a3 3 0 0 1 6 0v5" /><path d="M12 2v3" /></>),
  hijri: I(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />),
  mosqueHijri: I(<><path d="M17 14.5A6.5 6.5 0 0 1 9.5 7a6.5 6.5 0 1 0 7.5 7.5z" /><path d="M18 3v4M16 5h4" /></>),
  announcements: I(<><path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>),
  quiet: I(<><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4" /><path d="M14.5 8.5A3 3 0 1 1 11 12a2.4 2.4 0 0 0 3.5-3.5z" /></>),
  adhkar: I(<><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M8 7h6M8 11h6" /></>),
  display: I(<><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /><circle cx="12" cy="10.5" r="2.5" /></>),
  backup: I(<><path d="M12 3v12M7 10l5 5 5-5" /><path d="M5 21h14" /></>),
  password: I(<><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>),
  diagnostics: I(<path d="M3 12h4l3-8 4 16 3-8h4" />),
};

export function SideNav({ items, current, onPick }: { items: NavItem[]; current: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null), scrim = useRef<HTMLDivElement>(null);
  const openRef = useRef(open); openRef.current = open;

  useEffect(() => {
    type Sw = { x: number; y: number; t: number; open: boolean; mode: null | 'drag' | 'no'; dx: number; sc: Element | null };
    let sw: Sw | null = null;
    const railW = () => [52, Math.min(250, window.innerWidth * 0.72)];
    const hScroller = (el: Element | null) => { for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 2) { const o = getComputedStyle(n).overflowX; if (o === 'auto' || o === 'scroll') return n; } } return null; };
    const onStart = (e: TouchEvent) => {
      sw = null;
      if (!nav.current || !RAIL_MQ() || e.touches.length !== 1) return;
      const tg = e.target as Element;
      if (tg.closest('input[type="range"], textarea, select, [contenteditable="true"], [role="dialog"] [role="dialog"], .ann-overlay')) return;
      const t = e.touches[0];
      sw = { x: t.clientX, y: t.clientY, t: Date.now(), open: openRef.current, mode: null, dx: 0, sc: hScroller(tg) };
    };
    const onMove = (e: TouchEvent) => {
      if (!sw || sw.mode === 'no' || !nav.current) return;
      const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
      if (!sw.mode) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        const horiz = Math.abs(dx) > Math.abs(dy) * 1.3;
        const want = sw.open ? dx > 0 : dx < 0;                 // RTL: right→left opens, left→right closes
        const blocked = !sw.open && !!sw.sc && (sw.sc as HTMLElement).scrollLeft < 0; // let a wide table scroll back first
        sw.mode = horiz && want && !blocked ? 'drag' : 'no';
        if (sw.mode === 'no') return;
        sw.x = t.clientX; nav.current.classList.add('dragging'); scrim.current?.classList.add('on', 'dragging');
      }
      const [min, max] = railW(); sw.dx = t.clientX - sw.x;
      const w = Math.max(min, Math.min(max, (sw.open ? max : min) - sw.dx));
      nav.current.style.width = `${w}px`;
      nav.current.classList.toggle('open', w > min + (max - min) * 0.35);
      if (scrim.current) scrim.current.style.opacity = String((w - min) / (max - min));
    };
    const onEnd = () => {
      if (!sw || sw.mode !== 'drag') { sw = null; return; }
      const v = sw.dx / Math.max(1, Date.now() - sw.t), [min, max] = railW();
      const next = sw.open ? !(sw.dx > (max - min) * 0.3 || v > 0.35) : (sw.dx < -(max - min) * 0.3 || v < -0.35);
      if (nav.current) { nav.current.classList.remove('dragging'); nav.current.style.width = ''; nav.current.classList.toggle('open', next); }
      if (scrim.current) { scrim.current.classList.remove('dragging'); scrim.current.style.opacity = ''; scrim.current.classList.toggle('on', next); }
      setOpen(next); sw = null;
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onResize = () => { if (!RAIL_MQ()) setOpen(false); };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    document.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('touchstart', onStart); document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd); document.removeEventListener('touchcancel', onEnd);
      document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <>
      <nav ref={nav} className={`snav no-print${open ? ' open' : ''}`} aria-label="أقسام لوحة التحكم" data-testid="side-nav">
        <button type="button" className="snav-top" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="القائمة" data-testid="side-nav-toggle">
          <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden {...S} strokeWidth={2.3}><path d="m15 6-6 6 6 6" /></svg><span>القائمة</span>
        </button>
        {items.map((t, n) => (
          <div key={t.id} className="contents">
            {(n === 0 || t.group !== items[n - 1].group) && <div className="snav-group">{t.group}</div>}
            <button type="button" className="snav-item" style={{ ['--i' as string]: n }} title={t.label} aria-current={t.id === current ? 'page' : undefined}
              data-testid={`nav-${t.id}`} onClick={() => { onPick(t.id); setOpen(false); }}>
              {ICONS[t.id]}<span>{t.label}</span>
              {t.dot && <i className={`snav-dot ${t.dot}`} />}
            </button>
          </div>
        ))}
      </nav>
      <div ref={scrim} className={`snav-scrim no-print${open ? ' on' : ''}`} onClick={() => setOpen(false)} />
    </>
  );
}
