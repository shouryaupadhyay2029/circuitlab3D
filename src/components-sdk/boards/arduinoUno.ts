import type { ComponentPinSpec, ComponentSpec } from '../types';

/**
 * Dimensional scale: 1 Three.js world unit = 10 mm.
 * Arduino Uno R3 real PCB dimensions: 68.6 mm (X) x 53.4 mm (Z) x 1.6 mm (Y).
 * Coordinate origin (0, 0, 0) is the geometric center of the PCB top plane:
 *   X: -3.43 (left USB/DC edge) to +3.43 (right chamfered edge)
 *   Z: -2.67 (top digital header edge) to +2.67 (bottom power/analog header edge)
 *   Y: PCB bottom at -0.16, PCB top at 0.00, female header top socket at +0.85
 */
export const UNO_SCALE = 0.1; // 1 mm -> 0.1 world units
export const UNO_WIDTH_MM = 68.6;
export const UNO_DEPTH_MM = 53.4;
export const UNO_THICKNESS_MM = 1.6;

export const mmToX = (mmFromLeft: number) => (mmFromLeft - UNO_WIDTH_MM / 2) * UNO_SCALE;
export const mmToZ = (mmFromTop: number) => (mmFromTop - UNO_DEPTH_MM / 2) * UNO_SCALE;

const PITCH = 2.54; // Standard 0.1" (2.54mm) header pitch
const HEADER_TOP_Y = 0.86; // Top of female black header socket in world units

// Real Arduino Uno R3 header coordinates measured from left edge (0mm) and top edge (0mm):
// Top edge Z = 2.54mm from top border
// Digital High 10-pin header: SCL, SDA, AREF, GND, D13, D12, D11, D10, D9, D8
// D8 is at ~44.45mm from left edge, stepping leftward by 2.54mm
const TOP_HEADER_Z_MM = 2.54;
const BOT_HEADER_Z_MM = 50.8;

const digitalHighDefs: Array<{
  id: string;
  label: string;
  silkscreen: string;
  category: ComponentPinSpec['category'];
  avrPort?: 'B';
  avrBit?: number;
  arduinoPinNumber?: number;
  pwmTimer?: ComponentPinSpec['pwmTimer'];
  fixedVoltage?: number;
  description: string;
}> = [
  { id: 'SCL', label: 'SCL', silkscreen: 'SCL', category: 'comms', description: 'I2C Serial Clock (tied to A5)' },
  { id: 'SDA', label: 'SDA', silkscreen: 'SDA', category: 'comms', description: 'I2C Serial Data (tied to A4)' },
  { id: 'AREF', label: 'AREF', silkscreen: 'AREF', category: 'control', description: 'Analog Reference Voltage Input' },
  { id: 'GND_TOP', label: 'GND', silkscreen: 'GND', category: 'ground', fixedVoltage: 0, description: 'Ground Reference (0V)' },
  { id: 'D13', label: 'D13 / LED', silkscreen: '13', category: 'digital', avrPort: 'B', avrBit: 5, arduinoPinNumber: 13, description: 'Digital I/O · SPI SCK · Built-in LED (PB5)' },
  { id: 'D12', label: 'D12', silkscreen: '12', category: 'digital', avrPort: 'B', avrBit: 4, arduinoPinNumber: 12, description: 'Digital I/O · SPI MISO (PB4)' },
  { id: 'D11', label: 'D11 ~PWM', silkscreen: '~11', category: 'pwm', avrPort: 'B', avrBit: 3, arduinoPinNumber: 11, pwmTimer: 'OC2A', description: 'Digital I/O · 8-bit PWM (OC2A) · SPI MOSI (PB3)' },
  { id: 'D10', label: 'D10 ~PWM', silkscreen: '~10', category: 'pwm', avrPort: 'B', avrBit: 2, arduinoPinNumber: 10, pwmTimer: 'OC1B', description: 'Digital I/O · 16-bit PWM (OC1B) · SPI SS (PB2)' },
  { id: 'D9', label: 'D9 ~PWM', silkscreen: '~9', category: 'pwm', avrPort: 'B', avrBit: 1, arduinoPinNumber: 9, pwmTimer: 'OC1A', description: 'Digital I/O · 16-bit PWM (OC1A) (PB1)' },
  { id: 'D8', label: 'D8', silkscreen: '8', category: 'digital', avrPort: 'B', avrBit: 0, arduinoPinNumber: 8, description: 'Digital I/O · ICP1 (PB0)' },
];

// Authentic Arduino Uno quirk: gap between D8 and D7 is 4.064mm (0.16") instead of 2.54mm!
const digitalLowDefs: Array<{
  id: string;
  label: string;
  silkscreen: string;
  category: ComponentPinSpec['category'];
  avrPort: 'D';
  avrBit: number;
  arduinoPinNumber: number;
  pwmTimer?: ComponentPinSpec['pwmTimer'];
  description: string;
}> = [
  { id: 'D7', label: 'D7', silkscreen: '7', category: 'digital', avrPort: 'D', avrBit: 7, arduinoPinNumber: 7, description: 'Digital I/O · AIN1 (PD7)' },
  { id: 'D6', label: 'D6 ~PWM', silkscreen: '~6', category: 'pwm', avrPort: 'D', avrBit: 6, arduinoPinNumber: 6, pwmTimer: 'OC0A', description: 'Digital I/O · 8-bit PWM (OC0A) (PD6)' },
  { id: 'D5', label: 'D5 ~PWM', silkscreen: '~5', category: 'pwm', avrPort: 'D', avrBit: 5, arduinoPinNumber: 5, pwmTimer: 'OC0B', description: 'Digital I/O · 8-bit PWM (OC0B) (PD5)' },
  { id: 'D4', label: 'D4', silkscreen: '4', category: 'digital', avrPort: 'D', avrBit: 4, arduinoPinNumber: 4, description: 'Digital I/O · T0 / XCK (PD4)' },
  { id: 'D3', label: 'D3 ~PWM', silkscreen: '~3', category: 'pwm', avrPort: 'D', avrBit: 3, arduinoPinNumber: 3, pwmTimer: 'OC2B', description: 'Digital I/O · 8-bit PWM (OC2B) · INT1 (PD3)' },
  { id: 'D2', label: 'D2', silkscreen: '2', category: 'digital', avrPort: 'D', avrBit: 2, arduinoPinNumber: 2, description: 'Digital I/O · External Interrupt INT0 (PD2)' },
  { id: 'D1', label: 'D1 / TX', silkscreen: 'TX→1', category: 'comms', avrPort: 'D', avrBit: 1, arduinoPinNumber: 1, description: 'USART0 Serial Transmit TX (PD1)' },
  { id: 'D0', label: 'D0 / RX', silkscreen: 'RX←0', category: 'comms', avrPort: 'D', avrBit: 0, arduinoPinNumber: 0, description: 'USART0 Serial Receive RX (PD0)' },
];

const powerDefs: Array<{
  id: string;
  label: string;
  silkscreen: string;
  category: ComponentPinSpec['category'];
  fixedVoltage?: number;
  description: string;
}> = [
  { id: 'NC', label: 'NC', silkscreen: '', category: 'control', description: 'Not Connected (reserved)' },
  { id: 'IOREF', label: 'IOREF', silkscreen: 'IOREF', category: 'power', fixedVoltage: 5.0, description: 'I/O Logic Reference Voltage (5.0V)' },
  { id: 'RESET', label: 'RESET', silkscreen: 'RESET', category: 'control', fixedVoltage: 5.0, description: 'Active-LOW Reset Line (PC6)' },
  { id: '3V3', label: '3.3V', silkscreen: '3.3V', category: 'power', fixedVoltage: 3.3, description: '3.3V Regulated Power Rail (50mA max)' },
  { id: '5V', label: '5V', silkscreen: '5V', category: 'power', fixedVoltage: 5.0, description: '5.0V Regulated Power Rail' },
  { id: 'GND_PWR1', label: 'GND', silkscreen: 'GND', category: 'ground', fixedVoltage: 0, description: 'Ground Reference (0V)' },
  { id: 'GND_PWR2', label: 'GND', silkscreen: 'GND', category: 'ground', fixedVoltage: 0, description: 'Ground Reference (0V)' },
  { id: 'VIN', label: 'VIN', silkscreen: 'Vin', category: 'power', fixedVoltage: 9.0, description: 'Unregulated Input Voltage (7–12V)' },
];

const analogDefs: Array<{
  id: string;
  label: string;
  silkscreen: string;
  avrBit: number;
  arduinoPinNumber: number;
  description: string;
}> = [
  { id: 'A0', label: 'A0', silkscreen: 'A0', avrBit: 0, arduinoPinNumber: 14, description: '10-bit ADC Channel 0 / Digital D14 (PC0)' },
  { id: 'A1', label: 'A1', silkscreen: 'A1', avrBit: 1, arduinoPinNumber: 15, description: '10-bit ADC Channel 1 / Digital D15 (PC1)' },
  { id: 'A2', label: 'A2', silkscreen: 'A2', avrBit: 2, arduinoPinNumber: 16, description: '10-bit ADC Channel 2 / Digital D16 (PC2)' },
  { id: 'A3', label: 'A3', silkscreen: 'A3', avrBit: 3, arduinoPinNumber: 17, description: '10-bit ADC Channel 3 / Digital D17 (PC3)' },
  { id: 'A4', label: 'A4 / SDA', silkscreen: 'A4', avrBit: 4, arduinoPinNumber: 18, description: '10-bit ADC Channel 4 / I2C SDA (PC4)' },
  { id: 'A5', label: 'A5 / SCL', silkscreen: 'A5', avrBit: 5, arduinoPinNumber: 19, description: '10-bit ADC Channel 5 / I2C SCL (PC5)' },
];

// Real X start positions in mm from left edge of PCB
const DIG_HIGH_START_X = 19.05; // SCL starts here, D8 ends at 19.05 + 9*2.54 = 41.91
const DIG_LOW_START_X = 45.97;  // D7 starts after 4.06mm gap, D0 ends at 63.75
const PWR_START_X = 28.19;      // 8-pin power header
const ANALOG_START_X = 51.05;   // 6-pin analog header (2.54mm + 2.54mm spacing after Vin)

export const ARDUINO_UNO_PINS: ComponentPinSpec[] = [
  ...digitalHighDefs.map((d, i) => ({
    ...d,
    headerGroup: 'digital-high' as const,
    position: [mmToX(DIG_HIGH_START_X + i * PITCH), HEADER_TOP_Y, mmToZ(TOP_HEADER_Z_MM)] as [number, number, number],
  })),
  ...digitalLowDefs.map((d, i) => ({
    ...d,
    headerGroup: 'digital-low' as const,
    position: [mmToX(DIG_LOW_START_X + i * PITCH), HEADER_TOP_Y, mmToZ(TOP_HEADER_Z_MM)] as [number, number, number],
  })),
  ...powerDefs.map((d, i) => ({
    ...d,
    headerGroup: 'power' as const,
    position: [mmToX(PWR_START_X + i * PITCH), HEADER_TOP_Y, mmToZ(BOT_HEADER_Z_MM)] as [number, number, number],
  })),
  ...analogDefs.map((d, i) => ({
    ...d,
    category: 'analog' as const,
    avrPort: 'C' as const,
    headerGroup: 'analog' as const,
    position: [mmToX(ANALOG_START_X + i * PITCH), HEADER_TOP_Y, mmToZ(BOT_HEADER_Z_MM)] as [number, number, number],
  })),
];

export const ARDUINO_UNO_SPEC: ComponentSpec = {
  id: 'arduino-uno-r3',
  name: 'Arduino Uno Rev3',
  shortName: 'UNO R3',
  version: 'Rev3 · DIP-28',
  category: 'microcontroller',
  manufacturer: 'Arduino / ATmega328P',
  mcu: 'ATmega328P-PU (8-bit AVR RISC)',
  clockHz: 16_000_000,
  operatingVoltage: 5.0,
  dimensionsMm: {
    width: UNO_WIDTH_MM,
    depth: UNO_DEPTH_MM,
    thickness: UNO_THICKNESS_MM,
  },
  pins: ARDUINO_UNO_PINS,
};

export const HEADER_BLOCKS = {
  digitalHigh: {
    count: 10,
    startXMm: DIG_HIGH_START_X,
    zMm: TOP_HEADER_Z_MM,
  },
  digitalLow: {
    count: 8,
    startXMm: DIG_LOW_START_X,
    zMm: TOP_HEADER_Z_MM,
  },
  power: {
    count: 8,
    startXMm: PWR_START_X,
    zMm: BOT_HEADER_Z_MM,
  },
  analog: {
    count: 6,
    startXMm: ANALOG_START_X,
    zMm: BOT_HEADER_Z_MM,
  },
};
