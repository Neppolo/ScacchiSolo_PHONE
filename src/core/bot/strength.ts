import type { BotProfile } from './profiles';

/** Limite minimo e massimo accettati da Stockfish per UCI_Elo. */
export const UCI_ELO_MIN = 1320;
export const UCI_ELO_MAX = 3190;

export interface UciOption {
  name: string;
  value: string | number | boolean;
}

/** Opzioni UCI da impostare sul motore bot prima di cercare. */
export function uciOptionsFor(profile: BotProfile): UciOption[] {
  if (profile.method === 'native') {
    const elo = Math.min(UCI_ELO_MAX, Math.max(UCI_ELO_MIN, profile.elo));
    return [
      { name: 'UCI_LimitStrength', value: true },
      { name: 'UCI_Elo', value: elo },
    ];
  }
  // manual e full: il motore gioca a piena forza, l'indebolimento (se c'è) è nostro.
  return [{ name: 'UCI_LimitStrength', value: false }];
}

/** Riga UCI per un'opzione. */
export function setOptionCommand(opt: UciOption): string {
  return `setoption name ${opt.name} value ${String(opt.value)}`;
}

export interface SearchLimit {
  depth?: number;
  movetimeMs?: number;
  multipv: number;
}

export function searchLimitFor(profile: BotProfile): SearchLimit {
  const limit: SearchLimit = { multipv: profile.multipv };
  if (profile.depth !== undefined) limit.depth = profile.depth;
  if (profile.movetimeMs !== undefined) limit.movetimeMs = profile.movetimeMs;
  return limit;
}

/** Comando "go" corrispondente a un limite di ricerca. */
export function goCommand(limit: SearchLimit): string {
  if (limit.depth !== undefined) return `go depth ${limit.depth}`;
  return `go movetime ${limit.movetimeMs ?? 500}`;
}
