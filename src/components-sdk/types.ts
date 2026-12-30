export type PinCategory = 'digital' | 'pwm' | 'analog' | 'power' | 'ground' | 'control' | 'comms';

export type AvrPortName = 'B' | 'C' | 'D';

export interface ComponentPinSpec {
  id: string;
  label: string;
  silkscreen: string;
  category: PinCategory;
  /** World-space position relative to component center (1 unit = 10mm) */
  position: [number, number, number];
  /** Header group identifier for visual clustering */
  headerGroup: 'digital-high' | 'digital-low' | 'power' | 'analog';
  /** ATmega328P port & bit mapping if GPIO-capable */
  avrPort?: AvrPortName;
  avrBit?: number;
  arduinoPinNumber?: number; // 0..13 for D0..D13, 14..19 for A0..A5
  /** Native ESP32 GPIO number (0..48) */
  gpioNum?: number;
  /** Hardware input-only pin (e.g., ESP32 GPIO34, 35, 36, 39 — no OUTPUT / no pull resistors!) */
  inputOnly?: boolean;
  /** ESP32 ADC peripheral bank (ADC1 is Wi-Fi safe; ADC2 conflicts with Wi-Fi on classic ESP32!) */
  adcUnit?: 1 | 2;
  /** Virtual ADC slider channel index (0..5) */
  adcChannel?: number;
  /** True hardware DAC channel (1 = GPIO25, 2 = GPIO26 on classic ESP32) */
  dacChannel?: 1 | 2;
  /** Hardware boot strapping pin warning note */
  strappingPin?: boolean;
  /** Selective 5V-tolerant (FT) digital pin on 3.3V MCUs like STM32 */
  fiveVoltTolerant?: boolean;
  /** Strict per-pin current limit in mA (e.g., 3 mA on STM32 PC13 backup domain) */
  maxCurrentMa?: number;
  pwmTimer?: 'OC0A' | 'OC0B' | 'OC1A' | 'OC1B' | 'OC2A' | 'OC2B';
  fixedVoltage?: number;
  description: string;
}

export interface ComponentSpec {
  id: string;
  name: string;
  shortName: string;
  version: string;
  category: 'microcontroller' | 'sbc' | 'sensor' | 'actuator' | 'passive' | 'breadboard';
  manufacturer: string;
  mcu: string;
  clockHz: number;
  operatingVoltage: number;
  /** Physical PCB dimensions in mm */
  dimensionsMm: {
    width: number;
    depth: number;
    thickness: number;
  };
  pins: ComponentPinSpec[];
}

export type PinModeState =
  | 'INPUT'
  | 'INPUT_PULLUP'
  | 'INPUT_PULLDOWN'
  | 'OUTPUT'
  | 'POWER'
  | 'GND'
  | 'ANALOG'
  | 'DAC';

export interface LivePinState {
  id: string;
  mode: PinModeState;
  digitalValue: 0 | 1;
  /** 0.0 to 1.0 effective duty cycle or normalized voltage */
  level: number;
  voltage: number;
  isPwmActive: boolean;
  pwmDuty: number; // 0..255
  forcedInput: boolean | null; // user-injected digital HIGH/LOW
}

export interface CpuSnapshot {
  running: boolean;
  cycles: number;
  pc: number;
  sp: number;
  sreg: number;
  ddrb: number;
  portb: number;
  pinb: number;
  ddrc: number;
  portc: number;
  pinc: number;
  ddrd: number;
  portd: number;
  pind: number;
  ledOn: boolean;
  ledL: number; // 0..1 brightness (supports PWM/fast blink)
  ledTx: number; // 0..1 glow decay
  ledRx: number; // 0..1 glow decay
  pins: Record<string, LivePinState>;
  analogInputs: number[]; // A0..A5 or ADC1 channels (0..logicVoltage)
  /** Active board electrical logic rail (5.0V for Arduino, 3.3V for ESP32) */
  logicVoltage?: number;
  /** Virtual Wi-Fi / Radio telemetry for ESP32 boards */
  wifiConnected?: boolean;
  wifiSsid?: string;
  wifiIp?: string;
  /** Live RGB NeoPixel state (ESP32-S3 GPIO48 / ESP32-C6 GPIO8) */
  rgbLed?: [number, number, number];
  /** Real-time hardware & electrical warnings (over-voltage >3.6V, input-only pin write, ADC2+Wi-Fi conflict, shorts) */
  hardwareWarnings?: string[];
}
