import { test } from 'node:test';
import assert from 'node:assert/strict';
import { winPercent, winPercentFor } from './winChance';

const near = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} non vicino a ${b}`);

test('parità = 50%', () => {
  near(winPercent({ cp: 0 }), 50);
});

test('valori noti della curva Lichess', () => {
  near(winPercent({ cp: 100 }), 59.1, 0.1);
  near(winPercent({ cp: 300 }), 75.1, 0.1);
});

test('simmetria: +x e -x sommano 100', () => {
  for (const cp of [10, 150, 400, 900]) {
    near(winPercent({ cp }) + winPercent({ cp: -cp }), 100, 1e-9);
  }
});

test('matto a favore = 100, contro = 0, già matto = 0', () => {
  assert.equal(winPercent({ mate: 4 }), 100);
  assert.equal(winPercent({ mate: -4 }), 0);
  assert.equal(winPercent({ mate: 0 }), 0);
});

test('punto di vista del Nero', () => {
  near(winPercentFor({ cp: 300 }, 'b'), 100 - winPercentFor({ cp: 300 }, 'w'), 1e-9);
  assert.equal(winPercentFor({ mate: 2 }, 'b'), 0);
});
