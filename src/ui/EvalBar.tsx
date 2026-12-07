/** Barra della valutazione: la parte chiara è la probabilità di vittoria del Bianco. */
export function EvalBar({ whiteWin, orientation }: { whiteWin: number | null; orientation: 'w' | 'b' }) {
  const w = Math.min(100, Math.max(0, whiteWin ?? 50));
  const left = orientation === 'w' ? w : 100 - w;
  return (
    <div
      role="img"
      aria-label={`Bianco ${Math.round(w)}%`}
      data-testid="evalbar"
      style={{ height: 10, borderRadius: 5, overflow: 'hidden', background: '#111', display: 'flex' }}
    >
      <div style={{ width: `${left}%`, background: orientation === 'w' ? '#f5f5f5' : '#222', transition: 'width .3s' }} />
      <div style={{ flex: 1, background: orientation === 'w' ? '#222' : '#f5f5f5' }} />
    </div>
  );
}
