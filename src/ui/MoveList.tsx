import { useEffect, useRef } from 'react';
import { itCoach, itGame } from '../i18n/it';
import { sanItalian } from '../core/analysis/san';
import type { MoveReview } from '../core/analysis/review';

interface Props {
  sans: readonly string[];
  reviews: Record<number, MoveReview | undefined>;
  /** Semimossa selezionata (1 = prima), 0 = posizione iniziale. */
  selected?: number;
  onSelect?: (ply: number) => void;
}

function Cell({ ply, san, review, selected, onSelect }: { ply: number; san: string; review?: MoveReview; selected: boolean; onSelect?: (ply: number) => void }) {
  const cat = review ? itCoach.categories[review.category] : null;
  return (
    <button
      data-ply={ply}
      aria-current={selected}
      onClick={() => onSelect?.(ply)}
      disabled={!onSelect}
      style={{
        minHeight: 36,
        minWidth: 0,
        padding: '0 6px',
        textAlign: 'left',
        background: selected ? '#2f5d8a' : 'transparent',
        borderRadius: 6,
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        opacity: 1,
      }}
    >
      {sanItalian(san)}
      {cat && (
        <span style={{ color: cat.color, fontWeight: 800, fontSize: 12 }} title={cat.label}>
          {cat.symbol}
        </span>
      )}
    </button>
  );
}

/** Elenco delle mosse, con l'icona della categoria accanto a ogni mossa giudicata. */
export function MoveList({ sans, reviews, selected, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-ply="${selected ?? sans.length}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selected, sans.length]);

  const rows: number[] = [];
  for (let i = 0; i < sans.length; i += 2) rows.push(i);

  return (
    <div
      ref={ref}
      aria-label={itGame.play.moves}
      style={{ maxHeight: 132, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: '2px 6px', padding: 6, background: '#27323d', borderRadius: 10, fontVariantNumeric: 'tabular-nums', alignItems: 'center' }}
    >
      {rows.map((i) => (
        <div key={i} style={{ display: 'contents' }}>
          <span style={{ opacity: 0.6, paddingLeft: 4 }}>{i / 2 + 1}.</span>
          <Cell ply={i + 1} san={sans[i]!} review={reviews[i + 1]} selected={selected === i + 1} onSelect={onSelect} />
          {sans[i + 1] ? (
            <Cell ply={i + 2} san={sans[i + 1]!} review={reviews[i + 2]} selected={selected === i + 2} onSelect={onSelect} />
          ) : (
            <span />
          )}
        </div>
      ))}
    </div>
  );
}
