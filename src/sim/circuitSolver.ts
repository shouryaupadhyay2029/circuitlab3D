import { ARDUINO_UNO_PINS } from '../components-sdk/boards/arduinoUno';
import { BREADBOARD_HOLE_MAP } from '../components-sdk/breadboard';
import type { ComponentPinSpec } from '../components-sdk/types';

export type LedColorName = 'red' | 'green' | 'amber' | 'blue' | 'white';

export const LED_COLOR_SPECS: Record<
  LedColorName,
  { hex: string; forwardV: number; label: string }
> = {
  red: { hex: '#FF3B30', forwardV: 1.9, label: 'Red 5mm' },
  green: { hex: '#22E57A', forwardV: 2.1, label: 'Green 5mm' },
  amber: { hex: '#FF9B1A', forwardV: 2.0, label: 'Amber 5mm' },
  blue: { hex: '#38BDF8', forwardV: 2.8, label: 'Blue 5mm' },
  white: { hex: '#F1F5F9', forwardV: 2.9, label: 'White 5mm' },
};

export interface PlacedLed {
  id: string;
  kind: 'led';
  color: LedColorName;
  anodeHoleId: string; // e.g., "BB:g8"
  cathodeHoleId: string; // e.g., "BB:g9"
}

export interface PlacedResistor {
  id: string;
  kind: 'resistor';
  ohms: number; // 220, 330, 1000, 10000
  holeAId: string;
  holeBId: string;
}

export interface PlacedPushbutton {
  id: string;
  kind: 'button';
  /** Straddles center trench: topLeft (e, col), topRight (e, col+2), botLeft (f, col), botRight (f, col+2) */
  col: number; // left pin column (1..28)
  pressed: boolean;
  latched?: boolean;
}

export interface PlacedPotentiometer {
  id: string;
  kind: 'potentiometer';
  /** 3 consecutive top-strip columns: col (End A / VCC), col+1 (Wiper / OUT), col+2 (End B / GND) */
  col: number; // 1..28
  totalOhms: number; // default 10000 (10kΩ)
  /** Knob rotation from 0.0 (CCW / GND) to 1.0 (CW / VCC) */
  position: number;
}

export interface PlacedLdr {
  id: string;
  kind: 'ldr';
  holeAId: string;
  holeBId: string;
  /** Ambient light intensity from 0.0 (Pitch Dark = 100kΩ) to 1.0 (Bright Sun = 500Ω) */
  lightLevel: number;
}

export interface PlacedPir {
  id: string;
  kind: 'pir';
  /** 3 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (OUT 3.3V digital), col+2 (GND) */
  col: number; // 1..28
  motionDetected: boolean;
}

export interface PlacedUltrasonic {
  id: string;
  kind: 'ultrasonic';
  /** 4 consecutive top-strip columns: col (VCC 5V), col+1 (TRIG), col+2 (ECHO 5V), col+3 (GND) */
  col: number; // 1..27
  /** Simulated target distance in cm (2..400 cm) */
  distanceCm: number;
  /** Manual sonar ping test toggle (drives ECHO HIGH 5V when powered) */
  pingActive?: boolean;
}

export interface PlacedDht22 {
  id: string;
  kind: 'dht22';
  /** 4 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (DATA 1-Wire), col+2 (NC), col+3 (GND) */
  col: number; // 1..27
  /** Ambient temperature in Celsius (-40..80 °C) */
  temperatureC: number;
  /** Relative humidity percentage (0..100 %RH) */
  humidityPct: number;
}

export interface PlacedMq2 {
  id: string;
  kind: 'mq2';
  /** 4 consecutive top-strip columns: col (VCC 5V), col+1 (GND), col+2 (DO active-LOW alarm), col+3 (AO analog) */
  col: number; // 1..27
  /** Simulated LPG / smoke concentration in ppm (0..1000 ppm) */
  gasPpm: number;
  /** LM393 comparator alarm threshold in ppm (default 300 ppm) */
  thresholdPpm: number;
}

export interface PlacedMpu6050 {
  id: string;
  kind: 'mpu6050';
  /** 4 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (GND), col+2 (SCL I2C), col+3 (SDA I2C) */
  col: number; // 1..27
  /** Pitch tilt angle in degrees (-90..+90°) */
  pitchDeg: number;
  /** Roll tilt angle in degrees (-90..+90°) */
  rollDeg: number;
}

export interface PlacedSoil {
  id: string;
  kind: 'soil';
  /** 3 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (GND), col+2 (AOUT analog) */
  col: number; // 1..28
  /** Simulated soil moisture percentage (0% bone dry -> 100% wet) */
  moisturePct: number;
}

export interface PlacedSound {
  id: string;
  kind: 'sound';
  /** 4 consecutive top-strip columns: col (AO analog), col+1 (GND), col+2 (VCC 3.3–5V), col+3 (DO digital trigger) */
  col: number; // 1..27
  /** Ambient sound level in dB (30 dB quiet -> 110 dB loud clap) */
  soundDb: number;
  /** LM393 digital trigger threshold in dB (default 75 dB) */
  thresholdDb: number;
}

export interface PlacedIr {
  id: string;
  kind: 'ir';
  /** 4 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (GND), col+2 (DO active-LOW obstacle), col+3 (AO analog) */
  col: number; // 1..27
  /** Surface IR reflectance percentage (0% matte black / open space -> 100% close bright white obstacle) */
  reflectancePct: number;
  /** LM393 comparator detection threshold % (default 50%) */
  thresholdPct: number;
}

export interface PlacedBmp280 {
  id: string;
  kind: 'bmp280';
  /** 4 consecutive top-strip columns: col (VCC 3.3–5V), col+1 (GND), col+2 (SCL I2C), col+3 (SDA I2C) */
  col: number; // 1..27
  /** Barometric pressure in hPa (850..1080 hPa; 1013.25 = sea level) */
  pressureHpa: number;
  /** Ambient temperature in Celsius (-10..60 °C) */
  temperatureC: number;
}

export interface PlacedServo {
  id: string;
  kind: 'servo';
  /** 3 consecutive top-strip columns: col (SIG PWM), col+1 (VCC 5V), col+2 (GND) */
  col: number; // 1..28
  /** Target shaft angle in degrees (0..180°) */
  angleDeg: number;
}

export interface PlacedBuzzer {
  id: string;
  kind: 'buzzer';
  /** Polarized bottom-strip leads: holePosId (+ Anode), holeNegId (− Cathode) */
  holePosId: string;
  holeNegId: string;
  /** Piezo resonant frequency in Hz (1000..4000 Hz) */
  freqHz: number;
  /** Manual bench test beep toggle */
  manualTest?: boolean;
}

export interface PlacedRelay {
  id: string;
  kind: 'relay';
  /** Top strip: col (VCC 5V), col+1 (GND), col+2 (IN); Bottom strip: col (NO), col+1 (COM), col+2 (NC) */
  col: number; // 1..28
  /** Manual bench test coil toggle */
  manualEnergized?: boolean;
}

export interface PlacedOled {
  id: string;
  kind: 'oled';
  /** 4 consecutive top-strip columns: col (GND), col+1 (VCC 3.3–5V), col+2 (SCL), col+3 (SDA) */
  col: number; // 1..27
  /** Yellow top status line (16 chars) */
  line1: string;
  /** Electric cyan main telemetry line */
  line2: string;
  /** Allow glowing screen preview even before wiring VCC/GND */
  previewOn?: boolean;
}

export interface PlacedSevenSeg {
  id: string;
  kind: 'sevenseg';
  /** 4 consecutive top-strip columns: col (B0), col+1 (B1), col+2 (B2), col+3 (GND) */
  col: number; // 1..27
  /** Displayed digit (0..9) */
  digit: number;
  /** Decimal point LED state */
  dp?: boolean;
}

export type NeoPixelMode = 'rainbow' | 'chase' | 'solid' | 'off';

export interface PlacedNeoPixel {
  id: string;
  kind: 'neopixel';
  /** 3 consecutive top-strip columns: col (VCC 5V), col+1 (DIN), col+2 (GND) */
  col: number; // 1..28
  mode: NeoPixelMode;
  colorHex: string;
  brightness: number; // 0.1..1.0
}

export type BreadboardPart =
  | PlacedLed
  | PlacedResistor
  | PlacedPushbutton
  | PlacedPotentiometer
  | PlacedLdr
  | PlacedPir
  | PlacedUltrasonic
  | PlacedDht22
  | PlacedMq2
  | PlacedMpu6050
  | PlacedSoil
  | PlacedSound
  | PlacedIr
  | PlacedBmp280
  | PlacedServo
  | PlacedBuzzer
  | PlacedRelay
  | PlacedOled
  | PlacedSevenSeg
  | PlacedNeoPixel;

/** Realistic GL5528 CdS photoresistor curve: Dark (0) = 100 kΩ, Office (0.5) ≈ 7.1 kΩ, Bright Sun (1) = 500 Ω */
export function computeLdrOhms(lightLevel: number): number {
  const clamped = Math.max(0, Math.min(1, lightLevel));
  return Math.round(500 * Math.pow(200, 1 - clamped));
}

/** HC-SR04 round-trip sonar echo pulse duration in microseconds (343 m/s -> 58.2 µs/cm) */
export function computeUltrasonicEchoUs(distanceCm: number): number {
  const clamped = Math.max(2, Math.min(400, distanceCm));
  return Math.round(clamped * 58.2);
}

/** MQ-2 SnO2 gas sensor analog output voltage: ~0.35V clean air (0 ppm) -> ~4.50V dense smoke (1000 ppm) */
export function computeMq2AnalogVolts(gasPpm: number, supplyV = 5.0): number {
  const norm = Math.max(0, Math.min(1, gasPpm / 1000));
  const maxV = Math.max(0.5, Math.min(4.5, supplyV - 0.3));
  return Number((0.35 + (maxV - 0.35) * Math.pow(norm, 0.78)).toFixed(2));
}

/** Capacitive Soil Moisture v1.2 authentic inverted curve: 0% dry air ≈ 2.95V -> 100% wet soil ≈ 1.15V */
export function computeSoilMoistureVolts(moisturePct: number, supplyV = 3.3): number {
  const pct = Math.max(0, Math.min(100, moisturePct)) / 100;
  const regV = Math.min(3.3, Math.max(2.5, supplyV));
  const dryV = regV * 0.895; // ~2.95V
  const wetV = regV * 0.348; // ~1.15V
  return Number((dryV - (dryV - wetV) * pct).toFixed(2));
}

/** KY-037 amplified electret mic envelope: 30 dB quiet ≈ 0.35V -> 110 dB loud clap ≈ 0.9*VCC */
export function computeSoundAnalogVolts(soundDb: number, supplyV = 5.0): number {
  const norm = Math.max(0, Math.min(1, (soundDb - 30) / 80));
  const maxV = Math.max(1.0, supplyV * 0.9);
  return Number((0.35 + (maxV - 0.35) * Math.pow(norm, 1.15)).toFixed(2));
}

/** TCRT5000 reflective IR phototransistor analog output: 0% black/open ≈ 0.95*VCC -> 100% close reflective obstacle ≈ 0.25V */
export function computeIrAnalogVolts(reflectancePct: number, supplyV = 5.0): number {
  const norm = Math.max(0, Math.min(1, reflectancePct / 100));
  const highV = Math.max(0.8, supplyV * 0.95);
  const lowV = 0.25;
  return Number((highV - (highV - lowV) * Math.pow(norm, 0.9)).toFixed(2));
}

/** International Standard Atmosphere barometric altitude formula (1013.25 hPa = 0 m sea level) */
export function computeBmp280AltitudeM(pressureHpa: number): number {
  const p = Math.max(300, Math.min(1100, pressureHpa));
  return Math.round(44330 * (1 - Math.pow(p / 1013.25, 0.1903)));
}

export interface UniversalWire {
  id: string;
  fromId: string; // Arduino pin id ("D13", "5V", "GND_PWR1") OR breadboard hole ("BB:a8", "BB:top+:1")
  toId: string;
  color: string;
}

export interface LedElectricalState {
  id: string;
  anodeV: number;
  cathodeV: number;
  currentMa: number;
  brightness: number; // 0..1
  overcurrent: boolean;
}

export interface ActuatorElectricalState {
  id: string;
  kind: 'servo' | 'buzzer' | 'relay' | 'oled' | 'sevenseg' | 'neopixel';
  powered: boolean;
  active: boolean;
  angleDeg?: number;
  voltageDiff?: number;
  energized?: boolean;
  digit?: number;
  freqHz?: number;
}

export interface CircuitSolveOptions {
  /** Logic voltage rail (5.0V for Arduino AVR, 3.3V for ESP32 / Pi / STM32) */
  logicVoltage?: number;
  /** Internal pull-up/pull-down resistor value (~30kΩ AVR, ~45kΩ ESP32, ~50kΩ Pi) */
  pullUpOhms?: number;
  /** Pin IDs configured with internal INPUT_PULLDOWN (~45kΩ to GND) */
  pullDownPins?: Set<string>;
  /** Whether the PCB physically ties SDA↔A4 and SCL↔A5 (true on Uno R3/Nano/R4, false on Leonardo/Mega/ESP32/Pi/STM32) */
  hasUnoI2cTie?: boolean;
  /** Optional custom physical I2C pin ties: [sdaPin, sdaTarget, sclPin, sclTarget] (e.g. Leonardo D2/D3, Mega D20/D21) */
  i2cTiePair?: [string, string, string, string];
}

export interface CircuitSolveResult {
  nodeVoltages: Map<string, number>;
  ledStates: Record<string, LedElectricalState>;
  actuatorStates: Record<string, ActuatorElectricalState>;
  /** Resolved voltage for any board pin ID driven by external circuit */
  arduinoInputVoltages: Map<string, number>;
  /** Detected direct rail-to-rail / rail-to-GND short circuits */
  shortCircuits: string[];
  /** Detected 3.3V GPIO over-voltage faults (e.g., wiring 5V directly into an ESP32 GPIO!) */
  overvoltageWarnings: string[];
}

/** Resolves any endpoint ID (Arduino pin or Breadboard hole) to its base electrical bus ID */
export function endpointToBaseNode(endpointId: string): string {
  if (endpointId.startsWith('BB:')) {
    const hole = BREADBOARD_HOLE_MAP.get(endpointId);
    return hole ? hole.netId : endpointId;
  }
  return `UNO:${endpointId}`;
}

/**
 * Fast DC/PWM Resistor-Aware Nodal Circuit Solver.
 * Merges equipotential nodes (wires, breadboard strips, closed pushbuttons),
 * solves resistive dividers & pull-ups via Gauss-Seidel relaxation,
 * and computes realistic forward current & over-current state for every 3D LED.
 */
export function solveCircuit(
  arduinoDrivers: Map<string, number>, // Board pinId -> driven voltage (POWER, GND, OUTPUT/PWM/DAC)
  wires: UniversalWire[],
  parts: BreadboardPart[],
  pullUpPins: Set<string> = new Set(), // Pin IDs configured with INPUT_PULLUP
  boardPins: ComponentPinSpec[] = ARDUINO_UNO_PINS,
  options: CircuitSolveOptions = {},
): CircuitSolveResult {
  const logicVoltage = options.logicVoltage ?? 5.0;
  const pullUpOhms = options.pullUpOhms ?? (logicVoltage < 4.0 ? 45000 : 35000);
  const pullDownPins = options.pullDownPins ?? new Set<string>();
  const hasUnoI2cTie = options.hasUnoI2cTie ?? (logicVoltage >= 4.5 && boardPins.some((p) => p.id === 'SDA') && boardPins.some((p) => p.id === 'A4'));

  // 1. Disjoint-Set (Union-Find) for ideal conductive nets (wires + closed switches + tied GND/power)
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let cur = x;
    while (cur !== r) {
      const nxt = parent.get(cur)!;
      parent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const unite = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  // All board GND pins are internally connected on the PCB
  const gndIds = boardPins.filter((p) => p.category === 'ground').map((p) => `UNO:${p.id}`);
  for (let i = 1; i < gndIds.length; i++) unite(gndIds[0], gndIds[i]);

  // Board-accurate PCB I2C pin continuity (Uno/Nano/R4: SDA↔A4 & SCL↔A5; Leonardo: SDA↔D2 & SCL↔D3; Mega: SDA↔D20 & SCL↔D21)
  if (options.i2cTiePair) {
    const [a1, a2, b1, b2] = options.i2cTiePair;
    if (boardPins.some((p) => p.id === a1) && boardPins.some((p) => p.id === a2)) {
      unite(`UNO:${a1}`, `UNO:${a2}`);
    }
    if (boardPins.some((p) => p.id === b1) && boardPins.some((p) => p.id === b2)) {
      unite(`UNO:${b1}`, `UNO:${b2}`);
    }
  } else if (hasUnoI2cTie) {
    unite('UNO:SDA', 'UNO:A4');
    unite('UNO:SCL', 'UNO:A5');
  }

  // Register all wires
  for (const w of wires) {
    unite(endpointToBaseNode(w.fromId), endpointToBaseNode(w.toId));
  }

  // Register pushbuttons:
  // Authentic 4-pin tactile switch: top-left & bot-left (e{col}, f{col}) are ALWAYS bridged internally;
  // top-right & bot-right (e{col+2}, f{col+2}) are ALWAYS bridged internally;
  // when PRESSED, left & right sides short together!
  for (const p of parts) {
    if (p.kind === 'button') {
      const leftTop = `NET_BB:T_${p.col}`;
      const leftBot = `NET_BB:B_${p.col}`;
      const rightTop = `NET_BB:T_${p.col + 2}`;
      const rightBot = `NET_BB:B_${p.col + 2}`;
      unite(leftTop, leftBot);
      unite(rightTop, rightBot);
      if (p.pressed || p.latched) {
        unite(leftTop, rightTop);
      }
    }
  }

  // 2. Identify fixed-voltage driven nets from Arduino Uno (and detect rail-to-GND shorts)
  const fixedVoltage = new Map<string, number>();
  const shortCircuits: string[] = [];
  for (const [pinId, volts] of arduinoDrivers.entries()) {
    const root = find(`UNO:${pinId}`);
    if (!fixedVoltage.has(root)) {
      fixedVoltage.set(root, volts);
    } else {
      const prevV = fixedVoltage.get(root)!;
      if (Math.abs(prevV - volts) >= 1.5) {
        shortCircuits.push(`Short circuit on ${pinId} (${prevV.toFixed(1)}V ↔ ${volts.toFixed(1)}V)`);
        // Preserve 0V GND as dominant reference on a direct rail-to-GND short
        if (volts === 0 || prevV === 0) {
          fixedVoltage.set(root, 0);
        }
      } else if (volts > prevV) {
        fixedVoltage.set(root, volts);
      }
    }
  }

  // 3. Collect resistive & diode conductances between merged nets
  interface ConductiveEdge {
    u: string;
    v: string;
    conductance: number; // 1 / ohms
    voltageDrop?: number; // for forward-biased LEDs
  }

  const edges: ConductiveEdge[] = [];
  const allNets = new Set<string>(parent.keys());

  // Register internal MCU pull-up resistors (35kΩ to 5V on AVR; 45kΩ to 3.3V on ESP32)
  const logicRailPin =
    logicVoltage < 4.0
      ? (boardPins.find((p) => p.id === '3V3')?.id ?? '3V3')
      : (boardPins.find((p) => p.id === '5V')?.id ?? '5V');
  const vccRoot = find(`UNO:${logicRailPin}`);
  if (!fixedVoltage.has(vccRoot)) {
    fixedVoltage.set(vccRoot, logicVoltage);
  }
  if (pullUpPins.size > 0) {
    allNets.add(vccRoot);
    for (const pinId of pullUpPins) {
      const pinRoot = find(`UNO:${pinId}`);
      allNets.add(pinRoot);
      if (pinRoot !== vccRoot) {
        edges.push({ u: vccRoot, v: pinRoot, conductance: 1 / pullUpOhms });
      }
    }
  }

  // Register internal ESP32 ~45kΩ pull-down resistors for any INPUT_PULLDOWN pins
  if (pullDownPins.size > 0) {
    const gndRoot = find(gndIds[0] ?? 'UNO:GND');
    if (!fixedVoltage.has(gndRoot)) {
      fixedVoltage.set(gndRoot, 0);
    }
    allNets.add(gndRoot);
    for (const pinId of pullDownPins) {
      const pinRoot = find(`UNO:${pinId}`);
      allNets.add(pinRoot);
      if (pinRoot !== gndRoot) {
        edges.push({ u: gndRoot, v: pinRoot, conductance: 1 / pullUpOhms });
      }
    }
  }

  for (const p of parts) {
    if (p.kind === 'resistor') {
      const u = find(endpointToBaseNode(p.holeAId));
      const v = find(endpointToBaseNode(p.holeBId));
      allNets.add(u);
      allNets.add(v);
      if (u !== v) {
        edges.push({ u, v, conductance: 1 / Math.max(1, p.ohms) });
      }
    } else if (p.kind === 'led') {
      const a = find(endpointToBaseNode(p.anodeHoleId));
      const c = find(endpointToBaseNode(p.cathodeHoleId));
      allNets.add(a);
      allNets.add(c);
    } else if (p.kind === 'potentiometer') {
      // Real 3-terminal voltage divider: End A (col) <-> Wiper (col+1) <-> End B (col+2)
      const endA = find(`NET_BB:T_${p.col}`);
      const wiper = find(`NET_BB:T_${p.col + 1}`);
      const endB = find(`NET_BB:T_${p.col + 2}`);
      allNets.add(endA);
      allNets.add(wiper);
      allNets.add(endB);
      const pos = Math.max(0, Math.min(1, p.position));
      const total = Math.max(100, p.totalOhms);
      const rTop = Math.max(10, total * (1 - pos));
      const rBot = Math.max(10, total * pos);
      if (endA !== wiper) edges.push({ u: endA, v: wiper, conductance: 1 / rTop });
      if (wiper !== endB) edges.push({ u: wiper, v: endB, conductance: 1 / rBot });
    } else if (p.kind === 'ldr') {
      // Real GL5528 CdS Light-Dependent Resistor (100kΩ dark -> 500Ω bright)
      const u = find(endpointToBaseNode(p.holeAId));
      const v = find(endpointToBaseNode(p.holeBId));
      allNets.add(u);
      allNets.add(v);
      if (u !== v) {
        edges.push({ u, v, conductance: 1 / computeLdrOhms(p.lightLevel) });
      }
    } else if (p.kind === 'pir') {
      // Real HC-SR501 PIR Sensor: requires VCC - GND >= 3.0V; drives OUT via BISS0001 1kΩ stage (3.3V HIGH / 0V LOW)
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const outRoot = find(`NET_BB:T_${p.col + 1}`);
      const gndRoot = find(`NET_BB:T_${p.col + 2}`);
      allNets.add(vccRoot);
      allNets.add(outRoot);
      allNets.add(gndRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const srcNode = `VIRT_PIR_SRC:${p.id}`;
        fixedVoltage.set(srcNode, p.motionDetected ? 3.3 : 0.0);
        allNets.add(srcNode);
        edges.push({ u: srcNode, v: outRoot, conductance: 1 / 1000 });
      }
    } else if (p.kind === 'ultrasonic') {
      // Real HC-SR04 Ultrasonic Sensor: 5V nominal (VCC - GND >= 4.2V), TRIG 100kΩ pull-down, ECHO driven in Pass 2!
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const trigRoot = find(`NET_BB:T_${p.col + 1}`);
      const echoRoot = find(`NET_BB:T_${p.col + 2}`);
      const gndRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(trigRoot);
      allNets.add(echoRoot);
      allNets.add(gndRoot);
      if (trigRoot !== gndRoot) {
        edges.push({ u: trigRoot, v: gndRoot, conductance: 1 / 100000 });
      }
    } else if (p.kind === 'dht22') {
      // Real DHT22 (AM2302) 1-Wire Sensor: 3.3V–5.5V supply, internal 10kΩ open-drain pull-up on DATA
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const dataRoot = find(`NET_BB:T_${p.col + 1}`);
      const ncRoot = find(`NET_BB:T_${p.col + 2}`);
      const gndRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(dataRoot);
      allNets.add(ncRoot);
      allNets.add(gndRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered && vccRoot !== dataRoot) {
        edges.push({ u: vccRoot, v: dataRoot, conductance: 1 / 10000 });
      }
    } else if (p.kind === 'mq2') {
      // Real MQ-2 Gas & Smoke Module: 5V heater (VCC - GND >= 4.2V), DO = LM393 active-LOW alarm, AO = 0.35–4.5V analog
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const doRoot = find(`NET_BB:T_${p.col + 2}`);
      const aoRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(doRoot);
      allNets.add(aoRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 4.2;
      if (isPowered) {
        const supplyV = vccV! - gndV!;
        const alarm = p.gasPpm >= p.thresholdPpm;
        const doSrc = `VIRT_MQ2_DO:${p.id}`;
        fixedVoltage.set(doSrc, alarm ? gndV! : vccV!);
        allNets.add(doSrc);
        edges.push({ u: doSrc, v: doRoot, conductance: 1 / 1000 });

        const aoSrc = `VIRT_MQ2_AO:${p.id}`;
        fixedVoltage.set(aoSrc, gndV! + computeMq2AnalogVolts(p.gasPpm, supplyV));
        allNets.add(aoSrc);
        edges.push({ u: aoSrc, v: aoRoot, conductance: 1 / 1000 });
      }
    } else if (p.kind === 'mpu6050') {
      // Real GY-521 MPU-6050 6-Axis IMU: 3.3–5V input -> onboard 3.3V LDO -> 4.7kΩ I2C pull-ups on SCL & SDA
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const sclRoot = find(`NET_BB:T_${p.col + 2}`);
      const sdaRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(sclRoot);
      allNets.add(sdaRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const regSrc = `VIRT_MPU_3V3:${p.id}`;
        fixedVoltage.set(regSrc, gndV! + Math.min(3.3, vccV! - gndV!));
        allNets.add(regSrc);
        edges.push({ u: regSrc, v: sclRoot, conductance: 1 / 4700 });
        edges.push({ u: regSrc, v: sdaRoot, conductance: 1 / 4700 });
      }
    } else if (p.kind === 'soil') {
      // Real Capacitive Soil Moisture v1.2: 3.3–5V supply -> inverted analog AOUT (~2.95V dry -> ~1.15V wet)
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const aoutRoot = find(`NET_BB:T_${p.col + 2}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(aoutRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const aoutSrc = `VIRT_SOIL_AO:${p.id}`;
        fixedVoltage.set(aoutSrc, gndV! + computeSoilMoistureVolts(p.moisturePct, vccV! - gndV!));
        allNets.add(aoutSrc);
        edges.push({ u: aoutSrc, v: aoutRoot, conductance: 1 / 1000 });
      }
    } else if (p.kind === 'sound') {
      // Real KY-037 Sound & Mic Sensor: AO (col), GND (col+1), VCC (col+2), DO (col+3)
      const aoRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const vccRoot = find(`NET_BB:T_${p.col + 2}`);
      const doRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(aoRoot);
      allNets.add(gndRoot);
      allNets.add(vccRoot);
      allNets.add(doRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const supplyV = vccV! - gndV!;
        const triggered = p.soundDb >= p.thresholdDb;
        const aoSrc = `VIRT_SND_AO:${p.id}`;
        fixedVoltage.set(aoSrc, gndV! + computeSoundAnalogVolts(p.soundDb, supplyV));
        allNets.add(aoSrc);
        edges.push({ u: aoSrc, v: aoRoot, conductance: 1 / 1000 });

        const doSrc = `VIRT_SND_DO:${p.id}`;
        fixedVoltage.set(doSrc, triggered ? vccV! : gndV!);
        allNets.add(doSrc);
        edges.push({ u: doSrc, v: doRoot, conductance: 1 / 1000 });
      }
    } else if (p.kind === 'ir') {
      // Real TCRT5000 IR Obstacle / Line-Follower: VCC (col), GND (col+1), DO active-LOW (col+2), AO analog (col+3)
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const doRoot = find(`NET_BB:T_${p.col + 2}`);
      const aoRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(doRoot);
      allNets.add(aoRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const supplyV = vccV! - gndV!;
        const detected = p.reflectancePct >= p.thresholdPct;
        const doSrc = `VIRT_IR_DO:${p.id}`;
        // Active-LOW LM393 comparator output: 0V when obstacle/white surface detected, VCC when clear/black line
        fixedVoltage.set(doSrc, detected ? gndV! : vccV!);
        allNets.add(doSrc);
        edges.push({ u: doSrc, v: doRoot, conductance: 1 / 1000 });

        const aoSrc = `VIRT_IR_AO:${p.id}`;
        fixedVoltage.set(aoSrc, gndV! + computeIrAnalogVolts(p.reflectancePct, supplyV));
        allNets.add(aoSrc);
        edges.push({ u: aoSrc, v: aoRoot, conductance: 1 / 1000 });
      }
    } else if (p.kind === 'bmp280') {
      // Real GY-BMP280 Barometric Pressure & Altitude Sensor: 3.3–5V -> onboard 3.3V LDO -> 4.7kΩ I2C pull-ups on SCL/SDA
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const sclRoot = find(`NET_BB:T_${p.col + 2}`);
      const sdaRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(sclRoot);
      allNets.add(sdaRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const regSrc = `VIRT_BMP_3V3:${p.id}`;
        fixedVoltage.set(regSrc, gndV! + Math.min(3.3, vccV! - gndV!));
        allNets.add(regSrc);
        edges.push({ u: regSrc, v: sclRoot, conductance: 1 / 4700 });
        edges.push({ u: regSrc, v: sdaRoot, conductance: 1 / 4700 });
      }
    } else if (p.kind === 'servo') {
      // SG90 Micro Servo: col (SIG), col+1 (VCC 5V), col+2 (GND)
      const sigRoot = find(`NET_BB:T_${p.col}`);
      const vccRoot = find(`NET_BB:T_${p.col + 1}`);
      const gndRoot = find(`NET_BB:T_${p.col + 2}`);
      allNets.add(sigRoot);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      if (sigRoot !== gndRoot) {
        edges.push({ u: sigRoot, v: gndRoot, conductance: 1 / 100000 });
      }
    } else if (p.kind === 'buzzer') {
      // Active Piezo Buzzer: polarized load (~160Ω equivalent)
      const posRoot = find(endpointToBaseNode(p.holePosId));
      const negRoot = find(endpointToBaseNode(p.holeNegId));
      allNets.add(posRoot);
      allNets.add(negRoot);
      if (posRoot !== negRoot) {
        edges.push({ u: posRoot, v: negRoot, conductance: 1 / 160 });
      }
    } else if (p.kind === 'relay') {
      // Real 5V SRD-05VDC-SL-C Relay: Top (VCC/GND/IN) controls Bottom SPDT contact (NO / COM / NC) in Pass 2!
      const vccRoot = find(`NET_BB:T_${p.col}`);
      const gndRoot = find(`NET_BB:T_${p.col + 1}`);
      const inRoot = find(`NET_BB:T_${p.col + 2}`);
      const noRoot = find(`NET_BB:B_${p.col}`);
      const comRoot = find(`NET_BB:B_${p.col + 1}`);
      const ncRoot = find(`NET_BB:B_${p.col + 2}`);
      allNets.add(vccRoot);
      allNets.add(gndRoot);
      allNets.add(inRoot);
      allNets.add(noRoot);
      allNets.add(comRoot);
      allNets.add(ncRoot);
      if (inRoot !== gndRoot) {
        edges.push({ u: inRoot, v: gndRoot, conductance: 1 / 10000 });
      }
    } else if (p.kind === 'oled') {
      // SSD1306 0.96" I2C OLED: col (GND), col+1 (VCC), col+2 (SCL), col+3 (SDA) with 4.7kΩ I2C pull-ups
      const gndRoot = find(`NET_BB:T_${p.col}`);
      const vccRoot = find(`NET_BB:T_${p.col + 1}`);
      const sclRoot = find(`NET_BB:T_${p.col + 2}`);
      const sdaRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(gndRoot);
      allNets.add(vccRoot);
      allNets.add(sclRoot);
      allNets.add(sdaRoot);
      const vccV = fixedVoltage.get(vccRoot);
      const gndV = fixedVoltage.get(gndRoot);
      const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 3.0;
      if (isPowered) {
        const regSrc = `VIRT_OLED_3V3:${p.id}`;
        fixedVoltage.set(regSrc, gndV! + Math.min(3.3, vccV! - gndV!));
        allNets.add(regSrc);
        edges.push({ u: regSrc, v: sclRoot, conductance: 1 / 4700 });
        edges.push({ u: regSrc, v: sdaRoot, conductance: 1 / 4700 });
      }
    } else if (p.kind === 'sevenseg') {
      // 7-Segment LED Display: col..col+2 (BCD inputs B0..B2), col+3 (GND)
      const b0 = find(`NET_BB:T_${p.col}`);
      const b1 = find(`NET_BB:T_${p.col + 1}`);
      const b2 = find(`NET_BB:T_${p.col + 2}`);
      const gndRoot = find(`NET_BB:T_${p.col + 3}`);
      allNets.add(b0);
      allNets.add(b1);
      allNets.add(b2);
      allNets.add(gndRoot);
      for (const br of [b0, b1, b2]) {
        if (br !== gndRoot) edges.push({ u: br, v: gndRoot, conductance: 1 / 10000 });
      }
    } else if (p.kind === 'neopixel') {
      // WS2812B 8-LED NeoPixel Strip on bottom strip (g): col (VCC), col+1 (DIN), col+2 (GND)
      const vccRoot = find(`NET_BB:B_${p.col}`);
      const dinRoot = find(`NET_BB:B_${p.col + 1}`);
      const gndRoot = find(`NET_BB:B_${p.col + 2}`);
      allNets.add(vccRoot);
      allNets.add(dinRoot);
      allNets.add(gndRoot);
      if (dinRoot !== gndRoot) {
        edges.push({ u: dinRoot, v: gndRoot, conductance: 1 / 100000 });
      }
    }
  }

  // Initialize floating net voltages
  const netV = new Map<string, number>();
  for (const n of allNets) {
    const r = find(n);
    if (fixedVoltage.has(r)) netV.set(r, fixedVoltage.get(r)!);
    else if (!netV.has(r)) netV.set(r, 0);
  }

  // 4. Two-Pass Iterative Nodal Relaxation:
  //    Pass 1 solves passive/sensor networks -> evaluates Relay IN & Ultrasonic TRIG from real solved node voltages!
  //    Pass 2 solves final circuit with switched SPDT relay contacts & ultrasonic ECHO active!
  const ledSpecsList = parts.filter((p): p is PlacedLed => p.kind === 'led');
  const relaxPass = (iterations: number, roots: string[]) => {
    for (let iter = 0; iter < iterations; iter++) {
      for (const root of roots) {
        if (fixedVoltage.has(root)) {
          netV.set(root, fixedVoltage.get(root)!);
          continue;
        }

        let sumGV = 0;
        let sumG = 0;

        for (const e of edges) {
          if (e.u === root) {
            sumGV += e.conductance * (netV.get(e.v) ?? 0);
            sumG += e.conductance;
          } else if (e.v === root) {
            sumGV += e.conductance * (netV.get(e.u) ?? 0);
            sumG += e.conductance;
          }
        }

        for (const led of ledSpecsList) {
          const ra = find(endpointToBaseNode(led.anodeHoleId));
          const rc = find(endpointToBaseNode(led.cathodeHoleId));
          if (ra === rc) continue;
          const va = netV.get(ra) ?? 0;
          const vc = netV.get(rc) ?? 0;
          const vf = LED_COLOR_SPECS[led.color].forwardV;
          if (va - vc > vf * 0.75) {
            const gLed = 1 / 25;
            if (ra === root) {
              sumGV += gLed * (vc + vf);
              sumG += gLed;
            } else if (rc === root) {
              sumGV += gLed * (va - vf);
              sumG += gLed;
            }
          }
        }

        if (sumG > 0) {
          netV.set(root, Math.max(0, Math.min(9.0, sumGV / sumG)));
        }
      }
    }
  };

  let uniqueRoots = Array.from(new Set(Array.from(allNets).map(find)));
  const hasActiveSwitches = parts.some((p) => p.kind === 'relay' || p.kind === 'ultrasonic');
  if (hasActiveSwitches) {
    relaxPass(12, uniqueRoots);
    for (const p of parts) {
      if (p.kind === 'ultrasonic') {
        const vccRoot = find(`NET_BB:T_${p.col}`);
        const trigRoot = find(`NET_BB:T_${p.col + 1}`);
        const echoRoot = find(`NET_BB:T_${p.col + 2}`);
        const gndRoot = find(`NET_BB:T_${p.col + 3}`);
        const vccV = netV.get(vccRoot);
        const gndV = netV.get(gndRoot);
        const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 4.2;
        if (isPowered) {
          const trigHigh = (netV.get(trigRoot) ?? 0) - gndV! >= 2.0;
          const echoActive = trigHigh || Boolean(p.pingActive);
          const srcNode = `VIRT_US_ECHO:${p.id}`;
          fixedVoltage.set(srcNode, echoActive ? Math.min(5.0, vccV!) : gndV!);
          netV.set(srcNode, fixedVoltage.get(srcNode)!);
          allNets.add(srcNode);
          edges.push({ u: srcNode, v: echoRoot, conductance: 1 / 1000 });
        }
      } else if (p.kind === 'relay') {
        const vccRoot = find(`NET_BB:T_${p.col}`);
        const gndRoot = find(`NET_BB:T_${p.col + 1}`);
        const inRoot = find(`NET_BB:T_${p.col + 2}`);
        const noRoot = find(`NET_BB:B_${p.col}`);
        const comRoot = find(`NET_BB:B_${p.col + 1}`);
        const ncRoot = find(`NET_BB:B_${p.col + 2}`);
        const vccV = netV.get(vccRoot);
        const gndV = netV.get(gndRoot);
        const isPowered = vccV !== undefined && gndV !== undefined && vccV - gndV >= 4.0;
        const inV = netV.get(inRoot) ?? 0;
        const energized = (isPowered && inV - (gndV ?? 0) >= 2.0) || Boolean(p.manualEnergized);
        const targetContact = energized ? noRoot : ncRoot;
        if (comRoot !== targetContact) {
          edges.push({ u: comRoot, v: targetContact, conductance: 1 / 0.05 });
        }
      }
    }
    uniqueRoots = Array.from(new Set(Array.from(allNets).map(find)));
    relaxPass(20, uniqueRoots);
  } else {
    relaxPass(24, uniqueRoots);
  }

  // 5. Compute exact LED forward currents, brightness & overcurrent warnings
  const ledStates: Record<string, LedElectricalState> = {};
  for (const led of ledSpecsList) {
    const ra = find(endpointToBaseNode(led.anodeHoleId));
    const rc = find(endpointToBaseNode(led.cathodeHoleId));
    const va = netV.get(ra) ?? 0;
    const vc = netV.get(rc) ?? 0;
    const vf = LED_COLOR_SPECS[led.color].forwardV;

    let currentMa = 0;
    if (va - vc > vf * 0.75) {
      // Exact current through diode dynamic resistance (va - vc - vf) / 25Ω
      // Note: if an external resistor is in series, nodal solver already reduced va so (va - vc - vf)/25 equals (Vsrc - vf)/(R + 25)!
      currentMa = Math.max(0, ((va - vc - vf) / 25) * 1000);
      // If directly shorted to fixed rails (no series resistor), compute realistic bare-LED surge
      if (fixedVoltage.has(ra) && fixedVoltage.has(rc)) {
        currentMa = Math.max(0, ((va - vc - vf) / 22) * 1000);
      }
    }

    // Nominal 15-20mA = full crisp brightness (1.0); > 42mA = overcurrent warning!
    const brightness = Math.max(0, Math.min(1, currentMa / 14));
    const overcurrent = currentMa > 42;

    ledStates[led.id] = {
      id: led.id,
      anodeV: Number(va.toFixed(2)),
      cathodeV: Number(vc.toFixed(2)),
      currentMa: Number(currentMa.toFixed(1)),
      brightness,
      overcurrent,
    };
  }

  // 5b. Compute live electrical state for all Actuators & Displays!
  const actuatorStates: Record<string, ActuatorElectricalState> = {};
  for (const p of parts) {
    if (p.kind === 'servo') {
      const sigRoot = find(`NET_BB:T_${p.col}`);
      const vSig = netV.get(sigRoot) ?? 0;
      const vVcc = netV.get(find(`NET_BB:T_${p.col + 1}`)) ?? 0;
      const vGnd = netV.get(find(`NET_BB:T_${p.col + 2}`)) ?? 0;
      const powered = vVcc - vGnd >= 4.0;
      const sigConnected = wires.some(
        (w) =>
          find(endpointToBaseNode(w.fromId)) === sigRoot ||
          find(endpointToBaseNode(w.toId)) === sigRoot,
      );
      const sigRatio = Math.max(0, Math.min(1, (vSig - vGnd) / Math.max(3.3, logicVoltage)));
      const drivenAngle = powered && sigConnected ? Math.round(sigRatio * 180) : p.angleDeg;
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'servo',
        powered,
        active: powered,
        angleDeg: drivenAngle,
        voltageDiff: Number((vVcc - vGnd).toFixed(2)),
      };
    } else if (p.kind === 'buzzer') {
      const vPos = netV.get(find(endpointToBaseNode(p.holePosId))) ?? 0;
      const vNeg = netV.get(find(endpointToBaseNode(p.holeNegId))) ?? 0;
      const diff = vPos - vNeg;
      const active = diff >= 2.2 || Boolean(p.manualTest);
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'buzzer',
        powered: diff >= 2.2,
        active,
        voltageDiff: Number(Math.max(0, diff).toFixed(2)),
        freqHz: p.freqHz,
      };
    } else if (p.kind === 'relay') {
      const vVcc = netV.get(find(`NET_BB:T_${p.col}`)) ?? 0;
      const vGnd = netV.get(find(`NET_BB:T_${p.col + 1}`)) ?? 0;
      const vIn = netV.get(find(`NET_BB:T_${p.col + 2}`)) ?? 0;
      const powered = vVcc - vGnd >= 4.0;
      const energized = (powered && vIn - vGnd >= 2.0) || Boolean(p.manualEnergized);
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'relay',
        powered,
        active: energized,
        energized,
        voltageDiff: Number((vVcc - vGnd).toFixed(2)),
      };
    } else if (p.kind === 'oled') {
      const vGnd = netV.get(find(`NET_BB:T_${p.col}`)) ?? 0;
      const vVcc = netV.get(find(`NET_BB:T_${p.col + 1}`)) ?? 0;
      const powered = vVcc - vGnd >= 3.0;
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'oled',
        powered,
        active: powered || Boolean(p.previewOn),
        voltageDiff: Number((vVcc - vGnd).toFixed(2)),
      };
    } else if (p.kind === 'sevenseg') {
      const b0Root = find(`NET_BB:T_${p.col}`);
      const b1Root = find(`NET_BB:T_${p.col + 1}`);
      const b2Root = find(`NET_BB:T_${p.col + 2}`);
      const gndRoot = find(`NET_BB:T_${p.col + 3}`);
      const vB0 = netV.get(b0Root) ?? 0;
      const vB1 = netV.get(b1Root) ?? 0;
      const vB2 = netV.get(b2Root) ?? 0;
      const vGnd = netV.get(gndRoot) ?? 0;
      const b0 = vB0 - vGnd >= 2.0 ? 1 : 0;
      const b1 = vB1 - vGnd >= 2.0 ? 1 : 0;
      const b2 = vB2 - vGnd >= 2.0 ? 1 : 0;
      const bcdWired = wires.some((w) => {
        const ra = find(endpointToBaseNode(w.fromId));
        const rb = find(endpointToBaseNode(w.toId));
        return (
          ra === b0Root || rb === b0Root ||
          ra === b1Root || rb === b1Root ||
          ra === b2Root || rb === b2Root
        );
      });
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'sevenseg',
        powered: bcdWired,
        active: true,
        digit: bcdWired ? b0 + b1 * 2 + b2 * 4 : p.digit,
      };
    } else if (p.kind === 'neopixel') {
      const vVcc = netV.get(find(`NET_BB:B_${p.col}`)) ?? 0;
      const vGnd = netV.get(find(`NET_BB:B_${p.col + 2}`)) ?? 0;
      const powered = vVcc - vGnd >= 3.3;
      actuatorStates[p.id] = {
        id: p.id,
        kind: 'neopixel',
        powered,
        active: (powered || p.mode !== 'off') && p.mode !== 'off',
        voltageDiff: Number((vVcc - vGnd).toFixed(2)),
      };
    }
  }

  // 6. Map solved voltages back to board input pins & detect 3.3V GPIO over-voltage faults!
  const arduinoInputVoltages = new Map<string, number>();
  const overvoltageWarnings: string[] = [];
  const maxSafeGpioV = logicVoltage < 4.0 ? 3.6 : 5.5;

  for (const pin of boardPins) {
    const base = `UNO:${pin.id}`;
    if (!parent.has(base)) continue;
    const r = find(base);
    // Only propagate if this net has an active voltage source or conductive neighbor
    if (netV.has(r)) {
      const hasConnection =
        fixedVoltage.has(r) ||
        edges.some((e) => e.u === r || e.v === r) ||
        wires.some((w) => find(endpointToBaseNode(w.fromId)) === r);
      if (hasConnection) {
        const v = netV.get(r)!;
        arduinoInputVoltages.set(pin.id, v);
        // Flag 5V-into-3.3V-GPIO hardware hazard (honoring selective 5V-tolerant FT pins on STM32!)
        const pinMaxSafeV = pin.fiveVoltTolerant ? 5.5 : maxSafeGpioV;
        if (
          pin.category !== 'power' &&
          pin.category !== 'ground' &&
          pin.category !== 'control' &&
          v > pinMaxSafeV
        ) {
          overvoltageWarnings.push(
            `OVER-VOLTAGE on ${pin.id} (${v.toFixed(1)}V > ${pinMaxSafeV.toFixed(1)}V max on 3.3V-only pin!)`,
          );
        }
      }
    }
  }

  return {
    nodeVoltages: netV,
    ledStates,
    actuatorStates,
    arduinoInputVoltages,
    shortCircuits,
    overvoltageWarnings,
  };
}

/**
 * Default pre-wired starter breadboard circuit so the user immediately sees
 * Component 01 (Arduino Uno R3) driving Component 02 (Breadboard + 2 LEDs + Resistors + Pushbutton)!
 */
export function createStarterCircuit(): {
  parts: BreadboardPart[];
  wires: UniversalWire[];
} {
  const parts: BreadboardPart[] = [
    // 220Ω series resistor for Red LED (bridging center trench e7 -> f7)
    { id: 'res-d13', kind: 'resistor', ohms: 220, holeAId: 'BB:e7', holeBId: 'BB:f7' },
    // Red 5mm LED (Anode on g7, Cathode on g9 -> wired to GND rail)
    { id: 'led-d13', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },

    // 220Ω series resistor for Green PWM LED (e15 -> f15)
    { id: 'res-d9', kind: 'resistor', ohms: 220, holeAId: 'BB:e15', holeBId: 'BB:f15' },
    // Green 5mm LED driven by D9 PWM!
    { id: 'led-d9', kind: 'led', color: 'green', anodeHoleId: 'BB:h15', cathodeHoleId: 'BB:h17' },

    // Tactile Pushbutton straddling columns 22 & 24 (press in 3D to send 5V to Arduino D2!)
    { id: 'btn-d2', kind: 'button', col: 22, pressed: false },
    // 10kΩ pull-down resistor on button output (col 24 -> top- GND rail)
    { id: 'res-pd', kind: 'resistor', ohms: 10000, holeAId: 'BB:a24', holeBId: 'BB:top-:20' },
  ];

  const wires: UniversalWire[] = [
    // Power & Ground rails from Arduino Uno to Breadboard Top Rails
    { id: 'w-gnd', fromId: 'GND_PWR1', toId: 'BB:top-:1', color: '#475569' },
    { id: 'w-5v', fromId: '5V', toId: 'BB:top+:2', color: '#E85D2A' },

    // Arduino D13 -> Red LED branch
    { id: 'w-d13', fromId: 'D13', toId: 'BB:b7', color: '#FF9B1A' },
    // Red LED cathode -> Bottom/Top GND rail
    { id: 'w-led1-gnd', fromId: 'BB:j9', toId: 'BB:bot-:7', color: '#475569' },

    // Arduino D9 (PWM) -> Green LED branch
    { id: 'w-d9', fromId: 'D9', toId: 'BB:b15', color: '#22C55E' },
    // Green LED cathode -> Bottom GND rail
    { id: 'w-led2-gnd', fromId: 'BB:j17', toId: 'BB:bot-:14', color: '#475569' },

    // Bridge top GND rail to bottom GND rail on far right
    { id: 'w-gnd-bridge', fromId: 'BB:top-:25', toId: 'BB:bot-:25', color: '#475569' },

    // Pushbutton left side -> 5V rail, right side -> Arduino D2
    { id: 'w-btn-5v', fromId: 'BB:top+:18', toId: 'BB:b22', color: '#E85D2A' },
    { id: 'w-btn-d2', fromId: 'D2', toId: 'BB:b24', color: '#38BDF8' },
  ];

  return { parts, wires };
}
