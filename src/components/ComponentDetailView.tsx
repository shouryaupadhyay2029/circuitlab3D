import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Lightbulb,
  Play,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  COMPONENT_FAMILIES,
  getComponentsByFamily,
  type ElectronicsComponent,
  type PinCategory,
  type PinDetail,
} from '../data/components';
import { ComponentArtPlate } from './ComponentArtPlate';
import { InteractivePinoutBoard, PIN_CATEGORY_META } from './InteractivePinoutBoard';
import { ABYSSAL_EASE, DrawHairline } from './PageMotionChrome';

interface ComponentDetailViewProps {
  component: ElectronicsComponent;
  onBack: () => void;
  onSelectComponent: (next: ElectronicsComponent) => void;
  onOpenWorkbench: () => void;
}

export function ComponentDetailView({
  component,
  onBack,
  onSelectComponent,
  onOpenWorkbench,
}: ComponentDetailViewProps) {
  const [pinFilter, setPinFilter] = useState<'all' | PinCategory>('all');
  const [selectedPinName, setSelectedPinName] = useState<string>(component.pins[0]?.pin ?? '');

  const familyMeta = COMPONENT_FAMILIES.find((f) => f.id === component.family);
  const siblings = useMemo(
    () => getComponentsByFamily(component.family),
    [component.family],
  );

  // Keep selected pin valid when switching siblings
  const activePin: PinDetail | undefined = useMemo(() => {
    return component.pins.find((p) => p.pin === selectedPinName) ?? component.pins[0];
  }, [component.pins, selectedPinName]);

  const availableCategories = useMemo(() => {
    const set = new Set<PinCategory>();
    for (const p of component.pins) set.add(p.category);
    return Array.from(set);
  }, [component.pins]);

  const filteredPins = useMemo(() => {
    if (pinFilter === 'all') return component.pins;
    return component.pins.filter((p) => p.category === pinFilter);
  }, [component.pins, pinFilter]);

  const handleSiblingSelect = (next: ElectronicsComponent) => {
    setPinFilter('all');
    setSelectedPinName(next.pins[0]?.pin ?? '');
    onSelectComponent(next);
  };

  return (
    <motion.div
      key={component.id}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.35, ease: ABYSSAL_EASE }}
      className="relative mx-auto max-w-[1360px] px-4 py-8 sm:px-8 lg:py-10"
    >
      {/* Top Bar: Back Button + Sibling Family Switcher */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#0B2238]/15 pb-5 lg:flex-row lg:items-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-fit items-center gap-2 rounded-md border border-[#0B2238]/25 bg-[#F2EFE5] px-3.5 py-1.5 font-bebas text-[19px] tracking-[0.04em] text-[#0B2238] transition-colors hover:border-[#0B2238] hover:bg-[#0B2238] hover:text-[#E8E5D9]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ALL COMPONENTS</span>
        </button>

        {/* Quick Variant Switcher within Same Family */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-fira text-[10px] uppercase tracking-[0.14em] text-[#0B2238]/60">
            {familyMeta?.shortLabel} VARIANTS:
          </span>
          {siblings.map((sib) => {
            const isCurrent = sib.id === component.id;
            return (
              <button
                key={sib.id}
                type="button"
                onClick={() => handleSiblingSelect(sib)}
                className={`relative overflow-hidden rounded-md px-2.5 py-1 font-fira text-[11px] font-medium transition-colors ${
                  isCurrent
                    ? 'bg-[#0B2238] text-[#B8E0EC]'
                    : 'border border-[#0B2238]/20 bg-[#E8E5D9]/80 text-[#0B2238] hover:border-[#0B2238]'
                }`}
              >
                {sib.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Component Header with Engraved Hardware Hero Preview */}
      <div className="mt-7 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2.5 font-fira text-[11px]">
            <span className="rounded bg-[#0B2238] px-2 py-0.5 font-bold text-[#B8E0EC]">
              {component.code}
            </span>
            <span className="uppercase tracking-[0.12em] text-[#0B2238]/70">
              {familyMeta?.label}
            </span>
            <span className="text-[#0B2238]/35">·</span>
            <span className="inline-flex items-center gap-1 rounded border border-[#0B2238]/25 bg-[#F2EFE5] px-2 py-0.5 font-medium text-[#0B2238]">
              <Zap className="h-3 w-3" />
              {component.voltageLogic}
            </span>
            {component.status === 'LIVE' && (
              <span className="inline-flex items-center gap-1 rounded bg-[#0B2238] px-2 py-0.5 text-[#B8E0EC]">
                <CheckCircle2 className="h-3 w-3" />
                LIVE IN 3D LAB
              </span>
            )}
          </div>

          <h1 className="mt-3 font-rubik text-[clamp(1.9rem,4.2vw,3.3rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#0B2238]">
            {component.name}
          </h1>
          <p className="mt-2 font-fira text-[13.5px] text-[#0B2238]/75">{component.subtitle}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {component.status === 'LIVE' ? (
              <button
                type="button"
                onClick={onOpenWorkbench}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B2238] px-5 py-2.5 font-bebas text-[22px] tracking-[0.04em] text-[#E8E5D9] transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Play className="h-4 w-4 fill-current text-[#B8E0EC]" />
                <span>TEST LIVE IN 3D WORKBENCH</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenWorkbench}
                className="inline-flex items-center gap-2 rounded-lg border-2 border-[#0B2238] px-4 py-2 font-bebas text-[20px] tracking-[0.04em] text-[#0B2238] transition-colors hover:bg-[#0B2238] hover:text-[#E8E5D9]"
              >
                <span>OPEN 3D WORKBENCH</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Engraved Hardware Showcase Card */}
        <div className="lg:col-span-4">
          <div className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-xl border-2 border-[#0B2238]/25 bg-[#F5F2E8] p-4 shadow-sm">
            <ComponentArtPlate
              componentId={component.id}
              alt={component.name}
              className="h-full max-h-[168px] w-full object-contain drop-shadow-[0_6px_12px_rgba(11,34,56,0.12)]"
            />
            <span className="absolute bottom-2 right-3 font-fira text-[9.5px] uppercase tracking-[0.14em] text-[#0B2238]/50">
              FIG. {component.code}
            </span>
          </div>
        </div>
      </div>

      {/* Layer 1 & Layer 2 Explanation Grid (Simple Intuition + Technical Spec Sheet) */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Simple Layman Explanation */}
        <div className="flex flex-col justify-between rounded-xl border-2 border-[#0B2238]/20 bg-[#F2EFE5]/90 p-6 lg:col-span-6">
          <div>
            <div className="flex items-center gap-2 font-fira text-[11px] font-medium uppercase tracking-[0.14em] text-[#0B2238]/70">
              <Lightbulb className="h-4 w-4 text-[#0B2238]" />
              <span>IN SIMPLE WORDS // WHAT IT DOES</span>
            </div>
            <p className="mt-3 text-[15px] leading-[1.72] text-[#0B2238]/90">
              {component.laymanSummary}
            </p>
            <div className="mt-5 border-t border-[#0B2238]/12 pt-4">
              <div className="font-fira text-[10.5px] uppercase tracking-[0.14em] text-[#0B2238]/65">
                UNDER THE HOOD (TECHNICAL)
              </div>
              <p className="mt-1.5 text-[13.5px] leading-[1.65] text-[#0B2238]/80">
                {component.technicalOverview}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-[#0B2238]/12 pt-4">
            <span className="mr-1 font-fira text-[10px] uppercase tracking-[0.14em] text-[#0B2238]/60">
              BEST FOR:
            </span>
            {component.bestFor.map((b) => (
              <span
                key={b}
                className="rounded border border-[#0B2238]/20 bg-[#E8E5D9] px-2 py-0.5 font-fira text-[10.5px] text-[#0B2238]"
              >
                {b}
              </span>
            ))}
          </div>
        </div>

        {/* Technical Electrical Ratings Sheet */}
        <div className="rounded-xl bg-[#0B2238] p-6 text-[#E8E5D9] lg:col-span-6">
          <div className="flex items-center gap-2 font-fira text-[11px] uppercase tracking-[0.15em] text-[#B8E0EC]">
            <Cpu className="h-4 w-4" />
            <span>ELECTRICAL & HARDWARE SPECIFICATIONS</span>
          </div>
          <dl className="mt-4 divide-y divide-[#E8E5D9]/12">
            {component.keySpecs.map((sp) => (
              <div
                key={sp.label}
                className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-baseline"
              >
                <dt className="font-fira text-[11.5px] text-[#B8E0EC]/80">{sp.label}</dt>
                <dd className="font-fira text-[12.5px] font-medium text-[#E8E5D9] sm:text-right">
                  {sp.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* ==================== INTERACTIVE ILLUSTRATED PINOUT EXPLORER ==================== */}
      <section className="mt-12">
        <DrawHairline />

        <div className="mt-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <span className="font-fira text-[11px] uppercase tracking-[0.15em] text-[#0B2238]/65">
              INTERACTIVE PINOUT ATLAS // CLICK ANY NUMBERED PIN ON THE HARDWARE
            </span>
            <h2 className="mt-1.5 font-rubik text-[clamp(1.55rem,3vw,2.3rem)] font-extrabold tracking-[-0.025em] text-[#0B2238]">
              Every pin, where it sits & how to use it.
            </h2>
          </div>

          {/* Pin Category Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPinFilter('all')}
              className={`rounded-md px-2.5 py-1 font-fira text-[10.5px] font-medium uppercase tracking-[0.06em] transition-colors ${
                pinFilter === 'all'
                  ? 'bg-[#0B2238] text-[#E8E5D9]'
                  : 'border border-[#0B2238]/25 bg-[#F2EFE5] text-[#0B2238] hover:border-[#0B2238]'
              }`}
            >
              ALL ({component.pins.length})
            </button>
            {availableCategories.map((cat) => {
              const meta = PIN_CATEGORY_META[cat];
              const active = pinFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPinFilter(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-fira text-[10.5px] font-medium uppercase tracking-[0.06em] transition-colors ${
                    active
                      ? 'bg-[#0B2238] text-[#B8E0EC]'
                      : 'border border-[#0B2238]/25 bg-[#F2EFE5] text-[#0B2238] hover:border-[#0B2238]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky Illustrated Blueprint Board (Left) + Numbered Pin Explanation Cards (Right) */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <InteractivePinoutBoard
              component={component}
              activePin={activePin}
              onSelectPin={setSelectedPinName}
            />
          </div>

          {/* Complete Pin-by-Pin Reference Cards synced by Number (#1..#N) */}
          <div className="space-y-3 lg:col-span-7">
            {filteredPins.map((p) => {
              const pinNumber = component.pins.findIndex((orig) => orig.pin === p.pin) + 1;
              const meta = PIN_CATEGORY_META[p.category];
              const isSelected = activePin?.pin === p.pin;
              return (
                <div
                  key={p.pin}
                  onClick={() => setSelectedPinName(p.pin)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPinName(p.pin);
                    }
                  }}
                  className={`cursor-pointer rounded-xl border-2 p-4 transition-all ${
                    isSelected
                      ? 'border-[#0B2238] bg-[#F6F3EA] shadow-sm'
                      : 'border-[#0B2238]/15 bg-[#F2EFE5]/75 hover:border-[#0B2238]/45'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2238] font-fira text-[10.5px] font-bold text-[#B8E0EC]">
                        {pinNumber}
                      </span>
                      <span className="font-rubik text-[16px] font-bold text-[#0B2238]">
                        {p.pin}
                      </span>
                      {p.altName && (
                        <span className="font-fira text-[11px] text-[#0B2238]/65">
                          {p.altName}
                        </span>
                      )}
                      <span
                        className={`rounded border px-1.5 py-0.5 font-fira text-[9.5px] font-medium ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span className="font-fira text-[11px] font-medium text-[#0B2238]/75">
                      {p.voltage}
                    </span>
                  </div>

                  <p className="mt-2 text-[13.5px] leading-[1.58] text-[#0B2238]/90">
                    <strong className="font-semibold text-[#0B2238]">Meaning:</strong> {p.meaning}
                  </p>
                  <p className="mt-1 text-[13px] leading-[1.58] text-[#0B2238]/80">
                    <strong className="font-semibold text-[#0B2238]">Practical Use:</strong> {p.use}
                  </p>
                  {p.caution && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-md border border-[#991B1B]/25 bg-[#FEE2E2]/70 px-2.5 py-1.5 font-fira text-[11px] leading-[1.5] text-[#7F1D1D]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{p.caution}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== QUICK-START WIRING + COMMON MISTAKES ==================== */}
      <section className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Wiring & Code Snippet */}
        <div className="rounded-xl bg-[#0B2238] p-6 text-[#E8E5D9] lg:col-span-7">
          <div className="flex items-center gap-2 font-fira text-[11px] uppercase tracking-[0.15em] text-[#B8E0EC]">
            <Terminal className="h-4 w-4" />
            <span>QUICK-START WIRING & STARTER CODE</span>
          </div>
          <h3 className="mt-2 font-rubik text-[19px] font-bold text-[#E8E5D9]">
            {component.wiringExample.title}
          </h3>
          <ul className="mt-3 space-y-1.5 font-fira text-[12px] text-[#E8E5D9]/85">
            {component.wiringExample.connections.map((conn, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-[#B8E0EC]">→</span>
                <span>{conn}</span>
              </li>
            ))}
          </ul>
          <pre className="mt-4 overflow-x-auto rounded-lg border border-[#B8E0EC]/20 bg-[#071625] p-4 font-fira text-[11.5px] leading-[1.65] text-[#B8E0EC]">
            {component.wiringExample.code}
          </pre>
        </div>

        {/* Common Beginner Mistakes & Safety Warnings */}
        <div className="flex flex-col justify-between rounded-xl border-2 border-[#0B2238]/20 bg-[#F2EFE5]/90 p-6 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 font-fira text-[11px] font-medium uppercase tracking-[0.14em] text-[#991B1B]">
              <AlertTriangle className="h-4 w-4" />
              <span>COMMON MISTAKES & SAFETY GOTCHAS</span>
            </div>
            <ul className="mt-4 space-y-3">
              {component.commonMistakes.map((m, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-[13.5px] leading-[1.6] text-[#0B2238]/85"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B2238] font-fira text-[10px] font-bold text-[#B8E0EC]">
                    {idx + 1}
                  </span>
                  <span>{m}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 border-t border-[#0B2238]/15 pt-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 font-bebas text-[20px] tracking-[0.04em] text-[#0B2238] hover:opacity-75"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>BROWSE MORE ELECTRONICS PARTS</span>
            </button>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
