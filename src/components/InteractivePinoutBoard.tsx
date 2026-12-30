import { useMemo } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle } from 'lucide-react';
import type { ElectronicsComponent, PinCategory, PinDetail } from '../data/components';
import { ComponentArtPlate } from './ComponentArtPlate';

export const PIN_CATEGORY_META: Record<
  PinCategory,
  { label: string; dot: string; ringHex: string; badge: string }
> = {
  power: {
    label: 'POWER',
    dot: 'bg-[#EF4444]',
    ringHex: '#EF4444',
    badge: 'border-[#B91C1C]/35 bg-[#FEE2E2]/85 text-[#7F1D1D]',
  },
  ground: {
    label: 'GND',
    dot: 'bg-[#64748B]',
    ringHex: '#64748B',
    badge: 'border-[#0B2238]/30 bg-[#0B2238]/10 text-[#0B2238]',
  },
  digital: {
    label: 'DIGITAL',
    dot: 'bg-[#0B2238]',
    ringHex: '#0B2238',
    badge: 'border-[#0B2238]/25 bg-[#E8E5D9] text-[#0B2238]',
  },
  analog: {
    label: 'ANALOG / ADC',
    dot: 'bg-[#0284C7]',
    ringHex: '#0284C7',
    badge: 'border-[#0369A1]/30 bg-[#E0F2FE] text-[#0C4A6E]',
  },
  pwm: {
    label: 'PWM',
    dot: 'bg-[#059669]',
    ringHex: '#059669',
    badge: 'border-[#047857]/30 bg-[#D1FAE5] text-[#064E3B]',
  },
  comm: {
    label: 'I²C / SPI / UART',
    dot: 'bg-[#D97706]',
    ringHex: '#D97706',
    badge: 'border-[#B45309]/30 bg-[#FEF3C7] text-[#78350F]',
  },
  special: {
    label: 'SPECIAL / BOOT',
    dot: 'bg-[#9333EA]',
    ringHex: '#9333EA',
    badge: 'border-[#7E22CE]/30 bg-[#F3E8FF] text-[#581C87]',
  },
};

interface PinAnchor {
  x: number; // 0..100 %
  y: number; // 0..100 %
}

/**
 * Exact physical pinout anchor lookup (x%, y%) mapped directly to the TRUE physical header,
 * screw terminal, or wire-lead positions on each component's vintage hardware engraving.
 * Verified against official datasheets (e.g. Arduino Uno R3 top header runs SCL/AREF/D13 on LEFT -> D0/D1 on RIGHT!).
 */
export const EXACT_PIN_ANCHORS: Record<string, Record<string, PinAnchor>> = {
  'arduino-uno-r3': {
    // Bottom Header (Left -> Right): IOREF, RESET, 3.3V, 5V, GND, VIN  |  A0-A3, A4/A5
    IOREF: { x: 35, y: 84 },
    RESET: { x: 40, y: 84 },
    '3.3V': { x: 45, y: 84 },
    '5V': { x: 50, y: 84 },
    GND: { x: 55, y: 84 },
    VIN: { x: 60, y: 84 },
    'A0 – A3': { x: 70, y: 84 },
    'A4 / A5': { x: 80, y: 84 },
    // Top Header (Left -> Right): AREF, D13, D11/12, D9/10, D4/7/8, D5/6, D2/3, D0/1
    AREF: { x: 30, y: 16 },
    D13: { x: 37, y: 16 },
    'D11 / D12': { x: 44, y: 16 },
    'D9 / D10': { x: 51, y: 16 },
    'D4, D7, D8': { x: 58, y: 16 },
    'D5 / D6': { x: 65, y: 16 },
    'D2 / D3': { x: 72, y: 16 },
    'D0 / D1': { x: 80, y: 16 },
  },
  'arduino-nano': {
    // USB at TOP: Left edge = D0-D12; Right edge (top->bot) = VIN, GND, 5V, A7, A6, A5..A0, 3V3, D13
    'VIN / 5V / 3V3': { x: 63, y: 24 },
    'GND (×2)': { x: 63, y: 34 },
    'A6 / A7': { x: 63, y: 47 },
    'A0 – A5': { x: 63, y: 65 },
    'D0 – D13': { x: 37, y: 52 },
  },
  'arduino-mega-2560': {
    'VIN / 5V / 3.3V / GND': { x: 35, y: 84 },
    'A0 – A15': { x: 64, y: 84 },
    'D2 – D13, D44 – D46': { x: 43, y: 17 },
    'D14–D19': { x: 62, y: 17 },
    'D20 / D21': { x: 74, y: 17 },
    'D50 – D53': { x: 85, y: 52 },
  },
  'arduino-leonardo': {
    'VIN / 5V / 3.3V / GND': { x: 44, y: 84 },
    'A0–A5 & D4,6,8,9,10,12': { x: 72, y: 84 },
    'D3, 5, 6, 9, 10, 11, 13': { x: 46, y: 16 },
    'D2 / D3': { x: 68, y: 16 },
    'D0 / D1': { x: 79, y: 16 },
    'ICSP Header': { x: 86, y: 52 },
  },
  'arduino-uno-r4-wifi': {
    'VIN / 5V / 3.3V / GND': { x: 42, y: 82 },
    'A0 (DAC)': { x: 59, y: 82 },
    'A1 – A5': { x: 71, y: 82 },
    'D0 – D13': { x: 46, y: 18 },
    'D4 / D5 (CAN)': { x: 68, y: 18 },
    'Qwiic Connector': { x: 81, y: 47 },
  },
  'raspberry-pi-5': {
    // 40-pin top dual-row header: Pin 1 (bottom-left) -> Pin 40 (top-right)
    'Pin 1 & 17': { x: 21, y: 24 },
    'Pin 2 & 4': { x: 24, y: 16 },
    'GPIO2 / GPIO3': { x: 28, y: 24 },
    'Pins 6,9,14,20,25,30,34,39': { x: 32, y: 16 },
    'GPIO14 / GPIO15': { x: 38, y: 16 },
    'GPIO4,17,22,23,24,27': { x: 46, y: 24 },
    'GPIO10 / 9 / 11 / 8': { x: 55, y: 24 },
    'GPIO12, 13, 18, 19': { x: 65, y: 16 },
  },
  'raspberry-pi-4b': {
    'Pin 1 / 2 / 6': { x: 22, y: 19 },
    'GPIO2 / GPIO3': { x: 29, y: 24 },
    'GPIO14 / GPIO15': { x: 38, y: 17 },
    'GPIO4, 17, 22, 27': { x: 48, y: 24 },
    GPIO18: { x: 58, y: 17 },
  },
  'raspberry-pi-zero-2w': {
    'Pin 1 / 2 / 6': { x: 22, y: 30 },
    'GPIO2 / GPIO3': { x: 32, y: 34 },
    'GPIO14 / GPIO15': { x: 44, y: 29 },
    'GPIO17, 18, 22, 27': { x: 58, y: 33 },
    'CSI Camera Port': { x: 84, y: 52 },
  },
  'raspberry-pi-pico': {
    // Micro-USB at TOP: Left = GP0..GP15; Right (top->bot) = VBUS(40), VSYS(39), 3V3(36), GP28..26(34..31), RUN(30)
    'VBUS (Pin 40)': { x: 64, y: 17 },
    'VSYS (Pin 39)': { x: 64, y: 24 },
    '3V3(OUT) (Pin 36)': { x: 64, y: 35 },
    'GP26 / GP27 / GP28': { x: 64, y: 49 },
    'RUN (Pin 30)': { x: 64, y: 62 },
    'GP0 – GP22': { x: 36, y: 50 },
  },
  'esp32-wroom-32': {
    // Antenna at TOP, USB at BOTTOM
    'GPIO32, 33, 34, 35, 36, 39': { x: 35, y: 36 },
    'GPIO25 / GPIO26': { x: 35, y: 56 },
    'VIN / 3V3 / GND': { x: 35, y: 78 },
    'GPIO21 / GPIO22': { x: 65, y: 34 },
    'GPIO18, 19, 23, 5': { x: 65, y: 52 },
    'GPIO0, 2, 12, 15': { x: 65, y: 74 },
    'GPIO6 – GPIO11': { x: 50, y: 40 },
  },
  'esp32-s3': {
    '5V / 3V3 / GND': { x: 34, y: 24 },
    'GPIO1 – GPIO10': { x: 34, y: 54 },
    'GPIO19 / GPIO20': { x: 66, y: 66 },
    'GPIO48 / 38': { x: 50, y: 58 },
    'GPIO0, 3, 45, 46': { x: 66, y: 38 },
  },
  'esp8266-nodemcu': {
    'A0 (ADC0)': { x: 35, y: 24 },
    'VIN / 3V3 / GND': { x: 35, y: 78 },
    'D0 (GPIO16)': { x: 65, y: 24 },
    'D1 / D2': { x: 65, y: 36 },
    'D3 / D4 / D8': { x: 65, y: 50 },
    'D5 / D6 / D7': { x: 65, y: 66 },
  },
  'stm32-blue-pill': {
    // USB at TOP, SWD at BOTTOM
    PC13: { x: 36, y: 22 },
    'PA0 – PA7, PB0 – PB1': { x: 36, y: 44 },
    'PA5 / PA6 / PA7': { x: 36, y: 58 },
    'PA9 / PA10': { x: 64, y: 40 },
    'PB6 / PB7': { x: 64, y: 62 },
    '5V / 3.3V / GND': { x: 64, y: 78 },
    'BOOT0 / BOOT1': { x: 50, y: 70 },
    'SWDIO / SWCLK': { x: 50, y: 88 },
  },
  'hcsr04-ultrasonic': {
    VCC: { x: 41, y: 82 },
    TRIG: { x: 47, y: 82 },
    ECHO: { x: 53, y: 82 },
    GND: { x: 59, y: 82 },
  },
  'dht22-sensor': {
    'Pin 1 (VCC)': { x: 40, y: 84 },
    'Pin 2 (DATA)': { x: 47, y: 84 },
    'Pin 3 (NC)': { x: 53, y: 84 },
    'Pin 4 (GND)': { x: 60, y: 84 },
  },
  'mpu6050-imu': {
    'VCC / GND': { x: 35, y: 82 },
    'SCL / SDA': { x: 44, y: 82 },
    'XDA / XCL': { x: 53, y: 82 },
    AD0: { x: 60, y: 82 },
    INT: { x: 66, y: 82 },
  },
  'pir-hcsr501': {
    VCC: { x: 44, y: 85 },
    OUT: { x: 50, y: 85 },
    GND: { x: 56, y: 85 },
  },
  'ldr-potentiometer': {
    'Pin 1 (Outer)': { x: 64, y: 82 },
    'Pin 2 (Middle Wiper)': { x: 71, y: 85 },
    'Pin 3 (Outer)': { x: 78, y: 82 },
  },
  'sg90-servo': {
    'Brown / Black': { x: 56, y: 82 },
    'Red (Center)': { x: 63, y: 85 },
    'Orange / Yellow': { x: 70, y: 88 },
  },
  'l298n-motor-driver': {
    '12V / GND': { x: 37, y: 80 },
    '5V Terminal': { x: 46, y: 80 },
    'ENA / ENB': { x: 56, y: 82 },
    'IN1 – IN4': { x: 67, y: 82 },
    'OUT1–2 / OUT3–4': { x: 82, y: 64 },
  },
  'ssd1306-oled': {
    'GND / VCC': { x: 44, y: 19 },
    SCL: { x: 52, y: 19 },
    SDA: { x: 58, y: 19 },
  },
  'relay-5v-module': {
    'VCC / GND': { x: 18, y: 42 },
    IN: { x: 18, y: 58 },
    NO: { x: 78, y: 36 },
    COM: { x: 78, y: 50 },
    NC: { x: 78, y: 64 },
  },
  'led-5mm': {
    'Anode (+)': { x: 44, y: 85 },
    'Cathode (−)': { x: 56, y: 80 },
  },
  'breadboard-400': {
    'Red (+) Rail': { x: 28, y: 34 },
    'Blue (−) Rail': { x: 24, y: 43 },
    'Rows a–e / f–j': { x: 56, y: 46 },
    'Center Trench': { x: 52, y: 60 },
  },
  'resistor-axial': {
    'Lead A / Lead B': { x: 50, y: 50 },
  },
  'tactile-switch': {
    'Legs 1 & 2 (Side A)': { x: 24, y: 62 },
    'Legs 3 & 4 (Side B)': { x: 76, y: 62 },
  },
  'transistor-mosfet': {
    'Base (B) / Gate (G)': { x: 60, y: 82 },
    'Collector (C) / Drain (D)': { x: 68, y: 82 },
    'Emitter (E) / Source (S)': { x: 76, y: 82 },
  },
  'capacitors-guide': {
    'Positive (+)': { x: 31, y: 86 },
    'Negative (−)': { x: 41, y: 80 },
  },
};

function computePinAnchors(component: ElectronicsComponent): PinAnchor[] {
  const exact = EXACT_PIN_ANCHORS[component.id];
  const spread = (idx: number, count: number, min: number, max: number) =>
    count <= 1 ? (min + max) / 2 : min + (idx / (count - 1)) * (max - min);

  return component.pins.map((p, i) => {
    if (exact && exact[p.pin]) return exact[p.pin];
    return { x: spread(i, component.pins.length, 28, 72), y: 82 };
  });
}

interface InteractivePinoutBoardProps {
  component: ElectronicsComponent;
  activePin: PinDetail | undefined;
  onSelectPin: (pinName: string) => void;
}

export function InteractivePinoutBoard({
  component,
  activePin,
  onSelectPin,
}: InteractivePinoutBoardProps) {
  const anchors = useMemo(() => computePinAnchors(component), [component]);
  const activeIdx = activePin ? component.pins.findIndex((p) => p.pin === activePin.pin) : 0;
  const activeAnchor = anchors[activeIdx >= 0 ? activeIdx : 0];

  return (
    <div className="overflow-hidden rounded-xl border-2 border-[#0B2238] bg-[#0B2238] text-[#E8E5D9] shadow-sm">
      {/* Blueprint Top Strip */}
      <div className="flex items-center justify-between border-b border-[#B8E0EC]/15 px-4 py-2.5 font-fira text-[10px] uppercase tracking-[0.14em] text-[#B8E0EC]">
        <span>PLATE // {component.shortName} PINOUT</span>
        <span>CLICK ANY NUMBERED PIN</span>
      </div>

      {/* Warm Sand Vintage Technical Drafting Stage with Engraved Component + Live Pin Hotspots */}
      <div
        className="relative flex min-h-[290px] items-center justify-center overflow-hidden bg-[#F4F1E7] p-5 sm:min-h-[320px]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(11,34,56,0.14) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        {/* Technical Corner Registration Marks */}
        <span className="pointer-events-none absolute left-3 top-3 h-3 w-3 border-l-2 border-t-2 border-[#0B2238]/35" />
        <span className="pointer-events-none absolute right-3 top-3 h-3 w-3 border-r-2 border-t-2 border-[#0B2238]/35" />
        <span className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b-2 border-l-2 border-[#0B2238]/35" />
        <span className="pointer-events-none absolute bottom-3 right-3 h-3 w-3 border-b-2 border-r-2 border-[#0B2238]/35" />

        {/* Engraved Hardware Illustration + Overlaid Interactive Pin Hotspots */}
        <div className="relative flex h-[250px] w-full max-w-[420px] items-center justify-center sm:h-[275px]">
          <ComponentArtPlate
            componentId={component.id}
            alt={`${component.name} vintage technical engraving`}
            className="h-full w-full object-contain drop-shadow-[0_6px_14px_rgba(11,34,56,0.12)]"
          />

          {/* Interactive Physical Pin Hotspot Markers */}
          {component.pins.map((pin, idx) => {
            const pos = anchors[idx] ?? { x: 50, y: 50 };
            const isSelected = activePin?.pin === pin.pin;
            const meta = PIN_CATEGORY_META[pin.category];

            return (
              <button
                key={pin.pin}
                type="button"
                onClick={() => onSelectPin(pin.pin)}
                title={`${pin.pin}${pin.altName ? ` (${pin.altName})` : ''} — ${pin.meaning}`}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none ${
                  isSelected ? 'z-30' : 'z-20 hover:z-30'
                }`}
              >
                {/* Pulsing Icy-Aqua Halo on Active Pin */}
                {isSelected && (
                  <motion.span
                    layoutId="active-pin-halo"
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute -inset-2 rounded-full bg-[#B8E0EC]/75 ring-2 ring-[#0B2238]"
                  />
                )}

                {/* Crisp Numbered Pin Marker */}
                <span
                  className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 font-fira text-[10px] font-bold shadow transition-transform ${
                    isSelected
                      ? 'scale-110 border-[#E8E5D9] bg-[#0B2238] text-[#B8E0EC]'
                      : 'border-[#F4F1E7] bg-[#0B2238]/90 text-[#E8E5D9] group-hover:scale-110 group-hover:bg-[#0B2238]'
                  }`}
                >
                  {idx + 1}
                  {/* Tiny Color-Coded Function Dot */}
                  <span
                    className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#F4F1E7] ${meta.dot}`}
                  />
                </span>
              </button>
            );
          })}

          {/* Active Pin Floating Label Banner */}
          {activePin && activeAnchor && (
            <div
              style={{
                left: `${Math.min(Math.max(activeAnchor.x, 22), 78)}%`,
                top: activeAnchor.y > 60 ? `${activeAnchor.y - 16}%` : `${activeAnchor.y + 15}%`,
              }}
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#B8E0EC] bg-[#0B2238] px-2.5 py-1 font-fira text-[10.5px] font-semibold text-[#E8E5D9] shadow-lg"
            >
              <span className="text-[#B8E0EC]">#{activeIdx + 1}</span> {activePin.pin}
            </div>
          )}
        </div>
      </div>

      {/* Compact Interactive Numbered Pin Selector Bar */}
      <div className="border-t border-[#B8E0EC]/15 bg-[#071625] px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {component.pins.map((pin, idx) => {
            const isSel = activePin?.pin === pin.pin;
            const meta = PIN_CATEGORY_META[pin.category];
            return (
              <button
                key={pin.pin}
                type="button"
                onClick={() => onSelectPin(pin.pin)}
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-fira text-[10.5px] transition-all ${
                  isSel
                    ? 'border-[#B8E0EC] bg-[#B8E0EC]/20 font-semibold text-white'
                    : 'border-[#E8E5D9]/15 bg-[#0B2238] text-[#E8E5D9]/80 hover:border-[#B8E0EC]/50'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                <span className="text-[#B8E0EC]/80">{idx + 1}.</span>
                <span>{pin.pin}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Selected Pin Inspector Readout */}
      {activePin && (
        <div className="border-t border-[#B8E0EC]/20 bg-[#0E2B47] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-rubik text-[17px] font-bold text-[#E8E5D9]">
              <span className="mr-1.5 font-fira text-[12px] text-[#B8E0EC]">
                #{activeIdx + 1}
              </span>
              {activePin.pin}
              {activePin.altName && (
                <span className="ml-2 font-fira text-[11px] font-normal text-[#B8E0EC]">
                  ({activePin.altName})
                </span>
              )}
            </div>
            <span className="rounded bg-[#071625] px-2 py-0.5 font-fira text-[10.5px] text-[#B8E0EC]">
              {activePin.voltage}
            </span>
          </div>
          <p className="mt-2 text-[13px] leading-[1.6] text-[#E8E5D9]/90">
            <strong className="font-semibold text-[#B8E0EC]">Meaning:</strong> {activePin.meaning}
          </p>
          <p className="mt-1.5 text-[13px] leading-[1.6] text-[#E8E5D9]/85">
            <strong className="font-semibold text-[#B8E0EC]">Use:</strong> {activePin.use}
          </p>
          {activePin.caution && (
            <div className="mt-2.5 flex items-start gap-2 rounded bg-[#7F1D1D]/50 p-2.5 font-fira text-[11px] leading-[1.55] text-[#FECACA]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FCA5A5]" />
              <span>{activePin.caution}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
