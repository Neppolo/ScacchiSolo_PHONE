import { EngineClient, type WorkerFactory, type WorkerLike } from './engineClient';

/** Priorità sul motore analisi: coach dal vivo > suggerimento > revisione in background. */
export const PRIORITY = { coach: 3, hint: 2, review: 1 } as const;

/** Primo avvio: il telefono deve scaricare e compilare circa 1,9 MB di wasm. */
const INIT_TIMEOUT_MS = 40000;

export interface EnginePool {
  /** Gioca indebolito: serve al bot. */
  bot: EngineClient;
  /** Gioca sempre a piena forza: serve al coach e alla revisione. */
  analysis: EngineClient;
  init(): Promise<void>;
  dispose(): void;
}

export function createEnginePool(createWorker: WorkerFactory): EnginePool {
  const bot = new EngineClient({ createWorker, initTimeoutMs: INIT_TIMEOUT_MS });
  const analysis = new EngineClient({ createWorker, initTimeoutMs: INIT_TIMEOUT_MS });
  return {
    bot,
    analysis,
    init: async () => {
      await Promise.all([bot.init(), analysis.init()]);
    },
    dispose: () => {
      bot.dispose();
      analysis.dispose();
    },
  };
}

/**
 * Fabbrica di worker per il browser. `url` punta al file del motore, per esempio
 * `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js` (percorso relativo alla base di Vite).
 */
export function browserWorkerFactory(url: string): WorkerFactory {
  return () => new Worker(url) as unknown as WorkerLike;
}
