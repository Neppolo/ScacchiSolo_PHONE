export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
}

/** Combinazioni di colori della scacchiera (originali). */
export const THEMES: readonly BoardTheme[] = [
  { id: 'legno', name: 'Legno', light: '#f0d9b5', dark: '#b58863' },
  { id: 'bosco', name: 'Bosco', light: '#eeeed2', dark: '#6f9a58' },
  { id: 'mare', name: 'Mare', light: '#dce6ee', dark: '#6b8fae' },
  { id: 'notte', name: 'Notte', light: '#b9b3c9', dark: '#5f5a7a' },
];

export const themeById = (id: string): BoardTheme => THEMES.find((t) => t.id === id) ?? THEMES[0]!;
