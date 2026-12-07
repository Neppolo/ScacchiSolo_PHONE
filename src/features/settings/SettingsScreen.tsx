import { useState } from 'react';
import { itScreens } from '../../i18n/it';
import { deleteAllData } from '../../core/storage/db';
import { THEMES } from '../../ui/themes';
import { useSettings, type Settings } from '../../store/settingsStore';
import { useProfile } from '../../store/profileStore';
import { useGameStore } from '../../store/gameStore';

function Choice<K extends keyof Settings>({
  label,
  field,
  options,
}: {
  label: string;
  field: K;
  options: { value: Settings[K]; label: string }[];
}) {
  const value = useSettings((s) => s[field]);
  const set = useSettings((s) => s.set);
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend style={{ marginBottom: 6, opacity: 0.85 }}>{label}</legend>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            aria-pressed={value === o.value}
            onClick={() => set(field, o.value)}
            style={{ background: value === o.value ? '#2f5d8a' : '#323f4b', outline: value === o.value ? '2px solid #7fb3e6' : 'none' }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsScreen() {
  const t = itScreens.settings;
  const { elo, games } = useProfile();
  const [message, setMessage] = useState('');
  const yesNo = [
    { value: true, label: t.on },
    { value: false, label: t.off },
  ];

  const wipe = async () => {
    if (!window.confirm(t.deleteConfirm)) return;
    await deleteAllData();
    useProfile.getState().reset();
    await useSettings.getState().load();
    await useGameStore.getState().loadSaved();
    setMessage(t.deleted);
  };

  return (
    <main style={{ padding: 16, maxWidth: 520, margin: '0 auto', display: 'grid', gap: 18 }}>
      <h1 style={{ margin: '8px 0 0' }}>{t.title}</h1>
      <Choice
        label={t.theme}
        field="theme"
        options={THEMES.map((th) => ({ value: th.id, label: th.name }))}
      />
      <Choice label={t.sounds} field="sounds" options={yesNo} />
      <Choice label={t.vibration} field="vibration" options={yesNo} />
      <Choice
        label={t.coach}
        field="coachMode"
        options={(Object.keys(t.coachModes) as (keyof typeof t.coachModes)[]).map((k) => ({ value: k, label: t.coachModes[k] }))}
      />
      <Choice
        label={t.bestArrow}
        field="bestArrow"
        options={(Object.keys(t.bestArrowModes) as (keyof typeof t.bestArrowModes)[]).map((k) => ({ value: k, label: t.bestArrowModes[k] }))}
      />
      <Choice label={t.evalBar} field="evalBar" options={yesNo} />
      <Choice
        label={t.depth}
        field="depth"
        options={(Object.keys(t.depths) as (keyof typeof t.depths)[]).map((k) => ({ value: k, label: t.depths[k] }))}
      />
      <section style={{ display: 'grid', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{t.data}</h2>
        <p style={{ margin: 0, opacity: 0.85 }}>{t.elo(elo, games)}</p>
        <button onClick={() => void wipe()}>{t.deleteAll}</button>
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
