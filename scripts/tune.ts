/**
 * Taratura dei bot: partite bot contro bot con Stockfish vero (file in public/engine, via Node).
 *
 *   npx tsx scripts/tune.ts --pairs 400:600,600:800 --games 100 --parallel 4
 *
 * Per ogni coppia (debole:forte) gioca N partite, colori alternati, e riporta quanto vince il bot più forte.
 * Obiettivo (ARCHITECTURE.md, fase 6): tra il 55% e il 75% per il più forte, circa 100 Elo di distacco.
 * `--movetime MS` accorcia la ricerca dei bot nativi (solo per prove veloci: cambia la forza).
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { EngineClient, type WorkerLike } from '../src/core/engine/engineClient';
import { Game } from '../src/core/chess/game';
import { BOT_PROFILES, getProfile, type BotProfile } from '../src/core/bot/profiles';
import { searchLimitFor, uciOptionsFor } from '../src/core/bot/strength';
import { linesToRequest, selectBotMove } from '../src/core/bot/selectMove';
import { createRng } from '../src/core/bot/rng';

const require_ = createRequire(import.meta.url);
const ENGINE = require_.resolve('stockfish/bin/stockfish-19-lite-single.js');

function createWorker(): WorkerLike {
  const child = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'ignore'] });
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage: (m) => void child.stdin.write(`${m}\n`),
    terminate: () => void child.kill(),
  };
  let buf = '';
  child.stdout.on('data', (d: Buffer) => {
    buf += d.toString();
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) worker.onmessage?.({ data: line });
  });
  return worker;
}

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};

const MAX_PLIES = 240;
const movetimeOverride = Number(arg('movetime', '0')) || undefined;

async function playMove(engine: EngineClient, game: Game, profile: BotProfile, rngSeed: number): Promise<string> {
  const botMoveNumber = Math.floor(game.ply / 2) + 1;
  engine.configure(uciOptionsFor(profile));
  const limit = searchLimitFor(profile);
  const result = await engine.search(game.fen, {
    depth: limit.depth,
    movetimeMs: limit.depth === undefined && movetimeOverride ? movetimeOverride : limit.movetimeMs,
    multipv: linesToRequest(profile, botMoveNumber),
  });
  return selectBotMove({
    profile,
    lines: result.lines,
    best: result.best,
    color: game.turn,
    legalMoves: game.legalMoves(),
    mateInOne: game.mateInOne(),
    botMoveNumber,
    rng: createRng(rngSeed + game.ply),
  });
}

/** Punteggio del bot `a` (1, 0.5, 0) giocando `a` con il Bianco se `aIsWhite`. */
async function playGame(a: BotProfile, b: BotProfile, aIsWhite: boolean, engines: [EngineClient, EngineClient], seed: number): Promise<number> {
  const game = new Game();
  while (game.ply < MAX_PLIES && !game.outcome()) {
    const aTurn = (game.turn === 'w') === aIsWhite;
    const uci = await playMove(aTurn ? engines[0] : engines[1], game, aTurn ? a : b, seed + (aTurn ? 0 : 7919));
    if (!game.moveUci(uci)) throw new Error(`Mossa illegale ${uci}`);
  }
  const out = game.outcome();
  if (!out || out.result === '1/2-1/2') return 0.5;
  return (out.result === '1-0') === aIsWhite ? 1 : 0;
}

async function runPair(weakId: string, strongId: string, games: number, parallel: number): Promise<{ strong: number; draws: number }> {
  const weak = getProfile(weakId);
  const strong = getProfile(strongId);
  if (!weak || !strong) throw new Error(`Bot sconosciuto: ${weakId}/${strongId}`);
  let next = 0;
  let strongScore = 0;
  let draws = 0;
  const lanes = Array.from({ length: parallel }, async () => {
    const engines: [EngineClient, EngineClient] = [
      new EngineClient({ createWorker, requestTimeoutMs: 20000 }),
      new EngineClient({ createWorker, requestTimeoutMs: 20000 }),
    ];
    await Promise.all(engines.map((e) => e.init()));
    for (;;) {
      const i = next++;
      if (i >= games) break;
      const score = await playGame(strong, weak, i % 2 === 0, engines, 1000 + i * 31);
      strongScore += score;
      if (score === 0.5) draws++;
    }
    engines.forEach((e) => e.dispose());
  });
  await Promise.all(lanes);
  return { strong: strongScore, draws };
}

const eloDiff = (p: number): number => (p <= 0 ? Infinity : p >= 1 ? -Infinity : -400 * Math.log10(1 / p - 1));

async function main() {
  const ids = BOT_PROFILES.map((p) => p.id);
  const pairsArg = arg('pairs', ids.slice(0, -1).map((id, i) => `${id}:${ids[i + 1]}`).join(','));
  const games = Number(arg('games', '100'));
  const parallel = Number(arg('parallel', '4'));
  const byElo = (s: string) => BOT_PROFILES.find((p) => String(p.elo) === s || p.id === s)?.id ?? s;
  for (const pair of pairsArg.split(',')) {
    const [w, s] = pair.split(':').map((x) => byElo(x!));
    const t0 = Date.now();
    const r = await runPair(w!, s!, games, parallel);
    const p = r.strong / games;
    const ok = p >= 0.55 && p <= 0.75 ? 'OK ' : 'FUORI';
    console.log(
      `${w} ← ${s}: il più forte fa ${(p * 100).toFixed(1)}% (${games} partite, ${r.draws} patte) ≈ ${eloDiff(p).toFixed(0)} Elo [${ok}] ${((Date.now() - t0) / 1000).toFixed(0)}s`,
    );
  }
}

void main().then(() => process.exit(0));
