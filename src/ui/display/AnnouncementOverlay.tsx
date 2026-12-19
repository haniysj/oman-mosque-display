/** A mosque announcement, nearly full screen, the main screen still visible (blurred) around it. */
import { useEffect, useRef, useState } from 'react';
import type { Announcement } from '../../domain/types';

export function AnnouncementView({ a, preview, leaving }: { a: Announcement; preview?: boolean; leaving?: boolean }) {
  return (
    <div className={`ann-overlay${preview ? ' is-preview' : ''}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label={a.title || 'إعلان'} data-testid="announcement">
      <div className={`ann-card ann-${a.kind}`}>
        {a.kind === 'image'
          ? <img className="ann-img" src={a.image} alt={a.title || 'إعلان'} />
          : (
            <div className="ann-textwrap">
              <div className="ann-label">إعلان</div>
              {a.title && <div className="ann-title">{a.title}</div>}
              {a.text && <div className="ann-text">{a.text}</div>}
            </div>
          )}
      </div>
    </div>
  );
}

/** Shows the current announcement with a fade in, and keeps the last one for a fade out when it ends. */
export function AnnouncementLayer({ current, k }: { current: Announcement | null; k: string | null }) {
  const [shown, setShown] = useState<{ a: Announcement; k: string; leaving: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (current && k) {
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      if (!shown || shown.k !== k || shown.leaving) setShown({ a: current, k, leaving: false });
    } else if (shown && !shown.leaving) {
      setShown({ ...shown, leaving: true });
      timer.current = setTimeout(() => { setShown(null); timer.current = null; }, 900);
    }
  }, [current, k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return shown ? <AnnouncementView key={shown.k} a={shown.a} leaving={shown.leaving} /> : null;
}
