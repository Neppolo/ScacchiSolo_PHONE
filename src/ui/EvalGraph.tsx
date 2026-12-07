import { itCoach, itScreens } from '../i18n/it';
import type { MoveReview } from '../core/analysis/review';

interface Props {
  /** Una per ogni mossa, in ordine; la posizione iniziale vale 50. */
  reviews: readonly MoveReview[];
  selected: number;
  onSelect: (ply: number) => void;
}

const W = 300;
const H = 100;

/** Grafico SVG della probabilità di vittoria del Bianco, toccabile. */
export function EvalGraph({ reviews, selected, onSelect }: Props) {
  const n = reviews.length;
  const values = [50, ...reviews.map((r) => r.whiteWinAfter)];
  const x = (i: number) => (n === 0 ? 0 : (i / n) * W);
  const y = (v: number) => H - (v / 100) * H;
  const line = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `0,${H} ${line} ${W},${H}`;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSelect(Math.round(frac * n));
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={itScreens.review.graph}
      data-testid="graph"
      onPointerDown={pick}
      onPointerMove={(e) => e.buttons === 1 && pick(e)}
      style={{ width: '100%', height: 90, background: '#27323d', borderRadius: 10, touchAction: 'none' }}
      preserveAspectRatio="none"
    >
      <rect x="0" y="0" width={W} height={H / 2} fill="#1a2128" />
      <polygon points={area} fill="rgba(240,240,240,0.85)" />
      <polyline points={line} fill="none" stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="#888" strokeWidth="0.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      {reviews.map((r, i) =>
        r.category === 'errore' || r.category === 'svista' || r.category === 'occasione_persa' ? (
          <circle key={r.ply} cx={x(i + 1)} cy={y(r.whiteWinAfter)} r="2.5" fill={itCoach.categories[r.category].color} />
        ) : null,
      )}
      <line x1={x(selected)} x2={x(selected)} y1="0" y2={H} stroke="#7fb3e6" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
