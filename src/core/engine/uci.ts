/** Punteggio UCI: centipedoni oppure matto in N semimosse (mai un numero finto). */
export type Score = { cp: number } | { mate: number };

export type Color = 'w' | 'b';

export interface InfoLine {
  depth: number;
  multipv: number;
  /** Sempre dal punto di vista del Bianco. */
  score: Score;
  pv: string[];
}

export interface BestMove {
  /** null quando UCI risponde "(none)" (posizione senza mosse). */
  best: string | null;
  ponder: string | null;
}

/** Inverte il punto di vista di un punteggio. */
export function flipScore(score: Score): Score {
  return 'mate' in score ? { mate: -score.mate } : { cp: -score.cp };
}

/** Da punto di vista del Bianco a punto di vista di `color`. */
export function scoreForColor(whiteScore: Score, color: Color): Score {
  return color === 'w' ? whiteScore : flipScore(whiteScore);
}

/**
 * Legge una riga "info ..." del motore.
 * UCI dà il punteggio dal punto di vista di chi muove: qui lo portiamo al Bianco.
 * Restituisce null per righe senza punteggio, con limiti (lowerbound/upperbound)
 * o senza variante principale.
 */
export function parseInfoLine(line: string, sideToMove: Color): InfoLine | null {
  const t = line.trim().split(/\s+/);
  if (t[0] !== 'info' || t[1] === 'string') return null;

  let depth: number | undefined;
  let multipv = 1;
  let score: Score | undefined;
  let bounded = false;
  let pv: string[] = [];

  for (let i = 1; i < t.length; i++) {
    const token = t[i];
    if (token === 'depth') {
      depth = parseInt(t[++i] ?? '', 10);
    } else if (token === 'multipv') {
      multipv = parseInt(t[++i] ?? '', 10);
    } else if (token === 'score') {
      const kind = t[++i];
      const value = parseInt(t[++i] ?? '', 10);
      if (Number.isNaN(value)) return null;
      if (kind === 'cp') score = { cp: value };
      else if (kind === 'mate') score = { mate: value };
      const next = t[i + 1];
      if (next === 'lowerbound' || next === 'upperbound') {
        bounded = true;
        i++;
      }
    } else if (token === 'pv') {
      pv = t.slice(i + 1);
      break;
    }
  }

  if (depth === undefined || Number.isNaN(depth) || Number.isNaN(multipv)) return null;
  if (!score || bounded || pv.length === 0) return null;

  return { depth, multipv, score: scoreForColor(score, sideToMove), pv };
}

/** Legge una riga "bestmove ...". */
export function parseBestMove(line: string): BestMove | null {
  const m = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/.exec(line.trim());
  if (!m) return null;
  const best = m[1] ?? null;
  return { best: best === '(none)' ? null : best, ponder: m[2] ?? null };
}
