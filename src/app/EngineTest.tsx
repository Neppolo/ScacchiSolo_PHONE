import { useState } from 'react';
import { it } from '../i18n/it';
import { getEnginePool } from './engine';
import { diagnoseEngine } from './diagnose';
import { prepareEngine } from './engineLoader';
import { EngineStatus } from './EngineStatus';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Pagina di prova (fase 0): mostra la bestmove calcolata dal motore sul telefono. */
export function EngineTest() {
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [detail, setDetail] = useState('');
  const [diag, setDiag] = useState<string[] | null>(null);
  const [out, setOut] = useState<{ best: string; score: string; depth: number } | null>(null);
  const t = it.engineTest;

  const run = async () => {
    setState('busy');
    try {
      const engine = getEnginePool().analysis;
      await prepareEngine();
      await engine.init();
      const res = await engine.search(START, { depth: 12 });
      const line = res.lines[0];
      const score = !line ? '?' : 'mate' in line.score ? `matto in ${line.score.mate}` : `${line.score.cp} cp`;
      setOut({ best: res.best ?? '—', score, depth: line?.depth ?? 0 });
      setState('idle');
    } catch (error) {
      setDetail(error instanceof Error ? error.message : String(error));
      setState('error');
    }
  };

  return (
    <main style={{ padding: 20, maxWidth: 480, margin: '0 auto' }}>
      <h1>{it.appName}</h1>
      <h2>{t.title}</h2>
      <EngineStatus />
      <button className="primary" onClick={run} disabled={state === 'busy'}>
        {state === 'busy' ? t.thinking : t.run}
      </button>
      <button style={{ marginLeft: 8 }} onClick={() => void diagnoseEngine().then(setDiag)}>{t.diagnose}</button>
      {diag && (
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, background: '#27323d', padding: 10, borderRadius: 8 }}>
          {diag.join('\n')}
        </pre>
      )}
      {state === 'error' && (
        <p role="alert">
          {t.error}
          <small style={{ display: 'block', opacity: 0.8, wordBreak: 'break-word' }}>{detail}</small>
        </p>
      )}
      {out && (
        <dl>
          <dt>{t.result}</dt>
          <dd data-testid="bestmove" style={{ fontSize: 32, margin: '4px 0 12px' }}>{out.best}</dd>
          <dt>{t.score}</dt>
          <dd>{out.score}</dd>
          <dt>{t.depth}</dt>
          <dd>{out.depth}</dd>
        </dl>
      )}
    </main>
  );
}
