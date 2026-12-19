/** A mosque announcement, nearly full screen, the main screen still visible (blurred) around it. */
import type { Announcement } from '../../domain/types';

export function AnnouncementView({ a, preview }: { a: Announcement; preview?: boolean }) {
  return (
    <div className={`ann-overlay${preview ? ' is-preview' : ''}`} role="dialog" aria-label={a.title || 'إعلان'} data-testid="announcement">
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
