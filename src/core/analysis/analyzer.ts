import type { EngineClient } from '../engine/engineClient';
import type { PositionEval } from './review';

/** Dove tenere le analisi tra una sessione e l'altra (IndexedDB nell'app). */
export interface EvalStorage {
  get(fen: string): Promise<PositionEval | null>;
  put(e: PositionEval): Promise<void>;
}

export interface AnalyseOptions {
  /** Limite di ricerca: profondità oppure tempo. */
  depth?: number;
  movetimeMs?: number;
  multipv?: number;
  priority: number;
  /** Una analisi già in cache va bene se ha almeno questa profondità e linee. Default 10. */
  minDepth?: number;
}

/** Analizza posizioni con il motore di analisi, una volta sola per posizione (cache in memoria e su disco). */
export class PositionAnalyzer {
  private readonly memory = new Map<string, PositionEval>();
  private readonly inflight = new Map<string, Promise<PositionEval>>();

  constructor(
    private readonly engine: EngineClient,
    private readonly storage?: EvalStorage,
  ) {}

  /** Analisi già nota, senza chiamare il motore. */
  peek(fen: string): PositionEval | undefined {
    return this.memory.get(fen);
  }

  async get(fen: string, opts: AnalyseOptions): Promise<PositionEval> {
    const need = Math.min(opts.multipv ?? 1, 2);
    const minDepth = opts.minDepth ?? 10;
    const ok = (e: PositionEval | null | undefined): e is PositionEval =>
      !!e && (e.lines.length === 0 || (e.depth >= minDepth && e.lines.length >= need));

    const mem = this.memory.get(fen);
    if (ok(mem)) return mem;

    const running = this.inflight.get(fen);
    if (running) {
      const res = await running;
      if (ok(res)) return res;
    }

    const job = (async () => {
      const stored = await this.storage?.get(fen);
      if (ok(stored)) {
        this.memory.set(fen, stored);
        return stored;
      }
      await this.engine.init();
      const res = await this.engine.search(
        fen,
        { depth: opts.depth, movetimeMs: opts.movetimeMs, multipv: opts.multipv ?? 2 },
        opts.priority,
      );
      const e: PositionEval = { fen, depth: res.lines[0]?.depth ?? 0, lines: res.lines };
      this.memory.set(fen, e);
      // Le posizioni senza mosse (matto, stallo) non servono su disco.
      if (e.lines.length > 0) void this.storage?.put(e);
      return e;
    })();
    this.inflight.set(fen, job);
    try {
      return await job;
    } finally {
      this.inflight.delete(fen);
    }
  }
}
