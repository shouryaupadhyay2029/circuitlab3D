import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Clock, Cpu, Play } from 'lucide-react';
import { GUIDED_LABS, type GuidedLab } from '../data/labs';
import {
  ABYSSAL_EASE,
  DrawHairline,
  DriftEngraving,
  RevealLine,
  StarryInkCorner,
  buildSubpageExtrusionShadow,
} from '../components/PageMotionChrome';

interface LearnPageProps {
  onStartLab: (lab: GuidedLab) => void;
  onOpenBlankWorkbench: () => void;
}

const LEVELS = ['All', 'Beginner', 'Intermediate', 'Challenge'] as const;

export function LearnPage({ onStartLab, onOpenBlankWorkbench }: LearnPageProps) {
  const [filter, setFilter] = useState<(typeof LEVELS)[number]>('All');
  const titleShadow = useMemo(() => buildSubpageExtrusionShadow(), []);

  const visibleLabs =
    filter === 'All' ? GUIDED_LABS : GUIDED_LABS.filter((l) => l.level === filter);

  return (
    <div className="paper-grain-bg relative min-h-[calc(100svh-74px)] overflow-x-clip text-[#0B2238]">
      {/* Organic Starry Navy Corner Crest echoing the Home Hero */}
      <StarryInkCorner className="absolute right-0 top-0 h-[108px] w-[176px] opacity-95 sm:h-[220px] sm:w-[356px] lg:h-[250px] lg:w-[400px]" />

      <div className="relative mx-auto max-w-[1360px] px-4 py-12 sm:px-8 lg:py-14">
        {/* Asymmetric Animated Header with Engraved Breadboard + Aqua Bulb */}
        <div className="grid grid-cols-1 items-end gap-8 pb-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <motion.span
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: ABYSSAL_EASE }}
              className="inline-block font-fira text-[11px] font-medium uppercase tracking-[0.16em] text-[#0B2238]/70"
            >
              CURRICULUM // HANDS-ON SILICON LABS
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
                  LEARN BY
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
                  WIRING LIVE.
                </span>
              </RevealLine>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.2, ease: ABYSSAL_EASE }}
              className="mt-4 max-w-[60ch] font-fira text-[13.5px] leading-[1.7] text-[#0B2238]/80"
            >
              Every module pairs real electrical theory with an executable ATmega328P sketch and a
              guided checklist inside the 3D breadboard workbench.
            </motion.p>

            {/* Filter Pills with spring layoutId backing */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.28, ease: ABYSSAL_EASE }}
              className="mt-6 flex flex-wrap items-center gap-2"
            >
              {LEVELS.map((lvl) => {
                const active = filter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setFilter(lvl)}
                    className={`relative overflow-hidden rounded-md px-3.5 py-1.5 font-bebas text-[19px] tracking-[0.04em] transition-colors ${
                      active
                        ? 'text-[#E8E5D9]'
                        : 'border border-[#0B2238]/25 bg-[#E8E5D9]/70 text-[#0B2238] hover:border-[#0B2238]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="learn-filter-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 bg-[#0B2238]"
                      />
                    )}
                    <span className="relative z-10">{lvl}</span>
                  </button>
                );
              })}
            </motion.div>
          </div>

          {/* Right: Drifting Vintage Breadboard + Glowing Bulb Engravings */}
          <div className="relative hidden min-h-[240px] items-center justify-end lg:col-span-5 lg:flex">
            <DriftEngraving
              src="/art/breadpod.png?v=2"
              alt="Engraved 400-tie Breadboard"
              fromX={36}
              fromY={-48}
              fromScale={1.08}
              delay={0.18}
              className="relative z-10 mr-4 w-[310px]"
            />
            <DriftEngraving
              src="/art/ledjelly.png"
              alt="Engraved Glowing Aqua Bulb"
              fromX={-32}
              fromY={42}
              fromScale={0.84}
              delay={0.3}
              className="absolute left-4 top-0 z-20 w-[112px]"
            />
          </div>
        </div>

        <DrawHairline delay={0.18} />

        {/* Guided Lab Modules List */}
        <div className="mt-8 space-y-5">
          {visibleLabs.map((lab, idx) => (
            <motion.article
              key={lab.id}
              layout
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.62, delay: Math.min(idx * 0.07, 0.28), ease: ABYSSAL_EASE }}
              whileHover={{ y: -2 }}
              className="rounded-xl border-2 border-[#0B2238]/18 bg-[#F2EFE5]/85 p-6 transition-colors hover:border-[#0B2238]/60"
            >
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-2.5 font-fira text-[11px]">
                    <span className="rounded bg-[#0B2238] px-2 py-0.5 font-medium text-[#B8E0EC]">
                      LAB {lab.number}
                    </span>
                    <span className="rounded border border-[#0B2238]/25 px-2 py-0.5 uppercase text-[#0B2238]">
                      {lab.level}
                    </span>
                    <span className="flex items-center gap-1 text-[#0B2238]/65">
                      <Clock className="h-3.5 w-3.5" />
                      {lab.duration}
                    </span>
                  </div>

                  <h2 className="mt-3 font-rubik text-[22px] font-bold tracking-[-0.02em] text-[#0B2238]">
                    {lab.title}
                  </h2>

                  <p className="mt-2 max-w-[62ch] text-[14.5px] leading-[1.65] text-[#0B2238]/80">
                    {lab.summary}
                  </p>

                  {lab.formula && (
                    <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#0B2238] px-3 py-1.5 font-fira text-[12px] text-[#B8E0EC]">
                      <Cpu className="h-3.5 w-3.5 text-[#E8E5D9]" />
                      <span>{lab.formula}</span>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {lab.concepts.map((c) => (
                      <span
                        key={c}
                        className="rounded border border-[#0B2238]/18 bg-[#E8E5D9] px-2 py-0.5 font-fira text-[10.5px] text-[#0B2238]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4 border-t border-[#0B2238]/15 pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                  <div>
                    <div className="font-fira text-[10.5px] uppercase tracking-[0.14em] text-[#0B2238]/65">
                      BENCH OBJECTIVES
                    </div>
                    <ol className="mt-2.5 space-y-2">
                      {lab.steps.map((step, stepIdx) => (
                        <li
                          key={stepIdx}
                          className="flex items-start gap-2 text-[13px] leading-[1.55] text-[#0B2238]/85"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B2238]" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartLab(lab)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B2238] py-2.5 font-bebas text-[21px] tracking-[0.04em] text-[#E8E5D9] transition-transform hover:-translate-y-0.5 hover:opacity-95 active:translate-y-0"
                  >
                    <Play className="h-4 w-4 fill-current text-[#B8E0EC]" />
                    <span>PERFORM LAB {lab.number} IN 3D WORKBENCH</span>
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>

        {/* Open Sandbox Banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.65, ease: ABYSSAL_EASE }}
          className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl bg-[#0B2238] p-6 text-[#E8E5D9] sm:flex-row sm:items-center"
        >
          <div>
            <div className="font-fira text-[10.5px] uppercase tracking-[0.14em] text-[#B8E0EC]">
              FREEFORM SANDBOX
            </div>
            <div className="mt-1 font-rubik text-[20px] font-bold text-[#E8E5D9]">
              Want to wire your own custom Arduino sketch from scratch?
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBlankWorkbench}
            className="flex shrink-0 items-center gap-2 rounded-lg bg-[#E8E5D9] px-4 py-2 font-bebas text-[20px] tracking-[0.04em] text-[#0B2238] transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <span>OPEN WORKBENCH</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </motion.div>
      </div>
    </div>
  );
}
