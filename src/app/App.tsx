import { HomeScreen } from '../features/home/HomeScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { useGameStore } from '../store/gameStore';
import { EngineTest } from './EngineTest';
import { EngineStatus } from './EngineStatus';
import { prepareEngine } from './engineLoader';

// Il motore si scarica subito in sottofondo, mentre si sceglie l'avversario.
void prepareEngine().catch(() => undefined);

export function App() {
  const screen = useGameStore((s) => s.screen);
  // Pagina di prova della fase 0: si apre con l'indirizzo che finisce in #prova.
  if (window.location.hash === '#prova') return <EngineTest />;
  return (
    <>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '8px 12px 0' }}>
        <EngineStatus />
      </div>
      {screen === 'play' ? <PlayScreen /> : <HomeScreen />}
    </>
  );
}
