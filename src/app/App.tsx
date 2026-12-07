import { useEffect } from 'react';
import { HomeScreen } from '../features/home/HomeScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { HistoryScreen } from '../features/history/HistoryScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { PvpScreen } from '../features/pvp/PvpScreen';
import { ReviewScreen } from '../features/review/ReviewScreen';
import { useGameStore } from '../store/gameStore';
import { useNav } from '../store/navStore';
import { useProfile } from '../store/profileStore';
import { useSettings } from '../store/settingsStore';
import { EngineTest } from './EngineTest';
import { EngineStatus } from './EngineStatus';
import { BottomNav } from './BottomNav';
import { prepareEngine } from './engineLoader';

// Il motore si scarica subito in sottofondo, mentre si sceglie l'avversario.
void prepareEngine().catch(() => undefined);

export function App() {
  const screen = useGameStore((s) => s.screen);
  const route = useNav((s) => s.route);

  useEffect(() => {
    void useSettings.getState().load();
    void useProfile.getState().load();
  }, []);

  // Pagina di prova della fase 0: si apre con l'indirizzo che finisce in #prova.
  if (window.location.hash === '#prova') return <EngineTest />;

  const playing = screen === 'play';
  const reviewing = route.name === 'review';
  const showNav = !playing && !reviewing && route.name !== 'pvp';

  return (
    <>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '8px 12px 0' }}>
        <EngineStatus />
      </div>
      <div style={{ paddingBottom: showNav ? 72 : 0 }}>
        {playing ? (
          <PlayScreen />
        ) : route.name === 'pvp' ? (
          <PvpScreen />
        ) : route.name === 'review' ? (
          <ReviewScreen gameId={route.gameId} />
        ) : route.name === 'history' ? (
          <HistoryScreen />
        ) : route.name === 'settings' ? (
          <SettingsScreen />
        ) : (
          <HomeScreen />
        )}
      </div>
      {showNav && <BottomNav />}
    </>
  );
}
