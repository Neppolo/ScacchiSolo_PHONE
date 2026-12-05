import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBestMove, parseInfoLine } from './uci';

test('punteggio in centipedoni, Bianco al tratto: resta invariato', () => {
  const r = parseInfoLine('info depth 12 seldepth 18 multipv 1 score cp 34 nodes 1000 pv e2e4 e7e5 g1f3', 'w');
  assert.ok(r);
  assert.equal(r.depth, 12);
  assert.equal(r.multipv, 1);
  assert.deepEqual(r.score, { cp: 34 });
  assert.deepEqual(r.pv, ['e2e4', 'e7e5', 'g1f3']);
});

test('Nero al tratto: il punteggio viene portato al punto di vista del Bianco', () => {
  const r = parseInfoLine('info depth 10 multipv 2 score cp 50 pv e7e5', 'b');
  assert.ok(r);
  assert.equal(r.multipv, 2);
  assert.deepEqual(r.score, { cp: -50 });
});

test('matto resta un tipo a parte e cambia segno col Nero', () => {
  assert.deepEqual(parseInfoLine('info depth 5 score mate 3 pv h5f7', 'w')?.score, { mate: 3 });
  assert.deepEqual(parseInfoLine('info depth 5 score mate 3 pv h5f7', 'b')?.score, { mate: -3 });
  assert.deepEqual(parseInfoLine('info depth 5 score mate -2 pv a1a2', 'b')?.score, { mate: 2 });
});

test('multipv assente vale 1', () => {
  assert.equal(parseInfoLine('info depth 3 score cp 0 pv e2e4', 'w')?.multipv, 1);
});

test('righe da ignorare', () => {
  assert.equal(parseInfoLine('info string NNUE evaluation using nn.nnue', 'w'), null);
  assert.equal(parseInfoLine('info depth 5 currmove e2e4 currmovenumber 1', 'w'), null);
  assert.equal(parseInfoLine('info depth 8 score cp 100 lowerbound pv e2e4', 'w'), null);
  assert.equal(parseInfoLine('info depth 8 score cp 100 upperbound pv e2e4', 'w'), null);
  assert.equal(parseInfoLine('readyok', 'w'), null);
  assert.equal(parseInfoLine('info depth 8 score cp 100', 'w'), null);
});

test('bestmove con e senza ponder, e posizione senza mosse', () => {
  assert.deepEqual(parseBestMove('bestmove e2e4 ponder e7e5'), { best: 'e2e4', ponder: 'e7e5' });
  assert.deepEqual(parseBestMove('bestmove g1f3'), { best: 'g1f3', ponder: null });
  assert.deepEqual(parseBestMove('bestmove (none)'), { best: null, ponder: null });
  assert.equal(parseBestMove('info depth 1'), null);
});
