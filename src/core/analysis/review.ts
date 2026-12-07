import type { Color, InfoLine } from '../engine/uci';
import type { Outcome } from '../chess/game';
import { balanceFor, playLine } from '../chess/material';
import { isBookSequence, openingName } from '../chess/openings';
import { classifyMove, lossOf, type Category } from './classify';
import { explainMove } from './explain';
import { fenAfter, uciToSan } from './san';
import { winPercentFor } from './winChance';

/** Analisi di una posizione: linee del motore, punteggi dal punto di vista del Bianco. */
export interface PositionEval {
  fen: string;
  /** Profondità raggiunta dalla prima linea. */
  depth: number;
  lines: InfoLine[];
}

export interface MoveReview {
  /** 1 = prima mossa del Bianco. */
  ply: number;
  by: Color;
  uci: string;
  /** SAN standard (la visualizzazione usa `sanItalian`). */
  san: string;
  category: Category;
  /** Win% di chi ha mosso: linea migliore prima della mossa, e dopo la mossa giocata. */
  winBefore: number;
  winAfter: number;
  /** Win% del Bianco dopo la mossa (per il grafico). */
  whiteWinAfter: number;
  loss: number;
  bestUci: string | null;
  bestSan: string | null;
  /** Variante migliore (UCI) dalla posizione prima della mossa. */
  pv: string[];
  /** Miglior risposta dell'avversario dopo la mossa giocata (la "minaccia"), se nota. */
  threatUci: string | null;
  explanation: string;
}

export interface ReviewInput {
  ply: number;
  /** Mosse UCI dall'inizio fino a questa inclusa. */
  moves: readonly string[];
  fenBefore: string;
  before: PositionEval;
  after: PositionEval | null;
  /** Esito della partita dopo questa mossa, se è finita. */
  outcomeAfter: Outcome | null;
  opponentJustErred: boolean;
}

const sideOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

/** Win% (di `mover`) dopo la mossa, dalla posizione successiva o dall'esito. */
function winAfterOf(input: ReviewInput, mover: Color, played: string): number | null {
  const { after, outcomeAfter, before } = input;
  if (outcomeAfter) {
    if (outcomeAfter.result === '1/2-1/2') return 50;
    const whiteWins = outcomeAfter.result === '1-0';
    return whiteWins === (mover === 'w') ? 100 : 0;
  }
  const line = after?.lines[0];
  if (line) return winPercentFor(line.score, mover);
  // Senza analisi della posizione dopo: se la mossa è una delle linee viste prima, si usa quella.
  const same = before.lines.find((l) => l.pv[0] === played);
  return same ? winPercentFor(same.score, mover) : null;
}

/** Giudica una mossa. Restituisce null se mancano le analisi per farlo. */
export function reviewMove(input: ReviewInput): MoveReview | null {
  const { ply, moves, fenBefore, before, after, opponentJustErred } = input;
  const uci = moves[ply - 1];
  const first = before.lines[0];
  if (!uci || !first) return null;

  const mover = sideOf(fenBefore);
  const san = uciToSan(fenBefore, uci);
  if (!san) return null;

  const winBefore = winPercentFor(first.score, mover);
  const winAfter = winAfterOf(input, mover, uci);
  if (winAfter === null) return null;

  const bestUci = first.pv[0] ?? null;
  const isBest = bestUci === uci;
  const second = before.lines[1];
  const winSecond = second ? winPercentFor(second.score, mover) : null;

  // Materiale sacrificato: bilancio prima contro bilancio dopo la linea del motore (la mossa + 4 semimosse).
  let sacrificed = 0;
  const reply = after?.lines[0]?.pv ?? [];
  if (!isBest || winSecond !== null) {
    const line = playLine(fenBefore, [uci, ...reply], 5);
    sacrificed = Math.max(0, balanceFor(fenBefore, mover) - balanceFor(line.fen, mover));
  }

  const ctx = {
    ply,
    winBest: winBefore,
    winAfter,
    isBest,
    winSecond,
    sacrificedMaterial: sacrificed,
    inBook: isBookSequence(moves.slice(0, ply)),
    opponentJustErred,
  };
  const category = classifyMove(ctx);
  const loss = lossOf(ctx);
  const bestSan = bestUci ? uciToSan(fenBefore, bestUci) : null;
  const afterFen = fenAfter(fenBefore, uci) ?? fenBefore;

  const explanation = explainMove({
    category,
    mover,
    fenBefore,
    fenAfter: afterFen,
    uci,
    bestUci,
    bestSan,
    before,
    after,
    loss,
    openingName: category === 'libro' ? openingName(moves.slice(0, ply)) : null,
  });

  return {
    ply,
    by: mover,
    uci,
    san,
    category,
    winBefore,
    winAfter,
    whiteWinAfter: mover === 'w' ? winAfter : 100 - winAfter,
    loss,
    bestUci,
    bestSan,
    pv: first.pv,
    threatUci: after?.lines[0]?.pv[0] ?? null,
    explanation,
  };
}
