import { create } from 'zustand';
import { Game, buildPgn, replay, resignation, type Outcome } from '../core/chess/game';
import { CancelledError } from '../core/engine/engineClient';
import { getProfile, recommendedBot, type BotProfile } from '../core/bot/profiles';
import { uciOptionsFor, searchLimitFor } from '../core/bot/strength';
import { linesToRequest, selectBotMove } from '../core/bot/selectMove';
import { humanDelayMs } from '../core/bot/chooseMove';
import { createRng } from '../core/bot/rng';
import { isSerious } from '../core/analysis/classify';
import { moveAccuracy } from '../core/analysis/accuracy';
import { gameAccuracy } from '../core/analysis/accuracy';
import { reviewMove, type MoveReview } from '../core/analysis/review';
import { uciToSan } from '../core/analysis/san';
import { winPercentFor } from '../core/analysis/winChance';
import { PRIORITY } from '../core/engine/enginePool';
import {
  clearCurrentGame,
  loadCurrentGame,
  saveCurrentGame,
  saveGame,
  type GameRecord,
  type SavedGame,
} from '../core/storage/db';
import { getAnalyzer, getEnginePool } from '../app/engine';
import { prepareEngine } from '../app/engineLoader';
import { feedback } from '../app/feedback';
import { DEPTH_VALUE, useSettings } from './settingsStore';
import { useProfile } from './profileStore';
import type { Color } from '../core/engine/uci';

/** Elo di partenza del giocatore, per il bot consigliato prima della prima partita. */
export const START_PLAYER_ELO = 800;

export function botById(id: string): BotProfile {
  const profile = getProfile(id) ?? getProfile('il-custode');
  if (!profile) throw new Error(`Bot ${id} non trovato`);
  return profile;
}

/** Analisi per il coach dal vivo: 400 ms, 2 linee. */
const LIVE = { movetimeMs: 400, multipv: 2, priority: PRIORITY.coach, minDepth: 8 } as const;

export interface Hint {
  fen: string;
  uci: string;
  san: string;
}

interface GameState {
  screen: 'home' | 'play';
  /** Partita interrotta trovata sul telefono. */
  saved: SavedGame | null;
  loaded: boolean;
  moves: string[];
  playerColor: Color;
  orientation: Color;
  seed: number;
  /** Bot scelto nella Home, poi quello della partita in corso. */
  botId: string;
  botThinking: boolean;
  resigned: Outcome | null;
  engineError: boolean;
  engineErrorDetail: string;
  /** Mosse annullate o "Riprova": la partita non conta per l'Elo. */
  assisted: boolean;
  /** Giudizi del coach per semimossa (1 = prima mossa del Bianco). */
  reviews: Record<number, MoveReview>;
  hint: Hint | null;
  hintBusy: boolean;
  /** "Tocca per vederla": la freccia della migliore è stata richiesta. */
  revealBest: boolean;
  /** Win% del Bianco nell'ultima posizione analizzata (barra della valutazione). */
  evalWhite: number | null;
  /** Id della partita appena finita e salvata. */
  finishedId: string | null;

  loadSaved(): Promise<void>;
  selectBot(id: string): void;
  start(choice: Color | 'random', botId?: string): void;
  resume(): void;
  playerMove(from: string, to: string, promotion?: string): boolean;
  undo(): void;
  retry(): void;
  askHint(): void;
  showBest(): void;
  flip(): void;
  resign(): void;
  retryBot(): void;
  leave(): void;
}

let botToken = 0;
/** Giudizi in corso, per semimossa: evita di lanciare due volte la stessa analisi. */
const reviewJobs = new Map<number, Promise<MoveReview | null>>();
let finishing = false;

export const outcomeOf = (state: Pick<GameState, 'moves' | 'resigned'>): Outcome | null =>
  state.resigned ?? Game.fromUci(state.moves).outcome();

const undoPlies = (s: Pick<GameState, 'moves' | 'playerColor'>): number => {
  const turn = Game.fromUci(s.moves).turn;
  return turn === s.playerColor ? 2 : 1;
};

export const canUndo = (s: GameState): boolean => {
  if (s.screen !== 'play' || outcomeOf(s)) return false;
  const min = s.playerColor === 'w' ? 0 : 1;
  return s.moves.length - undoPlies(s) >= min;
};

/** L'ultima mossa del giocatore è un Errore o una Svista e si può ritentare. */
export const canRetry = (s: GameState): boolean => {
  if (s.screen !== 'play' || outcomeOf(s) || !canUndo(s)) return false;
  const last = playerLastPly(s);
  const r = last ? s.reviews[last] : undefined;
  return !!r && isSerious(r.category);
};

export function playerLastPly(s: Pick<GameState, 'moves' | 'playerColor'>): number | null {
  for (let ply = s.moves.length; ply >= 1; ply--) {
    const by: Color = ply % 2 === 1 ? 'w' : 'b';
    if (by === s.playerColor) return ply;
  }
  return null;
}

export const useGameStore = create<GameState>((set, get) => {
  const coachOn = () => useSettings.getState().coachMode !== 'off' || useSettings.getState().evalBar;

  const persist = () => {
    const s = get();
    if (s.screen !== 'play') return;
    if (outcomeOf(s)) {
      void clearCurrentGame();
      set({ saved: null });
      return;
    }
    const saved: SavedGame = {
      moves: s.moves,
      playerColor: s.playerColor,
      botId: s.botId,
      seed: s.seed,
      orientation: s.orientation,
      assisted: s.assisted,
      updatedAt: Date.now(),
    };
    void saveCurrentGame(saved);
    set({ saved });
  };

  /** Giudica la mossa `ply` (serve l'analisi prima e dopo), una volta sola. */
  const reviewPly = (ply: number): Promise<MoveReview | null> => {
    const known = reviewJobs.get(ply);
    if (known) return known;
    const snapshot = get().moves.slice(0, ply);
    const job = (async () => {
      const { fens } = replay(snapshot);
      const analyzer = getAnalyzer();
      const before = await analyzer.get(fens[ply - 1]!, LIVE);
      const outcomeAfter = Game.fromUci(snapshot).outcome();
      const after = outcomeAfter ? null : await analyzer.get(fens[ply]!, LIVE);
      const prev = ply > 1 ? await reviewPly(ply - 1) : null;
      const review = reviewMove({
        ply,
        moves: snapshot,
        fenBefore: fens[ply - 1]!,
        before,
        after,
        outcomeAfter,
        opponentJustErred: !!prev && isSerious(prev.category),
      });
      // La partita può essere cambiata nel frattempo (annulla, nuova partita).
      const now = get().moves;
      if (!review || snapshot.some((m, i) => now[i] !== m)) return null;
      set({ reviews: { ...get().reviews, [ply]: review } });
      if (now.length === ply && after?.lines[0]) {
        set({ evalWhite: winPercentFor(after.lines[0].score, 'w') });
      }
      return review;
    })().catch((error: unknown) => {
      reviewJobs.delete(ply);
      if (!(error instanceof CancelledError)) console.warn('Giudizio non riuscito', error);
      return null;
    });
    reviewJobs.set(ply, job);
    return job;
  };

  const reviewAll = () => {
    if (!coachOn()) return;
    const n = get().moves.length;
    for (let ply = 1; ply <= n; ply++) if (!get().reviews[ply]) void reviewPly(ply);
  };

  /** Analizza la posizione attuale, così il giudizio della prossima mossa è subito pronto. */
  const preAnalyse = () => {
    if (!coachOn()) return;
    const s = get();
    const fen = replay(s.moves).fens.at(-1)!;
    void getAnalyzer()
      .get(fen, LIVE)
      .then((e) => {
        if (replay(get().moves).fens.at(-1) === fen && e.lines[0]) set({ evalWhite: winPercentFor(e.lines[0].score, 'w') });
      })
      .catch(() => undefined);
  };

  const forgetReviewsFrom = (ply: number) => {
    for (const k of [...reviewJobs.keys()]) if (k >= ply) reviewJobs.delete(k);
    const kept: Record<number, MoveReview> = {};
    for (const [k, v] of Object.entries(get().reviews)) if (Number(k) < ply) kept[Number(k)] = v;
    set({ reviews: kept, hint: null, revealBest: false });
  };

  /** Salva la partita finita nello storico e aggiorna l'Elo stimato. */
  const finish = async () => {
    const s = get();
    const outcome = outcomeOf(s);
    if (!outcome || finishing || s.finishedId) return;
    finishing = true;
    try {
      feedback('end');
      const bot = botById(s.botId);
      const { fens, sans } = replay(s.moves);
      const names = { player: 'Tu', bot: bot.name };
      const playerWhite = s.playerColor === 'w';
      const reviews = get().reviews;
      const complete = sans.every((_, i) => reviews[i + 1]);
      const some = sans.some((_, i) => reviews[i + 1]);
      const accOf = (color: Color) => {
        const losses = sans.flatMap((_, i) => {
          const r = reviews[i + 1];
          return r && r.by === color ? [moveAccuracy(r.loss)] : [];
        });
        return complete ? gameAccuracy(losses) : null;
      };
      const score: 0 | 0.5 | 1 =
        outcome.result === '1/2-1/2' ? 0.5 : (outcome.result === '1-0') === playerWhite ? 1 : 0;
      const profile = useProfile.getState();
      let eloBefore = profile.elo;
      let eloAfter = profile.elo;
      if (!s.assisted) {
        const r = profile.recordResult(bot.elo, score);
        eloBefore = r.before;
        eloAfter = r.after;
      }
      const record: GameRecord = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        botId: bot.id,
        botElo: bot.elo,
        playerColor: s.playerColor,
        result: outcome.result,
        termination: outcome.termination,
        pgn: buildPgn(s.moves, {
          white: playerWhite ? names.player : names.bot,
          black: playerWhite ? names.bot : names.player,
          date: new Date(),
          result: outcome.result,
        }),
        seed: s.seed,
        moves: s.moves.map((uci, i) => ({ uci, san: sans[i]!, fenAfter: fens[i + 1]!, review: reviews[i + 1] })),
        accuracy: { player: accOf(s.playerColor), bot: accOf(s.playerColor === 'w' ? 'b' : 'w') },
        analysisStatus: complete ? 'completa' : some ? 'parziale' : 'nessuna',
        playerEloBefore: eloBefore,
        playerEloAfter: eloAfter,
        assisted: s.assisted,
      };
      await saveGame(record);
      set({ finishedId: record.id });
    } finally {
      finishing = false;
    }
  };

  const afterMove = (by: 'player' | 'bot') => {
    const s = get();
    const game = Game.fromUci(s.moves);
    const last = game.lastMove;
    if (last) feedback(game.outcome() ? 'end' : game.inCheck ? 'check' : last.captured ? 'capture' : 'move');
    persist();
    reviewAll();
    if (outcomeOf(s)) void finish();
    else if (by === 'bot') preAnalyse();
  };

  const maybeBotMove = () => {
    const s = get();
    if (s.screen !== 'play' || outcomeOf(s)) return;
    const game = Game.fromUci(s.moves);
    if (game.turn === s.playerColor) return;

    const token = ++botToken;
    set({ botThinking: true, engineError: false });
    const profile = botById(s.botId);
    const botMoveNumber = Math.floor(s.moves.length / 2) + 1;
    const rng = createRng(s.seed + s.moves.length);
    const { bot } = getEnginePool();

    void (async () => {
      try {
        const started = Date.now();
        await prepareEngine();
        await bot.init();
        bot.configure(uciOptionsFor(profile));
        const limit = searchLimitFor(profile);
        const result = await bot.search(game.fen, {
          movetimeMs: limit.movetimeMs,
          depth: limit.depth,
          multipv: linesToRequest(profile, botMoveNumber),
        });
        const wait = humanDelayMs(rng) - (Date.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (token !== botToken) return;
        const check = Game.fromUci(get().moves);
        const chosen = selectBotMove({
          profile,
          lines: result.lines,
          best: result.best,
          color: game.turn,
          legalMoves: check.legalMoves(),
          mateInOne: check.mateInOne(),
          botMoveNumber,
          rng,
        });
        const move = check.moveUci(chosen);
        if (!move) throw new Error('Mossa del motore non valida');
        set({ moves: check.uciMoves, botThinking: false });
        afterMove('bot');
      } catch (error) {
        if (token !== botToken || error instanceof CancelledError) return;
        set({
          botThinking: false,
          engineError: true,
          engineErrorDetail: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  };

  const cancelBot = () => {
    botToken++;
    getEnginePool().bot.stop();
    set({ botThinking: false, engineError: false });
  };

  const reset = (patch: Partial<GameState>) => {
    reviewJobs.clear();
    set({
      reviews: {},
      hint: null,
      hintBusy: false,
      revealBest: false,
      evalWhite: null,
      finishedId: null,
      resigned: null,
      assisted: false,
      ...patch,
    });
  };

  return {
    screen: 'home',
    saved: null,
    loaded: false,
    moves: [],
    playerColor: 'w',
    orientation: 'w',
    seed: 1,
    botId: recommendedBot(START_PLAYER_ELO).id,
    botThinking: false,
    resigned: null,
    engineError: false,
    engineErrorDetail: '',
    assisted: false,
    reviews: {},
    hint: null,
    hintBusy: false,
    revealBest: false,
    evalWhite: null,
    finishedId: null,

    async loadSaved() {
      const saved = await loadCurrentGame();
      let ok = saved;
      if (saved && saved.moves.length === 0) ok = null;
      else if (saved) {
        try {
          Game.fromUci(saved.moves);
        } catch {
          ok = null;
        }
      }
      set({ saved: ok, loaded: true });
    },

    selectBot(id) {
      set({ botId: id });
    },

    start(choice, botId) {
      cancelBot();
      const color: Color = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
      reset({
        screen: 'play',
        moves: [],
        playerColor: color,
        orientation: color,
        seed: Math.floor(Math.random() * 2 ** 31),
        ...(botId ? { botId } : {}),
      });
      persist();
      preAnalyse();
      maybeBotMove();
    },

    resume() {
      const saved = get().saved;
      if (!saved) return;
      cancelBot();
      reset({
        screen: 'play',
        moves: saved.moves,
        playerColor: saved.playerColor,
        orientation: saved.orientation,
        seed: saved.seed,
        botId: saved.botId,
        assisted: saved.assisted ?? false,
      });
      reviewAll();
      preAnalyse();
      maybeBotMove();
    },

    playerMove(from, to, promotion) {
      const s = get();
      if (s.screen !== 'play' || s.botThinking || outcomeOf(s)) return false;
      const game = Game.fromUci(s.moves);
      if (game.turn !== s.playerColor) return false;
      if (!game.move(from, to, promotion)) return false;
      set({ moves: game.uciMoves, hint: null, revealBest: false });
      afterMove('player');
      maybeBotMove();
      return true;
    },

    undo() {
      const s = get();
      if (!canUndo(s)) return;
      const remove = undoPlies(s);
      cancelBot();
      const moves = s.moves.slice(0, s.moves.length - remove);
      set({ moves, assisted: true });
      forgetReviewsFrom(moves.length + 1);
      persist();
      preAnalyse();
    },

    retry() {
      if (canRetry(get())) get().undo();
    },

    askHint() {
      const s = get();
      if (s.screen !== 'play' || s.botThinking || outcomeOf(s) || s.hintBusy) return;
      const fen = replay(s.moves).fens.at(-1)!;
      set({ hintBusy: true });
      void getAnalyzer()
        .get(fen, { depth: DEPTH_VALUE[useSettings.getState().depth], multipv: 1, priority: PRIORITY.hint, minDepth: 10 })
        .then((e) => {
          const uci = e.lines[0]?.pv[0];
          const san = uci ? uciToSan(fen, uci) : null;
          if (uci && san && replay(get().moves).fens.at(-1) === fen) set({ hint: { fen, uci, san } });
        })
        .catch(() => undefined)
        .finally(() => set({ hintBusy: false }));
    },

    showBest() {
      set({ revealBest: true });
    },

    flip() {
      set({ orientation: get().orientation === 'w' ? 'b' : 'w' });
      persist();
    },

    resign() {
      const s = get();
      if (s.screen !== 'play' || outcomeOf(s)) return;
      cancelBot();
      set({ resigned: resignation(s.playerColor) });
      persist();
      void finish();
    },

    retryBot() {
      maybeBotMove();
    },

    leave() {
      cancelBot();
      set({ screen: 'home' });
    },
  };
});
