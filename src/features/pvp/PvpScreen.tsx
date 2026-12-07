import { useEffect, useMemo, useState } from 'react';
import { itPvp } from '../../i18n/it';
import { Game, replay, type Termination } from '../../core/chess/game';
import { loadMeta, saveMeta } from '../../core/storage/db';
import { Board } from '../../ui/Board';
import { MoveList } from '../../ui/MoveList';
import { feedback } from '../../app/feedback';
import { useNav } from '../../store/navStore';

interface PvpSave {
  moves: string[];
  autoFlip: boolean;
  /** Fine per abbandono o accordo (le altre si leggono dalla posizione). */
  ended: { result: '1-0' | '0-1' | '1/2-1/2'; reason: 'abbandono' | 'accordo' } | null;
}

type Reason = Termination | 'accordo';

const PROMOTIONS = [
  { piece: 'q', glyph: '♛', label: 'Donna' },
  { piece: 'r', glyph: '♜', label: 'Torre' },
  { piece: 'b', glyph: '♝', label: 'Alfiere' },
  { piece: 'n', glyph: '♞', label: 'Cavallo' },
];

const KEY = 'pvpGame';

/** Due giocatori sullo stesso telefono: nessun motore, funziona anche senza rete. */
export function PvpScreen() {
  const go = useNav((s) => s.go);
  const t = itPvp;
  const [save, setSave] = useState<PvpSave>({ moves: [], autoFlip: true, ended: null });
  const [ready, setReady] = useState(false);
  const [manualFlip, setManualFlip] = useState(false);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const [dialog, setDialog] = useState<'resign' | 'draw' | null>(null);

  useEffect(() => {
    void loadMeta<PvpSave>(KEY).then((s) => {
      if (s && Array.isArray(s.moves)) {
        try {
          Game.fromUci(s.moves);
          setSave({ moves: s.moves, autoFlip: s.autoFlip ?? true, ended: s.ended ?? null });
        } catch {
          // partita rovinata: si riparte da zero
        }
      }
      setReady(true);
    });
  }, []);

  const update = (next: PvpSave) => {
    setSave(next);
    void saveMeta(KEY, next);
  };

  const game = useMemo(() => Game.fromUci(save.moves), [save.moves]);
  const sans = useMemo(() => replay(save.moves).sans, [save.moves]);
  const natural = game.outcome();
  const outcome: { result: string; reason: Reason } | null = save.ended ?? (natural ? { result: natural.result, reason: natural.termination } : null);
  const last = game.lastMove;

  // Con "gira a ogni mossa" chi ha il tratto vede i suoi pezzi in basso.
  const orientation = (save.autoFlip ? game.turn : 'w') === 'w' ? (manualFlip ? 'b' : 'w') : manualFlip ? 'w' : 'b';

  const move = (from: string, to: string, promotion?: string): boolean => {
    if (outcome) return false;
    const g = Game.fromUci(save.moves);
    if (!g.move(from, to, promotion)) return false;
    const done = g.outcome();
    feedback(done ? 'end' : g.inCheck ? 'check' : g.lastMove?.captured ? 'capture' : 'move');
    setManualFlip(false);
    update({ ...save, moves: g.uciMoves });
    return true;
  };

  const tryMove = (from: string, to: string): boolean => {
    if (game.isPromotion(from, to)) {
      setPending({ from, to });
      return false;
    }
    return move(from, to);
  };

  const newGame = () => {
    setManualFlip(false);
    update({ moves: [], autoFlip: save.autoFlip, ended: null });
  };

  const resultText = (): string => {
    if (!outcome) return '';
    return outcome.result === '1-0' ? t.winWhite : outcome.result === '0-1' ? t.winBlack : t.draw0;
  };

  if (!ready) return <main style={{ padding: 20 }}>…</main>;

  const turnName = game.turn === 'w' ? t.white : t.black;

  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '8px 8px 16px', display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={() => go({ name: 'home' })}>{t.menu}</button>
        <strong>{t.title}</strong>
      </div>

      <Board
        fen={game.fen}
        orientation={orientation}
        movableColor={outcome ? null : game.turn}
        targetsFrom={(sq) => game.targetsFrom(sq)}
        onMove={tryMove}
        lastMove={last ? { from: last.from, to: last.to } : null}
        checkSquare={game.inCheck ? game.kingSquare(game.turn) : null}
      />

      <div role="status" data-testid="pvp-status" style={{ textAlign: 'center', fontSize: 18 }}>
        {outcome ? resultText() : game.inCheck ? `${t.check} ${t.turn(turnName)}` : t.turn(turnName)}
      </div>

      <div className="btnrow">
        <button
          onClick={() => update({ ...save, moves: save.ended ? save.moves : save.moves.slice(0, -1), ended: null })}
          disabled={save.moves.length === 0 && !save.ended}
        >
          {t.undo}
        </button>
        <button onClick={() => setManualFlip((f) => !f)}>{t.flip}</button>
        <button onClick={() => setDialog('draw')} disabled={!!outcome}>{t.draw}</button>
        <button onClick={() => setDialog('resign')} disabled={!!outcome}>{t.resign}</button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ opacity: 0.85 }}>{t.autoFlip}</span>
        {[true, false].map((v) => (
          <button
            key={String(v)}
            aria-pressed={save.autoFlip === v}
            onClick={() => update({ ...save, autoFlip: v })}
            style={{ background: save.autoFlip === v ? '#2f5d8a' : '#323f4b' }}
          >
            {v ? t.on : t.off}
          </button>
        ))}
      </div>

      <MoveList sans={sans} reviews={{}} />

      {pending && (
        <Modal>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {PROMOTIONS.map((p) => (
              <button
                key={p.piece}
                aria-label={p.label}
                style={{ minHeight: 64, fontSize: 36 }}
                onClick={() => {
                  const { from, to } = pending;
                  setPending(null);
                  move(from, to, p.piece);
                }}
              >
                {p.glyph}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {dialog === 'resign' && !outcome && (
        <Modal>
          <p style={{ margin: '0 0 12px' }}>{t.whoResigns}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => { setDialog(null); update({ ...save, ended: { result: '0-1', reason: 'abbandono' } }); }}>{t.white}</button>
            <button onClick={() => { setDialog(null); update({ ...save, ended: { result: '1-0', reason: 'abbandono' } }); }}>{t.black}</button>
            <button style={{ gridColumn: '1 / -1' }} onClick={() => setDialog(null)}>{t.cancel}</button>
          </div>
        </Modal>
      )}

      {dialog === 'draw' && !outcome && (
        <Modal>
          <p style={{ margin: '0 0 12px' }}>{t.drawConfirm}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => setDialog(null)}>{t.cancel}</button>
            <button className="primary" onClick={() => { setDialog(null); update({ ...save, ended: { result: '1/2-1/2', reason: 'accordo' } }); }}>{t.confirm}</button>
          </div>
        </Modal>
      )}

      {outcome && (
        <Modal>
          <h2 style={{ margin: '0 0 4px' }} data-testid="pvp-end">{resultText()}</h2>
          <p style={{ margin: '0 0 16px', opacity: 0.85 }}>{t.reasons[outcome.reason]}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => go({ name: 'home' })}>{t.menu}</button>
            <button className="primary" onClick={newGame}>{t.newGame}</button>
            <button style={{ gridColumn: '1 / -1' }} onClick={() => update({ ...save, moves: save.ended ? save.moves : save.moves.slice(0, -1), ended: null })}>{t.undo}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Modal({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', display: 'grid', placeItems: 'center', padding: 20, zIndex: 30 }}>
      <div role="dialog" style={{ background: '#323f4b', borderRadius: 14, padding: 20, width: '100%', maxWidth: 360 }}>{children}</div>
    </div>
  );
}
