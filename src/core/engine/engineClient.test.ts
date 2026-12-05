import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CancelledError, EngineClient, type WorkerLike } from './engineClient';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BLACK = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

type Script = (w: FakeWorker, msg: string) => void;

class FakeWorker implements WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  terminated = false;
  constructor(
    private readonly script: Script,
    readonly sent: string[],
  ) {}
  postMessage(message: string): void {
    this.sent.push(message);
    if (this.terminated) return;
    queueMicrotask(() => {
      if (!this.terminated) this.script(this, message);
    });
  }
  emit(line: string): void {
    this.onmessage?.({ data: line });
  }
  terminate(): void {
    this.terminated = true;
  }
}

const base = (w: FakeWorker, msg: string): boolean => {
  if (msg === 'uci') w.emit('uciok');
  else if (msg === 'isready') w.emit('readyok');
  else return false;
  return true;
};

const reply = (w: FakeWorker, fen: string): void => {
  const blackToMove = fen.split(' ')[1] === 'b';
  w.emit(`info depth 5 multipv 2 score cp 10 pv ${blackToMove ? 'c7c5' : 'd2d4'}`);
  w.emit(`info depth 5 multipv 1 score cp 30 pv ${blackToMove ? 'e7e5' : 'e2e4'}`);
  w.emit(`bestmove ${blackToMove ? 'e7e5' : 'e2e4'}`);
};

/** Un motore che risponde subito. */
const quick = (): { sent: string[]; make: () => FakeWorker } => {
  const sent: string[] = [];
  let fen = START;
  const make = () =>
    new FakeWorker((w, msg) => {
      if (base(w, msg)) return;
      if (msg.startsWith('position fen ')) fen = msg.slice('position fen '.length);
      else if (msg.startsWith('go')) reply(w, fen);
    }, sent);
  return { sent, make };
};

test('init, ricerca e punteggi dal punto di vista del Bianco', async () => {
  const { sent, make } = quick();
  const client = new EngineClient({ createWorker: make });
  await client.init();
  const r = await client.search(BLACK, { depth: 10, multipv: 2 });
  assert.equal(r.best, 'e7e5');
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[0]?.multipv, 1);
  // Al Nero spetta +30: per il Bianco è -30.
  assert.deepEqual(r.lines[0]?.score, { cp: -30 });
  assert.deepEqual(r.lines[1]?.score, { cp: -10 });
  assert.ok(sent.includes('setoption name Hash value 16'));
  assert.ok(sent.includes('setoption name Threads value 1'));
  assert.ok(sent.includes('setoption name MultiPV value 2'));
  assert.ok(sent.includes(`position fen ${BLACK}`));
  assert.ok(sent.includes('go depth 10'));
  client.dispose();
});

test('una ricerca lanciata prima di init() aspetta che il motore sia pronto', async () => {
  const { make } = quick();
  const client = new EngineClient({ createWorker: make });
  const pending = client.search(START, { movetimeMs: 200 });
  await client.init();
  const r = await pending;
  assert.equal(r.best, 'e2e4');
  client.dispose();
});

test('opzioni configurate partono prima della ricerca successiva', async () => {
  const { sent, make } = quick();
  const client = new EngineClient({ createWorker: make });
  await client.init();
  client.configure([
    { name: 'UCI_LimitStrength', value: true },
    { name: 'UCI_Elo', value: 1500 },
  ]);
  await client.search(START, { movetimeMs: 100 });
  const iElo = sent.indexOf('setoption name UCI_Elo value 1500');
  const iPos = sent.indexOf(`position fen ${START}`);
  assert.ok(iElo >= 0 && iElo < iPos);
  assert.ok(sent.includes('go movetime 100'));
  client.dispose();
});

test('una richiesta più urgente ferma quella in corso, che riparte dopo', async () => {
  const sent: string[] = [];
  let goCount = 0;
  let held = false;
  let fen = START;
  const make = () =>
    new FakeWorker((w, msg) => {
      if (base(w, msg)) return;
      if (msg.startsWith('position fen ')) fen = msg.slice('position fen '.length);
      else if (msg.startsWith('go')) {
        goCount++;
        if (goCount === 1) held = true;
        else reply(w, fen);
      } else if (msg === 'stop' && held) {
        held = false;
        w.emit('bestmove a2a3');
      }
    }, sent);
  const client = new EngineClient({ createWorker: make });
  await client.init();

  const done: string[] = [];
  const slow = client.search(START, { depth: 20 }, 1).then((r) => done.push(`slow:${r.best}`));
  const urgent = client.search(BLACK, { depth: 8 }, 5).then((r) => done.push(`urgent:${r.best}`));
  await Promise.all([slow, urgent]);

  assert.deepEqual(done, ['urgent:e7e5', 'slow:e2e4']);
  assert.equal(goCount, 3);
  assert.ok(sent.includes('stop'));
  client.dispose();
});

test('stop() annulla la ricerca in corso e quelle in coda', async () => {
  const sent: string[] = [];
  const make = () =>
    new FakeWorker((w, msg) => {
      if (base(w, msg)) return;
      if (msg === 'stop') w.emit('bestmove a2a3');
    }, sent);
  const client = new EngineClient({ createWorker: make });
  await client.init();

  const first = client.search(START, { depth: 30 });
  const second = client.search(BLACK, { depth: 30 });
  client.stop();
  await assert.rejects(first, CancelledError);
  await assert.rejects(second, CancelledError);
  client.dispose();
});

test('worker che tace: viene ricreato e la ricerca riprovata una volta', async () => {
  const workers: FakeWorker[] = [];
  const sent: string[] = [];
  const make = () => {
    const index = workers.length;
    let fen = START;
    const w = new FakeWorker((fw, msg) => {
      if (base(fw, msg)) return;
      if (msg.startsWith('position fen ')) fen = msg.slice('position fen '.length);
      else if (msg.startsWith('go') && index > 0) reply(fw, fen); // il primo worker non risponde mai a "go"
    }, sent);
    workers.push(w);
    return w;
  };
  const client = new EngineClient({ createWorker: make, jobTimeoutMs: 40 });
  await client.init();
  const r = await client.search(START, { depth: 5 });
  assert.equal(r.best, 'e2e4');
  assert.equal(workers.length, 2);
  assert.equal(workers[0]?.terminated, true);
  client.dispose();
});

test('se anche il secondo tentativo tace, la richiesta fallisce', async () => {
  const make = () => new FakeWorker((w, msg) => void base(w, msg), []);
  const client = new EngineClient({ createWorker: make, jobTimeoutMs: 30 });
  await client.init();
  await assert.rejects(client.search(START, { depth: 5 }), /non risponde/);
  client.dispose();
});

test('init fallisce con timeout se il motore non dice uciok', async () => {
  const make = () => new FakeWorker(() => {}, []);
  const client = new EngineClient({ createWorker: make, requestTimeoutMs: 30 });
  await assert.rejects(client.init(), /uciok/);
  client.dispose();
});
