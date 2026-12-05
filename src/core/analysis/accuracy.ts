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
