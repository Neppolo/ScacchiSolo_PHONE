import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPENING_LINES, isBookSequence, openingName } from './openings';

test('sequenze di libro e fuori libro', () => {
  assert.equal(isBookSequence([]), true);
  assert.equal(isBookSequence(['e2e4']), true);
  assert.equal(isBookSequence(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']), true);
  assert.equal(isBookSequence(['e2e4', 'a7a5']), false);
  assert.equal(isBookSequence(['h2h4']), false);
});

test('una sequenza più lunga di ogni linea non è di libro', () => {
  assert.equal(isBookSequence(['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3']), false);
});

test('nome: vince la linea più specifica', () => {
  assert.equal(openingName(['e2e4']), 'Apertura del pedone di Re');
  assert.equal(openingName(['e2e4', 'c7c5']), 'Difesa Siciliana');
  assert.equal(
    openingName('e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1g5'.split(' ')),
    'Siciliana, Najdorf',
  );
  assert.equal(openingName(['a2a3']), null);
});

test('linee ben formate: mosse UCI e niente duplicati', () => {
  const uci = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
  const seen = new Set<string>();
  for (const l of OPENING_LINES) {
    for (const m of l.moves.split(' ')) assert.match(m, uci, l.name);
    assert.ok(!seen.has(l.moves), `duplicata: ${l.name}`);
    seen.add(l.moves);
  }
});
