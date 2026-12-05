import { THRESHOLDS } from './constants';
import { winLoss } from './accuracy';

export type Category =
  | 'libro'
  | 'brillante'
  | 'grande'
  | 'migliore'
  | 'eccellente'
  | 'buona'
  | 'imprecisione'
  | 'occasione_persa'
  | 'errore'
  | 'svista';

/** Tutto ciò che serve per giudicare una mossa. Win% dal punto di vista di chi muove. */
export interface MoveContext {
  /** Semimossa (1 = prima mossa del Bianco). */
  ply: number;
  /** Win% della linea migliore del motore prima della mossa. */
  winBest: number;
  /** Win% dopo la mossa giocata. */
  winAfter: number;
  /** La mossa giocata è la prima linea del motore. */
  isBest: boolean;
  /** Win% della seconda linea; null se il motore ne ha vista una sola. */
  winSecond: number | null;
  /** Materiale sacrificato dalla mossa, in punti (0 se nessuno). */
  sacrificedMaterial: number;
  /** La mossa è nell'elenco delle aperture. */
  inBook: boolean;
  /** L'ultima mossa dell'avversario era un Errore o una Svista. */
  opponentJustErred: boolean;
}

/** Perdita in punti Win% della mossa giocata. */
export function lossOf(ctx: Pick<MoveContext, 'isBest' | 'winBest' | 'winAfter'>): number {
  return ctx.isBest ? 0 : winLoss(ctx.winBest, ctx.winAfter);
}

/**
 * Categoria della mossa. Le regole si valutano dall'alto in basso, vince la prima vera.
 *
 * "Occasione persa" richiede anche che l'avversario avesse appena sbagliato:
 * senza questo, ogni svista di chi sta vincendo sarebbe un'occasione persa.
 */
export function classifyMove(ctx: MoveContext): Category {
  const T = THRESHOLDS;
  const loss = lossOf(ctx);

  if (ctx.inBook && ctx.ply <= T.bookMaxPly) return 'libro';

  if (
    loss <= T.excellentMax &&
    ctx.sacrificedMaterial >= T.brilliantMinSacrifice &&
    ctx.winBest < T.brilliantMaxWinBefore
  ) {
    return 'brillante';
  }

  if (ctx.isBest && ctx.winSecond !== null && ctx.winBest - ctx.winSecond >= T.greatGap) {
    return 'grande';
  }

  if (ctx.isBest) return 'migliore';
  if (loss <= T.excellentMax) return 'eccellente';
  if (loss <= T.goodMax) return 'buona';
  if (loss <= T.inaccuracyMax) return 'imprecisione';

  if (ctx.winBest >= T.missMinWinBefore && ctx.opponentJustErred) return 'occasione_persa';

  if (loss <= T.mistakeMax) return 'errore';
  return 'svista';
}

/** Categorie che il coach segnala come sbagli gravi (frecce rosse, Riprova). */
export function isSerious(category: Category): boolean {
  return category === 'errore' || category === 'svista';
}
