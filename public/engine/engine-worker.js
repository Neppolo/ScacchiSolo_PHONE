/*
 * Worker che carica Stockfish. Il file wasm (1,9 MB) viene scaricato dall'app con nuovi tentativi
 * e salvato nella cache "scacchi-engine-v1": qui, se Stockfish lo chiede, glielo diamo da lì
 * invece di fargli rifare il download (che con una rete debole fallisce senza dire nulla).
 */
var CACHE_NAME = 'scacchi-engine-v1';
var originalFetch = self.fetch.bind(self);

self.fetch = function (input, init) {
  var url = typeof input === 'string' ? input : input && input.url ? input.url : String(input);
  if (!/\.wasm(\?|$)/.test(url)) return originalFetch(input, init);
  // Stockfish cerca il wasm accanto al file che lo carica; il vero indirizzo è sempre questo.
  var real = new URL('stockfish-19-lite-single.wasm', self.location.href).href;
  return caches
    .open(CACHE_NAME)
    .then(function (cache) { return cache.match(real); })
    .then(function (hit) { return hit || originalFetch(real, init); });
};

importScripts('stockfish-19-lite-single.js');
