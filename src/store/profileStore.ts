import { create } from 'zustand';
import { loadMeta, saveMeta } from '../core/storage/db';
import { START_ELO, updateElo } from '../core/rating/playerElo';

interface Profile {
  elo: number;
  games: number;
}

interface ProfileState extends Profile {
  loaded: boolean;
  load(): Promise<void>;
  /** Aggiorna l'Elo stimato dopo una partita. Restituisce Elo prima e dopo. */
  recordResult(botElo: number, score: 0 | 0.5 | 1): { before: number; after: number };
  reset(): void;
}

export const useProfile = create<ProfileState>((set, get) => ({
  elo: START_ELO,
  games: 0,
  loaded: false,
  async load() {
    const p = await loadMeta<Profile>('playerElo');
    set({ elo: p?.elo ?? START_ELO, games: p?.games ?? 0, loaded: true });
  },
  recordResult(botElo, score) {
    const { elo, games } = get();
    const next = updateElo({ elo, gamesPlayed: games, botElo, score });
    set({ elo: next.elo, games: games + 1 });
    void saveMeta('playerElo', { elo: next.elo, games: games + 1 });
    return { before: elo, after: next.elo };
  },
  reset() {
    set({ elo: START_ELO, games: 0 });
    void saveMeta('playerElo', { elo: START_ELO, games: 0 });
  },
}));
