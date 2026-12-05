import { useMemo, useState } from 'react';
import { itGame } from '../../i18n/it';
import { Game, type Outcome } from '../../core/chess/game';
import { Board } from '../../ui/Board';
import { canUndo, botById, outcomeOf, useGameStore } from '../../store/gameStore';

const PROMOTIONS = [
  { piece: 'q', label: itGame.play.queen, glyph: '♛' },
  { piece: 'r', label: itGame.play.rook, glyph: '♜' },
  { piece: 'b', label: itGame.play.bishop, glyph: '♝' },
  { piece: 'n', label: itGame.play.knight, glyph: '♞' },
];

function outcomeText(outcome: Outcome, playerColor: 'w' | 'b'): { title: string; reason: string } {
  const e = itGame.end;
  const winner = outcome.result === '1-0' ? 'w' : outcome.result === '0-1' ? 'b' : null;
  const title = winner === null ? e.draw : winner === playerColor ? e.youWin : e.youLose;
  return { title, reason: e[outcome.termination] };
}

export function PlayScreen() {
  const s = useGameStore();
  const t = itGame.play;
  const bot = botById(s.botId);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);

  const game = useMemo(() => Game.fromUci(s.moves), [s.moves]);
  const outcome = outcomeOf(s);
  const playerTurn = game.turn === s.playerColor;
  const last = game.lastMove;
  const movable = !outcome && !s.botThinking && playerTurn ? s.playerColor : null;

  const tryMove = (from: string, to: string): boolean => {
    if (game.isPromotion(from, to)) {
      setPending({ from, to });
      return false; // il pezzo torna al suo posto finché non si sceglie la promozione
    }
    return s.playerMove(from, to);
  };

  const status = outcome
    ? null
    : s.engineError
      ? t.engineError
      : s.botThinking || !playerTurn
        ? t.botThinking
        : game.inCheck
          ? `${t.check} ${t.yourTurn}`
          : t.yourTurn;

  const sanRows = useMemo(() => {
    const h = game.history;
    const rows: { n: number; w: string; b: string }[] = [];
    for (let i = 0; i < h.length; i += 2) rows.push({ n: i / 2 + 1, w: h[i]?.san ?? '', b: h[i + 1]?.san ?? '' });
    return rows;
  }, [game]);

  const topIsBot = s.orientation === s.playerColor;
  const botLabel = `${bot.name} · ${bot.elo}`;
  const topLabel = topIsBot ? botLabel : t.you;
  const bottomLabel = topIsBot ? t.you : botLabel;

  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '8px 8px 16px', display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={s.leave}>{t.menu}</button>
        <strong>{topLabel}</strong>
      </div>

      <Board
        fen={game.fen}
        orientation={s.orientation}
        movableColor={movable}
        targetsFrom={(sq) => game.targetsFrom(sq)}
        onMove={tryMove}
        lastMove={last ? { from: last.from, to: last.to } : null}
        checkSquare={game.inCheck ? game.kingSquare(game.turn) : null}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{bottomLabel}</strong>
        <span role="status" data-testid="status" style={{ opacity: 0.9 }}>
          {status}
          {s.engineError && (
            <button style={{ marginLeft: 8 }} onClick={s.retryBot}>{t.retry}</button>
          )}
        </span>
      </div>
      {s.engineError && s.engineErrorDetail && (
        <small style={{ opacity: 0.7, wordBreak: 'break-word' }}>{s.engineErrorDetail}</small>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <button onClick={s.undo} disabled={!canUndo(s)}>{t.undo}</button>
        <button onClick={s.flip}>{t.flip}</button>
        <button onClick={() => setConfirmResign(true)} disabled={!!outcome}>{t.resign}</button>
      </div>

      <div
        aria-label={t.moves}
        style={{ maxHeight: 120, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: '2px 12px', padding: 8, background: '#27323d', borderRadius: 10, fontVariantNumeric: 'tabular-nums' }}
      >
        {sanRows.map((r) => (
          <div key={r.n} style={{ display: 'contents' }}>
            <span style={{ opacity: 0.6 }}>{r.n}.</span>
            <span>{r.w}</span>
            <span>{r.b}</span>
          </div>
        ))}
      </div>

      {pending && (
        <Modal>
          <p style={{ margin: '0 0 12px' }}>{t.choosePromotion}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
            {PROMOTIONS.map((p) => (
              <button
                key={p.piece}
                aria-label={p.label}
                style={{ minHeight: 64, fontSize: 36 }}
                onClick={() => {
                  const { from, to } = pending;
                  setPending(null);
                  s.playerMove(from, to, p.piece);
                }}
              >
                {p.glyph}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {confirmResign && !outcome && (
        <Modal>
          <p style={{ margin: '0 0 12px' }}>{t.resignConfirm}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => setConfirmResign(false)}>{t.no}</button>
            <button
              className="primary"
              onClick={() => {
                setConfirmResign(false);
                s.resign();
              }}
            >
              {t.yes}
            </button>
          </div>
        </Modal>
      )}

      {outcome && (
        <Modal>
          <h2 style={{ margin: '0 0 4px' }} data-testid="end-title">{outcomeText(outcome, s.playerColor).title}</h2>
          <p style={{ margin: '0 0 16px', opacity: 0.85 }}>{outcomeText(outcome, s.playerColor).reason}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={s.leave}>{t.menu}</button>
            <button className="primary" onClick={() => s.start(s.playerColor)}>{t.newGame}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Modal({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', display: 'grid', placeItems: 'center', padding: 20, zIndex: 10 }}>
      <div role="dialog" style={{ background: '#323f4b', borderRadius: 14, padding: 20, width: '100%', maxWidth: 360 }}>{children}</div>
    </div>
  );
}
