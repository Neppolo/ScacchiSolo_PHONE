import type { BotProfile } from './profiles';
import { pickWeighted, type Rng } from './rng';

/** Una linea vista dal motore bot, Win% dal punto di vista di chi muove, migliore per prima. */
export interface Candidate {
  uci: string;
  win: number;
}

export interface LegalMove {
  uci: string;
  isCapture: boolean;
  isCheck: boolean;
}

export interface ManualInput {
  profile: BotProfile;
  candidates: readonly Candidate[];
  legalMoves: readonly LegalMove[];
  /** Mossa che dà matto in 1, se esiste. */
  mateInOne: string | null;
  rng: Rng;
}

/** Elo minimo da cui il bot gioca sempre il matto in 1. */
const MATE_IN_ONE_FROM_ELO = 800;

/** Una mossa legale a caso, con preferenza per catture e scacchi (sbaglia come un principiante). */
export function randomLegalMove(legalMoves: readonly LegalMove[], rng: Rng): string {
  const weights = legalMoves.map((m) => (m.isCapture || m.isCheck ? 3 : 1));
  const move = legalMoves[pickWeighted(weights, rng)];
  if (!move) throw new Error('Nessuna mossa legale');
  return move.uci;
}

/** Scelta della mossa per i bot "manual" (sotto 1320 Elo). */
export function chooseManualMove(input: ManualInput): string {
  const { profile, candidates, legalMoves, mateInOne, rng } = input;
  if (legalMoves.length === 0) throw new Error('Nessuna mossa legale');

  if (mateInOne && profile.elo >= MATE_IN_ONE_FROM_ELO) return mateInOne;

  if (rng() < profile.randomMoveProb) return randomLegalMove(legalMoves, rng);

  const best = candidates[0];
  if (!best) return randomLegalMove(legalMoves, rng);

  const t = Math.max(profile.temperature, 0.01);
  const weights = candidates.map((c) => Math.exp(-Math.max(0, best.win - c.win) / t));
  const chosen = candidates[pickWeighted(weights, rng)];
  return (chosen ?? best).uci;
}

/** Numero massimo di mosse del bot in cui si varia l'apertura. */
export const OPENING_VARIETY_MOVES = 6;
const VARIETY_MAX_LOSS = 3;
const VARIETY_MAX_LINES = 3;

/**
 * Nelle prime mosse del bot sceglie tra le prime 3 linee se perdono meno di 3 punti Win%,
 * così le partite non si ripetono. Dopo `OPENING_VARIETY_MOVES` gioca la prima linea.
 */
export function pickOpeningMove(candidates: readonly Candidate[], botMoveNumber: number, rng: Rng): string | null {
  const best = candidates[0];
  if (!best) return null;
  if (botMoveNumber > OPENING_VARIETY_MOVES) return best.uci;
  const pool = candidates.slice(0, VARIETY_MAX_LINES).filter((c) => best.win - c.win < VARIETY_MAX_LOSS);
  const chosen = pool[Math.floor(rng() * pool.length)];
  return (chosen ?? best).uci;
}

/** Attesa "umana" prima di muovere: tra 400 e 1500 ms. */
export function humanDelayMs(rng: Rng): number {
  return Math.round(400 + rng() * 1100);
}
