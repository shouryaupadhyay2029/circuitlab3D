import { useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, BookOpen, CheckCircle2, Cpu, Play } from 'lucide-react';
import type { AppRoute } from '../components/SiteNavbar';
import {
  ABYSSAL_EASE,
  DrawHairline,
  DriftEngraving,
  RevealLine,
  StarryInkCorner,
  buildSubpageExtrusionShadow,
} from '../components/PageMotionChrome';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

const ARCHITECTURE_PILLARS = [
  {
    index: '01',
    title: 'Real 16 MHz ATmega328P Machine Code',
    tag: 'AVR-ISA COMPILER + AVR8JS',
    body: 'Sketches are not faked with JavaScript timers. Our built-in compiler lowers Arduino C++ directly into genuine 16-bit AVR opcodes and Intel .HEX binaries executed cycle-by-cycle inside avr8js—including Timer0/1/2 Fast PWM, USART0 TX/RX, and 10-bit ADC registers.',
  },
  {
    index: '02',
    title: 'Nodal DC/PWM Breadboard Physics',
    tag: 'UNION-FIND + GAUSS-SEIDEL SOLVER',
    body: 'Every 5-hole breadboard strip, power rail, axial resistor, pull-down network, and LED forward-voltage drop is solved continuously. Swapping 220Ω to 1kΩ visibly dims the LED in 3D, while omitting a series resistor triggers a real >42 mA overcurrent fault.',
  },
  {
    index: '03',
    title: 'Low-Load Instanced 3D Hardware Twin',
    tag: 'THREE.JS + INSTANCEDMESH',
    body: 'All 400 breadboard tie-points render in 1 GPU draw call, contact shadows bake once, dynamic point lights are replaced by additive optical bloom sprites, and 3D LEDs run at 60fps from mutable refs with zero React re-renders.',
  },
  {
    index: '04',
    title: '3-File Modular Component SDK',
    tag: 'SPEC.TS · MESH3D.TSX · BEHAVIOR.TS',
    body: 'Every board, sensor, and actuator plugs into one clean contract—making it straightforward to expand from Arduino Uno and breadboards to spatial 3D robotics (SG90 Servo, HC-SR04 Ultrasonic) and modern 32-bit MCUs (ESP32, STM32).',
  },
];

const COMPARISON_ROWS = [
  {
    tool: 'Tinkercad Circuits',
    view: 'Flat 2D only',
    silicon: 'Basic Uno / micro:bit',
    physics: 'Good beginner analog',
    spatial: 'No 3D robotics space',
    highlight: false,
  },
  {
    tool: 'Wokwi',
    view: 'Flat 2D diagram',
    silicon: 'Strong multi-MCU',
    physics: 'Minimal analog/current',
    spatial: 'No 3D physical space',
    highlight: false,
  },
  {
    tool: 'Proteus',
    view: '2D schematic (Windows)',
    silicon: 'Deep paid desktop',
    physics: 'Full SPICE (heavy)',
    spatial: 'Paid license + install',
    highlight: false,
  },
  {
    tool: 'CIRCUITLAB 3D',
    view: 'Interactive 3D WebGL',
    silicon: 'Real 16 MHz avr8js + .HEX',
    physics: 'Live nodal mA + faults',
    spatial: 'Zero-install 3D robotics lab',
    highlight: true,
  },
];

const ROADMAP = [
  {
    phase: 'PHASE 01',
    status: 'LIVE',
    title: 'Arduino Uno R3 Digital Twin',
    detail: 'Dimensionally accurate 3D Uno, clickable Reset switch, animated USB cable, real AVR compiler, Logic Analyzer & Serial Monitor.',
  },
  {
    phase: 'PHASE 02',
    status: 'LIVE',
    title: '400-Tie Breadboard & Nodal Physics',
    detail: 'Instanced 400-hole bus topology, smooth rubber-band 3D Dupont wires, 5mm LEDs with overcurrent detection, EIA resistors & tactile pushbuttons.',
  },
  {
    phase: 'PHASE 03',
    status: 'NEXT',
    title: '3D Spatial Robotics Wedge',
    detail: 'SG90 3D micro servo with live PWM arm rotation + HC-SR04 ultrasonic sensor measuring real 3D distance to a draggable obstacle.',
  },
  {
    phase: 'PHASE 04',
    status: 'PLANNED',
    title: 'Multi-MCU SDK & Classroom Labs',
    detail: 'ESP32-S3, STM32, community component bundles, and shareable auto-verified practical lab assignments.',
  },
];

export function AboutPage({ onNavigate }: AboutPageProps) {
  const titleShadow = useMemo(() => buildSubpageExtrusionShadow(), []);

  return (
    <div className="paper-grain-bg relative min-h-[calc(100svh-74px)] overflow-x-clip text-[#0B2238]">
      {/* Organic Starry Navy Corner Crest echoing the Home Hero (scaled cleanly on mobile to never overlap copy) */}
      <StarryInkCorner className="absolute right-0 top-0 h-[108px] w-[176px] opacity-95 sm:h-[220px] sm:w-[356px] lg:h-[260px] lg:w-[420px]" />

      {/* ==================== 1. EDITORIAL HERO WITH FLOATING ENGRAVED HARDWARE ==================== */}
      <section className="relative mx-auto max-w-[1360px] px-4 pb-16 pt-12 sm:px-8 lg:pt-16">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: ABYSSAL_EASE }}
              className="font-fira text-[11px] font-medium uppercase tracking-[0.16em] text-[#0B2238]/70"
            >
              MANIFESTO // ABOUT CIRCUITLAB 3D
            </motion.div>

            <h1 className="mt-4 font-rubik font-extrabold leading-[0.98] tracking-[-0.02em]">
              <RevealLine immediate delay={0.06} className="-ml-[0.08em] pb-[0.14em] pl-[0.08em]">
                <span
                  className="block text-[clamp(2.8rem,6.4vw,5.2rem)] text-[#E8E5D9]"
                  style={{
                    WebkitTextStroke: '0.065em var(--ink)',
                    paintOrder: 'stroke fill',
                    textShadow: titleShadow,
                  }}
                >
                  BUILT FOR
                </span>
              </RevealLine>
              <RevealLine immediate delay={0.14} className="-ml-[0.08em] pb-[0.16em] pl-[0.08em]">
                <span
                  className="block text-[clamp(2.8rem,6.4vw,5.2rem)] text-[#E8E5D9]"
                  style={{
                    WebkitTextStroke: '0.065em var(--ink)',
                    paintOrder: 'stroke fill',
                    textShadow: titleShadow,
                  }}
                >
                  REAL BENCH.
                </span>
              </RevealLine>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.22, ease: ABYSSAL_EASE }}
              className="mt-6 max-w-[58ch] font-fira text-[14px] leading-[1.75] text-[#0B2238]/85 sm:text-[15px]"
            >
              Most online circuit tools trap hardware inside flat 2D diagrams or skip real
              electrical behavior altogether. CircuitLab 3D brings genuine microcontroller silicon,
              live nodal current physics, and tactile 3D breadboard wiring into a single browser tab
              with zero installation.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.3, ease: ABYSSAL_EASE }}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              <button
                type="button"
                onClick={() => onNavigate('perform')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B2238] px-5 py-2.5 font-bebas text-[22px] tracking-[0.04em] text-[#E8E5D9] transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Play className="h-4 w-4 fill-current text-[#B8E0EC]" />
                <span>PERFORM IN 3D LAB</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('components')}
                className="inline-flex items-center gap-2 rounded-lg border-2 border-[#0B2238] px-5 py-2.5 font-bebas text-[22px] tracking-[0.04em] text-[#0B2238] transition-colors hover:bg-[#0B2238]/10"
              >
                <BookOpen className="h-4 w-4" />
                <span>EXPLORE PINOUT ATLAS</span>
              </button>
            </motion.div>

            {/* Hairline Telemetry Metrics */}
            <div className="mt-10">
              <DrawHairline delay={0.35} />
              <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
                {[
                  { val: '16 MHz', label: 'AVR8JS SILICON' },
                  { val: '400 TIES', label: '1 GPU DRAW CALL' },
                  { val: '12.7 mA', label: 'LIVE NODAL SOLVER' },
                  { val: '0 MB', label: 'BROWSER NATIVE' },
                ].map((m, idx) => (
                  <motion.div
                    key={m.label}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.38 + idx * 0.06, ease: ABYSSAL_EASE }}
                  >
                    <div className="font-rubik text-[22px] font-extrabold tracking-tight text-[#0B2238]">
                      {m.val}
                    </div>
                    <div className="mt-0.5 font-fira text-[10px] uppercase tracking-[0.14em] text-[#0B2238]/65">
                      {m.label}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Starry Navy Ink Portal Collage with Drifting Vintage Hardware Engravings */}
          <div className="relative flex min-h-[340px] items-center justify-center lg:col-span-5 lg:min-h-[430px]">
            {/* Organic Starry Navy Ink Backing */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.9, delay: 0.12, ease: ABYSSAL_EASE }}
              className="relative h-[300px] w-[300px] rounded-[46%_54%_58%_42%/44%_48%_52%_56%] bg-[#0B2238] shadow-2xl sm:h-[360px] sm:w-[360px]"
            >
              {/* Subtle Starfield Dots */}
              {[
                ['18%', '22%', 3],
                ['76%', '18%', 2],
                ['82%', '64%', 3],
                ['24%', '78%', 2],
                ['52%', '14%', 2],
                ['14%', '52%', 2],
                ['64%', '84%', 3],
              ].map(([left, top, sz], i) => (
                <span
                  key={i}
                  className="absolute rounded-full bg-[#E8E5D9]"
                  style={{
                    left: left as string,
                    top: top as string,
                    width: sz as number,
                    height: sz as number,
                    opacity: i % 2 === 0 ? 0.85 : 0.5,
                  }}
                />
              ))}
            </motion.div>

            {/* Drifting Engraved Arduino Uno R3 & Glowing Aqua LED Bulb */}
            <DriftEngraving
              src="/art/uno.png"
              alt="Engraved Arduino Uno R3"
              fromX={42}
              fromY={-74}
              fromScale={1.12}
              delay={0.2}
              className="absolute w-[290px] sm:w-[350px]"
            />
            <DriftEngraving
              src="/art/ledjelly.png"
              alt="Engraved Glowing Aqua Bulb"
              fromX={-54}
              fromY={48}
              fromScale={0.82}
              delay={0.34}
              className="absolute -left-2 -top-4 w-[118px] sm:left-2 sm:w-[138px]"
            />
          </div>
        </div>
      </section>

      {/* ==================== 2. WHY CIRCUITLAB 3D? ARCHITECTURAL COMPARISON LEDGER ==================== */}
      <section className="mx-auto max-w-[1360px] px-4 py-14 sm:px-8">
        <DrawHairline />
        <div className="mt-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="font-fira text-[11px] uppercase tracking-[0.15em] text-[#0B2238]/65">
              POSITIONING // WHY BUILD ANOTHER SIMULATOR?
            </span>
            <RevealLine delay={0.05}>
              <h2 className="mt-2 font-rubik text-[clamp(1.85rem,3.6vw,2.9rem)] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#0B2238]">
                Where 2D tools stop, 3D begins.
              </h2>
            </RevealLine>
          </div>
          <p className="max-w-[44ch] font-fira text-[12.5px] leading-[1.65] text-[#0B2238]/75">
            Instead of cloning a 2016 flat breadboard diagram, CircuitLab 3D combines real silicon
            execution, live Ohm’s law physics, and physical 3D space.
          </p>
        </div>

        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[#0B2238]/25 font-fira text-[10.5px] uppercase tracking-[0.14em] text-[#0B2238]/65">
                <th className="py-3 pr-4">PLATFORM</th>
                <th className="px-4 py-3">WORKSPACE</th>
                <th className="px-4 py-3">MCU EXECUTION</th>
                <th className="px-4 py-3">CIRCUIT PHYSICS</th>
                <th className="py-3 pl-4">3D & ROBOTICS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B2238]/14 text-[13.5px]">
              {COMPARISON_ROWS.map((row, idx) => (
                <motion.tr
                  key={row.tool}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.55, delay: idx * 0.06, ease: ABYSSAL_EASE }}
                  className={
                    row.highlight
                      ? 'bg-[#0B2238] text-[#E8E5D9]'
                      : 'text-[#0B2238]/85 transition-colors hover:bg-[#0B2238]/[0.04]'
                  }
                >
                  <td className="py-4 pr-4 font-bebas text-[21px] tracking-[0.04em] first:pl-3">
                    {row.tool}
                  </td>
                  <td className="px-4 py-4 font-fira text-[12.5px]">{row.view}</td>
                  <td className="px-4 py-4 font-fira text-[12.5px]">{row.silicon}</td>
                  <td className="px-4 py-4 font-fira text-[12.5px]">{row.physics}</td>
                  <td
                    className={`py-4 pl-4 pr-3 font-fira text-[12.5px] ${
                      row.highlight ? 'font-medium text-[#B8E0EC]' : ''
                    }`}
                  >
                    {row.spatial}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ==================== 3. DEEP STARRY NAVY BAND: UNDER THE HOOD (01–04) ==================== */}
      <section className="relative overflow-hidden bg-[#0B2238] text-[#E8E5D9]">
        <div className="mx-auto max-w-[1360px] px-4 py-20 sm:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <span className="font-fira text-[11px] uppercase tracking-[0.16em] text-[#B8E0EC]">
                UNDER THE HOOD // 4-LAYER ENGINE
              </span>
              <RevealLine delay={0.05}>
                <h2 className="mt-2 font-rubik text-[clamp(1.9rem,3.8vw,3.1rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#E8E5D9]">
                  How it runs without melting your laptop.
                </h2>
              </RevealLine>
            </div>
            <div className="flex items-center gap-2 font-fira text-[11px] text-[#B8E0EC]/80">
              <Cpu className="h-4 w-4" />
              <span>100% CLIENT-SIDE · ZERO BACKEND LATENCY</span>
            </div>
          </div>

          <div className="mt-10 divide-y divide-[#E8E5D9]/15 border-y border-[#E8E5D9]/15">
            {ARCHITECTURE_PILLARS.map((item, idx) => (
              <motion.div
                key={item.index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.65, delay: idx * 0.07, ease: ABYSSAL_EASE }}
                className="grid grid-cols-1 gap-4 py-7 transition-colors hover:bg-white/[0.03] md:grid-cols-12 md:items-baseline md:px-3"
              >
                <div className="font-fira text-[14px] font-medium text-[#B8E0EC] md:col-span-1">
                  {item.index}
                </div>
                <div className="md:col-span-4">
                  <h3 className="font-rubik text-[20px] font-bold tracking-[-0.02em] text-[#E8E5D9]">
                    {item.title}
                  </h3>
                  <div className="mt-1 font-fira text-[10px] uppercase tracking-[0.14em] text-[#B8E0EC]/80">
                    {item.tag}
                  </div>
                </div>
                <p className="max-w-[60ch] text-[14.5px] leading-[1.68] text-[#E8E5D9]/80 md:col-span-7">
                  {item.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== 4. ROADMAP & ENGRAVED HARDWARE FINALE ==================== */}
      <section className="mx-auto max-w-[1360px] px-4 py-20 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <span className="font-fira text-[11px] uppercase tracking-[0.15em] text-[#0B2238]/65">
              BUILD ROADMAP // STEP BY STEP
            </span>
            <RevealLine delay={0.05}>
              <h2 className="mt-2 font-rubik text-[clamp(1.9rem,3.6vw,2.9rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#0B2238]">
                Shipped in tight, working layers.
              </h2>
            </RevealLine>
            <p className="mt-3 font-fira text-[13px] leading-[1.65] text-[#0B2238]/75">
              Every component is engineered end-to-end—geometry, pinout, solver physics, and
              browser verification—before moving to the next milestone.
            </p>

            {/* Drifting Engraved Ultrasonic Sensor-Bot Accent */}
            <div className="mt-8 flex items-center gap-4">
              <DriftEngraving
                src="/art/sensorbot.png?v=2"
                alt="Engraved Ultrasonic Sensor"
                fromX={-24}
                fromY={32}
                delay={0.15}
                className="w-[140px]"
              />
              <DriftEngraving
                src="/art/coil.png?v=2"
                alt="Engraved TQFP Microchip"
                fromX={24}
                fromY={24}
                delay={0.25}
                className="w-[125px]"
              />
            </div>
          </div>

          <div className="space-y-4 lg:col-span-8">
            {ROADMAP.map((step, idx) => (
              <motion.div
                key={step.phase}
                initial={{ opacity: 0, x: 24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.6, delay: idx * 0.08, ease: ABYSSAL_EASE }}
                className="flex flex-col justify-between gap-3 rounded-xl border-2 border-[#0B2238]/16 bg-[#F2EFE5]/80 p-5 sm:flex-row sm:items-start"
              >
                <div>
                  <div className="flex items-center gap-2.5 font-fira text-[10.5px]">
                    <span className="font-bold text-[#0B2238]">{step.phase}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[9.5px] font-medium ${
                        step.status === 'LIVE'
                          ? 'bg-[#0B2238] text-[#B8E0EC]'
                          : step.status === 'NEXT'
                            ? 'border border-[#0B2238] text-[#0B2238]'
                            : 'bg-[#0B2238]/10 text-[#0B2238]/75'
                      }`}
                    >
                      {step.status === 'LIVE' && <CheckCircle2 className="h-3 w-3" />}
                      {step.status}
                    </span>
                  </div>
                  <h3 className="mt-2 font-rubik text-[19px] font-bold text-[#0B2238]">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-[13.5px] leading-[1.6] text-[#0B2238]/80">
                    {step.detail}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Bottom Architectural Footer Bar */}
        <footer className="mt-20 border-t-2 border-[#0B2238]/18 pt-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <div className="font-fira text-[10.5px] uppercase tracking-[0.15em] text-[#0B2238]/65">
                CIRCUITLAB 3D · BROWSER SILICON WORKBENCH
              </div>
              <div className="mt-2 font-bebas text-[clamp(2.8rem,7vw,5.6rem)] leading-[0.88] tracking-[0.02em] text-[#0B2238]">
                WIRE THE CORE
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('perform')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2238] px-4 py-2 font-bebas text-[21px] tracking-[0.04em] text-[#E8E5D9] transition-opacity hover:opacity-90"
              >
                <span>OPEN 3D WORKBENCH</span>
                <ArrowUpRight className="h-4 w-4 text-[#B8E0EC]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('components')}
                className="font-bebas text-[21px] tracking-[0.04em] text-[#0B2238] underline-offset-4 hover:underline"
              >
                COMPONENT SDK
              </button>
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
