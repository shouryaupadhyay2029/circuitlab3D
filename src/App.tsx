import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ABYSSAL_EASE, SubpageCursorRing } from './components/PageMotionChrome';
import { SiteNavbar, type AppRoute } from './components/SiteNavbar';
import { HomePage } from './pages/HomePage';

// Route-level code splitting: Home loads lightweight without downloading Three.js / R3F / avr8js!
const WorkbenchPage = lazy(() =>
  import('./pages/WorkbenchPage').then((m) => ({ default: m.WorkbenchPage })),
);
const ComponentsPage = lazy(() =>
  import('./pages/ComponentsPage').then((m) => ({ default: m.ComponentsPage })),
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);

function RouteLoadingFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={`flex min-h-screen w-full items-center justify-center ${
        dark ? 'bg-[#13181E] text-[#B8E0EC]' : 'paper-grain-bg text-[#0B2238]'
      }`}
    >
      <div className="flex flex-col items-center gap-3">
        <div
          className={`h-7 w-7 animate-spin rounded-full border-2 border-t-transparent ${
            dark ? 'border-[#7CECF2]' : 'border-[#0B2238]'
          }`}
        />
        <span className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.18em] opacity-80">
          {dark ? 'INITIALIZING 3D ESD WORKBENCH...' : 'LOADING MODULE...'}
        </span>
      </div>
    </div>
  );
}

function readRouteFromHash(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    hash === 'perform' ||
    hash === 'components' ||
    hash === 'about' ||
    hash === 'home'
  ) {
    return hash;
  }
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? readRouteFromHash() : 'home',
  );
  const [workbenchKey, setWorkbenchKey] = useState(0);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readRouteFromHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    if (next === 'perform') {
      setWorkbenchKey((k) => k + 1);
    }
    setRoute(next);
    if (typeof window !== 'undefined') {
      const targetHash = next === 'home' ? '#home' : `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  // Full-screen Abyssal Ink-Reveal Hero (no scrolling, exact 1 viewport!)
  if (route === 'home') {
    return <HomePage onNavigate={navigate} />;
  }

  // Full-screen Live 3D Arduino / ESP32 / Pi / STM32 + Breadboard Workbench (lazy-loaded!)
  if (route === 'perform') {
    return (
      <Suspense fallback={<RouteLoadingFallback dark />}>
        <WorkbenchPage key={workbenchKey} onNavigate={navigate} />
      </Suspense>
    );
  }

  return (
    <div className="paper-grain-bg min-h-screen w-full text-[#0B2238]">
      <SiteNavbar activeRoute={route} onNavigate={navigate} />
      <SubpageCursorRing />

      <Suspense fallback={<RouteLoadingFallback />}>
        <AnimatePresence mode="wait">
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: ABYSSAL_EASE }}
          >
            {route === 'about' && <AboutPage onNavigate={navigate} />}
            {route === 'components' && (
              <ComponentsPage
                onOpenWorkbench={() => {
                  setWorkbenchKey((k) => k + 1);
                  navigate('perform');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </Suspense>
    </div>
  );
}
