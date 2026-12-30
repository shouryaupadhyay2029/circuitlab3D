import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  COMPONENT_FAMILIES,
  ELECTRONICS_COMPONENTS,
  type ComponentFamilyId,
  type ElectronicsComponent,
} from '../data/components';
import { ComponentArtPlate } from '../components/ComponentArtPlate';
import { ComponentDetailView } from '../components/ComponentDetailView';
import {
  ABYSSAL_EASE,
  DrawHairline,
  DriftEngraving,
  RevealLine,
  StarryInkCorner,
  buildSubpageExtrusionShadow,
} from '../components/PageMotionChrome';

interface ComponentsPageProps {
  onOpenWorkbench: () => void;
}

type FamilyFilter = 'all' | ComponentFamilyId;

export function ComponentsPage({ onOpenWorkbench }: ComponentsPageProps) {
  const [familyFilter, setFamilyFilter] = useState<FamilyFilter>('all');
  const [liveOnly, setLiveOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedComponent, setSelectedComponent] = useState<ElectronicsComponent | null>(null);

  const titleShadow = useMemo(() => buildSubpageExtrusionShadow(), []);

  const familyCounts = useMemo(() => {
    const counts: Record<string, number> = { all: ELECTRONICS_COMPONENTS.length };
    for (const fam of COMPONENT_FAMILIES) {
      counts[fam.id] = ELECTRONICS_COMPONENTS.filter((c) => c.family === fam.id).length;
    }
    return counts;
  }, []);

  const filteredComponents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ELECTRONICS_COMPONENTS.filter((comp) => {
      if (familyFilter !== 'all' && comp.family !== familyFilter) return false;
      if (liveOnly && comp.status !== 'LIVE') return false;
      if (!q) return true;
      const hay = [
        comp.name,
        comp.shortName,
        comp.subtitle,
        comp.code,
        comp.specsSummary,
        comp.laymanSummary,
        ...comp.highlights,
        ...comp.pins.map((p) => `${p.pin} ${p.altName ?? ''} ${p.meaning} ${p.use}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [familyFilter, liveOnly, query]);

  const activeFamilyMeta =
    familyFilter === 'all' ? null : COMPONENT_FAMILIES.find((f) => f.id === familyFilter) ?? null;

  const openComponent = (comp: ElectronicsComponent) => {
    setSelectedComponent(comp);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="paper-grain-bg relative min-h-[calc(100svh-74px)] overflow-x-clip text-[#0B2238]">
      {/* Organic Starry Navy Corner Crest */}
      <StarryInkCorner className="absolute right-0 top-0 h-[108px] w-[176px] opacity-95 sm:h-[220px] sm:w-[356px] lg:h-[250px] lg:w-[400px]" />

      <AnimatePresence mode="wait">
        {selectedComponent ? (
          <ComponentDetailView
            key={selectedComponent.id}
            component={selectedComponent}
            onBack={() => {
              setSelectedComponent(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectComponent={openComponent}
            onOpenWorkbench={onOpenWorkbench}
          />
        ) : (
          <motion.div
            key="components-library"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: ABYSSAL_EASE }}
            className="relative mx-auto max-w-[1360px] px-4 py-12 sm:px-8 lg:py-14"
          >
            {/* Asymmetric Header with Drifting TQFP IC + Ultrasonic Sensor Engravings */}
            <div className="grid grid-cols-1 items-end gap-8 pb-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <motion.span
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, ease: ABYSSAL_EASE }}
                  className="inline-block font-fira text-[11px] font-medium uppercase tracking-[0.16em] text-[#0B2238]/70"
                >
                  HARDWARE ENCYCLOPEDIA // {ELECTRONICS_COMPONENTS.length} BOARDS, SENSORS & PARTS
                </motion.span>

                <h1 className="mt-3 font-rubik font-extrabold leading-[0.98] tracking-[-0.02em]">
                  <RevealLine immediate delay={0.05} className="-ml-[0.08em] pb-[0.14em] pl-[0.08em]">
                    <span
                      className="block text-[clamp(2.4rem,5.4vw,4.4rem)] text-[#E8E5D9]"
                      style={{
                        WebkitTextStroke: '0.065em var(--ink)',
                        paintOrder: 'stroke fill',
                        textShadow: titleShadow,
                      }}
                    >
                      ELECTRONICS
                    </span>
                  </RevealLine>
                  <RevealLine immediate delay={0.13} className="-ml-[0.08em] pb-[0.16em] pl-[0.08em]">
                    <span
                      className="block text-[clamp(2.4rem,5.4vw,4.4rem)] text-[#E8E5D9]"
                      style={{
                        WebkitTextStroke: '0.065em var(--ink)',
                        paintOrder: 'stroke fill',
                        textShadow: titleShadow,
                      }}
                    >
                      PINOUT ATLAS.
                    </span>
                  </RevealLine>
                </h1>

                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.2, ease: ABYSSAL_EASE }}
                  className="mt-4 max-w-[62ch] font-fira text-[13.5px] leading-[1.7] text-[#0B2238]/80"
                >
                  Explore Arduino, Raspberry Pi, ESP32, STM32, sensors, actuators, and passives.
                  Click any component to inspect its interactive pinout map, the exact meaning and
                  use of every pin, starter wiring, and safety gotchas.
                </motion.p>
              </div>

              {/* Right: Drifting Vintage Microchip + Ultrasonic Sensor Engravings */}
              <div className="relative hidden min-h-[230px] items-center justify-end gap-2 lg:col-span-5 lg:flex">
                <DriftEngraving
                  src="/art/coil.png?v=2"
                  alt="Engraved TQFP-32 Microcontroller"
                  fromX={-30}
                  fromY={-36}
                  fromScale={1.08}
                  delay={0.18}
                  className="w-[170px]"
                />
                <DriftEngraving
                  src="/art/sensorbot.png?v=2"
                  alt="Engraved Ultrasonic Sensor Bot"
                  fromX={34}
                  fromY={-48}
                  fromScale={1.06}
                  delay={0.28}
                  className="w-[210px]"
                />
              </div>
            </div>

            <DrawHairline delay={0.15} />

            {/* Search Bar + Family Category Tabs + Live 3D Toggle */}
            <div className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                {/* Search Box */}
                <div className="relative w-full md:max-w-md">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0B2238]/55" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Arduino, Pi Pico, ESP32, I2C, PWM, Relay..."
                    className="w-full rounded-lg border-2 border-[#0B2238]/20 bg-[#F2EFE5] py-2 pl-10 pr-9 font-fira text-[12.5px] text-[#0B2238] placeholder:text-[#0B2238]/45 focus:border-[#0B2238] focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#0B2238]/60 hover:text-[#0B2238]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Live 3D Filter Toggle */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setLiveOnly((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-fira text-[11px] font-medium uppercase tracking-[0.06em] transition-colors ${
                      liveOnly
                        ? 'border-[#0B2238] bg-[#0B2238] text-[#B8E0EC]'
                        : 'border-[#0B2238]/25 bg-[#F2EFE5] text-[#0B2238] hover:border-[#0B2238]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>3D WORKBENCH LIVE ONLY</span>
                  </button>
                  <span className="font-fira text-[11px] text-[#0B2238]/65">
                    Showing {filteredComponents.length} / {ELECTRONICS_COMPONENTS.length}
                  </span>
                </div>
              </div>

              {/* Family Filter Pills with spring layoutId */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFamilyFilter('all')}
                  className={`relative overflow-hidden rounded-md px-3.5 py-1.5 font-bebas text-[19px] tracking-[0.04em] transition-colors ${
                    familyFilter === 'all'
                      ? 'text-[#E8E5D9]'
                      : 'border border-[#0B2238]/25 bg-[#E8E5D9]/80 text-[#0B2238] hover:border-[#0B2238]'
                  }`}
                >
                  {familyFilter === 'all' && (
                    <motion.span
                      layoutId="components-family-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 bg-[#0B2238]"
                    />
                  )}
                  <span className="relative z-10">ALL ({familyCounts.all})</span>
                </button>

                {COMPONENT_FAMILIES.map((fam) => {
                  const active = familyFilter === fam.id;
                  return (
                    <button
                      key={fam.id}
                      type="button"
                      onClick={() => setFamilyFilter(fam.id)}
                      className={`relative overflow-hidden rounded-md px-3.5 py-1.5 font-bebas text-[19px] tracking-[0.04em] transition-colors ${
                        active
                          ? 'text-[#E8E5D9]'
                          : 'border border-[#0B2238]/25 bg-[#E8E5D9]/80 text-[#0B2238] hover:border-[#0B2238]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="components-family-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 bg-[#0B2238]"
                        />
                      )}
                      <span className="relative z-10">
                        {fam.shortLabel} ({familyCounts[fam.id]})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Contextual Family Info Banner */}
              {activeFamilyMeta && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#0B2238]/20 bg-[#0B2238]/[0.05] px-4 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded bg-[#0B2238] px-2 py-0.5 font-fira text-[10px] font-medium text-[#B8E0EC]">
                      {activeFamilyMeta.badge}
                    </span>
                    <span className="font-rubik text-[15px] font-bold text-[#0B2238]">
                      {activeFamilyMeta.label}
                    </span>
                    <span className="font-fira text-[12px] text-[#0B2238]/75">
                      — {activeFamilyMeta.tagline}
                    </span>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Component Spec Cards Grid */}
            {filteredComponents.length === 0 ? (
              <div className="mt-10 rounded-xl border-2 border-dashed border-[#0B2238]/25 p-10 text-center">
                <p className="font-rubik text-[18px] font-bold text-[#0B2238]">
                  No electronics parts matched &ldquo;{query}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFamilyFilter('all');
                    setLiveOnly(false);
                  }}
                  className="mt-3 rounded-md bg-[#0B2238] px-4 py-1.5 font-bebas text-[19px] tracking-[0.04em] text-[#E8E5D9]"
                >
                  RESET FILTERS
                </button>
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredComponents.map((comp, idx) => {
                  const fam = COMPONENT_FAMILIES.find((f) => f.id === comp.family);
                  return (
                    <motion.article
                      key={comp.id}
                      layout
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: 0.52,
                        delay: Math.min(idx * 0.04, 0.2),
                        ease: ABYSSAL_EASE,
                      }}
                      whileHover={{ y: -3 }}
                      onClick={() => openComponent(comp)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openComponent(comp);
                        }
                      }}
                      className="group flex cursor-pointer flex-col justify-between rounded-xl border-2 border-[#0B2238]/18 bg-[#F2EFE5]/88 p-5 transition-colors hover:border-[#0B2238]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 font-fira text-[10.5px]">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#0B2238]">{comp.code}</span>
                            <span className="text-[#0B2238]/40">·</span>
                            <span className="uppercase text-[#0B2238]/70">{fam?.shortLabel}</span>
                            <span className="text-[#0B2238]/40">·</span>
                            <span className="inline-flex items-center gap-0.5 text-[#0B2238]/75">
                              <Zap className="h-3 w-3" />
                              {comp.voltageLogic.split('(')[0].trim()}
                            </span>
                          </div>
                          {comp.status === 'LIVE' ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#0B2238] px-2 py-0.5 text-[#B8E0EC]">
                              <CheckCircle2 className="h-3 w-3" />
                              LIVE 3D
                            </span>
                          ) : comp.status === 'NEXT' ? (
                            <span className="inline-flex items-center gap-1 rounded border border-[#0B2238]/35 px-2 py-0.5 text-[#0B2238]">
                              <Clock className="h-3 w-3" />
                              NEXT 3D
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-[#0B2238]/20 bg-[#E8E5D9] px-2 py-0.5 text-[#0B2238]/80">
                              <BookOpen className="h-3 w-3" />
                              PINOUT GUIDE
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
                          {/* Engraved Component Hardware Plate Thumbnail */}
                          <div className="flex h-[112px] w-full shrink-0 items-center justify-center rounded-lg border border-[#0B2238]/15 bg-[#F8F5EC] p-2.5 transition-colors group-hover:border-[#0B2238]/35 sm:h-[118px] sm:w-[144px]">
                            <ComponentArtPlate
                              componentId={comp.id}
                              alt={comp.name}
                              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <h2 className="font-rubik text-[19.5px] font-bold leading-snug tracking-[-0.02em] text-[#0B2238]">
                              {comp.name}
                            </h2>
                            <div className="mt-1 font-fira text-[10.5px] text-[#0B2238]/70">
                              {comp.specsSummary}
                            </div>
                            <p className="mt-2 line-clamp-3 text-[13px] leading-[1.58] text-[#0B2238]/85">
                              {comp.laymanSummary}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          <span className="rounded bg-[#0B2238]/10 px-2 py-0.5 font-fira text-[10px] font-semibold text-[#0B2238]">
                            {comp.pins.length} PIN GROUPS EXPLAINED
                          </span>
                          {comp.highlights.slice(0, 3).map((h) => (
                            <span
                              key={h}
                              className="rounded border border-[#0B2238]/15 bg-[#E8E5D9] px-2 py-0.5 font-fira text-[10px] text-[#0B2238]"
                            >
                              {h}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#0B2238]/12 pt-3.5">
                        <span className="inline-flex items-center gap-1.5 font-bebas text-[19px] tracking-[0.04em] text-[#0B2238]">
                          <BookOpen className="h-4 w-4" />
                          <span>EXPLORE PINS & DATASHEET</span>
                          <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </span>

                        {comp.status === 'LIVE' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenWorkbench();
                            }}
                            className="rounded bg-[#0B2238] px-2.5 py-1 font-bebas text-[16px] tracking-[0.04em] text-[#B8E0EC] transition-opacity hover:opacity-90"
                          >
                            OPEN IN 3D →
                          </button>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}

            {/* Component SDK Architecture Preview */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.68, ease: ABYSSAL_EASE }}
              className="relative mt-12 overflow-hidden rounded-xl bg-[#0B2238] p-6 text-[#E8E5D9] sm:p-8"
            >
              <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                <div className="lg:col-span-9">
                  <div className="flex items-center gap-2 font-fira text-[11px] uppercase tracking-[0.15em] text-[#B8E0EC]">
                    <Layers className="h-4 w-4" />
                    <span>CIRCUITLAB COMPONENT SDK CONTRACT</span>
                  </div>
                  <p className="mt-2 max-w-[68ch] text-[13.5px] leading-[1.65] text-[#E8E5D9]/80">
                    Every physical board, sensor, or actuator follows one lightweight 3-file
                    pattern—making it straightforward to bring any part in this encyclopedia from
                    interactive pinout reference into a live 3D Workbench twin.
                  </p>
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-[#B8E0EC]/20 bg-[#071625] p-4 font-fira text-[11.5px] leading-[1.65] text-[#B8E0EC]">
{`components-sdk/
  ├── spec.ts        // Exact mm dimensions, 3D pin coordinates & electrical pin types
  ├── mesh3d.tsx     // Low-draw-call Three.js / InstancedMesh visual digital twin
  └── behavior.ts    // Nodal solver model (Ohm's law, PWM pulse decode, I2C/SPI, or MCU core)`}
                  </pre>
                </div>
                <div className="hidden justify-center lg:col-span-3 lg:flex">
                  <DriftEngraving
                    src="/art/probes.png"
                    alt="Engraved Soldering Iron and Multimeter Probes"
                    fromX={24}
                    fromY={34}
                    delay={0.2}
                    className="w-[210px] opacity-90"
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
