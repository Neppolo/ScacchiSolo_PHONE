import { Chess, type PieceSymbol } from 'chess.js';
import type { Color } from '../engine/uci';
import { itCoach } from '../../i18n/it';
import { PIECE_VALUE, playLine } from '../chess/material';
import type { Category } from './classify';
import type { PositionEval } from './review';
import { sanItalian } from './san';

export interface ExplainInput {
  category: Category;
  mover: Color;
  fenBefore: string;
  fenAfter: string;
  uci: string;
  bestUci: string | null;
  bestSan: string | null;
  before: PositionEval;
  after: PositionEval | null;
  loss: number;
  openingName: string | null;
}

const LOSS_CATEGORIES: Category[] = ['imprecisione', 'occasione_persa', 'errore', 'svista'];

/** Matto contro/a favore di `color` come numero di mosse, o null. Punteggi dal punto di vista del Bianco. */
function mateFor(eval_: PositionEval | null, color: Color): number | null {
  const score = eval_?.lines[0]?.score;
  if (!score || !('mate' in score) || score.mate === 0) return null;
  const forColor = color === 'w' ? score.mate : -score.mate;
  return forColor;
}

const san = (s: string) => sanItalian(s);

/** Frase di spiegazione, a regole fisse. La prima regola vera vince; senza certezza, frase generica. */
export function explainMove(input: ExplainInput): string {
  const T = itCoach.explain;
  const { category, mover, before, after, bestSan, uci, bestUci } = input;
  const other: Color = mover === 'w' ? 'b' : 'w';
  const isBest = bestUci === uci;
  const label = itCoach.categories[category].label;

  if (!isBest) {
    // 1. Hai concesso un matto.
    const afterMate = mateFor(after, mover);
    if (afterMate !== null && afterMate < 0) {
      const beforeMate = mateFor(before, mover);
      if (!(beforeMate !== null && beforeMate < 0)) {
        return T.concededMate(other === 'w' ? itCoach.white : itCoach.black, Math.abs(afterMate));
      }
    }
    // 2. Avevi un matto.
    const beforeMate = mateFor(before, mover);
    if (beforeMate !== null && beforeMate > 0 && bestSan && !(afterMate !== null && afterMate > 0)) {
      return T.missedMate(beforeMate, san(bestSan));
    }
  }

  if (!isBest && LOSS_CATEGORIES.includes(category)) {
    // 3. Perdi materiale: si gioca la variante dell'avversario per 4 semimosse.
    const reply = after?.lines[0]?.pv ?? [];
    if (reply.length > 0) {
      const line = playLine(input.fenAfter, reply, 4);
      let lost = 0;
      let won = 0;
      let biggest: { piece: PieceSymbol; san: string } | null = null;
      for (const c of line.captures) {
        if (c.by === other) {
          lost += PIECE_VALUE[c.piece];
          if (!biggest || PIECE_VALUE[c.piece] > PIECE_VALUE[biggest.piece]) biggest = { piece: c.piece, san: c.san };
        } else {
          won += PIECE_VALUE[c.piece];
        }
      }
      if (biggest && lost - won >= 1) {
        const p = itCoach.pieces[biggest.piece];
        return T.losePiece(p.article, p.name, san(biggest.san));
      }
    }

    // 4. Non catturi: la mossa migliore vinceva materiale.
    if (bestUci && bestSan) {
      const best = new Chess(input.fenBefore).move({
        from: bestUci.slice(0, 2),
        to: bestUci.slice(2, 4),
        promotion: bestUci.slice(4, 5) || undefined,
      });
      const pv = before.lines[0]?.pv ?? [];
      if (best.captured) {
        const line = playLine(input.fenBefore, pv, 4);
        let gain = 0;
        for (const c of line.captures) gain += (c.by === mover ? 1 : -1) * PIECE_VALUE[c.piece];
        if (gain >= 2 && PIECE_VALUE[best.captured] >= 3) {
          const p = itCoach.pieces[best.captured];
          return T.missCapture(p.definite, p.name, san(bestSan));
        }
      }
    }
  }

  // 5. Frase generica per categoria.
  switch (category) {
    case 'libro':
      return T.libro(input.openingName);
    case 'brillante':
      return T.brillante;
    case 'grande':
      return T.grande;
    case 'migliore':
      return T.migliore;
    case 'eccellente':
      return T.eccellente;
    default:
      return T.best(label, bestSan && !isBest ? san(bestSan) : null);
  }
}
