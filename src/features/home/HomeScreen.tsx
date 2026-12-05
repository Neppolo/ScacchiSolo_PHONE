import { useEffect } from 'react';
import { itGame, it } from '../../i18n/it';
import { fixedBot, useGameStore } from '../../store/gameStore';

export function HomeScreen() {
  const { saved, loaded, loadSaved, start, resume } = useGameStore();
  const t = itGame.home;
  const bot = fixedBot();

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  return (
    <main style={{ padding: 20, maxWidth: 480, margin: '0 auto', display: 'grid', gap: 16 }}>
      <h1 style={{ margin: '12px 0 0' }}>{it.appName}</h1>
      <p style={{ margin: 0, opacity: 0.8 }}>{t.botLine(bot.name, bot.elo)}</p>

      {loaded && saved && (
        <button className="primary" style={{ minHeight: 64, fontSize: 18 }} onClick={resume}>
          {t.resume}
          <small style={{ display: 'block', opacity: 0.85 }}>{t.resumeInfo(saved.moves.length)}</small>
        </button>
      )}

      <h2 style={{ margin: '8px 0 0', fontSize: 18 }}>{t.colorTitle}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <button style={{ minHeight: 56 }} onClick={() => start('w')}>{t.white}</button>
        <button style={{ minHeight: 56 }} onClick={() => start('b')}>{t.black}</button>
        <button style={{ minHeight: 56 }} onClick={() => start('random')}>{t.random}</button>
      </div>

      <a href="#prova" onClick={() => setTimeout(() => window.location.reload())} style={{ color: '#9fb3c8', padding: 12 }}>{t.engineTest}</a>
    </main>
  );
}
