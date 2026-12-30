import { useId } from 'react';

interface ComponentArtPlateProps {
  componentId: string;
  alt: string;
  className?: string;
}

/**
 * High-resolution raster copperplate engravings already generated & cleanly cut out
 */
const RASTER_ART_MAP: Record<string, string> = {
  'arduino-uno-r3': '/art/components/arduino-uno-r3.png',
  'arduino-nano': '/art/components/arduino-nano.png',
  'arduino-mega-2560': '/art/components/arduino-mega-2560.png',
  'arduino-leonardo': '/art/components/arduino-leonardo.png',
  'pir-hcsr501': '/art/components/pir-hcsr501.png',
  'ldr-potentiometer': '/art/components/ldr-potentiometer.png',
  'sg90-servo': '/art/components/sg90-servo.png',
  'l298n-motor-driver': '/art/components/l298n-motor-driver.png',
  'breadboard-400': '/art/breadpod.png?v=2',
};

const INK = '#0B2238';
const PAPER = '#F3F0E6';
const SAND_SHADE = '#E3DEC9';
const AQUA = '#B8E0EC';
const AQUA_DEEP = '#7AB8CC';

/**
 * Renders a matching vintage copperplate engraving illustration for EVERY electronics component.
 * Uses transparent generated copperplate PNGs where available and crisp crosshatched technical
 * vector plates (same #0B2238 ink + #E8E5D9 sand + #B8E0EC aqua style) for all remaining parts.
 */
export function ComponentArtPlate({ componentId, alt, className = '' }: ComponentArtPlateProps) {
  const uid = useId().replace(/:/g, '');
  const hatch = `hatch-${uid}`;
  const hatchFine = `hatchf-${uid}`;
  const rasterSrc = RASTER_ART_MAP[componentId];

  if (rasterSrc) {
    return (
      <img
        src={rasterSrc}
        alt={alt}
        draggable={false}
        className={`pointer-events-none select-none object-contain ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 360 250"
      fill="none"
      role="img"
      aria-label={alt}
      className={`pointer-events-none select-none ${className}`}
    >
      <defs>
        <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
          <line x1="0" y1="0" x2="0" y2="6" stroke={INK} strokeWidth="0.9" strokeOpacity="0.28" />
        </pattern>
        <pattern id={hatchFine} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
          <line x1="0" y1="0" x2="0" y2="4" stroke={INK} strokeWidth="0.7" strokeOpacity="0.22" />
        </pattern>
      </defs>

      {renderVectorPlate(componentId, `url(#${hatch})`, `url(#${hatchFine})`)}
    </svg>
  );
}

function HeaderRow({
  x,
  y,
  count,
  pitch = 9.5,
  vertical = false,
  dual = false,
}: {
  x: number;
  y: number;
  count: number;
  pitch?: number;
  vertical?: boolean;
  dual?: boolean;
}) {
  const w = vertical ? (dual ? 17 : 10) : count * pitch + 4;
  const h = vertical ? count * pitch + 4 : dual ? 17 : 10;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.8" fill={INK} />
      {Array.from({ length: count }).map((_, i) => {
        if (vertical) {
          return (
            <g key={i}>
              <rect x={x + 2.5} y={y + 3 + i * pitch} width="4.5" height="4.5" rx="0.8" fill={PAPER} />
              {dual && (
                <rect x={x + 10} y={y + 3 + i * pitch} width="4.5" height="4.5" rx="0.8" fill={PAPER} />
              )}
            </g>
          );
        }
        return (
          <g key={i}>
            <rect x={x + 3 + i * pitch} y={y + 2.5} width="4.5" height="4.5" rx="0.8" fill={PAPER} />
            {dual && (
              <rect x={x + 3 + i * pitch} y={y + 10} width="4.5" height="4.5" rx="0.8" fill={PAPER} />
            )}
          </g>
        );
      })}
    </g>
  );
}

function SmdBank({
  x,
  y,
  count,
  vertical = false,
  gap = 6,
}: {
  x: number;
  y: number;
  count: number;
  vertical?: boolean;
  gap?: number;
}) {
  return (
    <g>
      {Array.from({ length: count }).map((_, i) => {
        const px = vertical ? x : x + i * gap;
        const py = vertical ? y + i * gap : y;
        return (
          <g key={i}>
            <rect
              x={px}
              y={py}
              width={vertical ? 7 : 4}
              height={vertical ? 3.5 : 7}
              rx="0.6"
              fill={PAPER}
              stroke={INK}
              strokeWidth="0.85"
            />
            <rect
              x={vertical ? px + 2 : px + 0.5}
              y={vertical ? py + 0.4 : py + 2}
              width={vertical ? 3 : 3}
              height={vertical ? 2.7 : 3}
              fill={INK}
              fillOpacity="0.65"
              stroke="none"
            />
          </g>
        );
      })}
    </g>
  );
}

function QfnChip({
  x,
  y,
  size,
  pinsPerSide = 8,
  aquaFill = false,
  hatch,
}: {
  x: number;
  y: number;
  size: number;
  pinsPerSide?: number;
  aquaFill?: boolean;
  hatch: string;
}) {
  const step = (size - 8) / Math.max(1, pinsPerSide - 1);
  return (
    <g>
      {/* Fine IC lead pins radiating from all 4 sides */}
      {Array.from({ length: pinsPerSide }).map((_, i) => {
        const off = 4 + i * step;
        return (
          <g key={i} stroke={INK} strokeWidth="0.95">
            <line x1={x + off} y1={y - 4.5} x2={x + off} y2={y} />
            <line x1={x + off} y1={y + size} x2={x + off} y2={y + size + 4.5} />
            <line x1={x - 4.5} y1={y + off} x2={x} y2={y + off} />
            <line x1={x + size} y1={y + off} x2={x + size + 4.5} y2={y + off} />
          </g>
        );
      })}
      {/* IC Package Body with bevel & crosshatch */}
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx="2"
        fill={aquaFill ? AQUA : '#2A4054'}
        stroke={INK}
        strokeWidth="1.5"
      />
      <rect x={x} y={y} width={size} height={size} rx="2" fill={hatch} stroke="none" />
      <rect
        x={x + 5}
        y={y + 5}
        width={size - 10}
        height={size - 10}
        rx="1.2"
        fill={aquaFill ? PAPER : '#1A3044'}
        fillOpacity={aquaFill ? 0.68 : 0.72}
        stroke={aquaFill ? INK : AQUA}
        strokeWidth="0.8"
        strokeOpacity="0.6"
      />
      {/* Pin-1 registration dimple */}
      <circle cx={x + 6.5} cy={y + 6.5} r="1.6" fill={aquaFill ? INK : AQUA} stroke="none" />
    </g>
  );
}

function MetalPort({
  x,
  y,
  w,
  h,
  hatch,
  aqua = false,
  slots = 1,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  hatch: string;
  aqua?: boolean;
  slots?: number;
}) {
  return (
    <g>
      <rect
        x={x + 1.5}
        y={y + 1.5}
        width={w}
        height={h}
        rx="2.5"
        fill={INK}
        fillOpacity="0.22"
        stroke="none"
      />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="2.5"
        fill={aqua ? AQUA : SAND_SHADE}
        stroke={INK}
        strokeWidth="1.6"
      />
      <rect x={x} y={y} width={w} height={h} rx="2.5" fill={hatch} stroke="none" />
      <rect
        x={x + 3}
        y={y + 3}
        width={w - 6}
        height={h - 6}
        rx="1.5"
        fill={PAPER}
        fillOpacity="0.52"
        stroke={INK}
        strokeWidth="0.8"
      />
      {slots === 2 && (
        <>
          <line x1={x + 6} y1={y + h * 0.36} x2={x + w - 6} y2={y + h * 0.36} stroke={INK} strokeWidth="1.2" />
          <line x1={x + 6} y1={y + h * 0.64} x2={x + w - 6} y2={y + h * 0.64} stroke={INK} strokeWidth="1.2" />
        </>
      )}
      {slots === 1 && w > h && (
        <line x1={x + 6} y1={y + h / 2} x2={x + w - 6} y2={y + h / 2} stroke={INK} strokeWidth="1.1" strokeOpacity="0.55" />
      )}
    </g>
  );
}

function renderVectorPlate(id: string, hatch: string, hatchFine: string) {
  switch (id) {
    /* ==================== ARDUINO UNO R4 WIFI (HIGH-DETAIL COPPERPLATE) ==================== */
    case 'arduino-uno-r4-wifi':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Board Drop Edge Bevel */}
          <path d="M49 37 H298 L314 53 V194 L300 211 H49 Z" fill={INK} fillOpacity="0.18" stroke="none" />
          {/* Uno R4 Authentic PCB Silhouette */}
          <path d="M46 34 H295 L311 50 V191 L297 208 H46 Z" fill={PAPER} strokeWidth="2.1" />
          <path d="M46 34 H295 L311 50 V191 L297 208 H46 Z" fill={hatchFine} stroke="none" />
          <path d="M50 38 H293 L307 52 V189 L295 204 H50 Z" fill="none" strokeWidth="0.7" strokeOpacity="0.4" />

          {/* Intricate Copper Trace Routing Buses */}
          <g stroke={INK} strokeWidth="0.85" strokeOpacity="0.42" fill="none">
            <path d="M104 49 V62 L114 72 M112 49 V60 L122 70 M120 49 V58 L130 68" />
            <path d="M138 118 H154 L164 108 M138 124 H158 L164 118 M138 130 H164" />
            <path d="M148 156 H172 L182 166 V192 M148 162 H166 L176 172 V192 M148 168 H160 L170 178 V192" />
            <path d="M210 49 V72 M219 49 V72 M228 49 V72 M237 49 V72 M246 49 V72 M255 49 V72" />
            <path d="M212 192 V164 L220 156 M221 192 V164 L229 156 M230 192 V164 L238 156 M239 192 V164 L247 156" />
            <path d="M276 116 H284 M276 122 H284 M82 138 H102 M82 144 H102" />
          </g>
          {/* Micro Solder Vias */}
          {[[154, 108], [158, 118], [176, 172], [220, 156], [238, 156], [114, 72], [130, 68], [98, 134], [272, 168]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="1.7" fill={PAPER} strokeWidth="0.8" />
          ))}

          {/* Mounting Holes with Copper Annular Rings */}
          {[[60, 48], [60, 194], [285, 48], [285, 194]].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="6.5" fill={SAND_SHADE} strokeWidth="1.1" />
              <circle cx={cx} cy={cy} r="4.2" fill={PAPER} strokeWidth="1.2" />
            </g>
          ))}

          {/* Top-Left Tactile Reset Switch */}
          <rect x="69" y="42" width="16" height="16" rx="2" fill={SAND_SHADE} strokeWidth="1.3" />
          <circle cx="77" cy="50" r="4.2" fill={PAPER} strokeWidth="1.2" />

          {/* Metallic USB-C Port (Top-Left) */}
          <MetalPort x={28} y={66} w={40} h={26} hatch={hatch} aqua />
          <rect x="33" y="75.5" width="24" height="7" rx="3.5" fill={INK} fillOpacity="0.72" />

          {/* Cylindrical Electrolytic Buck Capacitors + Buck Inductor */}
          <circle cx="80" cy="176" r="8.5" fill={SAND_SHADE} strokeWidth="1.4" />
          <path d="M74 172 A7 7 0 0 1 86 172" fill={INK} fillOpacity="0.45" stroke="none" />
          <circle cx="99" cy="176" r="8.5" fill={SAND_SHADE} strokeWidth="1.4" />
          <rect x="78" y="138" width="16" height="16" rx="2" fill="#3B5368" strokeWidth="1.3" />
          <circle cx="86" cy="146" r="5" fill="none" stroke={PAPER} strokeWidth="0.8" />

          {/* DC Barrel Jack (6-24V VIN Bottom-Left) */}
          <rect x="28" y="154" width="44" height="32" rx="2.5" fill="#2A4054" strokeWidth="1.8" />
          <rect x="28" y="154" width="44" height="32" rx="2.5" fill={hatch} stroke="none" />
          <rect x="31" y="159" width="22" height="22" rx="1.5" fill={SAND_SHADE} strokeWidth="1.1" />
          <circle cx="42" cy="170" r="3.2" fill={INK} />

          {/* Top & Bottom Female Pin Header Rows */}
          <HeaderRow x={96} y={38} count={10} pitch={9.2} />
          <HeaderRow x={198} y={38} count={8} pitch={9.2} />
          <HeaderRow x={118} y={193} count={8} pitch={9.2} />
          <HeaderRow x={204} y={193} count={6} pitch={9.2} />

          {/* ESP32-S3 Metal RF Shield + Mini PCB Antenna */}
          <rect x="86" y="74" width="56" height="44" rx="2.5" fill={AQUA} strokeWidth="1.6" />
          <rect x="86" y="74" width="56" height="44" rx="2.5" fill={hatch} stroke="none" />
          <rect x="92" y="80" width="44" height="32" rx="1.5" fill={PAPER} fillOpacity="0.7" strokeWidth="1" />
          <path d="M97 86 H112 M97 91 H122 M97 96 H108" strokeWidth="0.9" strokeOpacity="0.6" />
          {/* SMD Passives + Status LEDs */}
          <SmdBank x={146} y={76} count={4} vertical gap={6.5} />
          <rect x="148" y="110" width="7" height="4.5" rx="1" fill={AQUA} strokeWidth="1" />
          <rect x="148" y="118" width="7" height="4.5" rx="1" fill={AQUA} strokeWidth="1" />

          {/* Renesas RA4M1 64-pin LQFP Main Microcontroller */}
          <QfnChip x={106} y={134} size={36} pinsPerSide={8} hatch={hatch} />

          {/* Iconic 12x8 Glowing Icy-Aqua LED Matrix */}
          <rect x="166" y="76" width="110" height="74" rx="3.5" fill="#182E42" strokeWidth="1.8" />
          <rect x="171" y="81" width="100" height="64" rx="2" fill="#0B2238" stroke={AQUA} strokeWidth="0.9" strokeOpacity="0.6" />
          {Array.from({ length: 8 }).map((_, r) =>
            Array.from({ length: 12 }).map((__, c) => {
              const heart =
                (r === 1 && (c === 3 || c === 4 || c === 7 || c === 8)) ||
                (r === 2 && (c >= 2 && c <= 9)) ||
                (r === 3 && (c >= 2 && c <= 9)) ||
                (r === 4 && (c >= 3 && c <= 8)) ||
                (r === 5 && (c >= 4 && c <= 7)) ||
                (r === 6 && (c === 5 || c === 6));
              return (
                <circle
                  key={`${r}-${c}`}
                  cx={176.5 + c * 8.1}
                  cy={86.5 + r * 7.6}
                  r={heart ? 2.4 : 1.35}
                  fill={heart ? AQUA : PAPER}
                  fillOpacity={heart ? 0.96 : 0.25}
                  stroke="none"
                />
              );
            }),
          )}
          {/* SMD Resistor Bank under Matrix */}
          <SmdBank x={170} y={156} count={8} gap={7.5} />

          {/* 6-Pin ICSP Header + White Qwiic JST-SH Connector on Right */}
          <HeaderRow x={282} y={142} count={3} pitch={8.5} vertical dual />
          <rect x="282" y="98" width="24" height="28" rx="2" fill={PAPER} strokeWidth="1.6" />
          <rect x="286" y="102" width="16" height="20" rx="1" fill={AQUA} fillOpacity="0.65" strokeWidth="1" />
          {[106, 110, 114, 118].map((py, i) => (
            <line key={i} x1="290" y1={py} x2="300" y2={py} strokeWidth="1.1" />
          ))}
        </g>
      );

    /* ==================== RASPBERRY PI 5 (HIGH-DETAIL COPPERPLATE) ==================== */
    case 'raspberry-pi-5':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Board Drop Edge */}
          <rect x="37" y="37" width="286" height="184" rx="12" fill={INK} fillOpacity="0.18" stroke="none" />
          {/* Main Credit-Card PCB */}
          <rect x="34" y="34" width="286" height="184" rx="12" fill={PAPER} strokeWidth="2.1" />
          <rect x="34" y="34" width="286" height="184" rx="12" fill={hatchFine} stroke="none" />
          <rect x="38" y="38" width="278" height="176" rx="9" fill="none" strokeWidth="0.65" strokeOpacity="0.38" />

          {/* Dense Copper Signal Traces */}
          <g stroke={INK} strokeWidth="0.8" strokeOpacity="0.4" fill="none">
            <path d="M124 60 V86 M132 60 V86 M140 60 V86 M148 60 V86 M156 60 V86" />
            <path d="M168 106 H196 L204 114 V122 M168 114 H190 L198 122 M168 122 H188" />
            <path d="M228 138 H268 M228 144 H268 M228 150 H268 M228 156 H268" />
            <path d="M58 112 H108 M58 118 H108 M58 124 H108 M58 130 H108" />
            <path d="M74 198 V172 L96 150 M118 198 V178 L128 168 M158 198 V178 L148 168" />
            <path d="M188 60 V94 L196 102 M198 60 V94 L206 102 M208 60 V88" />
          </g>
          {[[108, 118], [196, 114], [250, 144], [96, 150], [188, 94], [124, 72], [156, 72], [174, 168]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="1.6" fill={PAPER} strokeWidth="0.8" />
          ))}

          {/* Iconic 40-Pin Dual Row GPIO Header along Top */}
          <HeaderRow x={66} y={40} count={20} pitch={9.2} dual />

          {/* 4 Corner Mounting Holes with Metallic Ring */}
          {[[48, 48], [48, 204], [254, 48], [254, 204]].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="6.8" fill={AQUA} strokeWidth="1.2" />
              <circle cx={cx} cy={cy} r="4.2" fill={PAPER} strokeWidth="1.3" />
            </g>
          ))}

          {/* Left-Edge PCIe Gen2/3 FPC Ribbon Connector + Power Button */}
          <rect x="40" y="96" width="18" height="58" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="44" y="101" width="10" height="48" rx="1" fill={INK} fillOpacity="0.72" />
          <rect x="34" y="168" width="14" height="14" rx="2" fill={AQUA} strokeWidth="1.3" />
          <circle cx="41" cy="175" r="3" fill={PAPER} strokeWidth="1" />

          {/* Wi-Fi / BT Metallic RF Shield (Top-Left) */}
          <rect x="64" y="72" width="36" height="44" rx="2.5" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="64" y="72" width="36" height="44" rx="2.5" fill={hatch} stroke="none" />
          <rect x="70" y="78" width="24" height="32" rx="1.5" fill={PAPER} fillOpacity="0.65" strokeWidth="0.9" />

          {/* BCM2712 Quad Cortex-A76 Metallic Heatspreader SoC */}
          <QfnChip x={112} y={88} size={52} pinsPerSide={10} aquaFill hatch={hatch} />

          {/* LPDDR4X RAM Module Below SoC */}
          <rect x="116" y="152" width="44" height="24" rx="2" fill="#21364A" strokeWidth="1.5" />
          <rect x="121" y="156" width="34" height="16" rx="1" fill={hatch} stroke={AQUA} strokeWidth="0.7" strokeOpacity="0.5" />
          <SmdBank x={72} y={134} count={5} gap={6.5} />
          <SmdBank x={72} y={148} count={5} gap={6.5} />

          {/* Custom Raspberry Pi RP1 I/O Southbridge Chip */}
          <QfnChip x={186} y={122} size={38} pinsPerSide={8} hatch={hatch} />

          {/* Dual MIPI CSI/DSI Transceiver Ribbon Connectors + PMIC */}
          <rect x="234" y="76" width="12" height="44" rx="1.5" fill="#21364A" strokeWidth="1.3" />
          <line x1="240" y1="81" x2="240" y2="115" stroke={AQUA} strokeWidth="1.8" />
          <rect x="252" y="76" width="12" height="44" rx="1.5" fill="#21364A" strokeWidth="1.3" />
          <line x1="258" y1="81" x2="258" y2="115" stroke={AQUA} strokeWidth="1.8" />
          <SmdBank x={186} y={172} count={6} gap={6.5} />

          {/* Right-Edge Stacked Metallic Ports: 2x USB 3.0 (Aqua), 2x USB 2.0, Gigabit Ethernet */}
          <MetalPort x={274} y={60} w={52} h={38} hatch={hatch} aqua slots={2} />
          <MetalPort x={274} y={106} w={52} h={38} hatch={hatch} slots={2} />
          <MetalPort x={272} y={154} w={54} h={46} hatch={hatch} slots={1} />
          {/* RJ45 LED Indicators */}
          <rect x="318" y="160" width="5" height="6" rx="0.8" fill={AQUA} strokeWidth="0.8" />
          <rect x="318" y="188" width="5" height="6" rx="0.8" fill={AQUA} strokeWidth="0.8" />

          {/* Bottom-Edge Ports: USB-C 5V/5A + Dual Micro-HDMI + RTC Battery Header */}
          <MetalPort x={58} y={200} w={34} h={24} hatch={hatch} aqua />
          <MetalPort x={106} y={202} w={26} h={22} hatch={hatch} />
          <MetalPort x={144} y={202} w={26} h={22} hatch={hatch} />
          <rect x="186" y="196" width="18" height="14" rx="2" fill={PAPER} strokeWidth="1.2" />
        </g>
      );

    /* ==================== RASPBERRY PI 4 MODEL B (HIGH-DETAIL COPPERPLATE) ==================== */
    case 'raspberry-pi-4b':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="37" y="37" width="286" height="184" rx="12" fill={INK} fillOpacity="0.18" stroke="none" />
          <rect x="34" y="34" width="286" height="184" rx="12" fill={PAPER} strokeWidth="2.1" />
          <rect x="34" y="34" width="286" height="184" rx="12" fill={hatchFine} stroke="none" />
          <rect x="38" y="38" width="278" height="176" rx="9" fill="none" strokeWidth="0.65" strokeOpacity="0.38" />

          {/* Copper PCB Trace Bundles */}
          <g stroke={INK} strokeWidth="0.8" strokeOpacity="0.4" fill="none">
            <path d="M126 60 V88 M136 60 V88 M146 60 V88 M156 60 V88 M166 60 V88" />
            <path d="M178 106 H218 L228 96 H270 M178 114 H222 L232 104 H270 M178 122 H270 M178 130 H270" />
            <path d="M76 196 V164 L116 124 M118 196 V158 M154 196 V158 M198 190 V154" />
          </g>
          {[[116, 124], [228, 96], [232, 104], [136, 74], [156, 74], [198, 154], [94, 168]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="1.6" fill={PAPER} strokeWidth="0.8" />
          ))}

          {/* 40-Pin Dual-Row GPIO Header */}
          <HeaderRow x={66} y={40} count={20} pitch={9.2} dual />
          {[[48, 48], [48, 204], [254, 48], [254, 204]].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="6.8" fill={SAND_SHADE} strokeWidth="1.2" />
              <circle cx={cx} cy={cy} r="4.2" fill={PAPER} strokeWidth="1.3" />
            </g>
          ))}

          {/* Silver Wireless Metal Shield Top-Left + DSI Display Slot */}
          <rect x="44" y="138" width="12" height="44" rx="1.5" fill="#21364A" strokeWidth="1.2" />
          <rect x="54" y="74" width="42" height="50" rx="3" fill={SAND_SHADE} strokeWidth="1.6" />
          <rect x="54" y="74" width="42" height="50" rx="3" fill={hatch} stroke="none" />
          <rect x="61" y="81" width="28" height="36" rx="1.5" fill={PAPER} fillOpacity="0.6" strokeWidth="0.9" />

          {/* BCM2711 Metallic Heatspreader SoC */}
          <QfnChip x={118} y={90} size={54} pinsPerSide={10} aquaFill hatch={hatch} />

          {/* Vertical LPDDR4 RAM Module beside SoC + VL805 USB Controller */}
          <rect x="186" y="92" width="24" height="50" rx="2" fill="#21364A" strokeWidth="1.5" />
          <rect x="190" y="97" width="16" height="40" rx="1" fill={hatch} stroke={AQUA} strokeWidth="0.7" strokeOpacity="0.45" />
          <QfnChip x={224} y={128} size={26} pinsPerSide={6} hatch={hatch} />
          {/* CSI Camera Slot */}
          <rect x="172" y="158" width="11" height="42" rx="1.5" fill="#21364A" strokeWidth="1.2" />
          <SmdBank x={72} y={142} count={5} gap={6.5} />
          <SmdBank x={72} y={162} count={6} gap={6.5} />

          {/* Right Edge (Pi 4 Order!): Gigabit Ethernet TOP-RIGHT, USB 3.0 Middle, USB 2.0 Bottom */}
          <MetalPort x={272} y={54} w={54} h={46} hatch={hatch} slots={1} />
          <MetalPort x={274} y={108} w={52} h={38} hatch={hatch} aqua slots={2} />
          <MetalPort x={274} y={154} w={52} h={38} hatch={hatch} slots={2} />

          {/* Bottom Edge: USB-C + Dual Micro-HDMI + 3.5mm Audio Jack */}
          <MetalPort x={56} y={200} w={34} h={24} hatch={hatch} aqua />
          <MetalPort x={104} y={202} w={25} h={22} hatch={hatch} />
          <MetalPort x={140} y={202} w={25} h={22} hatch={hatch} />
          <rect x="192" y="192" width="20" height="32" rx="2" fill="#21364A" strokeWidth="1.6" />
          <rect x="196" y="216" width="12" height="8" rx="1" fill={SAND_SHADE} strokeWidth="1" />
        </g>
      );

    /* ==================== RASPBERRY PI PICO / RP2040 (HIGH-DETAIL COPPERPLATE) ==================== */
    case 'raspberry-pi-pico':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Board Drop Edge */}
          <rect x="127" y="27" width="112" height="206" rx="5" fill={INK} fillOpacity="0.18" stroke="none" />
          {/* Main Slim Vertical PCB */}
          <rect x="124" y="24" width="112" height="206" rx="5" fill={PAPER} strokeWidth="2.1" />
          <rect x="124" y="24" width="112" height="206" rx="5" fill={hatchFine} stroke="none" />
          <rect x="128" y="28" width="104" height="198" rx="3" fill="none" strokeWidth="0.65" strokeOpacity="0.35" />

          {/* Symmetric High-Density Copper Trace Fan-Out from RP2040 to all 40 Pins */}
          <g stroke={INK} strokeWidth="0.8" strokeOpacity="0.42" fill="none">
            {[46, 56, 66, 76, 86, 96, 106, 116, 126, 136, 146, 156, 166, 176, 186, 196].map((py, idx) => (
              <g key={idx}>
                <path d={`M138 ${py} H148 L158 ${Math.min(150, Math.max(106, py))}`} />
                <path d={`M222 ${py} H212 L202 ${Math.min(150, Math.max(106, py))}`} />
              </g>
            ))}
            <path d="M174 42 V102 M180 42 V102 M186 42 V102 M176 154 V212 M184 154 V212" />
          </g>

          {/* 4 Corner Mounting Holes */}
          {[[143, 33], [217, 33], [143, 219], [217, 219]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="3.4" fill={SAND_SHADE} strokeWidth="1.1" />
          ))}

          {/* Castellated Half-Moon Edge Pads + 20-Pin Vertical Headers Left & Right */}
          {Array.from({ length: 20 }).map((_, i) => {
            const cy = 36 + i * 9.2;
            return (
              <g key={i}>
                <circle cx="124" cy={cy} r="2.6" fill={AQUA} strokeWidth="0.9" />
                <circle cx="132" cy={cy} r="2.4" fill={PAPER} strokeWidth="1.2" />
                <circle cx="236" cy={cy} r="2.6" fill={AQUA} strokeWidth="0.9" />
                <circle cx="228" cy={cy} r="2.4" fill={PAPER} strokeWidth="1.2" />
              </g>
            );
          })}

          {/* Micro-USB Metallic Connector at Top */}
          <MetalPort x={160} y={14} w={40} h={26} hatch={hatch} aqua />
          <line x1="168" y1="22" x2="192" y2="22" strokeWidth="1.2" />

          {/* BOOTSEL Tactile Switch + Onboard GP25 Aqua LED + Buck-Boost Regulator */}
          <rect x="148" y="52" width="24" height="17" rx="2.5" fill={SAND_SHADE} strokeWidth="1.4" />
          <circle cx="160" cy="60.5" r="5" fill={PAPER} strokeWidth="1.3" />
          <circle cx="188" cy="59" r="6" fill={AQUA} fillOpacity="0.45" stroke="none" />
          <rect x="184" y="55.5" width="9" height="6.5" rx="1.2" fill={AQUA} strokeWidth="1.2" />
          <rect x="198" y="50" width="16" height="16" rx="2" fill="#3B5368" strokeWidth="1.2" />
          <SmdBank x={148} y={76} count={4} gap={6} />
          <rect x="184" y="76" width="22" height="14" rx="2" fill="#21364A" strokeWidth="1.2" />

          {/* Center QFN-56 RP2040 Dual-Core Microcontroller + 12 MHz Crystal */}
          <QfnChip x={158} y={104} size={44} pinsPerSide={9} hatch={hatch} />
          <rect x="166" y="162" width="28" height="15" rx="2" fill={SAND_SHADE} strokeWidth="1.3" />
          <SmdBank x={156} y={186} count={6} gap={7.5} />

          {/* 3-Pin Bottom SWD Debug Header (SWCLK / GND / SWDIO) */}
          <HeaderRow x={162} y={211} count={3} pitch={10} />
        </g>
      );

    /* ==================== RASPBERRY PI ZERO 2 W ==================== */
    case 'raspberry-pi-zero-2w':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="34" y="64" width="292" height="122" rx="14" fill={PAPER} strokeWidth="2.4" />
          <rect x="34" y="64" width="292" height="122" rx="14" fill={hatchFine} stroke="none" />
          {/* 40-pin top header */}
          <HeaderRow x={66} y={70} count={20} pitch={10.8} dual />
          {[[48, 78], [48, 172], [312, 78], [312, 172]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="5.5" fill={SAND_SHADE} strokeWidth="1.6" />
          ))}
          {/* RP3A0 SiP Center */}
          <rect x="148" y="104" width="54" height="50" rx="3" fill={AQUA} strokeWidth="2" />
          <rect x="148" y="104" width="54" height="50" rx="3" fill={hatch} stroke="none" />
          {/* microSD slot Left */}
          <rect x="34" y="108" width="38" height="42" rx="2" fill={SAND_SHADE} strokeWidth="1.8" />
          {/* CSI Camera Ribbon Slot Right */}
          <rect x="302" y="102" width="24" height="48" rx="2" fill={INK} />
          <rect x="306" y="108" width="16" height="36" rx="1" fill={AQUA} fillOpacity="0.4" />
          {/* Mini-HDMI + 2x Micro-USB bottom */}
          <rect x="78" y="168" width="40" height="22" rx="2.5" fill={AQUA} strokeWidth="1.8" />
          <rect x="184" y="170" width="28" height="20" rx="2.5" fill={SAND_SHADE} strokeWidth="1.8" />
          <rect x="234" y="170" width="28" height="20" rx="2.5" fill={SAND_SHADE} strokeWidth="1.8" />
        </g>
      );

    /* ==================== ESP32-WROOM-32 ==================== */
    case 'esp32-wroom-32':
    case 'esp32-devkit-v1':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="116" y="20" width="128" height="212" rx="6" fill={PAPER} strokeWidth="2.4" />
          <rect x="116" y="20" width="128" height="212" rx="6" fill={hatchFine} stroke="none" />
          {/* PCB Meander Wi-Fi Antenna Top */}
          <rect x="142" y="22" width="76" height="24" rx="2" fill={INK} />
          <path
            d="M150 42 V28 H158 V40 H166 V28 H174 V40 H182 V28 H192 V42 H208 V30"
            stroke={AQUA}
            strokeWidth="2.2"
          />
          {/* WROOM-32 Metal RF Shield */}
          <rect x="142" y="48" width="76" height="72" rx="3" fill={AQUA} strokeWidth="2" />
          <rect x="142" y="48" width="76" height="72" rx="3" fill={hatch} stroke="none" />
          <rect x="152" y="58" width="56" height="52" rx="2" fill={PAPER} strokeWidth="1.2" />
          {/* CP2102 USB Bridge & Regulator */}
          <rect x="166" y="142" width="28" height="28" rx="2" fill={INK} />
          {/* Left & Right 15-pin Headers */}
          <HeaderRow x={120} y={54} count={15} pitch={10.2} vertical />
          <HeaderRow x={230} y={54} count={15} pitch={10.2} vertical />
          {/* EN & BOOT Buttons + Micro-USB Bottom */}
          <rect x="140" y="198" width="18" height="14" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="202" y="198" width="18" height="14" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="164" y="212" width="32" height="24" rx="3" fill={AQUA} strokeWidth="2" />
        </g>
      );

    /* ==================== ESP32-S3 DEVKITC ==================== */
    case 'esp32-s3':
    case 'esp32-s3-devkitc':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="112" y="18" width="136" height="216" rx="6" fill={PAPER} strokeWidth="2.4" />
          <rect x="112" y="18" width="136" height="216" rx="6" fill={hatchFine} stroke="none" />
          {/* PCB Antenna */}
          <rect x="140" y="20" width="80" height="22" rx="2" fill={INK} />
          <path d="M148 38 V26 H162 V36 H176 V26 H190 V36 H210 V26" stroke={AQUA} strokeWidth="2.2" />
          {/* ESP32-S3 WROOM-1 Shield */}
          <rect x="140" y="44" width="80" height="72" rx="3" fill={AQUA} strokeWidth="2" />
          <rect x="140" y="44" width="80" height="72" rx="3" fill={hatch} stroke="none" />
          {/* Glowing RGB NeoPixel (GPIO48) */}
          <circle cx="180" cy="146" r="14" fill={AQUA} fillOpacity="0.45" stroke="none" />
          <rect x="172" y="138" width="16" height="16" rx="2" fill={AQUA} strokeWidth="1.8" />
          <circle cx="180" cy="146" r="4" fill={PAPER} strokeWidth="1.2" />
          {/* Dual USB-C Ports at Bottom (UART + Native USB) */}
          <rect x="142" y="210" width="30" height="24" rx="4" fill={AQUA} strokeWidth="2" />
          <rect x="188" y="210" width="30" height="24" rx="4" fill={SAND_SHADE} strokeWidth="2" />
          {/* 18-pin Headers Left & Right */}
          <HeaderRow x={116} y={40} count={18} pitch={9.6} vertical />
          <HeaderRow x={234} y={40} count={18} pitch={9.6} vertical />
        </g>
      );

    /* ==================== ESP32-C3 SUPERMINI ==================== */
    case 'esp32-c3-supermini':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="132" y="34" width="96" height="182" rx="7" fill={PAPER} strokeWidth="2.4" />
          <rect x="132" y="34" width="96" height="182" rx="7" fill={hatchFine} stroke="none" />
          {/* Ceramic SMD Chip Antenna Top */}
          <rect x="158" y="38" width="44" height="16" rx="2" fill={INK} />
          <rect x="164" y="42" width="32" height="8" rx="1" fill={AQUA} strokeWidth="1" />
          {/* QFN-32 ESP32-C3 RISC-V Package */}
          <QfnChip x={162} y={88} size={36} pinsPerSide={6} aquaFill hatch={hatch} />
          {/* 8-Pin Compact Headers */}
          <HeaderRow x={136} y={66} count={8} pitch={14} vertical />
          <HeaderRow x={214} y={66} count={8} pitch={14} vertical />
          {/* Mini RST & BOOT Switches + USB-C */}
          <rect x="154" y="156" width="16" height="12" rx="2" fill={SAND_SHADE} strokeWidth="1.4" />
          <rect x="190" y="156" width="16" height="12" rx="2" fill={SAND_SHADE} strokeWidth="1.4" />
          <rect x="160" y="196" width="40" height="28" rx="5" fill={AQUA} strokeWidth="2" />
        </g>
      );

    /* ==================== ESP32-C6 DEVKITC (WIFI 6 + MATTER) ==================== */
    case 'esp32-c6-devkitc':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="114" y="20" width="132" height="212" rx="6" fill={PAPER} strokeWidth="2.4" />
          <rect x="114" y="20" width="132" height="212" rx="6" fill={hatchFine} stroke="none" />
          {/* PCB Antenna */}
          <rect x="142" y="22" width="76" height="22" rx="2" fill={INK} />
          <path d="M150 40 V28 H164 V38 H178 V28 H192 V38 H210 V28" stroke={AQUA} strokeWidth="2.2" />
          {/* ESP32-C6 WROOM-1 Shield with Wi-Fi 6/Thread Rings */}
          <rect x="142" y="46" width="76" height="72" rx="3" fill={AQUA} strokeWidth="2" />
          <rect x="142" y="46" width="76" height="72" rx="3" fill={hatch} stroke="none" />
          <circle cx="180" cy="82" r="18" fill={PAPER} strokeWidth="1.4" />
          <circle cx="180" cy="82" r="9" fill={AQUA} strokeWidth="1.2" />
          {/* RGB NeoPixel (GPIO8) */}
          <rect x="172" y="138" width="16" height="16" rx="2" fill={AQUA} strokeWidth="1.8" />
          <circle cx="180" cy="146" r="4" fill={PAPER} strokeWidth="1.2" />
          {/* Dual USB-C Ports */}
          <rect x="142" y="208" width="30" height="24" rx="4" fill={AQUA} strokeWidth="2" />
          <rect x="188" y="208" width="30" height="24" rx="4" fill={SAND_SHADE} strokeWidth="2" />
          {/* 15-pin Headers */}
          <HeaderRow x={118} y={46} count={15} pitch={10.2} vertical />
          <HeaderRow x={232} y={46} count={15} pitch={10.2} vertical />
        </g>
      );

    /* ==================== ESP32-CAM AI-THINKER (OV2640 + FLASH) ==================== */
    case 'esp32-cam':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="116" y="22" width="128" height="206" rx="6" fill={PAPER} strokeWidth="2.4" />
          <rect x="116" y="22" width="128" height="206" rx="6" fill={hatchFine} stroke="none" />
          {/* Silver MicroSD Cage Top */}
          <rect x="146" y="28" width="68" height="58" rx="3" fill={SAND_SHADE} strokeWidth="1.8" />
          <rect x="146" y="28" width="68" height="58" rx="3" fill={hatch} stroke="none" />
          {/* OV2640 Camera Lens Assembly Center */}
          <rect x="154" y="102" width="52" height="52" rx="4" fill={INK} />
          <circle cx="180" cy="128" r="21" fill={SAND_SHADE} strokeWidth="2" />
          <circle cx="180" cy="128" r="14" fill={INK} />
          <circle cx="180" cy="128" r="8" fill={AQUA} strokeWidth="1.4" />
          <circle cx="177" cy="125" r="2.5" fill={PAPER} stroke="none" />
          {/* High-Power White Flash LED (GPIO4) */}
          <circle cx="180" cy="186" r="14" fill={AQUA} fillOpacity="0.4" stroke="none" />
          <rect x="171" y="177" width="18" height="18" rx="3" fill={PAPER} strokeWidth="1.8" />
          <circle cx="180" cy="186" r="5" fill={AQUA} strokeWidth="1.2" />
          {/* 8-Pin Headers Left & Right */}
          <HeaderRow x={120} y={88} count={8} pitch={15} vertical />
          <HeaderRow x={230} y={88} count={8} pitch={15} vertical />
        </g>
      );

    /* ==================== ESP8266 NODEMCU ==================== */
    case 'esp8266-nodemcu':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="116" y="20" width="128" height="212" rx="6" fill={PAPER} strokeWidth="2.4" />
          <rect x="116" y="20" width="128" height="212" rx="6" fill={hatchFine} stroke="none" />
          {/* Iconic Zig-Zag ESP-12E Antenna */}
          <rect x="144" y="24" width="72" height="26" rx="2" fill={SAND_SHADE} strokeWidth="1.8" />
          <path d="M150 44 L158 30 L166 44 L174 30 L182 44 L190 30 L198 44 L208 30" strokeWidth="2.2" />
          {/* ESP-12E Silver Shield */}
          <rect x="144" y="52" width="72" height="62" rx="3" fill={AQUA} strokeWidth="2" />
          <rect x="144" y="52" width="72" height="62" rx="3" fill={hatch} stroke="none" />
          {/* CH340 / CP2102 Rectangular USB Chip */}
          <rect x="158" y="136" width="44" height="24" rx="2" fill={INK} />
          {/* RST & FLASH Buttons + Micro-USB */}
          <rect x="140" y="196" width="18" height="14" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="202" y="196" width="18" height="14" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          <rect x="164" y="212" width="32" height="22" rx="3" fill={AQUA} strokeWidth="2" />
          {/* 15-pin Headers */}
          <HeaderRow x={120} y={50} count={15} pitch={10.4} vertical />
          <HeaderRow x={230} y={50} count={15} pitch={10.4} vertical />
        </g>
      );

    /* ==================== STM32 BLUE PILL ==================== */
    case 'stm32-blue-pill':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="122" y="22" width="116" height="206" rx="5" fill={PAPER} strokeWidth="2.4" />
          <rect x="122" y="22" width="116" height="206" rx="5" fill={hatchFine} stroke="none" />
          {/* Micro-USB Top */}
          <rect x="162" y="12" width="36" height="24" rx="3" fill={AQUA} strokeWidth="2" />
          {/* 8 MHz Crystal */}
          <ellipse cx="180" cy="54" rx="14" ry="7" fill={SAND_SHADE} strokeWidth="1.6" />
          {/* Rotated 45-deg Square STM32F103 TQFP-48 MCU */}
          <g transform="translate(180 112) rotate(45)">
            <rect x="-24" y="-24" width="48" height="48" rx="2" fill={INK} />
            <rect x="-16" y="-16" width="32" height="32" rx="1" fill={AQUA} fillOpacity="0.3" stroke={PAPER} strokeWidth="1" />
          </g>
          {/* Iconic BOOT0 & BOOT1 Jumper Blocks */}
          <rect x="150" y="164" width="60" height="12" rx="2" fill={AQUA} strokeWidth="1.6" />
          <rect x="150" y="180" width="60" height="12" rx="2" fill={SAND_SHADE} strokeWidth="1.6" />
          {/* Bottom 4-pin SWD Header */}
          <HeaderRow x={160} y={208} count={4} pitch={10} />
          {/* 20-Pin Headers Left & Right */}
          <HeaderRow x={126} y={32} count={20} pitch={9.2} vertical />
          <HeaderRow x={224} y={32} count={20} pitch={9.2} vertical />
        </g>
      );

    /* ==================== STM32F411 BLACK PILL (USB-C + CORTEX-M4F) ==================== */
    case 'stm32-black-pill':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="122" y="22" width="116" height="206" rx="6" fill="#21364A" strokeWidth="2.4" />
          <rect x="122" y="22" width="116" height="206" rx="6" fill={hatchFine} stroke="none" />
          {/* USB-C Top */}
          <rect x="160" y="12" width="40" height="25" rx="5" fill={AQUA} strokeWidth="2" />
          {/* 25 MHz Crystal */}
          <rect x="166" y="48" width="28" height="14" rx="2" fill={SAND_SHADE} strokeWidth="1.5" />
          {/* Rotated 45-deg UFQFPN-48 STM32F411 MCU */}
          <g transform="translate(180 112) rotate(45)">
            <rect x="-24" y="-24" width="48" height="48" rx="2" fill={PAPER} strokeWidth="1.8" />
            <rect x="-15" y="-15" width="30" height="30" rx="1" fill={INK} strokeWidth="1.2" />
          </g>
          {/* KEY(PA0), BOOT0 & NRST Buttons */}
          <rect x="148" y="162" width="18" height="13" rx="2" fill={AQUA} strokeWidth="1.4" />
          <rect x="171" y="162" width="18" height="13" rx="2" fill={SAND_SHADE} strokeWidth="1.4" />
          <rect x="194" y="162" width="18" height="13" rx="2" fill={SAND_SHADE} strokeWidth="1.4" />
          {/* Bottom 4-pin SWD Header */}
          <HeaderRow x={160} y={208} count={4} pitch={10} />
          {/* 20-Pin Gold Headers Left & Right */}
          <HeaderRow x={126} y={32} count={20} pitch={9.2} vertical />
          <HeaderRow x={224} y={32} count={20} pitch={9.2} vertical />
        </g>
      );

    /* ==================== HC-SR04 ULTRASONIC MODULE ==================== */
    case 'hcsr04-ultrasonic':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Rectangular Blue-Sand PCB */}
          <rect x="44" y="42" width="272" height="136" rx="8" fill={PAPER} strokeWidth="2.6" />
          <rect x="44" y="42" width="272" height="136" rx="8" fill={hatchFine} stroke="none" />
          {/* 4 Corner Mounting Holes */}
          {[[58, 56], [302, 56], [58, 164], [302, 164]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="5.5" fill={SAND_SHADE} strokeWidth="1.6" />
          ))}
          {/* Oval Metal Crystal Oscillator Top-Center */}
          <rect x="160" y="54" width="40" height="16" rx="8" fill={AQUA} strokeWidth="1.8" />
          {/* Left Transducer (T - Transmitter) & Right Transducer (R - Receiver) */}
          {[112, 248].map((cx, idx) => (
            <g key={idx}>
              <circle cx={cx} cy="110" r="46" fill={AQUA} strokeWidth="2.4" />
              <circle cx={cx} cy="110" r="39" fill={PAPER} strokeWidth="1.8" />
              <circle cx={cx} cy="110" r="34" fill={AQUA} fillOpacity="0.32" strokeWidth="1.4" />
              {/* Fine Sonar Mesh Crosshatch */}
              <circle cx={cx} cy="110" r="34" fill={hatch} stroke="none" />
              <circle cx={cx} cy="110" r="14" fill={INK} fillOpacity="0.16" strokeWidth="1.2" />
              <text
                x={cx}
                y="170"
                textAnchor="middle"
                fill={INK}
                stroke="none"
                fontFamily="Fira Mono, monospace"
                fontWeight="700"
                fontSize="11"
              >
                {idx === 0 ? 'T' : 'R'}
              </text>
            </g>
          ))}
          {/* 4-Pin Bottom Header (VCC · TRIG · ECHO · GND) */}
          <HeaderRow x={144} y={168} count={4} pitch={18} />
          {[149, 167, 185, 203].map((px, i) => (
            <line key={i} x1={px} y1="178" x2={px} y2="218" strokeWidth="3.6" />
          ))}
        </g>
      );

    /* ==================== 5MM THROUGH-HOLE DOMED LED ==================== */
    case 'led-5mm':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Longer Left Lead = Anode (+), Shorter Right Lead = Cathode (−) */}
          <line x1="158" y1="154" x2="158" y2="232" strokeWidth="4.8" />
          <line x1="158" y1="154" x2="158" y2="232" stroke={AQUA} strokeWidth="1.6" />
          <line x1="202" y1="154" x2="202" y2="210" strokeWidth="4.8" />
          {/* Plus / Minus Polarity Marks */}
          <text x="136" y="218" fill={INK} stroke="none" fontFamily="Fira Mono, monospace" fontWeight="700" fontSize="18">+</text>
          <text x="216" y="202" fill={INK} stroke="none" fontFamily="Fira Mono, monospace" fontWeight="700" fontSize="18">−</text>
          {/* Soft Optical Glow Halo */}
          <circle cx="180" cy="86" r="56" fill={AQUA} fillOpacity="0.35" stroke="none" />
          {/* Translucent Epoxy Domed Body with Flat Cathode Rim on Right */}
          <path
            d="M132 144 V82 C132 46 152 28 180 28 C208 28 228 46 228 82 V144 H132 Z"
            fill={AQUA}
            fillOpacity="0.45"
            strokeWidth="2.6"
          />
          <path
            d="M132 144 V82 C132 46 152 28 180 28 C208 28 228 46 228 82 V144 H132 Z"
            fill={hatchFine}
            stroke="none"
          />
          {/* Base Flange with Authentic Flat Cathode Edge on Right */}
          <path d="M124 144 H228 V156 H124 Z" fill={PAPER} strokeWidth="2.4" />
          {/* Internal Metallic Post (Small Anode Left) & Large Reflector Anvil Cup (Cathode Right) */}
          <path d="M158 144 V96 L166 90 V144" fill={SAND_SHADE} strokeWidth="1.8" />
          <path d="M202 144 V94 L182 82 L182 104 L194 110 V144" fill={INK} fillOpacity="0.72" strokeWidth="1.8" />
          {/* Microscopic Gold Bond Wire + Semiconductor Die */}
          <path d="M164 90 Q176 76 187 88" strokeWidth="1.3" />
          <circle cx="188" cy="90" r="3" fill={PAPER} strokeWidth="1.2" />
          {/* Specular Dome Highlight */}
          <path d="M148 74 C148 56 158 44 172 42" stroke={PAPER} strokeWidth="3.5" />
        </g>
      );

    /* ==================== DHT22 TEMP / HUMIDITY ==================== */
    case 'dht22-sensor':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Top Mounting Tab */}
          <path d="M150 42 C150 22 210 22 210 42 Z" fill={PAPER} strokeWidth="2.2" />
          <circle cx="180" cy="34" r="6" fill={SAND_SHADE} strokeWidth="1.8" />
          {/* Main Iconic Slotted White Housing */}
          <rect x="122" y="42" width="116" height="136" rx="8" fill={PAPER} strokeWidth="2.6" />
          <rect x="122" y="42" width="116" height="136" rx="8" fill={hatchFine} stroke="none" />
          {/* Iconic Ventilation Grid Slots */}
          <rect x="136" y="64" width="88" height="92" rx="4" fill={AQUA} fillOpacity="0.28" strokeWidth="1.6" />
          {Array.from({ length: 6 }).map((_, r) =>
            Array.from({ length: 4 }).map((__, c) => (
              <rect
                key={`${r}-${c}`}
                x={144 + c * 19}
                y={72 + r * 13}
                width="13"
                height="8"
                rx="1.5"
                fill={INK}
                fillOpacity="0.78"
              />
            )),
          )}
          {/* 4 Straight Parallel Wire Leads */}
          {[144, 168, 192, 216].map((lx, i) => (
            <g key={i}>
              <rect x={lx - 2.5} y={178} width="5" height="54" rx="2" fill={i === 2 ? SAND_SHADE : AQUA} strokeWidth="1.8" />
            </g>
          ))}
        </g>
      );

    /* ==================== MQ-2 GAS & SMOKE MODULE ==================== */
    case 'mq2-gas':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Rectangular Breakout PCB */}
          <rect x="64" y="34" width="232" height="148" rx="8" fill={PAPER} strokeWidth="2.6" />
          <rect x="64" y="34" width="232" height="148" rx="8" fill={hatchFine} stroke="none" />
          {/* Mounting Holes */}
          <circle cx="82" cy="52" r="6" fill={SAND_SHADE} strokeWidth="1.6" />
          <circle cx="278" cy="52" r="6" fill={SAND_SHADE} strokeWidth="1.6" />
          {/* Iconic Cylindrical Metallic Mesh Gas Barrel */}
          <circle cx="152" cy="108" r="52" fill={AQUA} strokeWidth="2.5" />
          <circle cx="152" cy="108" r="43" fill={PAPER} strokeWidth="1.8" />
          <circle cx="152" cy="108" r="37" fill={AQUA} fillOpacity="0.28" strokeWidth="1.4" />
          <circle cx="152" cy="108" r="37" fill={hatch} stroke="none" />
          <circle cx="152" cy="108" r="37" fill={hatchFine} stroke="none" />
          <circle cx="152" cy="108" r="14" fill={INK} fillOpacity="0.16" strokeWidth="1.2" />
          {/* Sensitivity Trimpot & Dual Status LEDs */}
          <rect x="226" y="70" width="44" height="44" rx="4" fill={AQUA} strokeWidth="2" />
          <circle cx="248" cy="92" r="12" fill={PAPER} strokeWidth="1.6" />
          <line x1="242" y1="86" x2="254" y2="98" strokeWidth="2" />
          <circle cx="236" cy="138" r="6" fill={AQUA} strokeWidth="1.5" />
          <circle cx="260" cy="138" r="6" fill={INK} strokeWidth="1.5" />
          {/* 4-Pin Bottom Header (VCC · GND · DO · AO) */}
          <HeaderRow x={144} y={172} count={4} pitch={18} />
          {[149, 167, 185, 203].map((px, i) => (
            <line key={i} x1={px} y1="182" x2={px} y2="220" strokeWidth="3.6" />
          ))}
        </g>
      );

    /* ==================== CAPACITIVE SOIL MOISTURE PROBE ==================== */
    case 'soil-moisture':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Tapered Black/Sand Capacitive Probe Body */}
          <path
            d="M126 30 H234 V142 L214 218 H146 L126 142 Z"
            fill={PAPER}
            strokeWidth="2.6"
          />
          <path
            d="M126 30 H234 V142 L214 218 H146 L126 142 Z"
            fill={hatchFine}
            stroke="none"
          />
          {/* Top 3-Pin Connector & TLC555 IC */}
          <HeaderRow x={156} y={36} count={3} pitch={15} />
          <rect x="164" y="62" width="32" height="24" rx="2" fill={INK} />
          {/* Immersion Depth Line */}
          <line x1="132" y1="104" x2="228" y2="104" strokeWidth="1.8" strokeDasharray="5 4" />
          {/* Exposed Capacitive Sensing Stripes */}
          <rect x="142" y="118" width="22" height="82" rx="3" fill={AQUA} strokeWidth="1.8" />
          <rect x="172" y="118" width="16" height="82" rx="3" fill={AQUA_DEEP} strokeWidth="1.6" />
          <rect x="196" y="118" width="22" height="82" rx="3" fill={AQUA} strokeWidth="1.8" />
        </g>
      );

    /* ==================== KY-037 SOUND & MICROPHONE MODULE ==================== */
    case 'sound-ky037':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Breakout PCB */}
          <rect x="64" y="42" width="232" height="142" rx="8" fill={PAPER} strokeWidth="2.6" />
          <rect x="64" y="42" width="232" height="142" rx="8" fill={hatchFine} stroke="none" />
          {/* Iconic Electret Condenser Mic Capsule Extending Left */}
          <rect x="26" y="76" width="54" height="70" rx="6" fill={AQUA} strokeWidth="2.4" />
          <rect x="26" y="76" width="16" height="70" rx="4" fill={INK} />
          <line x1="80" y1="96" x2="102" y2="96" strokeWidth="3.2" />
          <line x1="80" y1="126" x2="102" y2="126" strokeWidth="3.2" />
          {/* Bourns Blue Trimpot + LM393 IC + Dual LEDs */}
          <rect x="132" y="68" width="58" height="58" rx="4" fill={AQUA} strokeWidth="2" />
          <circle cx="161" cy="97" r="12" fill={PAPER} strokeWidth="1.6" />
          <line x1="154" y1="90" x2="168" y2="104" strokeWidth="2" />
          <rect x="216" y="78" width="44" height="32" rx="2" fill={INK} />
          <circle cx="226" cy="138" r="6" fill={AQUA} strokeWidth="1.5" />
          <circle cx="250" cy="138" r="6" fill={INK} strokeWidth="1.5" />
          {/* 4-Pin Bottom Header (AO · GND · VCC · DO) */}
          <HeaderRow x={144} y={174} count={4} pitch={18} />
          {[149, 167, 185, 203].map((px, i) => (
            <line key={i} x1={px} y1="184" x2={px} y2="220" strokeWidth="3.6" />
          ))}
        </g>
      );

    /* ==================== MPU-6050 6-AXIS IMU ==================== */
    case 'mpu6050-imu':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="96" y="34" width="168" height="156" rx="8" fill={PAPER} strokeWidth="2.5" />
          <rect x="96" y="34" width="168" height="156" rx="8" fill={hatchFine} stroke="none" />
          {/* Mounting Holes */}
          <circle cx="114" cy="52" r="7" fill={AQUA} strokeWidth="1.8" />
          <circle cx="246" cy="52" r="7" fill={AQUA} strokeWidth="1.8" />
          {/* Center MEMS QFN-24 Chip */}
          <rect x="156" y="84" width="48" height="48" rx="3" fill={INK} />
          <rect x="164" y="92" width="32" height="32" rx="2" fill={AQUA} fillOpacity="0.35" stroke={PAPER} strokeWidth="1.1" />
          <circle cx="170" cy="98" r="2.2" fill={AQUA} stroke="none" />
          {/* Engraved X & Y Coordinate Axis Arrows */}
          <path d="M126 146 V102 M121 108 L126 100 L131 108" strokeWidth="2.2" />
          <path d="M126 146 H172 M166 141 L174 146 L166 151" strokeWidth="2.2" />
          {/* 8-Pin Bottom Header */}
          <HeaderRow x={118} y={176} count={8} pitch={15} />
          {Array.from({ length: 8 }).map((_, i) => (
            <line key={i} x1={123 + i * 15} y1="186" x2={123 + i * 15} y2="218" strokeWidth="3" />
          ))}
        </g>
      );

    /* ==================== ACTIVE PIEZO BUZZER ==================== */
    case 'piezo-buzzer':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Cylindrical Piezo Body */}
          <circle cx="180" cy="112" r="68" fill={INK} strokeWidth="2.8" />
          <circle cx="180" cy="112" r="56" fill={PAPER} fillOpacity="0.1" stroke={AQUA} strokeWidth="1.6" />
          {/* Acoustic Sound Port + Brass Diaphragm */}
          <circle cx="180" cy="112" r="20" fill={AQUA} strokeWidth="2.2" />
          <circle cx="180" cy="112" r="10" fill={INK} />
          {/* Polarity Plus Mark */}
          <text x="142" y="88" fill={PAPER} stroke="none" fontFamily="Fira Mono, monospace" fontWeight="700" fontSize="22">+</text>
          {/* Acoustic Sound Arcs */}
          <path d="M262 84 A44 44 0 0 1 262 140" strokeWidth="2.4" />
          <path d="M276 70 A62 62 0 0 1 276 154" strokeWidth="2" strokeOpacity="0.65" />
          {/* Polarized Wire Leads */}
          <line x1="158" y1="180" x2="158" y2="226" strokeWidth="4.5" />
          <line x1="202" y1="180" x2="202" y2="214" strokeWidth="4.5" />
        </g>
      );

    /* ==================== 7-SEGMENT LED DISPLAY ==================== */
    case 'seven-segment':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="108" y="34" width="144" height="176" rx="8" fill={INK} strokeWidth="2.6" />
          <rect x="120" y="46" width="120" height="152" rx="4" fill="#0A1B2B" stroke={AQUA} strokeWidth="1.2" strokeOpacity="0.45" />
          {/* Glowing 7-Segment "8." Figure */}
          <path d="M148 64 H206" stroke={AQUA} strokeWidth="10" />
          <path d="M142 74 V114" stroke={AQUA} strokeWidth="10" />
          <path d="M212 74 V114" stroke={AQUA} strokeWidth="10" />
          <path d="M148 122 H206" stroke={AQUA} strokeWidth="10" />
          <path d="M142 132 V172" stroke={AQUA} strokeWidth="10" />
          <path d="M212 132 V172" stroke={AQUA} strokeWidth="10" />
          <path d="M148 180 H206" stroke={AQUA} strokeWidth="10" />
          <circle cx="226" cy="180" r="6" fill={AQUA} stroke="none" />
          {/* DIP Bottom Pins */}
          {[132, 156, 180, 204, 228].map((px, i) => (
            <line key={i} x1={px} y1="210" x2={px} y2="234" strokeWidth="3.5" />
          ))}
        </g>
      );

    /* ==================== WS2812B 8-LED NEOPIXEL STRIP ==================== */
    case 'neopixel-strip':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="28" y="88" width="304" height="74" rx="6" fill={INK} strokeWidth="2.6" />
          <rect x="28" y="88" width="304" height="74" rx="6" fill={hatchFine} stroke="none" />
          {/* 8 Sculpted 5050 SMD RGB NeoPixel Packages */}
          {Array.from({ length: 8 }).map((_, i) => {
            const x = 44 + i * 35;
            return (
              <g key={i}>
                <rect x={x} y="106" width="26" height="38" rx="3" fill={PAPER} strokeWidth="1.8" />
                <circle cx={x + 13} cy="125" r="9" fill={i % 2 === 0 ? AQUA : AQUA_DEEP} strokeWidth="1.4" />
                <circle cx={x + 13} cy="125" r="3" fill={INK} stroke="none" />
              </g>
            );
          })}
          {/* 3 Bottom Pins */}
          {[156, 180, 204].map((px, i) => (
            <line key={i} x1={px} y1="162" x2={px} y2="200" strokeWidth="3.8" />
          ))}
        </g>
      );

    /* ==================== SSD1306 0.96" OLED ==================== */
    case 'ssd1306-oled':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="74" y="34" width="212" height="190" rx="10" fill={PAPER} strokeWidth="2.5" />
          <rect x="74" y="34" width="212" height="190" rx="10" fill={hatchFine} stroke="none" />
          {/* 4 Corner Mounting Holes */}
          {[[90, 50], [270, 50], [90, 208], [270, 208]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="6.5" fill={SAND_SHADE} strokeWidth="1.8" />
          ))}
          {/* 4-Pin Top I2C Header */}
          <HeaderRow x={144} y={40} count={4} pitch={17} />
          {/* Deep Navy Active OLED Glass Screen */}
          <rect x="92" y="72" width="176" height="122" rx="4" fill={INK} strokeWidth="2.2" />
          <rect x="100" y="80" width="160" height="106" rx="2" fill="#071625" stroke={AQUA} strokeWidth="1" strokeOpacity="0.45" />
          {/* Yellow/Aqua Top Status Zone + Glowing Sine Waveform */}
          <line x1="100" y1="100" x2="260" y2="100" stroke={AQUA} strokeWidth="0.8" strokeDasharray="3 3" strokeOpacity="0.5" />
          <rect x="110" y="87" width="44" height="6" rx="1" fill={AQUA} stroke="none" />
          <rect x="224" y="87" width="26" height="6" rx="1" fill={AQUA} fillOpacity="0.6" stroke="none" />
          <path
            d="M108 144 C124 106, 144 106, 160 144 C176 182, 196 182, 212 144 C228 106, 242 114, 252 144"
            stroke={AQUA}
            strokeWidth="2.6"
          />
        </g>
      );

    /* ==================== 5V RELAY MODULE ==================== */
    case 'relay-5v-module':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="52" y="42" width="256" height="168" rx="8" fill={PAPER} strokeWidth="2.5" />
          <rect x="52" y="42" width="256" height="168" rx="8" fill={hatchFine} stroke="none" />
          {/* Left 3 Control Pins (VCC, GND, IN) */}
          <HeaderRow x={62} y={88} count={3} pitch={22} vertical />
          {[96, 118, 140].map((py, i) => (
            <line key={i} x1="34" y1={py} x2="62" y2={py} strokeWidth="3.2" />
          ))}
          {/* Optocoupler IC + Status LED */}
          <rect x="92" y="102" width="28" height="22" rx="2" fill={INK} />
          <circle cx="106" cy="146" r="6" fill={AQUA} strokeWidth="1.6" />
          {/* Iconic Rectangular Relay Block */}
          <rect x="136" y="64" width="106" height="124" rx="5" fill={AQUA} strokeWidth="2.3" />
          <rect x="136" y="64" width="106" height="124" rx="5" fill={hatch} stroke="none" />
          {/* Relay Internal Coil/Switch Symbol */}
          <rect x="156" y="86" width="66" height="80" rx="3" fill={PAPER} fillOpacity="0.7" strokeWidth="1.2" />
          <path d="M172 106 H206 V122 H172 Z M172 148 H186 L204 136" strokeWidth="1.8" />
          {/* 3 Heavy Screw Terminals (COM / NO / NC) on Right */}
          <rect x="256" y="68" width="42" height="116" rx="3" fill={SAND_SHADE} strokeWidth="2.2" />
          {[90, 126, 162].map((cy, i) => (
            <g key={i}>
              <circle cx="277" cy={cy} r="11" fill={PAPER} strokeWidth="1.8" />
              <line x1="270" y1={cy - 5} x2="284" y2={cy + 5} strokeWidth="1.8" />
            </g>
          ))}
        </g>
      );

    /* ==================== CARBON-FILM AXIAL RESISTOR ==================== */
    case 'resistor-axial':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Bent Breadboard Wire Leads */}
          <path d="M62 204 V118 H104" strokeWidth="5.5" />
          <path d="M62 204 V118 H104" stroke={AQUA} strokeWidth="2" />
          <path d="M298 204 V118 H256" strokeWidth="5.5" />
          <path d="M298 204 V118 H256" stroke={AQUA} strokeWidth="2" />
          {/* Sculpted Hourglass Ceramic Body */}
          <path
            d="M104 92 C104 80 124 80 132 88 H228 C236 80 256 80 256 92 V144 C256 156 236 156 228 148 H132 C124 156 104 156 104 144 Z"
            fill={PAPER}
            strokeWidth="2.8"
          />
          <path
            d="M104 92 C104 80 124 80 132 88 H228 C236 80 256 80 256 92 V144 C256 156 236 156 228 148 H132 C124 156 104 156 104 144 Z"
            fill={hatch}
            stroke="none"
          />
          {/* 4 Crisp EIA Color-Code Bands (220Ω: Red-Red-Brown-Gold rendered in Abyssal ink/aqua tones) */}
          <rect x="128" y="88" width="14" height="60" fill={INK} />
          <rect x="154" y="88" width="14" height="60" fill={INK} fillOpacity="0.82" />
          <rect x="180" y="88" width="14" height="60" fill={AQUA_DEEP} />
          <rect x="216" y="88" width="12" height="60" fill={AQUA} />
        </g>
      );

    /* ==================== 4-PIN TACTILE PUSHBUTTON ==================== */
    case 'tactile-switch':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* 4 Curved Gull-Wing Breadboard Legs */}
          <path d="M110 88 H82 V170" strokeWidth="5" />
          <path d="M110 154 H82 V208" strokeWidth="5" />
          <path d="M250 88 H278 V170" strokeWidth="5" />
          <path d="M250 154 H278 V208" strokeWidth="5" />
          {/* Square Metal Housing */}
          <rect x="110" y="52" width="140" height="140" rx="12" fill={PAPER} strokeWidth="2.8" />
          <rect x="110" y="52" width="140" height="140" rx="12" fill={hatch} stroke="none" />
          {/* Metallic Bezel & 4 Corner Rivets */}
          <rect x="122" y="64" width="116" height="116" rx="8" fill={AQUA} fillOpacity="0.35" strokeWidth="1.8" />
          {[[134, 76], [226, 76], [134, 168], [226, 168]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="5.5" fill={INK} />
          ))}
          {/* Raised Circular Plunger Cap */}
          <circle cx="180" cy="122" r="36" fill={INK} />
          <circle cx="180" cy="118" r="28" fill={AQUA} fillOpacity="0.28" stroke={PAPER} strokeWidth="1.8" />
        </g>
      );

    /* ==================== NPN TRANSISTOR & MOSFET ==================== */
    case 'transistor-mosfet':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Left: TO-92 2N2222 NPN Transistor */}
          <g>
            {[94, 114, 134].map((x, i) => (
              <line key={i} x1={x} y1="138" x2={x} y2="216" strokeWidth="4.2" />
            ))}
            <path d="M80 78 C80 54 148 54 148 78 V138 H80 Z" fill={INK} strokeWidth="2.4" />
            <rect x="86" y="84" width="56" height="48" rx="2" fill={AQUA} fillOpacity="0.22" stroke={PAPER} strokeWidth="1.2" />
          </g>
          {/* Right: TO-220 IRLZ44N Logic MOSFET */}
          <g>
            {[218, 244, 270].map((x, i) => (
              <line key={i} x1={x} y1="152" x2={x} y2="220" strokeWidth="5.2" />
            ))}
            {/* Metallic Heatsink Tab with Mounting Hole */}
            <rect x="200" y="28" width="88" height="46" rx="4" fill={AQUA} strokeWidth="2.4" />
            <rect x="200" y="28" width="88" height="46" rx="4" fill={hatch} stroke="none" />
            <circle cx="244" cy="50" r="11" fill={PAPER} strokeWidth="2" />
            {/* Black Epoxy Body */}
            <rect x="200" y="74" width="88" height="78" rx="3" fill={INK} strokeWidth="2.4" />
            <rect x="210" y="88" width="68" height="48" rx="2" fill={PAPER} fillOpacity="0.14" stroke={AQUA} strokeWidth="1.1" />
          </g>
        </g>
      );

    /* ==================== TCRT5000 IR OBSTACLE / LINE-FOLLOWER ==================== */
    case 'ir-obstacle':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Twin forward-facing 5mm IR Emitter (clear aqua) & Photodiode (ink) */}
          <path d="M126 78 V46 C126 30 156 30 156 46 V78 Z" fill={AQUA} strokeWidth="2.4" />
          <path d="M204 78 V46 C204 30 234 30 234 46 V78 Z" fill={INK} strokeWidth="2.4" />
          <path d="M141 24 C156 12 204 12 219 24" strokeDasharray="4 4" strokeWidth="1.8" />
          {/* Breakout PCB */}
          <rect x="92" y="76" width="176" height="122" rx="8" fill={PAPER} strokeWidth="2.6" />
          <rect x="92" y="76" width="176" height="122" rx="8" fill={hatch} stroke="none" />
          {/* Bourns Trimpot + LM393 IC */}
          <rect x="114" y="100" width="46" height="46" rx="4" fill={AQUA} strokeWidth="2.2" />
          <circle cx="137" cy="123" r="12" fill={PAPER} strokeWidth="1.8" />
          <line x1="130" y1="123" x2="144" y2="123" strokeWidth="2.2" />
          <rect x="186" y="106" width="54" height="34" rx="3" fill={INK} strokeWidth="2" />
          <circle cx="180" cy="166" r="11" fill={PAPER} strokeWidth="2" />
          {/* 4 bottom header pins */}
          {[132, 164, 196, 228].map((x) => (
            <line key={x} x1={x} y1="198" x2={x} y2="232" strokeWidth="4.2" />
          ))}
        </g>
      );

    /* ==================== GY-BMP280 BAROMETRIC PRESSURE & ALTITUDE ==================== */
    case 'bmp280':
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          <rect x="96" y="40" width="168" height="156" rx="10" fill={PAPER} strokeWidth="2.6" />
          <rect x="96" y="40" width="168" height="156" rx="10" fill={hatch} stroke="none" />
          {/* Top corner mounting holes */}
          <circle cx="118" cy="62" r="9" fill={SAND_SHADE} strokeWidth="2" />
          <circle cx="242" cy="62" r="9" fill={SAND_SHADE} strokeWidth="2" />
          {/* Iconic Bosch LGA-8 Brushed Metal Lid with Barometric Vent Hole */}
          <rect x="150" y="88" width="60" height="66" rx="5" fill={AQUA} strokeWidth="2.5" />
          <rect x="150" y="88" width="60" height="66" rx="5" fill={hatchFine} stroke="none" />
          <circle cx="194" cy="106" r="6" fill={INK} strokeWidth="1.5" />
          {/* SMD Passives flanking MEMS IC */}
          <rect x="114" y="104" width="20" height="10" rx="2" fill={INK} stroke="none" />
          <rect x="226" y="104" width="20" height="10" rx="2" fill={INK} stroke="none" />
          <rect x="226" y="128" width="20" height="10" rx="2" fill={INK} stroke="none" />
          {/* 4 bottom I2C header pins */}
          {[132, 164, 196, 228].map((x) => (
            <line key={x} x1={x} y1="196" x2={x} y2="232" strokeWidth="4.2" />
          ))}
        </g>
      );

    /* ==================== CAPACITORS PAIR ==================== */
    case 'capacitors-guide':
    default:
      return (
        <g stroke={INK} strokeLinecap="round" strokeLinejoin="round">
          {/* Left: Electrolytic Aluminum Can Capacitor with Polarity Stripe */}
          <g>
            <line x1="112" y1="158" x2="112" y2="224" strokeWidth="4.5" />
            <line x1="146" y1="158" x2="146" y2="206" strokeWidth="4.5" />
            <rect x="86" y="48" width="86" height="110" rx="10" fill={INK} strokeWidth="2.5" />
            {/* Metallic Scored Top Cap */}
            <ellipse cx="129" cy="48" rx="43" ry="12" fill={AQUA} strokeWidth="2.2" />
            <path d="M112 48 H146 M129 40 V56" strokeWidth="1.2" strokeOpacity="0.6" />
            {/* Bright Polarity Stripe (−) on Right Side */}
            <rect x="148" y="56" width="18" height="96" rx="2" fill={AQUA} stroke="none" />
            {[74, 98, 122, 142].map((y, i) => (
              <line key={i} x1="153" y1={y} x2="161" y2={y} stroke={INK} strokeWidth="2.5" />
            ))}
          </g>
          {/* Right: 0.1µF Ceramic Disc Capacitor ("104") */}
          <g>
            <line x1="242" y1="152" x2="242" y2="216" strokeWidth="4.2" />
            <line x1="274" y1="152" x2="274" y2="216" strokeWidth="4.2" />
            <circle cx="258" cy="118" r="38" fill={PAPER} strokeWidth="2.6" />
            <circle cx="258" cy="118" r="38" fill={hatch} stroke="none" />
            <circle cx="258" cy="118" r="30" fill={AQUA} fillOpacity="0.32" strokeWidth="1.4" />
            <text
              x="258"
              y="125"
              textAnchor="middle"
              fill={INK}
              stroke="none"
              fontFamily="Fira Mono, monospace"
              fontWeight="700"
              fontSize="18"
            >
              104
            </text>
          </g>
        </g>
      );
  }
}
