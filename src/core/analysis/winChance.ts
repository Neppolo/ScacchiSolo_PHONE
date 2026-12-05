import { WIN_K } from './constants';
import { scoreForColor, type Color, type Score } from '../engine/uci';

/**
 * Probabilità di vittoria (0-100) per chi ha il tratto nel punteggio dato.
 * Matto a favore = 100, matto contro (o già matto) = 0.
 */
export function winPercent(score: Score): number {
  if ('mate' in score) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_K * score.cp)) - 1);
}

/** Win% di `color`, partendo da un punteggio dal punto di vista del Bianco. */
export function winPercentFor(whiteScore: Score, color: Color): number {
  return winPercent(scoreForColor(whiteScore, color));
}
