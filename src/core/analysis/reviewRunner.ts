import { Game, replay } from '../chess/game';
import { PRIORITY } from '../engine/enginePool';
import type { PositionAnalyzer } from './analyzer';
import { isSerious } from './classify';
import { reviewMove, type MoveReview, type PositionEval } from './review';

export interface ReviewRunOptions {
  /** Mosse UCI della partita intera. */
  moves: readonly string[];
  analyzer: Pick<PositionAnalyzer, 'get'>;
  /** Profondità per posizione (default 14). */
  depth?: number;
  /** Chiamata dopo ogni posizione analizzata. */
  onProgress?: (done: number, total: number) => void;
  /** Se presente, si aspetta qui prima di ogni posizione (pausa quando l'app non è visibile). */
  waitIfPaused?: () => Promise<void>;
  isCancelled?: () => boolean;
}

export class ReviewCancelled extends Error {
  constructor() {
    super('Revisione interrotta');
    this.name = 'ReviewCancelled';
  }
}

/**
 * Analizza una partita intera e giudica ogni mossa.
 * Le posizioni già in cache (analizzate dal coach durante la partita) non si rifanno.
 */
export async function runReview(opts: ReviewRunOptions): Promise<MoveReview[]> {
  const { moves, analyzer, depth = 14, onProgress, waitIfPaused, isCancelled } = opts;
  const { fens } = replay(moves);
  const outcome = Game.fromUci(moves).outcome();
  // L'ultima posizione di una partita finita (matto, patta) non ha mosse da analizzare.
  const toAnalyse = outcome ? fens.length - 1 : fens.length;
  const evals: PositionEval[] = [];

  for (let i = 0; i < toAnalyse; i++) {
    if (waitIfPaused) await waitIfPaused();
    if (isCancelled?.()) throw new ReviewCancelled();
    evals.push(await analyzer.get(fens[i]!, { depth, multipv: 2, priority: PRIORITY.review, minDepth: 10 }));
    onProgress?.(i + 1, toAnalyse);
  }

  const reviews: MoveReview[] = [];
  for (let ply = 1; ply <= moves.length; ply++) {
    const prev = reviews[ply - 2];
    const review = reviewMove({
      ply,
      moves: moves.slice(0, ply),
      fenBefore: fens[ply - 1]!,
      before: evals[ply - 1]!,
      after: evals[ply] ?? null,
      outcomeAfter: ply === moves.length ? outcome : null,
      opponentJustErred: !!prev && isSerious(prev.category),
    });
    if (review) reviews.push(review);
    else throw new Error(`Mossa ${ply} non giudicabile`);
  }
  return reviews;
}
