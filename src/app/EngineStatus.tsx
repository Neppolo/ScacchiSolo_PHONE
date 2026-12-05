import { useState } from 'react';
import { itGame } from '../i18n/it';
import { WASM_DOWNLOAD_URL, importEngineFile, prepareEngine, useEngineLoader } from './engineLoader';

/** Avanzamento del download del motore (serve solo la prima volta o con rete debole). */
export function EngineStatus() {
  const s = useEngineLoader();
  const [importError, setImportError] = useState('');
  const t = itGame.engine;
  if (s.status !== 'loading' && s.status !== 'error') return null;

  const manual = (
    <details style={{ margin: '6px 0' }}>
      <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>{t.manual}</summary>
      <ol style={{ margin: '4px 0', paddingLeft: 20 }}>
        <li>
          <a href={WASM_DOWNLOAD_URL} download style={{ color: '#7fb3e6' }}>{t.manualDownload}</a>
        </li>
        <li>
          {t.manualPick}
          <input
            type="file"
            accept=".wasm,application/wasm"
            style={{ display: 'block', marginTop: 6, minHeight: 44 }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setImportError('');
              importEngineFile(file).catch((err: unknown) => setImportError(err instanceof Error ? err.message : String(err)));
            }}
          />
        </li>
      </ol>
      {importError && <small role="alert">{importError}</small>}
    </details>
  );

  if (s.status === 'loading') {
    return (
      <div role="status" style={{ margin: '0 0 8px' }}>
        <p style={{ margin: 0, opacity: 0.85 }}>{t.loading(Math.round(s.progress * 100), s.attempt)}</p>
        {manual}
      </div>
    );
  }
  return (
    <div role="alert" style={{ margin: '0 0 8px' }}>
      <p style={{ margin: 0 }}>
        {t.failed}
        <small style={{ display: 'block', opacity: 0.8 }}>{s.error}</small>
      </p>
      <button onClick={() => void prepareEngine().catch(() => undefined)}>{t.retry}</button>
      {manual}
    </div>
  );
}
