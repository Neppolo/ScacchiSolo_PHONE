import { browserWorkerFactory, createEnginePool, type EnginePool } from '../core/engine/enginePool';

/** Percorso relativo alla base di Vite, così funziona anche sotto /nome-repo/. */
export const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

let pool: EnginePool | null = null;

/** Un solo paio di motori per tutta l'app, creato al primo uso. */
export function getEnginePool(): EnginePool {
  pool ??= createEnginePool(browserWorkerFactory(ENGINE_URL));
  return pool;
}
