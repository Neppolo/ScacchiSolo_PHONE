import { test } from 'vitest';
import assert from 'node:assert/strict';
import { runReview, ReviewCancelled } from './reviewRunner';
import type { PositionEval } from './review';

// Analizzatore finto: il Bianco è sempre un po' meglio, la linea migliore è sempre la mossa giocata dopo.
const fakeAnalyzer = () => {
  const asked: string[] = [];
  return {
    asked,
    analyzer: {
      get: async (fen: string): Promise<PositionEval> => {
        asked.push(fen);
        return { fen, depth: 14, lines: [{ depth: 14, multipv: 1, score: { cp: 20 }, pv: [] }] };
      },
    },
  };
};

const MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6'];

test('analizza ogni posizione una volta e giudica tutte le mosse, con avanzamento', async () => {
  const { analyzer, asked } = fakeAnalyzer();
  const progress: [number, number][] = [];
  const reviews = await runReview({ moves: MOVES, analyzer, onProgress: (d, t) => progress.push([d, t]) });
  assert.equal(asked.length, 5);
  assert.deepEqual(progress.at(-1), [5, 5]);
  assert.equal(reviews.length, 4);
  assert.deepEqual(reviews.map((r) => r.ply), [1, 2, 3, 4]);
  assert.equal(reviews[0]?.category, 'libro');
});

test('partita finita con matto: l’ultima posizione non si analizza e l’ultima mossa vale 100', async () => {
  const { analyzer, asked } = fakeAnalyzer();
  const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  const reviews = await runReview({ moves, analyzer });
  assert.equal(asked.length, 4);
  assert.equal(reviews[3]?.winAfter, 100);
});

test('si può interrompere, e la pausa viene rispettata', async () => {
  const { analyzer } = fakeAnalyzer();
  let paused = 0;
  await runReview({ moves: MOVES, analyzer, waitIfPaused: async () => void paused++ });
  assert.equal(paused, 5);
  await assert.rejects(runReview({ moves: MOVES, analyzer, isCancelled: () => true }), ReviewCancelled);
});
