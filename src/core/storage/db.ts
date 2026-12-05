import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/** Partita interrotta, salvata dopo ogni mossa. */
export interface SavedGame {
  /** Mosse UCI dalla posizione iniziale. */
  moves: string[];
  playerColor: 'w' | 'b';
  botId: string;
  seed: number;
  orientation: 'w' | 'b';
  updatedAt: number;
}

interface ScacchiDB extends DBSchema {
  games: { key: string; value: { id: string; createdAt: number } & Record<string, unknown> };
  engineCache: { key: string; value: { key: string; lines: unknown; savedAt: number } };
  meta: { key: string; value: unknown };
}

export const DB_NAME = 'scacchi-solo';
export const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<ScacchiDB>> | null = null;

/** Apre il database. Ogni modifica allo schema alza DB_VERSION e aggiunge una migrazione qui. */
function getDb(): Promise<IDBPDatabase<ScacchiDB>> {
  dbPromise ??= openDB<ScacchiDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('games', { keyPath: 'id' });
        db.createObjectStore('engineCache', { keyPath: 'key' });
        db.createObjectStore('meta');
      }
    },
  });
  return dbPromise;
}

const CURRENT_GAME = 'currentGame';

const isSavedGame = (v: unknown): v is SavedGame => {
  if (typeof v !== 'object' || v === null) return false;
  const g = v as Partial<SavedGame>;
  return (
    Array.isArray(g.moves) &&
    (g.playerColor === 'w' || g.playerColor === 'b') &&
    typeof g.botId === 'string' &&
    typeof g.seed === 'number'
  );
};

export async function saveCurrentGame(game: SavedGame): Promise<void> {
  try {
    await (await getDb()).put('meta', game, CURRENT_GAME);
  } catch {
    // Salvataggio non riuscito (spazio, modalità privata): la partita continua comunque.
  }
}

export async function loadCurrentGame(): Promise<SavedGame | null> {
  try {
    const value = await (await getDb()).get('meta', CURRENT_GAME);
    return isSavedGame(value) ? value : null;
  } catch {
    return null;
  }
}

export async function clearCurrentGame(): Promise<void> {
  try {
    await (await getDb()).delete('meta', CURRENT_GAME);
  } catch {
    // niente da cancellare
  }
}
