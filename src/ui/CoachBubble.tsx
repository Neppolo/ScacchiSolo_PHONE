import { itCoach } from '../i18n/it';
import type { MoveReview } from '../core/analysis/review';

interface Props {
  review: MoveReview;
  /** Pulsanti opzionali (Riprova, Mostra la migliore). */
  children?: React.ReactNode;
}

/** Fumetto del coach: categoria e frase di spiegazione. */
export function CoachBubble({ review, children }: Props) {
  const cat = itCoach.categories[review.category];
  return (
    <div
      data-testid="coach"
      style={{ background: '#27323d', borderLeft: `5px solid ${cat.color}`, borderRadius: 10, padding: '8px 12px', display: 'grid', gap: 6 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          style={{ background: cat.color, color: '#fff', borderRadius: 999, minWidth: 28, height: 28, display: 'grid', placeItems: 'center', fontWeight: 800, padding: '0 6px' }}
        >
          {cat.symbol}
        </span>
        <strong>{cat.label}</strong>
      </div>
      <div data-testid="coach-text">{review.explanation}</div>
      {children && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{children}</div>}
    </div>
  );
}
