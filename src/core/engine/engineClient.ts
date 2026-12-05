import { parseBestMove, parseInfoLine, type Color, type InfoLine } from './uci';

/** Quel che serve di un Web Worker: così il client si prova senza browser. */
export interface WorkerLike {
  postMessage(message: string): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export type WorkerFactory = () => WorkerLike;

export interface EngineOption {
  name: string;
  value: string | number | boolean;
}

export interface SearchOptions {
  depth?: number;
  movetimeMs?: number;
  multipv?: number;
}

export interface SearchResult {
  fen: string;
  /** Una linea per ogni multipv, la migliore per prima; punteggi dal punto di vista del Bianco. */
  lines: InfoLine[];
  best: string | null;
}

/** Richiesta annullata con `stop()`. */
export class CancelledError extends Error {
  constructor() {
    super('Ricerca annullata');
    this.name = 'CancelledError';
  }
}

export interface EngineClientConfig {
  createWorker: WorkerFactory;
  /** Opzioni impostate a ogni avvio del worker. */
  options?: EngineOption[];
  /** Attesa massima per readyok e simili. Default 5000 ms. */
  requestTimeoutMs?: number;
  /** Attesa massima per il primo avvio (scaricare e compilare il wasm sul telefono). Default = requestTimeoutMs. */
  initTimeoutMs?: number;
  /** Silenzio massimo di una ricerca prima di ricreare il worker. 0 = mai. Default 30000 ms. */
  jobTimeoutMs?: number;
}

interface Job {
  fen: string;
  opts: SearchOptions;
  priority: number;
  retried: boolean;
  resolve: (result: SearchResult) => void;
  reject: (error: Error) => void;
}

interface Running {
  job: Job;
  lines: Map<number, InfoLine>;
  stopReason: 'cancel' | 'preempt' | null;
  timer: ReturnType<typeof setTimeout> | null;
}

interface Waiter {
  until: string;
  resolve: () => void;
  reject: (error: Error) => void;
}

const DEFAULT_OPTIONS: EngineOption[] = [
  { name: 'Hash', value: 16 },
  { name: 'Threads', value: 1 },
];

const setOption = (o: EngineOption) => `setoption name ${o.name} value ${String(o.value)}`;

const goCommand = (opts: SearchOptions): string => {
  if (opts.depth !== undefined) return `go depth ${opts.depth}`;
  if (opts.movetimeMs !== undefined) return `go movetime ${opts.movetimeMs}`;
  return 'go depth 12';
};

/** Testo leggibile di un errore del worker (ErrorEvent o altro). */
const describeError = (event: unknown): string => {
  const e = event as { message?: string; filename?: string; lineno?: number } | null;
  if (e?.message) return `${e.message}${e.filename ? ` (${e.filename}:${e.lineno ?? 0})` : ''}`;
  return 'errore del worker (file del motore non caricato?)';
};

const sideToMove = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

/**
 * Un worker Stockfish con coda di richieste.
 * - Una sola ricerca alla volta.
 * - Una richiesta più urgente ferma quella in corso, che torna in coda e riparte dopo.
 * - Se il worker va in errore o tace troppo a lungo, viene ricreato e la richiesta riprovata una volta.
 */
export class EngineClient {
  private readonly createWorker: WorkerFactory;
  private readonly baseOptions: EngineOption[];
  private readonly requestTimeoutMs: number;
  private readonly initTimeoutMs: number;
  /** Ultimo errore del worker o dell'avvio, per mostrarlo a chi prova l'app. */
  lastError: string | null = null;
  private readonly jobTimeoutMs: number;

  private worker: WorkerLike | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private queue: Job[] = [];
  private current: Running | null = null;
  private waiters: Waiter[] = [];
  private pendingOptions: EngineOption[] = [];
  private multipvSet = 1;

  constructor(config: EngineClientConfig) {
    this.createWorker = config.createWorker;
    this.baseOptions = config.options ?? DEFAULT_OPTIONS;
    this.requestTimeoutMs = config.requestTimeoutMs ?? 5000;
    this.initTimeoutMs = config.initTimeoutMs ?? this.requestTimeoutMs;
    this.jobTimeoutMs = config.jobTimeoutMs ?? 30000;
  }

  /** Avvia il worker e aspetta che il motore sia pronto. Si può chiamare più volte. */
  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.start().catch((error: unknown) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  /** Cerca nella posizione `fen`. Priorità più alta = più urgente. */
  search(fen: string, opts: SearchOptions = {}, priority = 0): Promise<SearchResult> {
    return new Promise<SearchResult>((resolve, reject) => {
      this.queue.push({ fen, opts, priority, retried: false, resolve, reject });
      const cur = this.current;
      if (cur && cur.stopReason === null && priority > cur.job.priority) {
        cur.stopReason = 'preempt';
        this.post('stop');
      }
      this.pump();
    });
  }

  /** Imposta opzioni UCI: partono prima della prossima ricerca. */
  configure(options: EngineOption[]): void {
    this.pendingOptions.push(...options);
  }

  /** Annulla la ricerca in corso e svuota la coda: le richieste falliscono con CancelledError. */
  stop(): void {
    const queued = this.queue;
    this.queue = [];
    for (const job of queued) job.reject(new CancelledError());
    if (this.current && this.current.stopReason !== 'cancel') {
      this.current.stopReason = 'cancel';
      this.post('stop');
    }
  }

  /** Controlla che il motore risponda (da usare quando l'app torna in primo piano). */
  async checkHealth(): Promise<void> {
    if (!this.initialized || this.current) return;
    try {
      await this.request('isready', 'readyok');
    } catch {
      await this.recover();
    }
  }

  /** Chiude il worker e annulla tutto. */
  dispose(): void {
    this.stop();
    this.clearTimer();
    this.rejectWaiters(new Error('Motore chiuso'));
    this.worker?.terminate();
    this.worker = null;
    this.initialized = false;
    this.initPromise = null;
  }

  // --- interno ---

  private async start(): Promise<void> {
    this.spawn();
    await this.request('uci', 'uciok', this.initTimeoutMs);
    for (const o of this.baseOptions) this.post(setOption(o));
    await this.request('isready', 'readyok', this.initTimeoutMs);
    this.lastError = null;
    this.multipvSet = 1;
    this.initialized = true;
    this.pump();
  }

  private spawn(): void {
    const worker = this.createWorker();
    worker.onmessage = (event) => {
      if (worker !== this.worker) return;
      if (typeof event.data === 'string') this.onData(event.data);
    };
    worker.onerror = (event) => {
      if (worker !== this.worker) return;
      this.lastError = describeError(event);
      void this.recover();
    };
    this.worker = worker;
  }

  private post(message: string): void {
    this.worker?.postMessage(message);
  }

  private request(command: string, until: string, timeoutMs = this.requestTimeoutMs): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        until,
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        const detail = this.lastError ? `: ${this.lastError}` : '';
        reject(new Error(`Il motore non ha risposto (${until}, ${timeoutMs} ms)${detail}`));
      }, timeoutMs);
      this.waiters.push(waiter);
      this.post(command);
    });
  }

  private rejectWaiters(error: Error): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w.reject(error);
  }

  private onData(text: string): void {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line) this.onLine(line);
    }
  }

  private onLine(line: string): void {
    const idx = this.waiters.findIndex((w) => w.until === line);
    if (idx >= 0) {
      const [waiter] = this.waiters.splice(idx, 1);
      waiter?.resolve();
      return;
    }

    const cur = this.current;
    if (!cur) return;

    if (line.startsWith('info')) {
      const info = parseInfoLine(line, sideToMove(cur.job.fen));
      if (info) {
        const prev = cur.lines.get(info.multipv);
        if (!prev || info.depth >= prev.depth) cur.lines.set(info.multipv, info);
      }
      return;
    }

    const best = parseBestMove(line);
    if (best) this.finish(cur, best.best);
  }

  private finish(cur: Running, best: string | null): void {
    if (cur.timer) clearTimeout(cur.timer);
    this.current = null;
    if (cur.stopReason === 'cancel') {
      cur.job.reject(new CancelledError());
    } else if (cur.stopReason === 'preempt') {
      this.queue.unshift(cur.job);
    } else {
      const lines = [...cur.lines.values()].sort((a, b) => a.multipv - b.multipv);
      cur.job.resolve({ fen: cur.job.fen, lines, best });
    }
    this.pump();
  }

  private nextJob(): Job | undefined {
    let bestIdx = -1;
    for (let i = 0; i < this.queue.length; i++) {
      const job = this.queue[i];
      const top = this.queue[bestIdx];
      if (job && (!top || job.priority > top.priority)) bestIdx = i;
    }
    return bestIdx >= 0 ? this.queue.splice(bestIdx, 1)[0] : undefined;
  }

  private pump(): void {
    if (this.current || !this.initialized || !this.worker) return;
    const job = this.nextJob();
    if (!job) return;

    const running: Running = { job, lines: new Map(), stopReason: null, timer: null };
    if (this.jobTimeoutMs > 0) {
      running.timer = setTimeout(() => {
        if (this.current === running) void this.recover();
      }, this.jobTimeoutMs);
    }
    this.current = running;

    for (const o of this.pendingOptions) this.post(setOption(o));
    this.pendingOptions = [];
    const multipv = job.opts.multipv ?? 1;
    if (multipv !== this.multipvSet) {
      this.post(`setoption name MultiPV value ${multipv}`);
      this.multipvSet = multipv;
    }
    this.post(`position fen ${job.fen}`);
    this.post(goCommand(job.opts));
  }

  private clearTimer(): void {
    if (this.current?.timer) clearTimeout(this.current.timer);
  }

  /** Ricrea il worker; la ricerca in corso viene riprovata una volta. */
  private async recover(): Promise<void> {
    const cur = this.current;
    this.clearTimer();
    this.current = null;
    this.initialized = false;
    this.initPromise = null;
    this.rejectWaiters(new Error('Il motore si è interrotto'));
    const old = this.worker;
    this.worker = null;
    old?.terminate();

    if (cur) {
      if (!cur.job.retried && cur.stopReason !== 'cancel') {
        cur.job.retried = true;
        this.queue.unshift(cur.job);
      } else {
        cur.job.reject(
          cur.stopReason === 'cancel' ? new CancelledError() : new Error('Il motore non risponde'),
        );
      }
    }

    try {
      await this.init();
    } catch (error) {
      const failed = this.queue;
      this.queue = [];
      for (const job of failed) job.reject(error instanceof Error ? error : new Error('Motore non disponibile'));
    }
  }
}
