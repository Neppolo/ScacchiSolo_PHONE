import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createRng, pickWeighted } from './rng';
import { BOT_PROFILES, bandOf, getProfile, recommendedBot } from './profiles';
import { goCommand, searchLimitFor, setOptionCommand, uciOptionsFor, UCI_ELO_MIN } from './strength';
import {
  chooseManualMove,
  humanDelayMs,
  pickOpeningMove,
  type Candidate,
  type LegalMove,
} from './chooseMove';

const profile = (id: string) => {
  const p = getProfile(id);
  assert.ok(p, `profilo ${id} mancante`);
  return p;
};

test('rng: stesso seme, stessa sequenza; semi diversi, sequenze diverse', () => {
  const a = createRng(42);
  const b = createRng(42);
  const c = createRng(43);
  const sa = Array.from({ length: 5 }, a);
  const sb = Array.from({ length: 5 }, b);
  const sc = Array.from({ length: 5 }, c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  for (const x of sa) assert.ok(x >= 0 && x < 1);
});

test('pickWeighted rispetta i pesi e non sceglie pesi nulli', () => {
  const rng = createRng(1);
  for (let i = 0; i < 200; i++) assert.equal(pickWeighted([0, 1, 0], rng), 1);
  const counts = [0, 0];
  for (let i = 0; i < 4000; i++) counts[pickWeighted([1, 3], rng)]!++;
  assert.ok(counts[1]! > counts[0]! * 2);
});

test('profili: Elo crescenti, id unici, metodi coerenti con il limite di 1320', () => {
  const elos = BOT_PROFILES.map((p) => p.elo);
  assert.deepEqual(elos, [...elos].sort((x, y) => x - y));
  assert.equal(new Set(BOT_PROFILES.map((p) => p.id)).size, BOT_PROFILES.length);
  for (const p of BOT_PROFILES) {
    if (p.elo < UCI_ELO_MIN) assert.equal(p.method, 'manual', p.id);
    if (p.method === 'manual') {
      assert.ok(p.depth !== undefined && p.randomMoveProb > 0 && p.temperature > 0, p.id);
    }
    if (p.method === 'native') assert.ok(p.elo >= UCI_ELO_MIN, p.id);
  }
});

test('fasce e bot consigliato', () => {
  assert.equal(bandOf(400), 'Principiante');
  assert.equal(bandOf(1000), 'Intermedio');
  assert.equal(bandOf(1600), 'Avanzato');
  assert.equal(bandOf(2200), 'Esperto');
  assert.equal(recommendedBot(800).elo, 800);
  assert.equal(recommendedBot(900).elo, 800); // a pari distanza vince il più debole
  assert.equal(recommendedBot(1390).elo, 1400);
  assert.equal(recommendedBot(5000).id, 'massimo');
});

test('opzioni UCI e comandi di ricerca', () => {
  const nativeOpts = uciOptionsFor(profile('il-bibliotecario'));
  assert.deepEqual(nativeOpts, [
    { name: 'UCI_LimitStrength', value: true },
    { name: 'UCI_Elo', value: 1800 },
  ]);
  assert.equal(setOptionCommand(nativeOpts[1]!), 'setoption name UCI_Elo value 1800');
  assert.deepEqual(uciOptionsFor(profile('pedina-distratta')), [{ name: 'UCI_LimitStrength', value: false }]);
  assert.equal(goCommand(searchLimitFor(profile('pedina-distratta'))), 'go depth 2');
  assert.equal(goCommand(searchLimitFor(profile('il-custode'))), 'go movetime 500');
  assert.equal(goCommand(searchLimitFor(profile('massimo'))), 'go movetime 1500');
  assert.equal(searchLimitFor(profile('pedina-distratta')).multipv, 8);
});

const legal: LegalMove[] = [
  { uci: 'a2a3', isCapture: false, isCheck: false },
  { uci: 'b2b3', isCapture: false, isCheck: false },
  { uci: 'c4d5', isCapture: true, isCheck: false },
  { uci: 'h5f7', isCapture: false, isCheck: true },
];
const lines: Candidate[] = [
  { uci: 'a2a3', win: 60 },
  { uci: 'b2b3', win: 50 },
  { uci: 'c4d5', win: 10 },
];

test('matto in 1: sempre giocato da 800 in su, anche con mosse casuali al 30%', () => {
  const p = { ...profile('alfiere-pigro'), randomMoveProb: 1 };
  const rng = createRng(7);
  for (let i = 0; i < 50; i++) {
    assert.equal(chooseManualMove({ profile: p, candidates: lines, legalMoves: legal, mateInOne: 'h5f7', rng }), 'h5f7');
  }
});

test('con lo stesso seme la mossa è sempre la stessa', () => {
  const p = profile('cavallo-curioso');
  const run = () => {
    const rng = createRng(99);
    return Array.from({ length: 30 }, () =>
      chooseManualMove({ profile: p, candidates: lines, legalMoves: legal, mateInOne: null, rng }),
    );
  };
  assert.deepEqual(run(), run());
});

test('bot debole sbaglia molto più spesso di bot forte', () => {
  const frequencyOfBest = (id: string) => {
    const rng = createRng(2024);
    let best = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) {
      const m = chooseManualMove({ profile: profile(id), candidates: lines, legalMoves: legal, mateInOne: null, rng });
      if (m === 'a2a3') best++;
    }
    return best / n;
  };
  const weak = frequencyOfBest('pedina-distratta');
  const strong = frequencyOfBest('dama-testarda');
  // Qui conta solo la parte "mossa casuale + temperatura": nel gioco vero la profondità di ricerca
  // aggiunge il resto del distacco (valori tarati con scripts/tune.ts il 2026-12-07).
  assert.ok(strong > weak + 0.05, `forte ${strong} debole ${weak}`);
  assert.ok(strong > 0.7, `forte ${strong}`);
});

test('senza linee del motore si ripiega su una mossa legale; senza mosse legali si segnala', () => {
  const rng = createRng(5);
  const m = chooseManualMove({ profile: profile('pedina-distratta'), candidates: [], legalMoves: legal, mateInOne: null, rng });
  assert.ok(legal.some((l) => l.uci === m));
  assert.throws(() =>
    chooseManualMove({ profile: profile('pedina-distratta'), candidates: lines, legalMoves: [], mateInOne: null, rng }),
  );
});

test('varietà d’apertura: solo linee entro 3 punti, solo nelle prime 6 mosse del bot', () => {
  const opening: Candidate[] = [
    { uci: 'e2e4', win: 55 },
    { uci: 'd2d4', win: 54 },
    { uci: 'c2c4', win: 53 },
    { uci: 'a2a4', win: 40 },
  ];
  const seen = new Set<string>();
  const rng = createRng(3);
  for (let i = 0; i < 200; i++) seen.add(pickOpeningMove(opening, 2, rng)!);
  assert.deepEqual([...seen].sort(), ['c2c4', 'd2d4', 'e2e4']);
  assert.equal(pickOpeningMove(opening, 7, rng), 'e2e4');
  assert.equal(pickOpeningMove([], 1, rng), null);
});

test('attesa umana tra 400 e 1500 ms', () => {
  const rng = createRng(11);
  for (let i = 0; i < 200; i++) {
    const d = humanDelayMs(rng);
    assert.ok(d >= 400 && d <= 1500);
  }
});
