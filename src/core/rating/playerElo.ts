export const START_ELO = 800;
const PROVISIONAL_GAMES = 20;

/** Punteggio atteso (0-1) del giocatore contro un avversario. */
export function expectedScore(playerElo: number, opponentElo: number): number {
  return 1 / (1 + 10 ** ((opponentElo - playerElo) / 400));
}

/** K = 40 per le prime 20 partite, poi 20. */
export function kFactor(gamesPlayed: number): number {
  return gamesPlayed < PROVISIONAL_GAMES ? 40 : 20;
}

export interface EloUpdate {
  elo: number;
  delta: number;
}

/** Nuovo Elo stimato. `score` vale 1 (vittoria), 0.5 (patta) o 0 (sconfitta). */
export function updateElo(args: { elo: number; gamesPlayed: number; botElo: number; score: 0 | 0.5 | 1 }): EloUpdate {
  const delta = Math.round(kFactor(args.gamesPlayed) * (args.score - expectedScore(args.elo, args.botElo)));
  return { elo: args.elo + delta, delta };
}
