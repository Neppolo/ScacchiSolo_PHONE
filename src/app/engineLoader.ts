import { useSyncExternalStore } from 'react';
/** Percorso relativo alla base di Vite, così funziona anche sotto /nome-repo/. */
export const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

/**
 * Scarica il file wasm del motore con tentativi ripetuti e avanzamento, e lo tiene nella cache del browser.
 * Con una connessione debole il caricamento "silenzioso" del worker fallisce senza dire nulla:
 * qui lo facciamo noi, lo salviamo in cache e `public/engine/engine-worker.js` lo dà a Stockfish da lì.
 */

const CACHE_NAME = 'scacchi-engine-v1';
const WASM_URL = ENGINE_URL.replace(/\.js$/, '.wasm');
const MAX_ATTEMPTS = 8;
/** Se per tanto tempo non arrivano byte, si riprova. */
const STALL_MS = 30000;

export interface LoaderState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** 0..1, solo durante il download. */
  progress: number;
  attempt: number;
  error: string;
}

let state: LoaderState = { status: 'idle', progress: 0, attempt: 0, error: '' };
let ready = false;
let pending: Promise<string> | null = null;
const listeners = new Set<() => void>();

const setState = (patch: Partial<LoaderState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

/** Il worker passa da `engine-worker.js`, che dà a Stockfish il wasm già scaricato e messo in cache. */
export function engineWorkerUrl(): string {
  return ENGINE_URL.replace('stockfish-19-lite-single.js', 'engine-worker.js');
}

/** Pezzi già scaricati: un nuovo tentativo riparte da qui, non da zero. */
let chunks: Uint8Array[] = [];
let got = 0;
let total = 0;

async function download(onProgress: (p: number) => void): Promise<ArrayBuffer> {
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), STALL_MS);
  const bump = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), STALL_MS);
  };
  try {
    const headers: Record<string, string> = got > 0 ? { Range: `bytes=${got}-` } : {};
    const res = await fetch(WASM_URL, { signal: controller.signal, credentials: 'same-origin', headers });
    if (res.status === 206) {
      const m = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '');
      if (m) total = Number(m[1]);
    } else if (res.ok) {
      // Il server ha ignorato Range (o è il primo tentativo): si riparte da zero.
      chunks = [];
      got = 0;
      total = Number(res.headers.get('content-length')) || 0;
    } else {
      throw new Error(`HTTP ${res.status}`);
    }
    if (!res.body) throw new Error('risposta senza dati');
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      bump();
      if (total) onProgress(Math.min(1, got / total));
    }
    if (total && got < total) throw new Error(`file incompleto (${got}/${total})`);
    const out = new Uint8Array(got);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out.buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function fromCache(): Promise<ArrayBuffer | null> {
  try {
    const hit = await (await caches.open(CACHE_NAME)).match(WASM_URL);
    return hit ? await hit.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function toCache(data: ArrayBuffer): Promise<void> {
  try {
    await (await caches.open(CACHE_NAME)).put(
      WASM_URL,
      new Response(data, { headers: { 'content-type': 'application/wasm' } }),
    );
  } catch {
    // cache piena o non disponibile: si riscaricherà la prossima volta
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Prepara il motore. Si può chiamare quante volte si vuole: il lavoro si fa una volta sola. */
export function prepareEngine(): Promise<string> {
  if (ready) return Promise.resolve(engineWorkerUrl());
  if (pending) return pending;
  pending = (async () => {
    setState({ status: 'loading', progress: 0, attempt: 0, error: '' });
    let data = await fromCache();
    let lastError = '';
    for (let attempt = 1; !data && attempt <= MAX_ATTEMPTS; attempt++) {
      setState({ attempt, progress: total ? got / total : 0 });
      try {
        data = await download((progress) => setState({ progress }));
        // Il file deve almeno compilare, prima di salvarlo.
        await WebAssembly.compile(data);
        void toCache(data);
      } catch (e) {
        data = null;
        // Un file completo ma rovinato non si può riprendere: via i pezzi e da capo.
        if (!total || got >= total) {
          chunks = [];
          got = 0;
        }
        lastError = e instanceof Error ? e.message : String(e);
        await sleep(Math.min(1000 * attempt, 5000));
      }
    }
    if (!data) {
      setState({ status: 'error', error: lastError || 'download non riuscito' });
      throw new Error(`Download del motore non riuscito: ${lastError}`);
    }
    ready = true;
    setState({ status: 'ready', progress: 1 });
    return engineWorkerUrl();
  })().finally(() => {
    pending = null;
  });
  return pending;
}

/** Indirizzo del file wasm, da scaricare a mano con il gestore di download del telefono. */
export const WASM_DOWNLOAD_URL = WASM_URL;

/** Carica il wasm da un file scelto a mano (scaricato con il browser, che sa riprendere i download). */
export async function importEngineFile(file: File): Promise<void> {
  const data = await file.arrayBuffer();
  try {
    await WebAssembly.compile(data);
  } catch {
    throw new Error('Il file non è valido o è incompleto');
  }
  await toCache(data);
  chunks = [];
  got = 0;
  ready = true;
  setState({ status: 'ready', progress: 1, error: '' });
}

export function useEngineLoader(): LoaderState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}
