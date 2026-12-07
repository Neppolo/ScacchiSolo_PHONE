import { itScreens } from '../i18n/it';
import { useNav } from '../store/navStore';

/** Barra in basso, a portata di pollice. */
export function BottomNav() {
  const { route, go } = useNav();
  const items = [
    { name: 'home', label: itScreens.nav.home, icon: '♞' },
    { name: 'history', label: itScreens.nav.history, icon: '☰' },
    { name: 'settings', label: itScreens.nav.settings, icon: '⚙' },
  ] as const;
  return (
    <nav
      style={{ position: 'fixed', bottom: 0, left: 0, right: 0, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', background: '#18222b', borderTop: '1px solid #3e4c59', paddingBottom: 'env(safe-area-inset-bottom)', zIndex: 20 }}
    >
      {items.map((i) => (
        <button
          key={i.name}
          aria-current={route.name === i.name}
          onClick={() => go({ name: i.name })}
          style={{ background: 'transparent', borderRadius: 0, minHeight: 56, display: 'grid', placeItems: 'center', gap: 0, color: route.name === i.name ? '#7fb3e6' : '#9fb3c8' }}
        >
          <span style={{ fontSize: 20, lineHeight: 1 }}>{i.icon}</span>
          <small>{i.label}</small>
        </button>
      ))}
    </nav>
  );
}
