import { Chess } from 'chess.js';

const LETTERS: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };

/** Mossa SAN con le lettere italiane dei pezzi: Re R, Donna D, Torre T, Alfiere A, Cavallo C. */
export function sanItalian(san: string): string {
  const first = san[0];
  let out = first && LETTERS[first] ? LETTERS[first] + san.slice(1) : san;
  out = out.replace(/=([QRBN])/, (_m, p: string) => `=${LETTERS[p] ?? p}`);
  return out;
}

/** SAN (standard) di una mossa UCI in una posizione, o null se illegale. */
export function uciToSan(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined }).san;
  } catch {
    return null;
  }
}

/** Fen dopo una mossa UCI, o null se illegale. */
export function fenAfter(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });
    return c.fen();
  } catch {
    return null;
  }
}
