import { Chess, type Move } from 'chess.js';
import type { Color } from '../engine/uci';
import type { LegalMove } from '../bot/chooseMove';

export type Termination = 'matto' | 'stallo' | 'ripetizione' | 'cinquanta' | 'materiale' | 'abbandono';
export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export interface Outcome {
  result: GameResult;
  termination: Termination;
}

export interface MoveInfo {
  san: string;
  uci: string;
  from: string;
  to: string;
  captured: boolean;
  check: boolean;
}

const uciOf = (m: Move) => `${m.from}${m.to}${m.promotion ?? ''}`;

const infoOf = (m: Move): MoveInfo => ({
  san: m.san,
  uci: uciOf(m),
  from: m.from,
  to: m.to,
  captured: m.isCapture() || m.isEnPassant(),
  check: m.san.includes('+') || m.san.includes('#'),
});

/** Wrapper di chess.js: la partita è sempre una lista di mosse UCI a partire dalla posizione iniziale. */
export class Game {
  private chess: Chess;

  /** Partita nuova, oppure da una posizione (per "Riprova da qui"). */
  constructor(fen?: string) {
    this.chess = new Chess(fen);
  }

  /** Ricostruisce una partita da mosse UCI. Lancia un errore se una mossa non è legale. */
  static fromUci(moves: readonly string[]): Game {
    const game = new Game();
    for (const uci of moves) {
      if (!game.moveUci(uci)) throw new Error(`Mossa non valida: ${uci}`);
    }
    return game;
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get ply(): number {
    return this.chess.history().length;
  }

  get uciMoves(): string[] {
    return this.chess.history({ verbose: true }).map(uciOf);
  }

  get history(): MoveInfo[] {
    return this.chess.history({ verbose: true }).map(infoOf);
  }

  get lastMove(): MoveInfo | null {
    return this.history.at(-1) ?? null;
  }

  get inCheck(): boolean {
    return this.chess.inCheck();
  }

  get pgn(): string {
    return this.chess.pgn();
  }

  /** Mossa con coordinate; `promotion` è q, r, b o n. Restituisce null se illegale. */
  move(from: string, to: string, promotion?: string): MoveInfo | null {
    try {
      const m = this.chess.move({ from, to, promotion });
      return infoOf(m);
    } catch {
      return null;
    }
  }

  moveUci(uci: string): MoveInfo | null {
    return this.move(uci.slice(0, 2), uci.slice(2, 4), uci.slice(4, 5) || undefined);
  }

  undo(plies = 1): void {
    for (let i = 0; i < plies; i++) this.chess.undo();
  }

  /** Caselle di arrivo legali dal pezzo su `square`. */
  targetsFrom(square: string): string[] {
    const moves = this.chess.moves({ square: square as never, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  }

  /** Vero se la mossa from→to è una promozione (serve la scelta del pezzo). */
  isPromotion(from: string, to: string): boolean {
    return this.chess.moves({ square: from as never, verbose: true }).some((m) => m.to === to && m.promotion);
  }

  /** Mosse legali nel formato che serve al bot. */
  legalMoves(): LegalMove[] {
    return this.chess.moves({ verbose: true }).map((m) => ({
      uci: uciOf(m),
      isCapture: m.isCapture() || m.isEnPassant(),
      isCheck: m.san.includes('+') || m.san.includes('#'),
    }));
  }

  /** Mossa UCI che dà matto subito, se esiste. */
  mateInOne(): string | null {
    const m = this.chess.moves({ verbose: true }).find((x) => x.san.endsWith('#'));
    return m ? uciOf(m) : null;
  }

  /** Casella del re di `color` (per evidenziare lo scacco). */
  kingSquare(color: Color): string | null {
    for (const row of this.chess.board()) {
      for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
    }
    return null;
  }

  /** Esito se la partita è finita, altrimenti null. */
  outcome(): Outcome | null {
    const c = this.chess;
    if (c.isCheckmate()) {
      // Chi deve muovere ha preso matto.
      return { result: c.turn() === 'w' ? '0-1' : '1-0', termination: 'matto' };
    }
    if (c.isStalemate()) return { result: '1/2-1/2', termination: 'stallo' };
    if (c.isInsufficientMaterial()) return { result: '1/2-1/2', termination: 'materiale' };
    if (c.isThreefoldRepetition()) return { result: '1/2-1/2', termination: 'ripetizione' };
    if (c.isDrawByFiftyMoves()) return { result: '1/2-1/2', termination: 'cinquanta' };
    return null;
  }
}

/** Esito per abbandono di `loser`. */
export function resignation(loser: Color): Outcome {
  return { result: loser === 'w' ? '0-1' : '1-0', termination: 'abbandono' };
}

/** Posizioni (fen) e mosse SAN di una partita: `fens[i]` è la posizione dopo `i` semimosse. */
export function replay(uciMoves: readonly string[]): { fens: string[]; sans: string[] } {
  const chess = new Chess();
  const fens = [chess.fen()];
  const sans: string[] = [];
  for (const uci of uciMoves) {
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
    sans.push(m.san);
    fens.push(chess.fen());
  }
  return { fens, sans };
}

export interface PgnMeta {
  white: string;
  black: string;
  date: Date;
  result: Outcome['result'] | '*';
  event?: string;
}

/** PGN completo della partita, con le intestazioni standard. */
export function buildPgn(uciMoves: readonly string[], meta: PgnMeta): string {
  const chess = new Chess();
  for (const uci of uciMoves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
  }
  const d = meta.date;
  const pad = (n: number) => String(n).padStart(2, '0');
  chess.setHeader('Event', meta.event ?? 'Scacchi Solo');
  chess.setHeader('Site', 'Scacchi Solo');
  chess.setHeader('Date', `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`);
  chess.setHeader('White', meta.white);
  chess.setHeader('Black', meta.black);
  chess.setHeader('Result', meta.result);
  return chess.pgn();
}
