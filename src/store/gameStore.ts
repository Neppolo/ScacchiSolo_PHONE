import { create } from 'zustand';
import { Game, resignation, type Outcome } from '../core/chess/game';
import { CancelledError } from '../core/engine/engineClient';
import { getProfile, recommendedBot, type BotProfile } from '../core/bot/profiles';
import { uciOptionsFor, searchLimitFor } from '../core/bot/strength';
import { linesToRequest, selectBotMove } from '../core/bot/selectMove';
import { humanDelayMs } from '../core/bot/chooseMove';
import { createRng } from '../core/bot/rng';
import { clearCurrentGame, loadCurrentGame, saveCurrentGame, type SavedGame } from '../core/storage/db';
import { getEnginePool } from '../app/engine';
import { prepareEngine } from '../app/engineLoader';
import type { Color } from '../core/engine/uci';

/** Elo di partenza del giocatore (la stima vera arriva in fase 4). */
export const START_PLAYER_ELO = 800;

export function botById(id: string): BotProfile {
  const profile = getProfile(id) ?? getProfile('il-custode');
  if (!profile) throw new Error(`Bot ${id} non trovato`);
  return profile;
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

  loadSaved(): Promise<void>;
  selectBot(id: string): void;
  start(choice: Color | 'random'): void;
  resume(): void;
  playerMove(from: string, to: string, promotion?: string): boolean;
  undo(): void;
  flip(): void;
  resign(): void;
  retryBot(): void;
  leave(): void;
}

let botToken = 0;

export const outcomeOf = (state: Pick<GameState, 'moves' | 'resigned'>): Outcome | null =>
  state.resigned ?? Game.fromUci(state.moves).outcome();

export const canUndo = (s: GameState): boolean => {
  if (s.screen !== 'play' || outcomeOf(s)) return false;
  const min = s.playerColor === 'w' ? 0 : 1;
  const turn = Game.fromUci(s.moves).turn;
  const remove = turn === s.playerColor ? 2 : 1;
  return s.moves.length - remove >= min;
};

export const useGameStore = create<GameState>((set, get) => {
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
      updatedAt: Date.now(),
    };
    void saveCurrentGame(saved);
    set({ saved });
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
        persist();
      } catch (error) {
        if (token !== botToken || error instanceof CancelledError) return;
        set({ botThinking: false, engineError: true, engineErrorDetail: error instanceof Error ? error.message : String(error) });
      }
    })();
  };

  const cancelBot = () => {
    botToken++;
    getEnginePool().bot.stop();
    set({ botThinking: false, engineError: false });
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

    async loadSaved() {
      const saved = await loadCurrentGame();
      // Una partita salvata con mosse non valide non si riprende.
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

    start(choice) {
      cancelBot();
      const color: Color = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
      set({
        screen: 'play',
        moves: [],
        playerColor: color,
        orientation: color,
        seed: Math.floor(Math.random() * 2 ** 31),
        resigned: null,
      });
      persist();
      maybeBotMove();
    },

    resume() {
      const saved = get().saved;
      if (!saved) return;
      cancelBot();
      set({
        screen: 'play',
        moves: saved.moves,
        playerColor: saved.playerColor,
        orientation: saved.orientation,
        seed: saved.seed,
        botId: saved.botId,
        resigned: null,
      });
      maybeBotMove();
    },

    playerMove(from, to, promotion) {
      const s = get();
      if (s.screen !== 'play' || s.botThinking || outcomeOf(s)) return false;
      const game = Game.fromUci(s.moves);
      if (game.turn !== s.playerColor) return false;
      if (!game.move(from, to, promotion)) return false;
      set({ moves: game.uciMoves });
      persist();
      maybeBotMove();
      return true;
    },

    undo() {
      const s = get();
      if (!canUndo(s)) return;
      const turn = Game.fromUci(s.moves).turn;
      const remove = turn === s.playerColor ? 2 : 1;
      cancelBot();
      set({ moves: s.moves.slice(0, s.moves.length - remove) });
      persist();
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
