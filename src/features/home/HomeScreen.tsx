import { useEffect } from 'react';
import { itGame, it } from '../../i18n/it';
import { BOT_PROFILES, bandOf, recommendedBot, type Band } from '../../core/bot/profiles';
import { useGameStore } from '../../store/gameStore';
import { useProfile } from '../../store/profileStore';
import { useNav } from '../../store/navStore';
import { itPvp } from '../../i18n/it';

const BANDS: Band[] = ['Principiante', 'Intermedio', 'Avanzato', 'Esperto'];

export function HomeScreen() {
  const { saved, loaded, loadSaved, start, resume, botId, selectBot } = useGameStore();
  const t = itGame.home;
  const { elo, games } = useProfile();
  const recommended = recommendedBot(elo).id;

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  return (
    <main style={{ padding: 20, maxWidth: 480, margin: '0 auto', display: 'grid', gap: 16 }}>
      <h1 style={{ margin: '12px 0 0' }}>{it.appName}</h1>
      <p style={{ margin: 0, opacity: 0.8 }} data-testid="elo">{t.yourElo(elo, games)}</p>

      {loaded && saved && (
        <button className="primary" style={{ minHeight: 64, fontSize: 18 }} onClick={resume}>
          {t.resume}
          <small style={{ display: 'block', opacity: 0.85 }}>{t.resumeInfo(saved.moves.length)}</small>
        </button>
      )}

      <button style={{ minHeight: 56 }} onClick={() => useNav.getState().go({ name: 'pvp' })}>{itPvp.open}</button>

      <h2 style={{ margin: '8px 0 0', fontSize: 18 }}>{t.colorTitle}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <button className="primary" style={{ minHeight: 56 }} onClick={() => start('w')}>{t.white}</button>
        <button className="primary" style={{ minHeight: 56 }} onClick={() => start('b')}>{t.black}</button>
        <button className="primary" style={{ minHeight: 56 }} onClick={() => start('random')}>{t.random}</button>
      </div>

      <h2 style={{ margin: '8px 0 0', fontSize: 18 }}>{t.botTitle}</h2>
      {BANDS.map((band) => (
        <section key={band} style={{ display: 'grid', gap: 6 }}>
          <h3 style={{ margin: '4px 0', fontSize: 14, opacity: 0.7 }}>{t.bands[band]}</h3>
          {BOT_PROFILES.filter((p) => bandOf(p.elo) === band).map((p) => (
            <button
              key={p.id}
              onClick={() => selectBot(p.id)}
              aria-pressed={p.id === botId}
              style={{
                textAlign: 'left',
                padding: '8px 14px',
                minHeight: 60,
                background: p.id === botId ? '#2f5d8a' : '#323f4b',
                outline: p.id === botId ? '2px solid #7fb3e6' : 'none',
              }}
            >
              <strong>{p.name}</strong> · {t.elo(p.elo)}
              {p.id === recommended && <span style={{ color: '#7fd6a8' }}> · {t.recommended}</span>}
              <small style={{ display: 'block', opacity: 0.8 }}>{p.tagline}</small>
            </button>
          ))}
        </section>
      ))}
      <small style={{ opacity: 0.65 }}>{t.eloNote}</small>

      <a href="#prova" onClick={() => setTimeout(() => window.location.reload())} style={{ color: '#9fb3c8', padding: 12 }}>{t.engineTest}</a>
    </main>
  );
}
