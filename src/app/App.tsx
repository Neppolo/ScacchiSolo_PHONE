import { HomeScreen } from '../features/home/HomeScreen';
import { PlayScreen } from '../features/play/PlayScreen';
import { useGameStore } from '../store/gameStore';
import { EngineTest } from './EngineTest';

export function App() {
  const screen = useGameStore((s) => s.screen);
  // Pagina di prova della fase 0: si apre con l'indirizzo che finisce in #prova.
  if (window.location.hash === '#prova') return <EngineTest />;
  return screen === 'play' ? <PlayScreen /> : <HomeScreen />;
}
