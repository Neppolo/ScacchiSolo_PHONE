/**
 * Piccolo elenco di aperture per riconoscere le mosse "di libro".
 * Le linee sono sequenze di mosse UCI separate da spazio, dalla posizione iniziale.
 * Una mossa è "di libro" se la sequenza giocata finora è l'inizio di almeno una linea.
 */
export interface OpeningLine {
  name: string;
  moves: string;
}

export const OPENING_LINES: readonly OpeningLine[] = [
  { name: 'Apertura del pedone di Re', moves: 'e2e4' },
  { name: 'Apertura del pedone di Donna', moves: 'd2d4' },
  { name: 'Apertura Inglese', moves: 'c2c4' },
  { name: 'Apertura Bird', moves: 'f2f4' },
  { name: 'Apertura Réti', moves: 'g1f3 d7d5 c2c4' },
  { name: 'Partita Italiana', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4' },
  { name: 'Giuoco Piano', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5' },
  { name: 'Difesa dei Due Cavalli', moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6' },
  { name: 'Partita Spagnola', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5' },
  { name: 'Spagnola, Variante Morphy', moves: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6' },
  { name: 'Partita Scozzese', moves: 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4' },
  { name: 'Partita dei Quattro Cavalli', moves: 'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6' },
  { name: 'Difesa Petroff', moves: 'e2e4 e7e5 g1f3 g8f6' },
  { name: 'Difesa Philidor', moves: 'e2e4 e7e5 g1f3 d7d6' },
  { name: 'Partita Viennese', moves: 'e2e4 e7e5 b1c3' },
  { name: 'Gambetto di Re', moves: 'e2e4 e7e5 f2f4' },
  { name: 'Difesa Siciliana', moves: 'e2e4 c7c5' },
  { name: 'Siciliana, Najdorf', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6' },
  { name: 'Siciliana, Dragone', moves: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6' },
  { name: 'Difesa Francese', moves: 'e2e4 e7e6 d2d4 d7d5' },
  { name: 'Difesa Caro-Kann', moves: 'e2e4 c7c6 d2d4 d7d5' },
  { name: 'Difesa Scandinava', moves: 'e2e4 d7d5' },
  { name: 'Difesa Pirc', moves: 'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6' },
  { name: 'Difesa Alekhine', moves: 'e2e4 g8f6' },
  { name: 'Gambetto di Donna', moves: 'd2d4 d7d5 c2c4' },
  { name: 'Gambetto di Donna Accettato', moves: 'd2d4 d7d5 c2c4 d5c4' },
  { name: 'Gambetto di Donna Rifiutato', moves: 'd2d4 d7d5 c2c4 e7e6' },
  { name: 'Difesa Slava', moves: 'd2d4 d7d5 c2c4 c7c6' },
  { name: 'Sistema Londra', moves: 'd2d4 d7d5 c1f4' },
  { name: 'Difesa Est-Indiana di Re', moves: 'd2d4 g8f6 c2c4 g7g6' },
  { name: 'Difesa Nimzo-Indiana', moves: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4' },
  { name: 'Difesa Indiana di Donna', moves: 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6' },
];

const split = (moves: string): string[] => moves.split(' ').filter(Boolean);

const LINES: readonly { name: string; moves: string[] }[] = OPENING_LINES.map((l) => ({
  name: l.name,
  moves: split(l.moves),
}));

const startsWith = (line: readonly string[], prefix: readonly string[]): boolean =>
  prefix.length <= line.length && prefix.every((m, i) => line[i] === m);

/** La sequenza di mosse UCI (dalla posizione iniziale) è ancora "di libro"? */
export function isBookSequence(uciMoves: readonly string[]): boolean {
  if (uciMoves.length === 0) return true;
  return LINES.some((l) => startsWith(l.moves, uciMoves));
}

/** Nome dell'apertura più specifica già raggiunta dalla sequenza, o null. */
export function openingName(uciMoves: readonly string[]): string | null {
  let best: { name: string; length: number } | null = null;
  for (const l of LINES) {
    if (startsWith(uciMoves, l.moves) && (!best || l.moves.length > best.length)) {
      best = { name: l.name, length: l.moves.length };
    }
  }
  return best ? best.name : null;
}
