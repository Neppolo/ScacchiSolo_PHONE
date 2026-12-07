import { useEffect, useMemo, useState } from 'react';
import { itGame, itScreens } from '../../i18n/it';
import { Game, replay, type Outcome } from '../../core/chess/game';
import { sanItalian } from '../../core/analysis/san';
import { Board, ARROW_GREEN, ARROW_RED, type BoardArrow } from '../../ui/Board';
import { CoachBubble } from '../../ui/CoachBubble';
import { EvalBar } from '../../ui/EvalBar';
import { MoveList } from '../../ui/MoveList';
import { botById, canRetry, canUndo, outcomeOf, playerLastPly, useGameStore } from '../../store/gameStore';
import { useSettings } from '../../store/settingsStore';
import { useNav } from '../../store/navStore';
import { getGame } from '../../core/storage/db';
import { isSerious } from '../../core/analysis/classify';

const PROMOTIONS = [
  { piece: 'q', label: itGame.play.queen, glyph: '♛' },
  { piece: 'r', label: itGame.play.rook, glyph: '♜' },
  { piece: 'b', label: itGame.play.bishop, glyph: '♝' },
  { piece: 'n', label: itGame.play.knight, glyph: '♞' },
];

const SHOWN_IN_ERRORS_MODE = ['imprecisione', 'occasione_persa', 'errore', 'svista'];

function outcomeText(outcome: Outcome, playerColor: 'w' | 'b'): { title: string; reason: string } {
  const e = itGame.end;
  const winner = outcome.result === '1-0' ? 'w' : outcome.result === '0-1' ? 'b' : null;
  const title = winner === null ? e.draw : winner === playerColor ? e.youWin : e.youLose;
  return { title, reason: e[outcome.termination] };
}

export function PlayScreen() {
  const s = useGameStore();
  const settings = useSettings();
  const t = itGame.play;
  const bot = botById(s.botId);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [eloLine, setEloLine] = useState('');

  const game = useMemo(() => Game.fromUci(s.moves), [s.moves]);
  const sans = useMemo(() => replay(s.moves).sans, [s.moves]);
  const outcome = outcomeOf(s);
  const playerTurn = game.turn === s.playerColor;
  const last = game.lastMove;
  const movable = !outcome && !s.botThinking && playerTurn ? s.playerColor : null;
  const fen = game.fen;

  // Giudizio da mostrare: l'ultima mossa del giocatore, secondo la modalità del coach.
  const lastPly = playerLastPly(s);
  const review = lastPly ? s.reviews[lastPly] : undefined;
  const showReview =
    !!review && settings.coachMode !== 'off' && (settings.coachMode === 'always' || SHOWN_IN_ERRORS_MODE.includes(review.category));
  const reviewIsCurrent = !!review && review.ply === s.moves.length;
  const badge = showReview && review ? { square: review.uci.slice(2, 4), category: review.category } : null;

  const arrows: BoardArrow[] = [];
  if (s.hint && s.hint.fen === fen) {
    arrows.push({ from: s.hint.uci.slice(0, 2), to: s.hint.uci.slice(2, 4), color: ARROW_GREEN });
  } else if (showReview && review && reviewIsCurrent) {
    const bestShown = settings.bestArrow === 'auto' || s.revealBest;
    if (bestShown && review.bestUci && review.bestUci !== review.uci && review.category !== 'libro') {
      arrows.push({ from: review.bestUci.slice(0, 2), to: review.bestUci.slice(2, 4), color: ARROW_GREEN });
    }
    if (isSerious(review.category) && review.threatUci) {
      arrows.push({ from: review.threatUci.slice(0, 2), to: review.threatUci.slice(2, 4), color: ARROW_RED });
    }
  }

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

  const topIsBot = s.orientation === s.playerColor;
  const botLabel = `${bot.name} · ${bot.elo}`;
  const topLabel = topIsBot ? botLabel : t.you;
  const bottomLabel = topIsBot ? t.you : botLabel;

  // Riga dell'Elo nel riquadro finale (arriva quando la partita è salvata).
  const finishedId = s.finishedId;
  useEffect(() => {
    if (!finishedId) {
      setEloLine('');
      return;
    }
    void getGame(finishedId).then((g) => {
      if (!g) return;
      setEloLine(g.assisted ? itScreens.end.eloAssisted : itScreens.end.eloLine(g.playerEloBefore, g.playerEloAfter));
    });
  }, [finishedId]);

  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '8px 8px 16px', display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={s.leave}>{t.menu}</button>
        <strong>{topLabel}</strong>
      </div>

      {settings.evalBar && <EvalBar whiteWin={s.evalWhite} orientation={s.orientation} />}

      <Board
        fen={fen}
        orientation={s.orientation}
        movableColor={movable}
        targetsFrom={(sq) => game.targetsFrom(sq)}
        onMove={tryMove}
        lastMove={last ? { from: last.from, to: last.to } : null}
        checkSquare={game.inCheck ? game.kingSquare(game.turn) : null}
        arrows={arrows}
        badge={badge}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{bottomLabel}</strong>
        <span role="status" data-testid="status" style={{ opacity: 0.9 }}>
          {status}
          {s.engineError && <button style={{ marginLeft: 8 }} onClick={s.retryBot}>{t.retry}</button>}
        </span>
      </div>
      {s.engineError && s.engineErrorDetail && (
        <small style={{ opacity: 0.7, wordBreak: 'break-word' }}>{s.engineErrorDetail}</small>
      )}

      {s.hint && s.hint.fen === fen ? (
        <div data-testid="hint" style={{ background: '#27323d', borderLeft: '5px solid #28aa5a', borderRadius: 10, padding: '8px 12px' }}>
          {itScreens.coach.hintText(sanItalian(s.hint.san))}
        </div>
      ) : (
        showReview &&
        review && (
          <CoachBubble review={review}>
            {reviewIsCurrent && settings.bestArrow === 'tap' && !s.revealBest && review.bestUci && review.bestUci !== review.uci && review.category !== 'libro' && (
              <button onClick={s.showBest}>{itScreens.coach.showBest}</button>
            )}
            {canRetry(s) && (
              <button className="primary" onClick={s.retry}>{itScreens.coach.retry}</button>
            )}
          </CoachBubble>
        )
      )}

      <div className="btnrow">
        <button onClick={s.undo} disabled={!canUndo(s)}>{t.undo}</button>
        <button onClick={s.askHint} disabled={!!outcome || s.botThinking || s.hintBusy}>
          {itScreens.coach.hint}
        </button>
        <button onClick={s.flip}>{t.flip}</button>
        <button onClick={() => setConfirmResign(true)} disabled={!!outcome}>{t.resign}</button>
      </div>

      <MoveList sans={sans} reviews={s.reviews} />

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
          <p style={{ margin: '0 0 8px', opacity: 0.85 }}>{outcomeText(outcome, s.playerColor).reason}</p>
          {eloLine && <p style={{ margin: '0 0 12px', opacity: 0.85 }} data-testid="elo-line">{eloLine}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              className="primary"
              disabled={!s.finishedId}
              onClick={() => {
                if (!s.finishedId) return;
                const id = s.finishedId;
                s.leave();
                useNav.getState().go({ name: 'review', gameId: id });
              }}
            >
              {itScreens.end.review}
            </button>
            <button onClick={() => s.start(s.playerColor === 'w' ? 'b' : 'w', s.botId)}>{itScreens.end.rematch}</button>
            <button onClick={s.leave} style={{ gridColumn: '1 / -1' }}>{itScreens.end.changeBot}</button>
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
