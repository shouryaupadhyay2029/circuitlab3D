import type { ComponentPinSpec } from '../types';
import { ARDUINO_UNO_PINS, HEADER_BLOCKS as UNO_HEADER_BLOCKS, UNO_SCALE } from './arduinoUno';
import {
  ESP32_BOARD_CATALOG,
  ESP32_BOARD_LIST,
  isEsp32Board,
  type Esp32BoardMeta,
  type Esp32BoardType,
} from './esp32Family';
import {
  RASPBERRY_PI_BOARD_CATALOG,
  RASPBERRY_PI_BOARD_LIST,
  isRaspberryPiBoard,
  type RaspberryPiBoardMeta,
  type RaspberryPiBoardType,
} from './raspberryPiFamily';
import {
  STM32_BOARD_CATALOG,
  STM32_BOARD_LIST,
  isStm32Board,
  type Stm32BoardMeta,
  type Stm32BoardType,
} from './stm32Family';

export {
  ESP32_BOARD_CATALOG,
  ESP32_BOARD_LIST,
  isEsp32Board,
  RASPBERRY_PI_BOARD_CATALOG,
  RASPBERRY_PI_BOARD_LIST,
  isRaspberryPiBoard,
  STM32_BOARD_CATALOG,
  STM32_BOARD_LIST,
  isStm32Board,
};
export type {
  Esp32BoardMeta,
  Esp32BoardType,
  RaspberryPiBoardMeta,
  RaspberryPiBoardType,
  Stm32BoardMeta,
  Stm32BoardType,
};

export type ArduinoOnlyBoardType =
  | 'arduino-uno-r3'
  | 'arduino-nano'
  | 'arduino-mega-2560'
  | 'arduino-leonardo'
  | 'arduino-uno-r4-wifi';

/** Unified workbench board union (5 Arduino + 5 ESP32 + 4 Raspberry Pi + 2 STM32 = 16 3D boards!) */
export type ArduinoBoardType =
  | ArduinoOnlyBoardType
  | Esp32BoardType
  | RaspberryPiBoardType
  | Stm32BoardType;
export type WorkbenchBoardType = ArduinoBoardType;

export interface BoardHeaderBlock {
  count: number;
  startXMm: number;
  zMm: number;
  vertical?: boolean;
  dual?: boolean;
}

export interface ArduinoBoardMeta {
  id: ArduinoOnlyBoardType;
  family?: 'arduino';
  name: string;
  shortName: string;
  mcu: string;
  clockLabel: string;
  logicVoltage?: 5.0;
  adcBits?: 10 | 12;
  flashBytes: number;
  sramLabel: string;
  badge: string;
  paletteTagline: string;
  pcbColor: string;
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  usbKind: 'usb-b' | 'mini-usb' | 'micro-usb' | 'usb-c';
  usbZMm: number;
  pins: ComponentPinSpec[];
  headerBlocks: BoardHeaderBlock[];
  starterSketch: string;
}

export type WorkbenchBoardMeta =
  | ArduinoBoardMeta
  | Esp32BoardMeta
  | RaspberryPiBoardMeta
  | Stm32BoardMeta;

const PITCH = 2.54;
const HEADER_TOP_Y = 0.86;
const NANO_HEADER_TOP_Y = 0.54;

function buildBoardCoords(widthMm: number, depthMm: number) {
  return {
    x: (mmFromLeft: number) => (mmFromLeft - widthMm / 2) * UNO_SCALE,
    z: (mmFromTop: number) => (mmFromTop - depthMm / 2) * UNO_SCALE,
  };
}

/* ==================== 1. ARDUINO NANO (45.0 x 18.0 mm, 30 PINS) ==================== */
function buildNanoPins(): { pins: ComponentPinSpec[]; headerBlocks: BoardHeaderBlock[] } {
  const W = 45.0;
  const D = 18.0;
  const c = buildBoardCoords(W, D);
  const startX = 4.72; // 15 pins at 2.54mm = 35.56mm span centered across 45mm
  const topZ = 1.6;
  const botZ = 16.4;

  // Authentic Nano horizontal layout (Mini-USB on LEFT edge):
  // TOP row (Left -> Right): D12, D11, D10, D9, D8, D7, D6, D5, D4, D3, D2, GND, RST, RX0, TX1
  const topDefs: Array<Omit<ComponentPinSpec, 'position' | 'headerGroup'>> = [
    { id: 'D12', label: 'D12', silkscreen: 'D12', category: 'digital', avrPort: 'B', avrBit: 4, arduinoPinNumber: 12, description: 'Digital I/O · SPI MISO (PB4)' },
    { id: 'D11', label: 'D11 ~PWM', silkscreen: '~11', category: 'pwm', avrPort: 'B', avrBit: 3, arduinoPinNumber: 11, pwmTimer: 'OC2A', description: 'Digital I/O · PWM (OC2A) · SPI MOSI (PB3)' },
    { id: 'D10', label: 'D10 ~PWM', silkscreen: '~10', category: 'pwm', avrPort: 'B', avrBit: 2, arduinoPinNumber: 10, pwmTimer: 'OC1B', description: 'Digital I/O · 16-bit PWM (OC1B) · SPI SS (PB2)' },
    { id: 'D9', label: 'D9 ~PWM', silkscreen: '~9', category: 'pwm', avrPort: 'B', avrBit: 1, arduinoPinNumber: 9, pwmTimer: 'OC1A', description: 'Digital I/O · 16-bit PWM (OC1A) (PB1)' },
    { id: 'D8', label: 'D8', silkscreen: 'D8', category: 'digital', avrPort: 'B', avrBit: 0, arduinoPinNumber: 8, description: 'Digital I/O (PB0)' },
    { id: 'D7', label: 'D7', silkscreen: 'D7', category: 'digital', avrPort: 'D', avrBit: 7, arduinoPinNumber: 7, description: 'Digital I/O (PD7)' },
    { id: 'D6', label: 'D6 ~PWM', silkscreen: '~6', category: 'pwm', avrPort: 'D', avrBit: 6, arduinoPinNumber: 6, pwmTimer: 'OC0A', description: 'Digital I/O · PWM (OC0A) (PD6)' },
    { id: 'D5', label: 'D5 ~PWM', silkscreen: '~5', category: 'pwm', avrPort: 'D', avrBit: 5, arduinoPinNumber: 5, pwmTimer: 'OC0B', description: 'Digital I/O · PWM (OC0B) (PD5)' },
    { id: 'D4', label: 'D4', silkscreen: 'D4', category: 'digital', avrPort: 'D', avrBit: 4, arduinoPinNumber: 4, description: 'Digital I/O (PD4)' },
    { id: 'D3', label: 'D3 ~PWM', silkscreen: '~3', category: 'pwm', avrPort: 'D', avrBit: 3, arduinoPinNumber: 3, pwmTimer: 'OC2B', description: 'Digital I/O · PWM (OC2B) · INT1 (PD3)' },
    { id: 'D2', label: 'D2', silkscreen: 'D2', category: 'digital', avrPort: 'D', avrBit: 2, arduinoPinNumber: 2, description: 'Digital I/O · External Interrupt INT0 (PD2)' },
    { id: 'GND_TOP', label: 'GND', silkscreen: 'GND', category: 'ground', fixedVoltage: 0, description: 'Ground Reference (0V)' },
    { id: 'RESET_TOP', label: 'RST', silkscreen: 'RST', category: 'control', fixedVoltage: 5.0, description: 'Active-LOW Hardware Reset' },
    { id: 'D0', label: 'D0 / RX', silkscreen: 'RX0', category: 'comms', avrPort: 'D', avrBit: 0, arduinoPinNumber: 0, description: 'USART0 Serial Receive RX (PD0)' },
    { id: 'D1', label: 'D1 / TX', silkscreen: 'TX1', category: 'comms', avrPort: 'D', avrBit: 1, arduinoPinNumber: 1, description: 'USART0 Serial Transmit TX (PD1)' },
  ];

  // BOTTOM row (Left -> Right): D13, 3V3, AREF, A0..A7, 5V, RST, GND, VIN
  const botDefs: Array<Omit<ComponentPinSpec, 'position' | 'headerGroup'>> = [
    { id: 'D13', label: 'D13 / LED', silkscreen: 'D13', category: 'digital', avrPort: 'B', avrBit: 5, arduinoPinNumber: 13, description: 'Digital I/O · SPI SCK · Onboard LED (PB5)' },
    { id: '3V3', label: '3.3V', silkscreen: '3V3', category: 'power', fixedVoltage: 3.3, description: '3.3V Output from USB Bridge (~50 mA max)' },
    { id: 'AREF', label: 'AREF', silkscreen: 'REF', category: 'control', description: 'Analog Reference Input' },
    { id: 'A0', label: 'A0', silkscreen: 'A0', category: 'analog', avrPort: 'C', avrBit: 0, arduinoPinNumber: 14, adcChannel: 0, description: '10-bit ADC0 / Digital D14 (PC0)' },
    { id: 'A1', label: 'A1', silkscreen: 'A1', category: 'analog', avrPort: 'C', avrBit: 1, arduinoPinNumber: 15, adcChannel: 1, description: '10-bit ADC1 / Digital D15 (PC1)' },
    { id: 'A2', label: 'A2', silkscreen: 'A2', category: 'analog', avrPort: 'C', avrBit: 2, arduinoPinNumber: 16, adcChannel: 2, description: '10-bit ADC2 / Digital D16 (PC2)' },
    { id: 'A3', label: 'A3', silkscreen: 'A3', category: 'analog', avrPort: 'C', avrBit: 3, arduinoPinNumber: 17, adcChannel: 3, description: '10-bit ADC3 / Digital D17 (PC3)' },
    { id: 'A4', label: 'A4 / SDA', silkscreen: 'A4', category: 'analog', avrPort: 'C', avrBit: 4, arduinoPinNumber: 18, adcChannel: 4, description: '10-bit ADC4 / I2C SDA (PC4)' },
    { id: 'A5', label: 'A5 / SCL', silkscreen: 'A5', category: 'analog', avrPort: 'C', avrBit: 5, arduinoPinNumber: 19, adcChannel: 5, description: '10-bit ADC5 / I2C SCL (PC5)' },
    { id: 'A6', label: 'A6 (ADC ONLY)', silkscreen: 'A6', category: 'analog', inputOnly: true, adcChannel: 6, description: 'TQFP-32 Extra 10-bit Analog-Only Input (No digitalWrite/digitalRead!)' },
    { id: 'A7', label: 'A7 (ADC ONLY)', silkscreen: 'A7', category: 'analog', inputOnly: true, adcChannel: 7, description: 'TQFP-32 Extra 10-bit Analog-Only Input (No digitalWrite/digitalRead!)' },
    { id: '5V', label: '5V', silkscreen: '5V', category: 'power', fixedVoltage: 5.0, description: 'Regulated 5.0V Power Rail' },
    { id: 'RESET', label: 'RST', silkscreen: 'RST', category: 'control', fixedVoltage: 5.0, description: 'Active-LOW Hardware Reset' },
    { id: 'GND_PWR1', label: 'GND', silkscreen: 'GND', category: 'ground', fixedVoltage: 0, description: 'Ground Reference (0V)' },
    { id: 'VIN', label: 'VIN', silkscreen: 'VIN', category: 'power', fixedVoltage: 9.0, description: 'Unregulated 7–12V DC Input' },
  ];

  const pins: ComponentPinSpec[] = [
    ...topDefs.map((d, i) => ({
      ...d,
      headerGroup: 'digital-high' as const,
      position: [c.x(startX + i * PITCH), NANO_HEADER_TOP_Y, c.z(topZ)] as [number, number, number],
    })),
    ...botDefs.map((d, i) => ({
      ...d,
      headerGroup: d.category === 'analog' ? ('analog' as const) : ('power' as const),
      position: [c.x(startX + i * PITCH), NANO_HEADER_TOP_Y, c.z(botZ)] as [number, number, number],
    })),
  ];

  return {
    pins,
    headerBlocks: [
      { count: 15, startXMm: startX, zMm: topZ },
      { count: 15, startXMm: startX, zMm: botZ },
    ],
  };
}

/* ==================== 2. ARDUINO MEGA 2560 (101.5 x 53.3 mm) ==================== */
function buildMegaPins(): { pins: ComponentPinSpec[]; headerBlocks: BoardHeaderBlock[] } {
  const W = 101.5;
  const D = 53.3;
  const c = buildBoardCoords(W, D);
  const topZ = 2.54;
  const botZ = 50.8;

  // Offset left side of Mega matches Uno R3 exactly, then extends rightward with TX1-3/I2C, A8-A15, and double-row D22-D53!
  const xShift = (W - 68.6) / 2; // shift Uno local coords leftward so USB-B stays at left edge
  const baseUnoMapped: ComponentPinSpec[] = ARDUINO_UNO_PINS.map((p) => ({
    ...p,
    position: [p.position[0] - xShift * UNO_SCALE, HEADER_TOP_Y, p.position[2]] as [
      number,
      number,
      number,
    ],
  }));

  // Extended Top Comms Header (8 pins: D14/TX3 .. D21/SCL)
  const commStartX = 68.2;
  const commDefs: Array<Omit<ComponentPinSpec, 'position' | 'headerGroup'>> = [
    { id: 'D14', label: 'D14 / TX3', silkscreen: 'TX3', category: 'comms', description: 'Hardware UART3 TX (PJ1)' },
    { id: 'D15', label: 'D15 / RX3', silkscreen: 'RX3', category: 'comms', description: 'Hardware UART3 RX (PJ0)' },
    { id: 'D16', label: 'D16 / TX2', silkscreen: 'TX2', category: 'comms', description: 'Hardware UART2 TX (PH1)' },
    { id: 'D17', label: 'D17 / RX2', silkscreen: 'RX2', category: 'comms', description: 'Hardware UART2 RX (PH0)' },
    { id: 'D18', label: 'D18 / TX1', silkscreen: 'TX1', category: 'comms', description: 'Hardware UART1 TX · INT3 (PD3)' },
    { id: 'D19', label: 'D19 / RX1', silkscreen: 'RX1', category: 'comms', description: 'Hardware UART1 RX · INT2 (PD2)' },
    { id: 'D20', label: 'D20 / SDA', silkscreen: 'SDA', category: 'comms', description: 'Mega Hardware I2C SDA (10kΩ pull-up)' },
    { id: 'D21', label: 'D21 / SCL', silkscreen: 'SCL', category: 'comms', description: 'Mega Hardware I2C SCL (10kΩ pull-up)' },
  ];

  // Extended Bottom Analog Header (8 pins: A8..A15)
  const a8StartX = 68.2;
  const a8Defs: Array<Omit<ComponentPinSpec, 'position' | 'headerGroup'>> = Array.from(
    { length: 8 },
    (_, i) => ({
      id: `A${8 + i}`,
      label: `A${8 + i}`,
      silkscreen: `A${8 + i}`,
      category: 'analog' as const,
      description: `Mega 10-bit ADC Channel ${8 + i} / Digital D${62 + i}`,
    }),
  );

  // Iconic Double-Row Right-End Digital Header (D22–D53 key pins: 5V, D22..D52/SPI, GND)
  const endPins: ComponentPinSpec[] = [];
  const endStartZ = 6.0;
  const endCols = [94.8, 97.34];
  const endLabels: Array<[string, string, ComponentPinSpec['category'], string]> = [
    ['5V_END', '5V', 'power', '5.0V End Header Rail'],
    ['D22', '22', 'digital', 'Mega Extended GPIO D22 (PA0)'],
    ['D24', '24', 'digital', 'Mega Extended GPIO D24 (PA2)'],
    ['D28', '28', 'digital', 'Mega Extended GPIO D28 (PA6)'],
    ['D32', '32', 'digital', 'Mega Extended GPIO D32 (PC5)'],
    ['D36', '36', 'digital', 'Mega Extended GPIO D36 (PC1)'],
    ['D40', '40', 'digital', 'Mega Extended GPIO D40 (PG1)'],
    ['D44', '~44', 'pwm', 'Mega Extended PWM D44 (PL5)'],
    ['D46', '~46', 'pwm', 'Mega Extended PWM D46 (PL3)'],
    ['D50', 'MISO', 'comms', 'Mega Hardware SPI MISO (D50)'],
    ['D52', 'SCK', 'comms', 'Mega Hardware SPI SCK (D52)'],
    ['GND_END', 'GND', 'ground', 'Ground Reference (0V)'],
  ];
  endLabels.forEach(([id, silk, cat, desc], idx) => {
    endPins.push({
      id,
      label: id === '5V_END' ? '5V' : id === 'GND_END' ? 'GND' : `${id} (${silk})`,
      silkscreen: silk,
      category: cat,
      fixedVoltage: cat === 'power' ? 5.0 : cat === 'ground' ? 0 : undefined,
      description: desc,
      headerGroup: 'digital-high',
      position: [c.x(endCols[idx % 2]), HEADER_TOP_Y, c.z(endStartZ + idx * 3.5)] as [
        number,
        number,
        number,
      ],
    });
  });

  const pins: ComponentPinSpec[] = [
    ...baseUnoMapped,
    ...commDefs.map((d, i) => ({
      ...d,
      headerGroup: 'digital-low' as const,
      position: [c.x(commStartX + i * PITCH), HEADER_TOP_Y, c.z(topZ)] as [number, number, number],
    })),
    ...a8Defs.map((d, i) => ({
      ...d,
      headerGroup: 'analog' as const,
      position: [c.x(a8StartX + i * PITCH), HEADER_TOP_Y, c.z(botZ)] as [number, number, number],
    })),
    ...endPins,
  ];

  return {
    pins,
    headerBlocks: [
      { count: 10, startXMm: UNO_HEADER_BLOCKS.digitalHigh.startXMm, zMm: topZ },
      { count: 8, startXMm: UNO_HEADER_BLOCKS.digitalLow.startXMm, zMm: topZ },
      { count: 8, startXMm: commStartX, zMm: topZ },
      { count: 8, startXMm: UNO_HEADER_BLOCKS.power.startXMm, zMm: botZ },
      { count: 6, startXMm: UNO_HEADER_BLOCKS.analog.startXMm, zMm: botZ },
      { count: 8, startXMm: a8StartX, zMm: botZ },
      { count: 16, startXMm: 96.07, zMm: 6.0, vertical: true, dual: true },
    ],
  };
}

/* ==================== 3. ARDUINO LEONARDO & UNO R4 WIFI (UNO FOOTPRINT) ==================== */
function buildLeonardoPins(): ComponentPinSpec[] {
  return ARDUINO_UNO_PINS.map((p) => {
    if (p.id === 'D2') {
      return { ...p, label: 'D2 / SDA', description: 'Digital I/O · Hardware I2C SDA · INT1 (ATmega32U4)' };
    }
    if (p.id === 'D3') {
      return { ...p, label: 'D3 ~PWM / SCL', description: 'Digital I/O · PWM · Hardware I2C SCL · INT0 (ATmega32U4)' };
    }
    if (p.id === 'D13') {
      return { ...p, category: 'pwm', label: 'D13 ~PWM / LED', description: 'Digital I/O · PWM (Timer4) · Built-in LED (ATmega32U4)' };
    }
    if (p.id === 'D0') {
      return { ...p, label: 'D0 / RX1', description: 'Independent Hardware Serial1 RX (free from USB!)' };
    }
    if (p.id === 'D1') {
      return { ...p, label: 'D1 / TX1', description: 'Independent Hardware Serial1 TX (free from USB!)' };
    }
    return p;
  });
}

function buildUnoR4Pins(): ComponentPinSpec[] {
  return ARDUINO_UNO_PINS.map((p) => {
    const isGpio = p.category !== 'power' && p.category !== 'ground' && p.category !== 'control';
    const base: ComponentPinSpec = isGpio ? { ...p, maxCurrentMa: 8 } : p;
    if (p.id === 'A0') {
      return {
        ...base,
        label: 'A0 / 12-bit DAC',
        dacChannel: 1,
        description: '14-bit ADC0 + True 12-bit Analog DAC Output (RA4M1 · 8 mA max)',
      };
    }
    if (p.id === 'D4') {
      return { ...base, label: 'D4 / CANRX', description: 'Digital I/O (8 mA max!) · Hardware CAN Bus RX' };
    }
    if (p.id === 'D5') {
      return { ...base, label: 'D5 ~PWM / CANTX', description: 'Digital I/O · PWM · Hardware CAN Bus TX (8 mA max!)' };
    }
    if (p.id === 'VIN') {
      return { ...base, description: 'Wide-Input 6–24V Buck Regulator Supply' };
    }
    return base;
  });
}

const UNO_BLOCKS: BoardHeaderBlock[] = [
  { count: 10, startXMm: UNO_HEADER_BLOCKS.digitalHigh.startXMm, zMm: UNO_HEADER_BLOCKS.digitalHigh.zMm },
  { count: 8, startXMm: UNO_HEADER_BLOCKS.digitalLow.startXMm, zMm: UNO_HEADER_BLOCKS.digitalLow.zMm },
  { count: 8, startXMm: UNO_HEADER_BLOCKS.power.startXMm, zMm: UNO_HEADER_BLOCKS.power.zMm },
  { count: 6, startXMm: UNO_HEADER_BLOCKS.analog.startXMm, zMm: UNO_HEADER_BLOCKS.analog.zMm },
];

const nanoBuilt = buildNanoPins();
const megaBuilt = buildMegaPins();

export const ARDUINO_BOARD_CATALOG: Record<ArduinoOnlyBoardType, ArduinoBoardMeta> = {
  'arduino-uno-r3': {
    id: 'arduino-uno-r3',
    name: 'Arduino Uno R3',
    shortName: 'UNO R3',
    mcu: 'ATmega328P-PU (DIP-28)',
    clockLabel: '16 MHz',
    flashBytes: 32256,
    sramLabel: '2 KB SRAM',
    badge: 'CLASSIC 5V',
    paletteTagline: 'DIP-28 · 14 Digital (6 PWM) · 6 Analog · USB-B',
    pcbColor: '#007C84',
    widthMm: 68.6,
    depthMm: 53.4,
    thicknessMm: 1.6,
    usbKind: 'usb-b',
    usbZMm: 15.2,
    pins: ARDUINO_UNO_PINS,
    headerBlocks: UNO_BLOCKS,
    starterSketch: `// Arduino Uno R3 (ATmega328P @ 16 MHz)
// Wire your circuit on the 3D Breadboard & flash!

void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Uno R3 Ready!");
}

void loop() {
  digitalWrite(13, HIGH);
  delay(500);
  digitalWrite(13, LOW);
  delay(500);
}
`,
  },
  'arduino-nano': {
    id: 'arduino-nano',
    name: 'Arduino Nano',
    shortName: 'NANO',
    mcu: 'ATmega328P (TQFP-32)',
    clockLabel: '16 MHz',
    flashBytes: 30720,
    sramLabel: '2 KB SRAM',
    badge: 'COMPACT · A0–A7',
    paletteTagline: '45×18 mm · 30 Pins · Extra A6/A7 Analog · Mini-USB',
    pcbColor: '#0B4D7A',
    widthMm: 45.0,
    depthMm: 18.0,
    thicknessMm: 1.6,
    usbKind: 'mini-usb',
    usbZMm: 9.0,
    pins: nanoBuilt.pins,
    headerBlocks: nanoBuilt.headerBlocks,
    starterSketch: `// Arduino Nano (ATmega328P TQFP-32 @ 16 MHz)
// Compact 30-pin board with extra A6 & A7 analog inputs!

void setup() {
  pinMode(13, OUTPUT);
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Nano Boot OK!");
}

void loop() {
  digitalWrite(13, HIGH);
  analogWrite(9, 180);
  delay(400);
  digitalWrite(13, LOW);
  analogWrite(9, 40);
  delay(400);
}
`,
  },
  'arduino-mega-2560': {
    id: 'arduino-mega-2560',
    name: 'Arduino Mega 2560',
    shortName: 'MEGA 2560',
    mcu: 'ATmega2560 (TQFP-100)',
    clockLabel: '16 MHz',
    flashBytes: 253952,
    sramLabel: '8 KB SRAM',
    badge: '54 GPIO · 4 UART',
    paletteTagline: '101.5 mm · 15 PWM · 16 Analog · Extended D22–D53',
    pcbColor: '#006C7E',
    widthMm: 101.5,
    depthMm: 53.3,
    thicknessMm: 1.6,
    usbKind: 'usb-b',
    usbZMm: 15.2,
    pins: megaBuilt.pins,
    headerBlocks: megaBuilt.headerBlocks,
    starterSketch: `// Arduino Mega 2560 Rev3 (ATmega2560 · 256 KB Flash · 8 KB SRAM)
// 54 Digital I/O, 15 PWM, 16 Analog & 4 Hardware Serial UARTs!

void setup() {
  for (int p = 2; p <= 13; p++) {
    pinMode(p, OUTPUT);
  }
  Serial.begin(9600);
  Serial.println("Arduino Mega 2560 Ready (4 UARTs, 54 GPIO)");
}

void loop() {
  digitalWrite(13, HIGH);
  analogWrite(9, 200);
  analogWrite(10, 90);
  delay(450);
  digitalWrite(13, LOW);
  analogWrite(9, 40);
  analogWrite(10, 200);
  delay(450);
}
`,
  },
  'arduino-leonardo': {
    id: 'arduino-leonardo',
    name: 'Arduino Leonardo',
    shortName: 'LEONARDO',
    mcu: 'ATmega32U4 (Native USB)',
    clockLabel: '16 MHz',
    flashBytes: 28672,
    sramLabel: '2.5 KB SRAM',
    badge: 'NATIVE USB HID',
    paletteTagline: 'Micro-USB · Keyboard/Mouse HID · 7 PWM · Free Serial1',
    pcbColor: '#007A85',
    widthMm: 68.6,
    depthMm: 53.4,
    thicknessMm: 1.6,
    usbKind: 'micro-usb',
    usbZMm: 15.2,
    pins: buildLeonardoPins(),
    headerBlocks: UNO_BLOCKS,
    starterSketch: `// Arduino Leonardo (ATmega32U4 · Native USB HID)
// Hardware Serial1 on D0/D1 stays completely free from USB!

void setup() {
  pinMode(13, OUTPUT);
  pinMode(2, INPUT_PULLUP);
  Serial.begin(9600);
  Serial.println("Arduino Leonardo USB-HID Ready!");
}

void loop() {
  digitalWrite(13, HIGH);
  delay(350);
  digitalWrite(13, LOW);
  delay(350);
}
`,
  },
  'arduino-uno-r4-wifi': {
    id: 'arduino-uno-r4-wifi',
    name: 'Arduino Uno R4 WiFi',
    shortName: 'UNO R4 WIFI',
    mcu: 'Renesas RA4M1 + ESP32-S3',
    clockLabel: '48 MHz',
    flashBytes: 262144,
    sramLabel: '32 KB SRAM',
    badge: '12×8 MATRIX · WIFI',
    paletteTagline: 'USB-C · 12×8 LED Matrix · 12-bit DAC (A0) · Qwiic · 6–24V',
    pcbColor: '#00818A',
    widthMm: 68.6,
    depthMm: 53.4,
    thicknessMm: 1.6,
    usbKind: 'usb-c',
    usbZMm: 15.2,
    pins: buildUnoR4Pins(),
    headerBlocks: UNO_BLOCKS,
    starterSketch: `// Arduino Uno R4 WiFi (RA4M1 48 MHz + ESP32-S3 + 12x8 LED Matrix)
// Note: RA4M1 GPIO limit is 8 mA/pin (use 470Ω–1kΩ with external LEDs!)

void setup() {
  pinMode(13, OUTPUT);
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("Uno R4 WiFi (RA4M1 + ESP32-S3) Boot OK!");
}

void loop() {
  digitalWrite(13, HIGH);
  analogWrite(9, 160);
  delay(500);
  digitalWrite(13, LOW);
  analogWrite(9, 25);
  delay(500);
}
`,
  },
};

export const ARDUINO_BOARD_LIST: ArduinoBoardMeta[] = [
  ARDUINO_BOARD_CATALOG['arduino-uno-r3'],
  ARDUINO_BOARD_CATALOG['arduino-nano'],
  ARDUINO_BOARD_CATALOG['arduino-mega-2560'],
  ARDUINO_BOARD_CATALOG['arduino-leonardo'],
  ARDUINO_BOARD_CATALOG['arduino-uno-r4-wifi'],
];

export const ALL_BOARD_LIST: WorkbenchBoardMeta[] = [
  ...ARDUINO_BOARD_LIST,
  ...ESP32_BOARD_LIST,
  ...RASPBERRY_PI_BOARD_LIST,
  ...STM32_BOARD_LIST,
];

export function isAnyBoardId(id: string): id is WorkbenchBoardType {
  return (
    id in ARDUINO_BOARD_CATALOG ||
    id in ESP32_BOARD_CATALOG ||
    id in RASPBERRY_PI_BOARD_CATALOG ||
    id in STM32_BOARD_CATALOG
  );
}

export function getBoardMeta(boardType: WorkbenchBoardType): WorkbenchBoardMeta {
  if (isEsp32Board(boardType)) {
    return ESP32_BOARD_CATALOG[boardType];
  }
  if (isRaspberryPiBoard(boardType)) {
    return RASPBERRY_PI_BOARD_CATALOG[boardType];
  }
  if (isStm32Board(boardType)) {
    return STM32_BOARD_CATALOG[boardType];
  }
  return ARDUINO_BOARD_CATALOG[boardType];
}

export function getBoardPins(boardType: WorkbenchBoardType): ComponentPinSpec[] {
  return getBoardMeta(boardType).pins;
}
