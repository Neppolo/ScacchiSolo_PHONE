import { createEnginePool, type EnginePool } from '../core/engine/enginePool';
import type { WorkerFactory, WorkerLike } from '../core/engine/engineClient';
import { engineWorkerUrl } from './engineLoader';
import { PositionAnalyzer } from '../core/analysis/analyzer';
import { getCachedEval, putCachedEval } from '../core/storage/db';

export { ENGINE_URL } from './engineLoader';

/** Il worker parte da qui; il wasm scaricato da `prepareEngine` arriva dalla cache. */
const workerFactory: WorkerFactory = () => new Worker(engineWorkerUrl()) as unknown as WorkerLike;

let pool: EnginePool | null = null;

/** Un solo paio di motori per tutta l'app, creato al primo uso. */
export function getEnginePool(): EnginePool {
  pool ??= createEnginePool(workerFactory);
  return pool;
}

let analyzer: PositionAnalyzer | null = null;

/** Analizzatore unico dell'app: ogni posizione si analizza una volta sola, con cache su disco. */
export function getAnalyzer(): PositionAnalyzer {
  analyzer ??= new PositionAnalyzer(getEnginePool().analysis, { get: getCachedEval, put: putCachedEval });
  return analyzer;
}
