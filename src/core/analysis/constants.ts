/** Costante della curva Win% (formula pubblica di Lichess). */
export const WIN_K = 0.00368208;

/** Parametri della precisione per mossa (formula pubblica di Lichess). */
export const ACCURACY = { a: 103.1668, b: 0.04354, c: 3.1669 } as const;

/**
 * Soglie del coach, in punti di Win%.
 * Sono tutte qui per poterle tarare in un solo posto (fase 6).
 */
export const THRESHOLDS = {
  excellentMax: 2,
  goodMax: 5,
  inaccuracyMax: 10,
  mistakeMax: 20,
  /** Differenza minima tra prima e seconda linea per dire "unica buona". */
  greatGap: 15,
  /** Materiale minimo sacrificato (in punti) per una mossa brillante. */
  brilliantMinSacrifice: 2,
  /** Oltre questa Win% la posizione è già vinta: niente Brillante. */
  brilliantMaxWinBefore: 95,
  /** Win% minima prima della mossa per parlare di occasione persa. */
  missMinWinBefore: 70,
  /** Ultima semimossa in cui si può essere "di libro". */
  bookMaxPly: 12,
} as const;
