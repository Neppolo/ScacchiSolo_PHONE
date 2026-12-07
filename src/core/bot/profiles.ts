export type Band = 'Principiante' | 'Intermedio' | 'Avanzato' | 'Esperto';

/**
 * manual: sotto 1320 Elo, indebolimento costruito a mano (Stockfish non scende sotto 1320).
 * native: da 1320 in su, UCI_LimitStrength + UCI_Elo.
 * full:   piena forza.
 */
export type Method = 'manual' | 'native' | 'full';

export interface BotProfile {
  id: string;
  name: string;
  /** Elo indicativo, non equivalente a un punteggio online. */
  elo: number;
  tagline: string;
  method: Method;
  /** Limiti di ricerca: profondità (manual) oppure tempo in ms (native, full). */
  depth?: number;
  movetimeMs?: number;
  multipv: number;
  /** Probabilità di giocare una mossa legale a caso (solo manual). */
  randomMoveProb: number;
  /** Temperatura in punti di Win% per la scelta tra le linee (solo manual). */
  temperature: number;
}

const manual = (
  id: string,
  name: string,
  elo: number,
  tagline: string,
  depth: number,
  multipv: number,
  randomMoveProb: number,
  temperature: number,
): BotProfile => ({ id, name, elo, tagline, method: 'manual', depth, multipv, randomMoveProb, temperature });

const native = (id: string, name: string, elo: number, tagline: string): BotProfile => ({
  id,
  name,
  elo,
  tagline,
  method: 'native',
  movetimeMs: 500,
  multipv: 1,
  randomMoveProb: 0,
  temperature: 0,
});

/** Valori sotto 1320 Elo: punti di partenza da tarare in fase 6. */
export const BOT_PROFILES: readonly BotProfile[] = [
  manual('pedina-distratta', 'Pedina Distratta', 400, 'Muove in fretta e si dimentica di difendere.', 2, 8, 0.095, 11),
  manual('cavallo-curioso', 'Cavallo Curioso', 600, 'Ama i salti, meno le difese.', 3, 8, 0.07, 10),
  manual('alfiere-pigro', 'Alfiere Pigro', 800, 'Vede le diagonali, ma solo quelle vicine.', 4, 6, 0.095, 11.7),
  manual('torre-prudente', 'Torre Prudente', 1000, 'Gioca sicuro, ma ogni tanto regala un pezzo.', 5, 6, 0.06, 9),
  manual('dama-testarda', 'Dama Testarda', 1200, 'Attacca presto, a volte troppo.', 5, 5, 0.045, 7.5),
  native('il-custode', 'Il Custode', 1400, 'Solido e paziente, punisce le sviste.'),
  native('strega-dei-tranelli', 'Strega dei Tranelli', 1600, 'Prepara piccole trappole tattiche.'),
  native('il-bibliotecario', 'Il Bibliotecario', 1800, 'Conosce le aperture a memoria.'),
  native('capitano-gambetto', 'Capitano Gambetto', 2000, 'Rischia un pedone per l’iniziativa.'),
  native('maestra-del-finale', 'Maestra del Finale', 2200, 'Nei finali non perdona.'),
  native('il-calcolatore', 'Il Calcolatore', 2400, 'Vede varianti lunghe e precise.'),
  native('la-sfinge', 'La Sfinge', 2600, 'Gioca quasi senza errori.'),
  native('l-oracolo', 'L’Oracolo', 2800, 'Quasi imbattibile per una persona.'),
  {
    id: 'massimo',
    name: 'Massimo',
    elo: 3200,
    tagline: 'Piena forza del motore.',
    method: 'full',
    movetimeMs: 1500,
    multipv: 1,
    randomMoveProb: 0,
    temperature: 0,
  },
];

export function bandOf(elo: number): Band {
  if (elo < 1000) return 'Principiante';
  if (elo < 1600) return 'Intermedio';
  if (elo < 2200) return 'Avanzato';
  return 'Esperto';
}

export function getProfile(id: string): BotProfile | undefined {
  return BOT_PROFILES.find((p) => p.id === id);
}

/** Bot consigliato: il più vicino all'Elo del giocatore (a parità, il più debole). */
export function recommendedBot(playerElo: number, profiles: readonly BotProfile[] = BOT_PROFILES): BotProfile {
  let best = profiles[0];
  if (!best) throw new Error('Nessun profilo bot');
  for (const p of profiles) {
    const d = Math.abs(p.elo - playerElo);
    const bd = Math.abs(best.elo - playerElo);
    if (d < bd || (d === bd && p.elo < best.elo)) best = p;
  }
  return best;
}
