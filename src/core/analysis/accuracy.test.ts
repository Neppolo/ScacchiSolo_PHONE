import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameAccuracy, moveAccuracy, winLoss } from './accuracy';

const near = (a: number, b: number, eps = 0.05) => assert.ok(Math.abs(a - b) < eps, `${a} non vicino a ${b}`);

test('perdita nulla = 100% e perdita non negativa', () => {
  near(moveAccuracy(0), 100, 0.01);
  assert.equal(winLoss(50, 60), 0);
  assert.equal(winLoss(60, 50), 10);
});

test('valori noti: -10 punti = circa 64%, -20 punti = circa 40%', () => {
  near(moveAccuracy(10), 63.6, 0.1);
  near(moveAccuracy(20), 40.0, 0.1);
});

test('la precisione scende al crescere della perdita ed è tra 0 e 100', () => {
  let prev = 101;
  for (const d of [0, 1, 2, 5, 10, 20, 40, 80, 100, 500]) {
    const a = moveAccuracy(d);
    assert.ok(a >= 0 && a <= 100);
    assert.ok(a <= prev);
    prev = a;
  }
});

test('partita: tutte perfette = 100, nessuna mossa = null', () => {
  near(gameAccuracy([100, 100, 100]) ?? -1, 100, 0.001);
  assert.equal(gameAccuracy([]), null);
});

test('la media armonica punisce la singola svista', () => {
  const arith = (100 + 100 + 100 + 5) / 4;
  const game = gameAccuracy([100, 100, 100, 5]);
  assert.ok(game !== null && game < arith);
});

test('una mossa a 0% non provoca divisione per zero', () => {
  const game = gameAccuracy([0, 0]);
  assert.ok(game !== null && Number.isFinite(game));
});
