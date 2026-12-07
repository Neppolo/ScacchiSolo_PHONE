import { test } from 'vitest';
import assert from 'node:assert/strict';
import { reviewMove, type PositionEval } from './review';
import type { InfoLine, Score } from '../engine/uci';

const line = (multipv: number, score: Score, pv: string[]): InfoLine => ({ depth: 12, multipv, score, pv });
const ev = (fen: string, ...lines: InfoLine[]): PositionEval => ({ fen, depth: 12, lines });

const run = (o: {
  fenBefore: string;
  moves: string[];
  before: PositionEval;
  after: PositionEval | null;
  opponentJustErred?: boolean;
}) =>
  reviewMove({
    ply: o.moves.length,
    moves: o.moves,
    fenBefore: o.fenBefore,
    before: o.before,
    after: o.after,
    outcomeAfter: null,
    opponentJustErred: o.opponentJustErred ?? false,
  });

// Quando serve un "dopo" qualunque, la fen non viene letta dal giudizio.
const ANY = 'x';
const MID = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';

test('migliore, eccellente, buona, imprecisione, errore, svista in base alla perdita', () => {
  const fen = MID;
  const before = ev(fen, line(1, { cp: 0 }, ['e1d2']), line(2, { cp: -5 }, ['e1f1']));
  const cases: [string, number, string][] = [
    ['e1d2', 0, 'migliore'],
    ['e1f1', -8, 'eccellente'],
    ['e1d1', -35, 'buona'],
    ['e1f2', -80, 'imprecisione'],
    ['e2e3', -150, 'errore'],
    ['e2e4', -400, 'svista'],
  ];
  for (const [uci, cp, expected] of cases) {
    const r = run({ fenBefore: fen, moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', uci], before, after: ev(ANY, line(1, { cp }, [])) });
    assert.equal(r?.category, expected, `${uci} ${cp}`);
  }
});

test('libro: prima mossa e4', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const r = run({ fenBefore: start, moves: ['e2e4'], before: ev(start, line(1, { cp: 30 }, ['e2e4'])), after: ev(ANY, line(1, { cp: 30 }, [])) });
  assert.equal(r?.category, 'libro');
  assert.match(r?.explanation ?? '', /libro/i);
});

test('grande: unica mossa buona (la seconda linea perde 15 punti o più)', () => {
  const r = run({
    fenBefore: MID,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e1d2'],
    before: ev(MID, line(1, { cp: 0 }, ['e1d2']), line(2, { cp: -300 }, ['e1f1'])),
    after: ev(ANY, line(1, { cp: 0 }, [])),
  });
  assert.equal(r?.category, 'grande');
});

test('brillante: sacrifica un pezzo e la valutazione non scende', () => {
  const fen = '4k3/8/8/4p3/8/4B3/8/4K3 w - - 0 1';
  const r = run({
    fenBefore: fen,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e3d4'],
    before: ev(fen, line(1, { cp: 60 }, ['e3d4']), line(2, { cp: 20 }, ['e1d2'])),
    after: ev(ANY, line(1, { cp: 55 }, ['e5d4'])),
  });
  assert.equal(r?.category, 'brillante');
});

test('occasione persa: stavi vincendo, l’avversario aveva appena sbagliato, e non sfrutti', () => {
  const before = ev(MID, line(1, { cp: 400 }, ['e1d2']), line(2, { cp: 350 }, ['e1f1']));
  const after = ev(ANY, line(1, { cp: 100 }, []));
  const moves = ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e1f2'];
  assert.equal(run({ fenBefore: MID, moves, before, after, opponentJustErred: true })?.category, 'occasione_persa');
  assert.equal(run({ fenBefore: MID, moves, before, after, opponentJustErred: false })?.category, 'svista');
});

test('spiegazione 1: matto concesso', () => {
  const r = run({
    fenBefore: MID,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e1d2'],
    before: ev(MID, line(1, { cp: 0 }, ['e1f1'])),
    after: ev(ANY, line(1, { mate: -1 }, ['a5a4'])),
  });
  assert.equal(r?.explanation, 'Ora il Nero ha matto in 1.');
});

test('spiegazione 2: avevi un matto (mossa in notazione italiana)', () => {
  const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
  const r = run({
    fenBefore: fen,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'f2f3'],
    before: ev(fen, line(1, { mate: 1 }, ['a1a8'])),
    after: ev(ANY, line(1, { cp: 700 }, [])),
  });
  assert.equal(r?.explanation, 'C’era matto in 1 con Ta8#.');
});

test('spiegazione 3: perdi un pezzo', () => {
  const fen = '4k3/8/4p3/8/8/4N3/8/4K3 w - - 0 1';
  const r = run({
    fenBefore: fen,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e3d5'],
    before: ev(fen, line(1, { cp: 0 }, ['e1d2'])),
    after: ev(ANY, line(1, { cp: -300 }, ['e6d5'])),
  });
  assert.equal(r?.category, 'svista');
  assert.equal(r?.explanation, 'Perdi un cavallo dopo exd5.');
});

test('spiegazione 4: potevi prendere la torre', () => {
  const fen = '4k3/8/8/5r2/8/4N3/8/4K3 w - - 0 1';
  const r = run({
    fenBefore: fen,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e1e2'],
    before: ev(fen, line(1, { cp: 500 }, ['e3f5', 'e8d7'])),
    after: ev(ANY, line(1, { cp: 0 }, ['f5f8'])),
  });
  assert.equal(r?.explanation, 'Potevi prendere la torre con Cxf5.');
});

test('spiegazione 5: frase generica con la mossa migliore', () => {
  const r = run({
    fenBefore: MID,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e2e3'],
    before: ev(MID, line(1, { cp: 0 }, ['e1d2'])),
    after: ev(ANY, line(1, { cp: -70 }, [])),
  });
  assert.equal(r?.explanation, 'Imprecisione. La migliore era Rd2.');
});

test('senza analisi non si giudica; fine partita: matto dato = 100', () => {
  assert.equal(run({ fenBefore: MID, moves: ['e1d2'], before: ev(MID), after: null }), null);
  const r = reviewMove({
    ply: 5,
    moves: ['a2a3', 'a7a6', 'a3a4', 'a6a5', 'e1d2'],
    fenBefore: MID,
    before: ev(MID, line(1, { cp: 0 }, ['e1d2'])),
    after: null,
    outcomeAfter: { result: '1-0', termination: 'matto' },
    opponentJustErred: false,
  });
  assert.equal(r?.winAfter, 100);
  assert.equal(r?.whiteWinAfter, 100);
});
