import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedScore, kFactor, updateElo } from './playerElo';

test('punteggio atteso', () => {
  assert.equal(expectedScore(1000, 1000), 0.5);
  assert.ok(Math.abs(expectedScore(1400, 1000) - 0.9091) < 0.001);
  assert.ok(Math.abs(expectedScore(1000, 1400) + expectedScore(1400, 1000) - 1) < 1e-12);
});

test('K = 40 per le prime 20 partite, poi 20', () => {
  assert.equal(kFactor(0), 40);
  assert.equal(kFactor(19), 40);
  assert.equal(kFactor(20), 20);
});

test('aggiornamento: pari Elo, vittoria alla prima partita = +20', () => {
  assert.deepEqual(updateElo({ elo: 800, gamesPlayed: 0, botElo: 800, score: 1 }), { elo: 820, delta: 20 });
  assert.deepEqual(updateElo({ elo: 800, gamesPlayed: 0, botElo: 800, score: 0 }), { elo: 780, delta: -20 });
  assert.equal(updateElo({ elo: 800, gamesPlayed: 0, botElo: 800, score: 0.5 }).delta, 0);
});

test('battere un bot più forte vale più che battere uno più debole', () => {
  const up = updateElo({ elo: 1000, gamesPlayed: 30, botElo: 1400, score: 1 }).delta;
  const down = updateElo({ elo: 1000, gamesPlayed: 30, botElo: 600, score: 1 }).delta;
  assert.ok(up > down && down >= 0);
});
