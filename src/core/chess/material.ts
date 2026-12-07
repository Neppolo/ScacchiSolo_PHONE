import { Chess, type PieceSymbol } from 'chess.js';
import type { Color } from '../engine/uci';

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Materiale del Bianco meno materiale del Nero, in punti (pedone 1, pezzi 3, torre 5, donna 9). */
export function materialBalance(fen: string): number {
  let total = 0;
  for (const row of new Chess(fen).board()) {
    for (const p of row) if (p) total += (p.color === 'w' ? 1 : -1) * PIECE_VALUE[p.type];
  }
  return total;
}

/** Bilancio dal punto di vista di `color`. */
export const balanceFor = (fen: string, color: Color): number => (color === 'w' ? 1 : -1) * materialBalance(fen);

export interface Capture {
  /** Posizione della mossa nella linea (0 = la prima). */
  index: number;
  /** Chi ha catturato. */
  by: Color;
  /** Pezzo catturato. */
  piece: PieceSymbol;
  /** Mossa in notazione standard (SAN). */
  san: string;
}

export interface LineResult {
  /** Fen finale. */
  fen: string;
  /** Mosse effettivamente giocate (si ferma alla prima illegale). */
  played: number;
  captures: Capture[];
}

/** Gioca fino a `maxPlies` mosse UCI da `fen` e riporta le catture. */
export function playLine(fen: string, uciMoves: readonly string[], maxPlies = 4): LineResult {
  const chess = new Chess(fen);
  const captures: Capture[] = [];
  let played = 0;
  for (const uci of uciMoves.slice(0, maxPlies)) {
    try {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
      if (m.captured) captures.push({ index: played, by: m.color, piece: m.captured, san: m.san });
      played++;
    } catch {
      break;
    }
  }
  return { fen: chess.fen(), played, captures };
}
