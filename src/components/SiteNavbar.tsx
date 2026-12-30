import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';

export type AppRoute = 'home' | 'learn' | 'perform' | 'components' | 'about';

interface SiteNavbarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string }> = [
  { id: 'home', label: 'HOME' },
  { id: 'perform', label: 'PERFORM' },
  { id: 'learn', label: 'LEARN' },
  { id: 'components', label: 'COMPONENTS' },
  { id: 'about', label: 'ABOUT' },
];

export function SiteNavbar({ activeRoute, onNavigate }: SiteNavbarProps) {
  return (
    <header className="paper-grain-bg sticky top-0 z-40 border-b border-[#0B2238]/15">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:h-[74px] sm:flex-nowrap sm:py-0 sm:px-8">
        {/* Spiral Logo + Bebas Neue CIRCUITLAB */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex shrink-0 items-center gap-3 text-left text-[#0B2238] transition-opacity hover:opacity-75"
        >
          <svg viewBox="0 0 44 47" fill="none" className="h-9 w-8" aria-hidden="true">
            <path
              d="M23 25.5c-1.6 1.2-4.2.2-4.2-2.2 0-3.3 3.9-4.9 6.7-3.1 3.9 2.5 3.3 8.6-.6 10.8-5.2 3-11.6-.6-12.3-6.4-.9-7.1 5.4-12.6 12.4-12 8.6.7 13.5 9.6 11.1 17.6-2.9 9.6-14.6 13.5-23.2 8.7C4.5 34.6 1.6 25.1 5.6 16.9 9 9.8 16.4 5.4 24.2 5.2"
              stroke="currentColor"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-bebas text-[26px] leading-none tracking-[0.03em] text-[#0B2238]">
            CIRCUITLAB
          </span>
        </button>

        {/* Clean Bebas Neue Nav Links with spring layoutId underline */}
        <nav aria-label="Primary Navigation" className="flex flex-wrap items-center gap-4 sm:gap-8">
          {NAV_ITEMS.map((item) => {
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 font-bebas text-[21px] leading-none tracking-[0.03em] transition-colors sm:text-[22px] ${
                  active ? 'text-[#0B2238]' : 'text-[#0B2238]/60 hover:text-[#0B2238]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="subnav-active-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#0B2238]"
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('perform')}
            className="hidden items-center gap-1.5 rounded-md bg-[#0B2238] px-3.5 py-2 font-bebas text-[19px] leading-none tracking-[0.04em] text-[#E8E5D9] transition-opacity hover:opacity-90 lg:inline-flex"
          >
            <span>OPEN 3D LAB</span>
            <ArrowUpRight className="h-4 w-4 text-[#B8E0EC]" />
          </button>
        </nav>
      </div>
    </header>
  );
}
