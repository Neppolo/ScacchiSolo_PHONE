import type { InfoLine } from '../engine/uci';
import type { Color } from '../engine/uci';
import { winPercentFor } from '../analysis/winChance';
import type { BotProfile } from './profiles';
import { OPENING_VARIETY_MOVES, chooseManualMove, pickOpeningMove, type Candidate, type LegalMove } from './chooseMove';
import type { Rng } from './rng';

export interface SelectInput {
  profile: BotProfile;
  /** Linee del motore bot, la migliore per prima. */
  lines: readonly InfoLine[];
  /** Mossa "best" del motore, se c'è. */
  best: string | null;
  color: Color;
  legalMoves: readonly LegalMove[];
  mateInOne: string | null;
  /** Numero della mossa del bot in questa partita (1 = la prima). */
  botMoveNumber: number;
  rng: Rng;
}

/** Quante linee chiedere al motore: i bot nativi ne vogliono 3 solo nelle prime mosse (varietà d'apertura). */
export function linesToRequest(profile: BotProfile, botMoveNumber: number): number {
  if (profile.method === 'manual') return profile.multipv;
  return botMoveNumber <= OPENING_VARIETY_MOVES ? 3 : 1;
}

/** Sceglie la mossa del bot per qualunque profilo. Deterministico a parità di seme. */
export function selectBotMove(input: SelectInput): string {
  const { profile, lines, best, color, legalMoves, mateInOne, botMoveNumber, rng } = input;
  const candidates: Candidate[] = lines
    .filter((l) => l.pv[0])
    .map((l) => ({ uci: l.pv[0] as string, win: winPercentFor(l.score, color) }));

  if (profile.method === 'manual') {
    return chooseManualMove({ profile, candidates, legalMoves, mateInOne, rng });
  }
  const varied = pickOpeningMove(candidates, botMoveNumber, rng);
  const move = varied ?? best ?? legalMoves[0]?.uci;
  if (!move) throw new Error('Nessuna mossa legale');
  return move;
}
