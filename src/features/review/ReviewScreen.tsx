import { useEffect, useMemo, useRef, useState } from 'react';
import { itCoach, itScreens } from '../../i18n/it';
import { Game, replay } from '../../core/chess/game';
import { getGame, saveGame, type GameRecord } from '../../core/storage/db';
import { moveAccuracy, gameAccuracy } from '../../core/analysis/accuracy';
import { isSerious, type Category } from '../../core/analysis/classify';
import { reviewMove, type MoveReview } from '../../core/analysis/review';
import { ReviewCancelled, runReview } from '../../core/analysis/reviewRunner';
import { sanItalian } from '../../core/analysis/san';
import { PRIORITY } from '../../core/engine/enginePool';
import { Board, ARROW_GREEN, ARROW_RED, type BoardArrow } from '../../ui/Board';
import { CoachBubble } from '../../ui/CoachBubble';
import { EvalGraph } from '../../ui/EvalGraph';
import { MoveList } from '../../ui/MoveList';
import { getAnalyzer } from '../../app/engine';
import { exportPgn } from '../../app/exportPgn';
import { prepareEngine } from '../../app/engineLoader';
import { DEPTH_VALUE, useSettings } from '../../store/settingsStore';
import { botById } from '../../store/gameStore';
import { useNav } from '../../store/navStore';
import { weightedGameAccuracy } from '../../core/analysis/accuracy';

const GOOD_ENOUGH: Category[] = ['migliore', 'eccellente', 'grande', 'brillante', 'libro'];

/** Aspetta che l'app sia di nuovo visibile (la revisione si ferma in secondo piano: batteria e calore). */
const waitVisible = (): Promise<void> =>
  document.visibilityState === 'visible'
    ? Promise.resolve()
    : new Promise((resolve) => {
        const on = () => {
          if (document.visibilityState === 'visible') {
            document.removeEventListener('visibilitychange', on);
            resolve();
          }
        };
        document.addEventListener('visibilitychange', on);
      });

function accuracyOf(reviews: readonly MoveReview[], color: 'w' | 'b'): number | null {
  const mine = reviews.filter((r) => r.by === color);
  return weightedGameAccuracy(
    reviews.map((r) => r.whiteWinAfter),
    mine.map((r) => ({ ply: r.ply, accuracy: moveAccuracy(r.loss) })),
  ) ?? gameAccuracy(mine.map((r) => moveAccuracy(r.loss)));
}

export function ReviewScreen({ gameId }: { gameId: string }) {
  const go = useNav((s) => s.go);
  const settings = useSettings();
  const [record, setRecord] = useState<GameRecord | null | undefined>(undefined);
  const [reviews, setReviews] = useState<MoveReview[]>([]);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ply, setPly] = useState(0);
  const [variation, setVariation] = useState<{ fens: string[]; index: number } | null>(null);
  const [retry, setRetry] = useState<{ fen: string; message: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRecord(undefined);
    void getGame(gameId).then(async (g) => {
      if (cancelled) return;
      setRecord(g);
      if (!g) return;
      const known = g.moves.map((m) => m.review).filter((r): r is MoveReview => !!r);
      if (g.analysisStatus === 'completa' && known.length === g.moves.length) {
        // Già analizzata: si riapre senza rilanciare l'analisi.
        setReviews(known);
        setPly(g.moves.length);
        return;
      }
      setReviews(known);
      try {
        await prepareEngine();
        const result = await runReview({
          moves: g.moves.map((m) => m.uci),
          analyzer: getAnalyzer(),
          depth: DEPTH_VALUE[settings.depth],
          onProgress: (d, t) => !cancelled && setProgress([d, t]),
          waitIfPaused: async () => {
            if (document.visibilityState !== 'visible') {
              if (!cancelled) setPaused(true);
              await waitVisible();
              if (!cancelled) setPaused(false);
            }
          },
          isCancelled: () => cancelled,
        });
        if (cancelled) return;
        const done: GameRecord = {
          ...g,
          moves: g.moves.map((m, i) => ({ ...m, review: result[i] })),
          accuracy: {
            player: accuracyOf(result, g.playerColor),
            bot: accuracyOf(result, g.playerColor === 'w' ? 'b' : 'w'),
          },
          analysisStatus: 'completa',
        };
        await saveGame(done);
        setRecord(done);
        setReviews(result);
        setProgress(null);
        setPly(0);
      } catch (e) {
        if (!(e instanceof ReviewCancelled) && !cancelled) setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  const moves = useMemo(() => record?.moves.map((m) => m.uci) ?? [], [record]);
  const { fens, sans } = useMemo(() => replay(moves), [moves]);
  const byPly = useMemo(() => Object.fromEntries(reviews.map((r) => [r.ply, r])), [reviews]);
  const review = ply > 0 ? byPly[ply] : undefined;
  const analysed = reviews.length === moves.length && moves.length > 0;

  if (record === undefined) return <main style={{ padding: 20 }}>…</main>;
  if (record === null) {
    return (
      <main style={{ padding: 20 }}>
        <p>{itScreens.review.notFound}</p>
        <button onClick={() => go({ name: 'history' })}>{itScreens.review.back}</button>
      </main>
    );
  }

  const bot = botById(record.botId);
  const playerColor = record.playerColor;
  const t = itScreens.review;

  // Posizione mostrata: partita, variante oppure "riprova da qui".
  const shownFen = retry ? retry.fen : variation ? variation.fens[variation.index]! : fens[ply]!;

  const keyMoments = reviews.filter((r) => isSerious(r.category) || r.category === 'occasione_persa').map((r) => r.ply);
  const jumpKey = () => {
    if (keyMoments.length === 0) return;
    const next = keyMoments.find((p) => p > ply) ?? keyMoments[0]!;
    setVariation(null);
    setRetry(null);
    setPly(next);
  };

  const step = (d: number) => {
    setVariation(null);
    setRetry(null);
    setPly((p) => Math.min(moves.length, Math.max(0, p + d)));
  };

  const counts: Partial<Record<Category, number>> = {};
  for (const r of reviews) if (r.by === playerColor) counts[r.category] = (counts[r.category] ?? 0) + 1;

  const arrows: BoardArrow[] = [];
  if (!variation && !retry && review) {
    if (review.bestUci && review.bestUci !== review.uci && review.category !== 'libro') {
      arrows.push({ from: review.bestUci.slice(0, 2), to: review.bestUci.slice(2, 4), color: ARROW_GREEN });
    }
    if (isSerious(review.category) && review.threatUci) {
      arrows.push({ from: review.threatUci.slice(0, 2), to: review.threatUci.slice(2, 4), color: ARROW_RED });
    }
  }
  const lastMoveUci = ply > 0 && !variation && !retry ? moves[ply - 1] : undefined;

  const startVariation = () => {
    if (!review) return;
    const before = fens[ply - 1]!;
    const game = new Game(before);
    const list = [before];
    for (const uci of review.pv.slice(0, 6)) {
      if (!game.moveUci(uci)) break;
      list.push(game.fen);
    }
    setVariation({ fens: list, index: 1 < list.length ? 1 : 0 });
  };

  const startRetry = () => {
    if (!review) return;
    setVariation(null);
    setRetry({ fen: fens[ply - 1]!, message: t.retrying });
  };

  // Mossa nel "riprova da qui": si giudica con l'analisi già in cache.
  const retryGame = retry ? new Game(retry.fen) : null;
  const onRetryMove = (from: string, to: string): boolean => {
    if (!retry || !review || !retryGame) return false;
    const promo = retryGame.isPromotion(from, to) ? 'q' : undefined;
    const info = retryGame.move(from, to, promo);
    if (!info) return false;
    const fenBefore = retry.fen;
    const afterFen = retryGame.fen;
    void (async () => {
      const analyzer = getAnalyzer();
      const before = await analyzer.get(fenBefore, { depth: DEPTH_VALUE[settings.depth], multipv: 2, priority: PRIORITY.coach, minDepth: 10 });
      const out = retryGame.outcome();
      const after = out ? null : await analyzer.get(afterFen, { movetimeMs: 500, multipv: 1, priority: PRIORITY.coach, minDepth: 8 });
      const r = reviewMove({
        ply: ply,
        moves: [...moves.slice(0, ply - 1), info.uci],
        fenBefore,
        before,
        after,
        outcomeAfter: out,
        opponentJustErred: false,
      });
      if (r && GOOD_ENOUGH.includes(r.category)) {
        setRetry({ fen: afterFen, message: `${t.retryOk} (${itCoach.categories[r.category].label})` });
      } else {
        setRetry({ fen: fenBefore, message: `${t.retryNo}${r ? ` ${itCoach.categories[r.category].label}: ${sanItalian(info.san)}.` : ''}` });
      }
    })();
    return true;
  };

  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '8px 8px 24px', display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={() => go({ name: 'history' })}>{t.back}</button>
        <strong>{t.title}</strong>
        <button onClick={() => void exportPgn(record)}>PGN</button>
      </div>

      {progress && !analysed && (
        <div role="status" data-testid="progress" style={{ background: '#27323d', borderRadius: 10, padding: 10 }}>
          {paused ? t.paused : t.progress(progress[0], progress[1])}
          <div style={{ height: 6, background: '#111', borderRadius: 3, marginTop: 6 }}>
            <div style={{ height: 6, borderRadius: 3, background: '#2f9e6e', width: `${(progress[0] / progress[1]) * 100}%` }} />
          </div>
        </div>
      )}
      {failed && <p role="alert">{t.error}</p>}

      {analysed && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} data-testid="accuracy">
            <div style={{ background: '#27323d', borderRadius: 10, padding: 10 }}>
              {t.accuracyOf(t.you, record.accuracy.player)}
            </div>
            <div style={{ background: '#27323d', borderRadius: 10, padding: 10 }}>
              {t.accuracyOf(bot.name, record.accuracy.bot)}
            </div>
          </div>
          <EvalGraph reviews={reviews} selected={ply} onSelect={(p) => { setVariation(null); setRetry(null); setPly(p); }} />
        </>
      )}

      <div
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const start = touchX.current;
          const end = e.changedTouches[0]?.clientX;
          touchX.current = null;
          if (start === null || end === undefined || Math.abs(end - start) < 60) return;
          step(end < start ? 1 : -1);
        }}
      >
        <Board
          fen={shownFen}
          orientation={playerColor}
          movableColor={retry && retryGame ? retryGame.turn : null}
          targetsFrom={(sq) => retryGame?.targetsFrom(sq) ?? []}
          onMove={onRetryMove}
          lastMove={lastMoveUci ? { from: lastMoveUci.slice(0, 2), to: lastMoveUci.slice(2, 4) } : null}
          checkSquare={null}
          arrows={arrows}
          badge={review && !variation && !retry ? { square: review.uci.slice(2, 4), category: review.category } : null}
        />
      </div>

      {retry && (
        <div role="status" data-testid="retry-message" style={{ background: '#27323d', borderRadius: 10, padding: 10 }}>
          {retry.message}
          <div style={{ marginTop: 6 }}>
            <button onClick={() => setRetry(null)}>{t.closeVariation}</button>
          </div>
        </div>
      )}

      {variation && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setVariation({ ...variation, index: Math.max(0, variation.index - 1) })}>◀</button>
          <button onClick={() => setVariation({ ...variation, index: Math.min(variation.fens.length - 1, variation.index + 1) })}>▶</button>
          <button onClick={() => setVariation(null)}>{t.closeVariation}</button>
        </div>
      )}

      <div className="btnrow">
        <button aria-label="Inizio" onClick={() => { setVariation(null); setRetry(null); setPly(0); }} disabled={ply === 0}>⏮</button>
        <button aria-label="Indietro" onClick={() => step(-1)} disabled={ply === 0}>◀</button>
        <button aria-label="Avanti" onClick={() => step(1)} disabled={ply === moves.length}>▶</button>
        <button aria-label="Fine" onClick={() => { setVariation(null); setRetry(null); setPly(moves.length); }} disabled={ply === moves.length}>⏭</button>
      </div>

      {review ? (
        <CoachBubble review={review}>
          {review.bestUci && review.bestUci !== review.uci && <button onClick={startVariation}>{t.variation}</button>}
          {review.by === playerColor && review.bestUci && review.bestUci !== review.uci && (
            <button onClick={startRetry}>{t.retryFrom}</button>
          )}
        </CoachBubble>
      ) : (
        <div style={{ background: '#27323d', borderRadius: 10, padding: 10, opacity: 0.8 }}>{ply === 0 ? t.startPos : '…'}</div>
      )}

      {analysed && (
        <>
          <button onClick={jumpKey}>{t.keyMoments}{keyMoments.length === 0 ? ` — ${t.noKeyMoments}` : ` (${keyMoments.length})`}</button>
          <div data-testid="counts" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} aria-label={t.counts}>
            {(Object.keys(itCoach.categories) as Category[])
              .filter((c) => counts[c])
              .map((c) => (
                <span key={c} style={{ background: '#27323d', borderRadius: 999, padding: '4px 10px', borderLeft: `4px solid ${itCoach.categories[c].color}` }}>
                  {itCoach.categories[c].label} {counts[c]}
                </span>
              ))}
          </div>
        </>
      )}

      <MoveList
        sans={sans}
        reviews={byPly}
        selected={ply}
        onSelect={(p) => {
          setVariation(null);
          setRetry(null);
          setPly(p);
        }}
      />
    </main>
  );
}
