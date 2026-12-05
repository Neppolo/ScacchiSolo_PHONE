import { ENGINE_URL } from './engine';

/** Controlli sul file del motore, per capire perché non parte su un dato telefono. Restituisce righe di testo. */
export async function diagnoseEngine(): Promise<string[]> {
  const out: string[] = [];
  out.push(`Browser: ${navigator.userAgent}`);
  out.push(`Worker: ${typeof Worker}, WebAssembly: ${typeof WebAssembly}`);
  const sw = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  out.push(`Service worker attivo sulla pagina: ${sw ? 'sì' : 'no'}`);

  const wasmUrl = ENGINE_URL.replace(/\.js$/, '.wasm');
  for (const url of [ENGINE_URL, wasmUrl]) {
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      const bytes = await res.arrayBuffer();
      out.push(`${url.split('/').pop()}: HTTP ${res.status}, ${bytes.byteLength} byte, ${res.headers.get('content-type') ?? '?'}`);
      if (url === wasmUrl) {
        try {
          await WebAssembly.compile(bytes);
          out.push('Compilazione del wasm: riuscita');
        } catch (e) {
          out.push(`Compilazione del wasm: FALLITA — ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    } catch (e) {
      out.push(`${url.split('/').pop()}: FALLITO — ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Funzioni del wasm che i telefoni più vecchi non hanno.
  const features: [string, number[]][] = [
    ['SIMD', [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]],
    ['Memoria condivisa', [0, 97, 115, 109, 1, 0, 0, 0, 5, 4, 1, 3, 1, 1]],
  ];
  for (const [name, bytes] of features) {
    out.push(`${name}: ${WebAssembly.validate(new Uint8Array(bytes)) ? 'sì' : 'no'}`);
  }

  // Un worker minimo, per sapere se i worker partono del tutto.
  try {
    const ok = await new Promise<boolean>((resolve) => {
      const blob = new Blob(['postMessage("ok")'], { type: 'text/javascript' });
      const w = new Worker(URL.createObjectURL(blob));
      const timer = setTimeout(() => resolve(false), 3000);
      w.onmessage = () => {
        clearTimeout(timer);
        w.terminate();
        resolve(true);
      };
      w.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
    });
    out.push(`Worker di prova da blob: ${ok ? 'risponde' : 'NON risponde'}`);
  } catch (e) {
    out.push(`Worker di prova: FALLITO — ${e instanceof Error ? e.message : String(e)}`);
  }
  return out;
}
