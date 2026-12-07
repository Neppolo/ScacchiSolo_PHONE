import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PositionAnalyzer } from './analyzer';
import type { EngineClient } from '../engine/engineClient';

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const fakeEngine = () => {
  let searches = 0;
  const engine = {
    init: async () => undefined,
    search: async (fen: string) => {
      searches++;
      return {
        fen,
        best: 'e2e4',
        lines: [
          { depth: 12, multipv: 1, score: { cp: 30 }, pv: ['e2e4'] },
          { depth: 12, multipv: 2, score: { cp: 20 }, pv: ['d2d4'] },
        ],
      };
    },
  } as unknown as EngineClient;
  return { engine, count: () => searches };
};

test('ogni posizione si analizza una volta sola, anche con richieste simultanee', async () => {
  const { engine, count } = fakeEngine();
  const a = new PositionAnalyzer(engine);
  const [x, y] = await Promise.all([a.get(FEN, { priority: 1 }), a.get(FEN, { priority: 3 })]);
  await a.get(FEN, { priority: 1 });
  assert.equal(count(), 1);
  assert.equal(x, y);
  assert.equal(a.peek(FEN)?.lines.length, 2);
});

test('usa il disco se c’è, e ci scrive quello che calcola', async () => {
  const { engine, count } = fakeEngine();
  const saved = new Map<string, unknown>();
  const storage = {
    get: async (fen: string) => (saved.get(fen) as never) ?? null,
    put: async (e: { fen: string }) => void saved.set(e.fen, e),
  };
  await new PositionAnalyzer(engine, storage).get(FEN, { priority: 1 });
  assert.equal(saved.size, 1);
  await new PositionAnalyzer(engine, storage).get(FEN, { priority: 1 });
  assert.equal(count(), 1);
});

test('una analisi troppo superficiale viene rifatta', async () => {
  const { engine, count } = fakeEngine();
  const a = new PositionAnalyzer(engine);
  await a.get(FEN, { priority: 1 });
  await a.get(FEN, { priority: 1, minDepth: 14 });
  assert.equal(count(), 2);
});
