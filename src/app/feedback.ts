import { useSettings } from '../store/settingsStore';

export type Sound = 'move' | 'capture' | 'check' | 'end';

let ctx: AudioContext | null = null;

/** Un breve suono generato al volo (nessun file, nessun suono copiato). */
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15): void {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Suono e vibrazione per una mossa, secondo le impostazioni. */
export function feedback(kind: Sound): void {
  const s = useSettings.getState();
  if (s.sounds) {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
      if (kind === 'move') tone(330, 0, 0.07, 'triangle');
      else if (kind === 'capture') {
        tone(180, 0, 0.12, 'square', 0.1);
        tone(120, 0.02, 0.12, 'triangle');
      } else if (kind === 'check') {
        tone(660, 0, 0.1, 'sine');
        tone(880, 0.1, 0.14, 'sine');
      } else {
        tone(392, 0, 0.18);
        tone(330, 0.18, 0.18);
        tone(262, 0.36, 0.3);
      }
    } catch {
      // audio non disponibile
    }
  }
  if (s.vibration && 'vibrate' in navigator) navigator.vibrate(kind === 'move' ? 12 : kind === 'end' ? [30, 40, 30] : 25);
}
