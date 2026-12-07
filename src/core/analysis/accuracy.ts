import { ACCURACY } from './constants';

/** Perdita in punti Win% tra la mossa migliore e quella giocata (mai negativa). */
export function winLoss(winBest: number, winAfter: number): number {
  return Math.max(0, winBest - winAfter);
}

/** Precisione di una mossa (0-100) data la perdita `d` in punti Win%. */
export function moveAccuracy(d: number): number {
  const x = Math.min(100, Math.max(0, d));
  const acc = ACCURACY.a * Math.exp(-ACCURACY.b * x) - ACCURACY.c;
  return Math.min(100, Math.max(0, acc));
}

/**
 * Precisione della partita: media tra media aritmetica e media armonica
 * delle precisioni delle mosse. La media pesata per volatilità di Lichess
 * è un miglioramento previsto in fase 6.
 * Restituisce null se non ci sono mosse.
 */
export function gameAccuracy(accuracies: readonly number[]): number | null {
  if (accuracies.length === 0) return null;
  const mean = accuracies.reduce((s, a) => s + a, 0) / accuracies.length;
  // Il pavimento a 0.1 evita la divisione per zero nella media armonica.
  const harmonic = accuracies.length / accuracies.reduce((s, a) => s + 1 / Math.max(a, 0.1), 0);
  return (mean + harmonic) / 2;
}

const stdDev = (xs: readonly number[]): number => {
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length);
};

export interface MoveAccuracy {
  /** Semimossa (1 = prima mossa del Bianco). */
  ply: number;
  accuracy: number;
}

/**
 * Precisione della partita come su Lichess: media pesata per la volatilità (le mosse giocate quando
 * la partita è agitata contano di più) mescolata con la media armonica.
 * `whiteWinAfter` = Win% del Bianco dopo ogni mossa della partita (la posizione iniziale, 50, si aggiunge qui).
 * Restituisce null se non ci sono mosse.
 */
export function weightedGameAccuracy(whiteWinAfter: readonly number[], moves: readonly MoveAccuracy[]): number | null {
  if (moves.length === 0) return null;
  const series = [50, ...whiteWinAfter];
  const size = Math.min(8, Math.max(2, Math.floor(series.length / 10)));
  const windows: number[][] = [];
  const first = series.slice(0, size);
  for (let i = 0; i < size - 2; i++) windows.push(first);
  for (let i = 0; i + size <= series.length; i++) windows.push(series.slice(i, i + size));
  const weights = windows.map((w) => Math.min(12, Math.max(0.5, stdDev(w))));

  let sum = 0;
  let total = 0;
  for (const m of moves) {
    const w = weights[m.ply - 1] ?? 0.5;
    sum += m.accuracy * w;
    total += w;
  }
  const weighted = sum / total;
  const harmonic = moves.length / moves.reduce((s, m) => s + 1 / Math.max(m.accuracy, 0.1), 0);
  return (weighted + harmonic) / 2;
}
