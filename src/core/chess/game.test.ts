import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Game, resignation } from './game';

test('partita nuova: Bianco muove, nessun esito', () => {
  const g = new Game();
  assert.equal(g.turn, 'w');
  assert.equal(g.outcome(), null);
  assert.equal(g.ply, 0);
});

test('mossa legale e illegale', () => {
  const g = new Game();
  assert.equal(g.move('e2', 'e5'), null);
  assert.equal(g.move('e2', 'e4')?.san, 'e4');
  assert.equal(g.turn, 'b');
  assert.deepEqual(g.uciMoves, ['e2e4']);
});

test('matto del barbiere: vince il Nero', () => {
  const g = Game.fromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.deepEqual(g.outcome(), { result: '0-1', termination: 'matto' });
});

test('matto del pastore: vince il Bianco', () => {
  const g = Game.fromUci(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']);
  assert.deepEqual(g.outcome(), { result: '1-0', termination: 'matto' });
});

test('stallo', () => {
  const g = Game.fromUci(['e2e3', 'a7a5', 'd1h5', 'a8a6', 'h5a5', 'h7h5', 'h2h4', 'a6h6', 'a5c7', 'f7f6', 'c7d7', 'e8f7', 'd7b7', 'd8d3', 'b7b8', 'd3h7', 'b8c8', 'f7g6', 'c8e6']);
  assert.deepEqual(g.outcome(), { result: '1/2-1/2', termination: 'stallo' });
});

test('ripetizione tripla', () => {
  const g = Game.fromUci(['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.deepEqual(g.outcome(), { result: '1/2-1/2', termination: 'ripetizione' });
});

test('promozione: richiede la scelta e produce il pezzo', () => {
  const h = new Game();
  // Posizione costruita giocando: pedone a7 arriva a promuovere.
  const moves = ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'g8f6'];
  for (const m of moves) assert.ok(h.moveUci(m), m);
  assert.equal(h.isPromotion('b7', 'a8'), true);
  assert.equal(h.isPromotion('b7', 'b8'), false);
  assert.equal(h.move('b7', 'a8', 'q')?.uci, 'b7a8q');
});

test('annulla riporta la posizione', () => {
  const g = Game.fromUci(['e2e4', 'e7e5']);
  g.undo(2);
  assert.equal(g.ply, 0);
  assert.equal(g.fen, new Game().fen);
});

test('fromUci rifiuta mosse illegali', () => {
  assert.throws(() => Game.fromUci(['e2e5']));
});

test('abbandono', () => {
  assert.deepEqual(resignation('w'), { result: '0-1', termination: 'abbandono' });
});

test('mosse legali per il bot e re sotto scacco', () => {
  const g = Game.fromUci(['e2e4', 'f7f5', 'd1h5']);
  assert.equal(g.inCheck, true);
  assert.equal(g.kingSquare('b'), 'e8');
  assert.ok(g.legalMoves().some((m) => m.uci === 'g7g6' && !m.isCapture));
});

test('replay e PGN', async () => {
  const { replay, buildPgn } = await import('./game');
  const r = replay(['e2e4', 'e7e5', 'g1f3']);
  assert.equal(r.fens.length, 4);
  assert.deepEqual(r.sans, ['e4', 'e5', 'Nf3']);
  const pgn = buildPgn(['e2e4', 'e7e5'], { white: 'Tu', black: 'Il Custode', date: new Date(2026, 11, 5), result: '1-0' });
  assert.match(pgn, /\[White "Tu"\]/);
  assert.match(pgn, /\[Date "2026.12.05"\]/);
  assert.match(pgn, /1\. e4 e5/);
});
