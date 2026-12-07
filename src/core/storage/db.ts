import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Outcome } from '../chess/game';
import type { MoveReview, PositionEval } from '../analysis/review';

/** Partita interrotta, salvata dopo ogni mossa. */
export interface SavedGame {
  /** Mosse UCI dalla posizione iniziale. */
  moves: string[];
  playerColor: 'w' | 'b';
  botId: string;
  seed: number;
  orientation: 'w' | 'b';
  assisted?: boolean;
  updatedAt: number;
}

/** Una mossa di una partita salvata. */
export interface MoveRecord {
  uci: string;
  san: string;
  fenAfter: string;
  review?: MoveReview;
}

/** Una partita finita, salvata nello storico. */
export interface GameRecord {
  id: string;
  createdAt: number;
  botId: string;
  botElo: number;
  playerColor: 'w' | 'b';
  result: Outcome['result'];
  termination: Outcome['termination'];
  pgn: string;
  seed: number;
  moves: MoveRecord[];
  /** Precisione in % (null finché la partita non è analizzata). */
  accuracy: { player: number | null; bot: number | null };
  analysisStatus: 'nessuna' | 'parziale' | 'completa';
  playerEloBefore: number;
  playerEloAfter: number;
  /** Partita con mosse annullate o "Riprova": non conta per l'Elo. */
  assisted: boolean;
}

interface CachedEval {
  fen: string;
  depth: number;
  lines: PositionEval['lines'];
  savedAt: number;
}

interface ScacchiDB extends DBSchema {
  games: { key: string; value: GameRecord };
  engineCache: { key: string; value: CachedEval };
  meta: { key: string; value: unknown };
}

export const DB_NAME = 'scacchi-solo';
export const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<ScacchiDB>> | null = null;

/** Apre il database. Ogni modifica allo schema alza DB_VERSION e aggiunge una migrazione qui. */
function getDb(): Promise<IDBPDatabase<ScacchiDB>> {
  dbPromise ??= openDB<ScacchiDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('games', { keyPath: 'id' });
        db.createObjectStore('engineCache', { keyPath: 'fen' });
        db.createObjectStore('meta');
      } else if (oldVersion < 2) {
        // v2: la cache delle analisi ha per chiave la fen (era vuota).
        db.deleteObjectStore('engineCache');
        db.createObjectStore('engineCache', { keyPath: 'fen' });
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

// --- meta generica (impostazioni, Elo del giocatore) ---

export async function loadMeta<T>(key: string): Promise<T | null> {
  try {
    const v = await (await getDb()).get('meta', key);
    return (v as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveMeta(key: string, value: unknown): Promise<void> {
  try {
    await (await getDb()).put('meta', value, key);
  } catch {
    // spazio esaurito o modalità privata
  }
}

// --- partite finite ---

export async function saveGame(game: GameRecord): Promise<void> {
  try {
    await (await getDb()).put('games', game);
  } catch {
    // vedi sopra
  }
}

export async function getGame(id: string): Promise<GameRecord | null> {
  try {
    return (await (await getDb()).get('games', id)) ?? null;
  } catch {
    return null;
  }
}

/** Dalla più recente. */
export async function listGames(): Promise<GameRecord[]> {
  try {
    const all = await (await getDb()).getAll('games');
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteGame(id: string): Promise<void> {
  try {
    await (await getDb()).delete('games', id);
  } catch {
    // niente da cancellare
  }
}

export async function deleteAllData(): Promise<void> {
  try {
    const db = await getDb();
    await Promise.all([db.clear('games'), db.clear('engineCache'), db.clear('meta')]);
  } catch {
    // niente da cancellare
  }
}

// --- cache delle analisi (massimo 5.000 voci, si eliminano le più vecchie) ---

export const ENGINE_CACHE_MAX = 5000;

export async function getCachedEval(fen: string): Promise<PositionEval | null> {
  try {
    const v = await (await getDb()).get('engineCache', fen);
    return v ? { fen: v.fen, depth: v.depth, lines: v.lines } : null;
  } catch {
    return null;
  }
}

let writesSinceTrim = 0;

export async function putCachedEval(e: PositionEval): Promise<void> {
  try {
    const db = await getDb();
    await db.put('engineCache', { fen: e.fen, depth: e.depth, lines: e.lines, savedAt: Date.now() });
    if (++writesSinceTrim >= 200) {
      writesSinceTrim = 0;
      const count = await db.count('engineCache');
      if (count > ENGINE_CACHE_MAX) {
        const all = await db.getAll('engineCache');
        all.sort((a, b) => a.savedAt - b.savedAt);
        for (const old of all.slice(0, count - ENGINE_CACHE_MAX)) await db.delete('engineCache', old.fen);
      }
    }
  } catch {
    // cache non disponibile: si analizza di nuovo
  }
}
