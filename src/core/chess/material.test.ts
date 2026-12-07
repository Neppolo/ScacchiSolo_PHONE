import { test } from 'vitest';
import assert from 'node:assert/strict';
import { materialBalance, playLine } from './material';
import { sanItalian } from '../analysis/san';

test('materiale: posizione iniziale pari; pezzo in più', () => {
  assert.equal(materialBalance('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 0);
  assert.equal(materialBalance('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 5);
  assert.equal(materialBalance('4k3/8/8/8/8/8/8/q3K3 w - - 0 1'), -9);
});

test('playLine riporta le catture e si ferma a una mossa illegale', () => {
  const r = playLine('4k3/8/4p3/8/8/4N3/8/4K3 w - - 0 1', ['e3d5', 'e6d5', 'zzzz', 'e1e2'], 4);
  assert.equal(r.played, 2);
  assert.deepEqual(r.captures.map((c) => [c.by, c.piece, c.san]), [['b', 'n', 'exd5']]);
});

test('notazione italiana', () => {
  assert.equal(sanItalian('Nf3'), 'Cf3');
  assert.equal(sanItalian('Qxh7+'), 'Dxh7+');
  assert.equal(sanItalian('Rxe8#'), 'Txe8#');
  assert.equal(sanItalian('Bb5'), 'Ab5');
  assert.equal(sanItalian('Kg1'), 'Rg1');
  assert.equal(sanItalian('e8=Q'), 'e8=D');
  assert.equal(sanItalian('exd5'), 'exd5');
  assert.equal(sanItalian('O-O'), 'O-O');
});
