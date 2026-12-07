import { create } from 'zustand';
import { loadMeta, saveMeta } from '../core/storage/db';

export type CoachMode = 'off' | 'errors' | 'always';
export type AnalysisDepth = 'fast' | 'normal' | 'deep';

export interface Settings {
  coachMode: CoachMode;
  /** auto = freccia della migliore subito; tap = si mostra con un tocco. */
  bestArrow: 'auto' | 'tap';
  evalBar: boolean;
  sounds: boolean;
  vibration: boolean;
  theme: string;
  depth: AnalysisDepth;
}

export const DEFAULT_SETTINGS: Settings = {
  coachMode: 'always',
  bestArrow: 'tap',
  evalBar: false,
  sounds: true,
  vibration: true,
  theme: 'legno',
  depth: 'normal',
};

/** Profondità di ricerca per revisione e suggerimento. */
export const DEPTH_VALUE: Record<AnalysisDepth, number> = { fast: 12, normal: 14, deep: 18 };

interface SettingsState extends Settings {
  loaded: boolean;
  load(): Promise<void>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
}

const pick = (s: Settings): Settings => ({
  coachMode: s.coachMode,
  bestArrow: s.bestArrow,
  evalBar: s.evalBar,
  sounds: s.sounds,
  vibration: s.vibration,
  theme: s.theme,
  depth: s.depth,
});

export const useSettings = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  async load() {
    const saved = await loadMeta<Partial<Settings>>('settings');
    set({ ...DEFAULT_SETTINGS, ...(saved ?? {}), loaded: true });
  },
  set(key, value) {
    set({ [key]: value } as Partial<SettingsState>);
    void saveMeta('settings', pick(get()));
  },
}));
