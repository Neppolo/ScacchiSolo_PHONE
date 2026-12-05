import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMove, isSerious, type MoveContext } from './classify';

const base: MoveContext = {
  ply: 30,
  winBest: 50,
  winAfter: 50,
  isBest: true,
  winSecond: 48,
  sacrificedMaterial: 0,
  inBook: false,
  opponentJustErred: false,
};
const ctx = (over: Partial<MoveContext>): MoveContext => ({ ...base, ...over });
const lost = (loss: number, over: Partial<MoveContext> = {}) =>
  ctx({ isBest: false, winAfter: 50 - loss, ...over });

test('migliore: coincide con la prima linea', () => {
  assert.equal(classifyMove(base), 'migliore');
});

test('soglie di perdita', () => {
  assert.equal(classifyMove(lost(1.5)), 'eccellente');
  assert.equal(classifyMove(lost(2)), 'eccellente');
  assert.equal(classifyMove(lost(4)), 'buona');
  assert.equal(classifyMove(lost(5)), 'buona');
  assert.equal(classifyMove(lost(8)), 'imprecisione');
  assert.equal(classifyMove(lost(10)), 'imprecisione');
  assert.equal(classifyMove(lost(15)), 'errore');
  assert.equal(classifyMove(lost(20)), 'errore');
  assert.equal(classifyMove(lost(30)), 'svista');
});

test('una mossa che guadagna rispetto alla "migliore" non ha perdita negativa', () => {
  assert.equal(classifyMove(ctx({ isBest: false, winAfter: 55 })), 'eccellente');
});

test('libro solo entro la dodicesima semimossa', () => {
  assert.equal(classifyMove(ctx({ ply: 5, inBook: true })), 'libro');
  assert.equal(classifyMove(ctx({ ply: 12, inBook: true })), 'libro');
  assert.equal(classifyMove(ctx({ ply: 14, inBook: true })), 'migliore');
});

test('grande: la seconda linea perde almeno 15 punti', () => {
  assert.equal(classifyMove(ctx({ winSecond: 35 })), 'grande');
  assert.equal(classifyMove(ctx({ winSecond: 36 })), 'migliore');
  assert.equal(classifyMove(ctx({ winSecond: null })), 'migliore');
});

test('brillante: sacrificio con mossa migliore/eccellente in posizione non già vinta', () => {
  assert.equal(classifyMove(ctx({ sacrificedMaterial: 3, winBest: 60, winAfter: 60 })), 'brillante');
  assert.equal(classifyMove(ctx({ sacrificedMaterial: 3, isBest: false, winBest: 60, winAfter: 59 })), 'brillante');
  assert.equal(classifyMove(ctx({ sacrificedMaterial: 1, winBest: 60, winAfter: 60 })), 'migliore');
  assert.equal(
    classifyMove(ctx({ sacrificedMaterial: 3, winBest: 97, winAfter: 97, winSecond: 96 })),
    'migliore',
  );
  assert.equal(classifyMove(lost(8, { sacrificedMaterial: 3 })), 'imprecisione');
});

test('occasione persa: serve che l’avversario avesse appena sbagliato', () => {
  const winning = { winBest: 80, winAfter: 66 };
  assert.equal(classifyMove(ctx({ isBest: false, opponentJustErred: true, ...winning })), 'occasione_persa');
  assert.equal(classifyMove(ctx({ isBest: false, opponentJustErred: false, ...winning })), 'errore');
  // Non basta aver sbagliato prima: la posizione doveva essere buona.
  assert.equal(
    classifyMove(ctx({ isBest: false, opponentJustErred: true, winBest: 60, winAfter: 46 })),
    'errore',
  );
});

test('una svista da posizione vinta senza errore dell’avversario resta svista', () => {
  assert.equal(classifyMove(ctx({ isBest: false, winBest: 95, winAfter: 20 })), 'svista');
});

test('isSerious', () => {
  assert.equal(isSerious('errore'), true);
  assert.equal(isSerious('svista'), true);
  assert.equal(isSerious('imprecisione'), false);
});
