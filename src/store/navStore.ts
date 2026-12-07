import { create } from 'zustand';

export type Route =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'settings' }
  | { name: 'pvp' }
  | { name: 'review'; gameId: string };

interface NavState {
  route: Route;
  go(route: Route): void;
}

export const useNav = create<NavState>((set) => ({
  route: { name: 'home' },
  go: (route) => set({ route }),
}));
