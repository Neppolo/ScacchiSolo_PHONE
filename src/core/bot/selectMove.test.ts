import { test } from 'vitest';
import assert from 'node:assert/strict';
import { selectBotMove } from './selectMove';
import { getProfile } from './profiles';
import { createRng } from './rng';
import type { InfoLine } from '../engine/uci';

const line = (multipv: number, cp: number, uci: string): InfoLine => ({ depth: 10, multipv, score: { cp }, pv: [uci] });
const legal = ['e2e4', 'd2d4', 'a2a3'].map((uci) => ({ uci, isCapture: false, isCheck: false }));

const run = (id: string, seed: number, n: number) =>
  selectBotMove({
    profile: getProfile(id)!,
    lines: [line(1, 30, 'e2e4'), line(2, 28, 'd2d4'), line(3, -200, 'a2a3')],
    best: 'e2e4',
    color: 'w',
    legalMoves: legal,
    mateInOne: null,
    botMoveNumber: n,
    rng: createRng(seed),
  });

test('stesso seme, stessa mossa (bot manuale e nativo)', () => {
  for (const id of ['pedina-distratta', 'il-custode']) {
    for (let seed = 1; seed < 20; seed++) assert.equal(run(id, seed, 2), run(id, seed, 2));
  }
});

test('bot nativo: dopo le prime 6 mosse gioca la migliore; prima non gioca mai la linea da -200', () => {
  for (let seed = 1; seed < 50; seed++) {
    assert.equal(run('il-custode', seed, 7), 'e2e4');
    assert.notEqual(run('il-custode', seed, 2), 'a2a3');
  }
});

test('bot nativo varia le prime mosse tra linee quasi equivalenti', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed < 50; seed++) seen.add(run('il-custode', seed, 1));
  assert.deepEqual([...seen].sort(), ['d2d4', 'e2e4']);
});
