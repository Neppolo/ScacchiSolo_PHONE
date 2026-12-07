import { useEffect, useState } from 'react';
import { itScreens } from '../../i18n/it';
import { deleteGame, listGames, type GameRecord } from '../../core/storage/db';
import { exportPgn } from '../../app/exportPgn';
import { useNav } from '../../store/navStore';
import { botById } from '../../store/gameStore';

function resultOf(g: GameRecord): 'win' | 'loss' | 'draw' {
  if (g.result === '1/2-1/2') return 'draw';
  return (g.result === '1-0') === (g.playerColor === 'w') ? 'win' : 'loss';
}

const COLORS = { win: '#2f9e6e', loss: '#ca3431', draw: '#8a96a3' };

export function HistoryScreen() {
  const go = useNav((s) => s.go);
  const [games, setGames] = useState<GameRecord[] | null>(null);
  const t = itScreens.history;

  useEffect(() => {
    void listGames().then(setGames);
  }, []);

  const remove = async (id: string) => {
    await deleteGame(id);
    setGames((gs) => gs?.filter((g) => g.id !== id) ?? null);
  };

  return (
    <main style={{ padding: 16, maxWidth: 520, margin: '0 auto', display: 'grid', gap: 10 }}>
      <h1 style={{ margin: '8px 0' }}>{t.title}</h1>
      {games && games.length === 0 && <p style={{ opacity: 0.8 }}>{t.empty}</p>}
      {games?.map((g) => {
        const r = resultOf(g);
        const bot = botById(g.botId);
        return (
          <div key={g.id} data-testid="game-row" style={{ background: '#27323d', borderRadius: 12, borderLeft: `5px solid ${COLORS[r]}`, display: 'grid', gap: 6, padding: 10 }}>
            <button
              onClick={() => go({ name: 'review', gameId: g.id })}
              style={{ background: 'transparent', textAlign: 'left', padding: 0, minHeight: 48 }}
            >
              <strong>{t.results[r]}</strong> {t.vs(bot.name)} · {bot.elo}
              <small style={{ display: 'block', opacity: 0.8 }}>
                {new Date(g.createdAt).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                {g.accuracy.player !== null ? t.accuracy(g.accuracy.player) : t.notAnalysed}
              </small>
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => void exportPgn(g)}>{t.exportPgn}</button>
              <button onClick={() => void remove(g.id)}>{t.delete}</button>
            </div>
          </div>
        );
      })}
    </main>
  );
}
