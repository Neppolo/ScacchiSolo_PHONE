import { createEnginePool, type EnginePool } from '../core/engine/enginePool';
import type { WorkerFactory, WorkerLike } from '../core/engine/engineClient';
import { engineWorkerUrl } from './engineLoader';

export { ENGINE_URL } from './engineLoader';

/** Il worker parte da qui; il wasm scaricato da `prepareEngine` arriva dalla cache. */
const workerFactory: WorkerFactory = () => new Worker(engineWorkerUrl()) as unknown as WorkerLike;

let pool: EnginePool | null = null;

/** Un solo paio di motori per tutta l'app, creato al primo uso. */
export function getEnginePool(): EnginePool {
  pool ??= createEnginePool(workerFactory);
  return pool;
}
