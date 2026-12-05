import { itGame } from '../i18n/it';
import { prepareEngine, useEngineLoader } from './engineLoader';

/** Avanzamento del download del motore (serve solo la prima volta o con rete debole). */
export function EngineStatus() {
  const s = useEngineLoader();
  const t = itGame.engine;
  if (s.status === 'loading') {
    return (
      <p role="status" style={{ margin: '0 0 8px', opacity: 0.85 }}>
        {t.loading(Math.round(s.progress * 100), s.attempt)}
      </p>
    );
  }
  if (s.status === 'error') {
    return (
      <p role="alert" style={{ margin: '0 0 8px' }}>
        {t.failed}
        <small style={{ display: 'block', opacity: 0.8 }}>{s.error}</small>
        <button onClick={() => void prepareEngine().catch(() => undefined)}>{t.retry}</button>
      </p>
    );
  }
  return null;
}
