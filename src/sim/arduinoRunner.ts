import {
  AVRClock,
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  CPU,
  PinState,
  avrInstruction,
  clockConfig,
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  usart0Config,
} from 'avr8js';
import { getBoardPins, type ArduinoBoardType } from '../components-sdk/boards/arduinoFamily';
import type { CpuSnapshot, LivePinState, PinModeState } from '../components-sdk/types';
import {
  solveCircuit,
  type ActuatorElectricalState,
  type BreadboardPart,
  type LedElectricalState,
  type UniversalWire,
} from './circuitSolver';

export const UNO_CLOCK_HZ = 16_000_000;

export interface ScopeSample {
  timeMs: number;
  levels: Record<string, number>;
}

/**
 * Real ATmega328P Hardware Emulator powered by avr8js + Nodal Breadboard Circuit Solver.
 */
export class ArduinoUnoRunner {
  public cpu: CPU;
  public portB: AVRIOPort;
  public portC: AVRIOPort;
  public portD: AVRIOPort;
  public timer0: AVRTimer;
  public timer1: AVRTimer;
  public timer2: AVRTimer;
  public usart0: AVRUSART;
  public clock: AVRClock;

  private program: Uint16Array;
  private running = false;
  private usbPowered = true;
  private rafId: number | null = null;
  private lastFrameMs = 0;

  private txGlow = 0;
  private rxGlow = 0;
  private rxQueue: number[] = [];

  private forcedDigitalInputs = new Map<string, boolean>();
  private wires: UniversalWire[] = [];
  private parts: BreadboardPart[] = [];
  private boardType: ArduinoBoardType = 'arduino-uno-r3';
  private analogInputs = [2.5, 1.25, 3.3, 0.0, 0.0, 0.0, 1.8, 3.7]; // A0..A7 (Nano uses all 8; Uno/Leo/R4 use A0..A5)
  private wireDrivenAnalog = new Map<number, number>();
  private circuitWarnings: string[] = [];

  public scopeHistory: ScopeSample[] = [];
  private maxScopeSamples = 240;

  // Fast zero-allocation live 3D visual state read directly by Three.js useFrame at 60fps
  public liveLeds = { on: 1, l: 0, tx: 0, rx: 0 };
  public liveExternalLeds: Record<string, LedElectricalState> = {};
  public liveActuators: Record<string, ActuatorElectricalState> = {};

  public onSerialOutput?: (text: string) => void;
  public onSnapshot?: (snap: CpuSnapshot) => void;
  private lastUiEmitMs = 0;

  constructor(program: Uint16Array) {
    this.program = program;
    this.cpu = new CPU(program);
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    this.portC = new AVRIOPort(this.cpu, portCConfig);
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    this.timer0 = new AVRTimer(this.cpu, timer0Config);
    this.timer1 = new AVRTimer(this.cpu, timer1Config);
    this.timer2 = new AVRTimer(this.cpu, timer2Config);
    this.usart0 = new AVRUSART(this.cpu, usart0Config, UNO_CLOCK_HZ);
    this.clock = new AVRClock(this.cpu, UNO_CLOCK_HZ, clockConfig);

    this.attachPeripherals();
  }

  private attachPeripherals() {
    this.usart0.onByteTransmit = (byte) => {
      this.txGlow = 1.0;
      if (this.onSerialOutput) {
        this.onSerialOutput(String.fromCharCode(byte));
      }
    };

    const prevHook = this.cpu.writeHooks[0x7a];
    this.cpu.writeHooks[0x7a] = (value: number, oldValue: number, addr: number, mask: number) => {
      const res = prevHook ? prevHook(value, oldValue, addr, mask) : undefined;
      if ((value & 0xc0) === 0xc0) {
        const admux = this.cpu.data[0x7c];
        const ch = admux & 0x07;
        const voltage = this.wireDrivenAnalog.has(ch)
          ? this.wireDrivenAnalog.get(ch)!
          : ch < this.analogInputs.length
            ? this.analogInputs[ch]
            : 0;
        const adcVal = Math.max(0, Math.min(1023, Math.round((voltage / 5.0) * 1023)));
        this.cpu.data[0x78] = adcVal & 0xff;
        this.cpu.data[0x79] = (adcVal >> 8) & 0x03;
        this.cpu.data[0x7a] = (value & ~0x40) | 0x10;
        return true;
      }
      return res;
    };

    this.syncElectricalNetlist();
  }

  public setUsbPowered(powered: boolean) {
    if (this.usbPowered === powered) return;
    this.usbPowered = powered;
    if (!powered) {
      this.txGlow = 0;
      this.rxGlow = 0;
      this.liveLeds.on = 0;
      this.liveLeds.l = 0;
      this.liveLeds.tx = 0;
      this.liveLeds.rx = 0;
      for (const id of Object.keys(this.liveExternalLeds)) {
        this.liveExternalLeds[id] = {
          id,
          anodeV: 0,
          cathodeV: 0,
          currentMa: 0,
          brightness: 0,
          overcurrent: false,
        };
      }
      for (const id of Object.keys(this.liveActuators)) {
        const prev = this.liveActuators[id];
        this.liveActuators[id] = {
          ...prev,
          powered: false,
          active: false,
          energized: false,
          voltageDiff: 0,
        };
      }
      this.emitSnapshot();
    } else {
      this.liveLeds.on = 1;
      this.loadProgram(this.program, true);
    }
  }

  public setBoardType(boardType: ArduinoBoardType) {
    this.boardType = boardType;
    this.syncElectricalNetlist();
    this.emitSnapshot();
  }

  public setCircuit(wires: UniversalWire[], parts: BreadboardPart[]) {
    this.wires = wires;
    this.parts = parts;
    this.syncElectricalNetlist();
    this.emitSnapshot();
  }

  public loadProgram(flash: Uint16Array, autoStart = true) {
    const wasRunning = this.running;
    this.stop();
    this.program = flash;
    this.cpu = new CPU(flash);
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    this.portC = new AVRIOPort(this.cpu, portCConfig);
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    this.timer0 = new AVRTimer(this.cpu, timer0Config);
    this.timer1 = new AVRTimer(this.cpu, timer1Config);
    this.timer2 = new AVRTimer(this.cpu, timer2Config);
    this.usart0 = new AVRUSART(this.cpu, usart0Config, UNO_CLOCK_HZ);
    this.clock = new AVRClock(this.cpu, UNO_CLOCK_HZ, clockConfig);
    this.txGlow = 0;
    this.rxGlow = 0;
    this.rxQueue = [];
    this.scopeHistory = [];
    this.attachPeripherals();
    this.emitSnapshot();
    if (this.usbPowered && (autoStart || wasRunning)) {
      this.start();
    }
  }

  public reset() {
    const wasRunning = this.running;
    this.loadProgram(this.program, wasRunning);
  }

  public start() {
    if (this.running || !this.usbPowered) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.lastUiEmitMs = 0;
    const tickFrame = (now: number) => {
      if (!this.running) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.lastFrameMs = now;
        this.rafId = requestAnimationFrame(tickFrame);
        return;
      }

      const dtMs = Math.min(34, Math.max(1, now - this.lastFrameMs));
      this.lastFrameMs = now;

      if (this.usbPowered) {
        const cyclesPerMs = this.boardType === 'arduino-uno-r4-wifi' ? 48_000 : 16_000;
        const targetCycles = Math.floor(dtMs * cyclesPerMs);
        this.stepCycles(targetCycles);
      }

      this.txGlow = Math.max(0, this.txGlow - dtMs * 0.0085);
      this.rxGlow = Math.max(0, this.rxGlow - dtMs * 0.0085);

      const d13High = this.portB.pinState(5) === PinState.High ? 1 : 0;
      this.liveLeds.on = this.usbPowered ? 1 : 0;
      this.liveLeds.l = this.usbPowered ? d13High : 0;
      this.liveLeds.tx = this.usbPowered ? this.txGlow : 0;
      this.liveLeds.rx = this.usbPowered ? this.rxGlow : 0;

      // Throttle React UI snapshot updates to ~18Hz
      if (now - this.lastUiEmitMs >= 55) {
        this.lastUiEmitMs = now;
        this.recordScopeSample();
        this.emitSnapshot();
      }

      this.rafId = requestAnimationFrame(tickFrame);
    };
    this.rafId = requestAnimationFrame(tickFrame);
  }

  public stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.emitSnapshot();
  }

  public isRunning(): boolean {
    return this.running && this.usbPowered;
  }

  public stepOneInstruction() {
    if (!this.usbPowered) return;
    this.syncElectricalNetlist();
    avrInstruction(this.cpu);
    this.cpu.tick();
    this.recordScopeSample();
    this.emitSnapshot();
  }

  public stepCycles(cycleCount: number) {
    if (!this.usbPowered) return;
    this.syncElectricalNetlist();
    const endCycle = this.cpu.cycles + cycleCount;
    let nextNetSync = this.cpu.cycles + 48_000;
    const hasCircuit = this.wires.length > 0 || this.parts.length > 0;
    while (this.cpu.cycles < endCycle) {
      if (this.rxQueue.length > 0 && !this.usart0.rxBusy) {
        const nextByte = this.rxQueue.shift()!;
        this.usart0.writeByte(nextByte);
        this.rxGlow = 1.0;
      }
      avrInstruction(this.cpu);
      this.cpu.tick();
      if (hasCircuit && this.cpu.cycles >= nextNetSync) {
        this.syncElectricalNetlist();
        nextNetSync = this.cpu.cycles + 48_000;
      }
    }
    this.syncElectricalNetlist();
  }

  public sendSerial(text: string) {
    if (!this.usbPowered) return;
    for (let i = 0; i < text.length; i++) {
      this.rxQueue.push(text.charCodeAt(i) & 0xff);
    }
    this.rxGlow = 1.0;
  }

  public setForcedDigitalInput(pinId: string, value: boolean | null) {
    if (value === null) {
      this.forcedDigitalInputs.delete(pinId);
    } else {
      this.forcedDigitalInputs.set(pinId, value);
    }
    this.syncElectricalNetlist();
    this.emitSnapshot();
  }

  public setAnalogInputVoltage(channel: number, voltage: number) {
    if (channel >= 0 && channel < this.analogInputs.length) {
      this.analogInputs[channel] = Math.max(0, Math.min(5.0, voltage));
      this.emitSnapshot();
    }
  }

  /**
   * Solves the unified Arduino Uno + Breadboard electrical netlist!
   * Updates external 3D LED currents/brightness AND feeds resolved breadboard node voltages
   * straight into Arduino INPUT pins & 10-bit ADC channels inside avr8js.
   */
  private syncElectricalNetlist() {
    this.wireDrivenAnalog.clear();

    if (!this.usbPowered) {
      for (const id of Object.keys(this.liveExternalLeds)) {
        this.liveExternalLeds[id] = {
          id,
          anodeV: 0,
          cathodeV: 0,
          currentMa: 0,
          brightness: 0,
          overcurrent: false,
        };
      }
      for (const id of Object.keys(this.liveActuators)) {
        const prev = this.liveActuators[id];
        this.liveActuators[id] = {
          ...prev,
          powered: false,
          active: false,
          energized: false,
          voltageDiff: 0,
        };
      }
      return;
    }

    // Collect all actively driven Arduino pins (POWER rails, GND, OUTPUT / PWM) and INPUT_PULLUP pins
    const boardPins = getBoardPins(this.boardType);
    const drivers = new Map<string, number>();
    const pullUpPins = new Set<string>();
    for (const spec of boardPins) {
      if (spec.category === 'power') {
        drivers.set(spec.id, spec.fixedVoltage ?? 5.0);
      } else if (spec.category === 'ground') {
        drivers.set(spec.id, 0.0);
      } else if (spec.avrPort && spec.avrBit !== undefined) {
        const port = this.getPort(spec.avrPort);
        const st = port.pinState(spec.avrBit);
        if (st === PinState.High || st === PinState.Low) {
          const pwm = this.readPwmInfo(spec.pwmTimer);
          if (pwm.active) {
            drivers.set(spec.id, (pwm.duty / 255) * 5.0);
          } else {
            drivers.set(spec.id, st === PinState.High ? 5.0 : 0.0);
          }
        } else if (st === PinState.InputPullUp) {
          pullUpPins.add(spec.id);
        }
      }
    }

    const hasUnoI2cTie =
      this.boardType === 'arduino-uno-r3' ||
      this.boardType === 'arduino-nano' ||
      this.boardType === 'arduino-uno-r4-wifi';
    const i2cTiePair: [string, string, string, string] | undefined =
      this.boardType === 'arduino-leonardo'
        ? ['SDA', 'D2', 'SCL', 'D3']
        : this.boardType === 'arduino-mega-2560'
          ? ['SDA', 'D20', 'SCL', 'D21']
          : undefined;

    const solved = solveCircuit(drivers, this.wires, this.parts, pullUpPins, boardPins, {
      logicVoltage: 5.0,
      pullUpOhms: 30000,
      hasUnoI2cTie,
      i2cTiePair,
    });

    const extraWarnings: string[] = [];
    // Real Arduino Uno R4 WiFi (Renesas RA4M1) strict 8 mA per-GPIO current limit!
    if (this.boardType === 'arduino-uno-r4-wifi') {
      for (const led of Object.values(solved.ledStates)) {
        if (led.currentMa > 8.0) {
          extraWarnings.push(
            `RA4M1 8 mA LIMIT EXCEEDED (${led.currentMa.toFixed(1)} mA > 8 mA max on Uno R4 WiFi! Use 470Ω–1kΩ resistor).`,
          );
          break;
        }
      }
    }
    this.circuitWarnings = [
      ...solved.shortCircuits,
      ...solved.overvoltageWarnings,
      ...extraWarnings,
    ];

    // Mutate liveExternalLeds in-place for zero-GC 60fps Three.js LED updates
    for (const key of Object.keys(this.liveExternalLeds)) {
      if (!(key in solved.ledStates)) delete this.liveExternalLeds[key];
    }
    for (const [id, st] of Object.entries(solved.ledStates)) {
      this.liveExternalLeds[id] = st;
    }
    for (const key of Object.keys(this.liveActuators)) {
      if (!(key in solved.actuatorStates)) delete this.liveActuators[key];
    }
    for (const [id, st] of Object.entries(solved.actuatorStates)) {
      this.liveActuators[id] = st;
    }

    // Propagate solved external voltages back into Arduino GPIO inputs & ADC channels (including Nano A6/A7!)
    for (const pin of boardPins) {
      const extV = solved.arduinoInputVoltages.get(pin.id);
      if (pin.adcChannel !== undefined && extV !== undefined) {
        this.wireDrivenAnalog.set(pin.adcChannel, extV);
      }
      if (!pin.avrPort || pin.avrBit === undefined) continue;
      const port = this.getPort(pin.avrPort);
      const forced = this.forcedDigitalInputs.get(pin.id);

      if (extV !== undefined) {
        port.setPin(pin.avrBit, extV >= 2.2);
        if (pin.category === 'analog' && pin.avrBit < 6) {
          this.wireDrivenAnalog.set(pin.avrBit, extV);
        }
      } else if (forced !== undefined) {
        port.setPin(pin.avrBit, forced);
      } else {
        // Respect internal ATmega328P pull-up resistor when no external circuit pulls the pin down
        port.setPin(pin.avrBit, pullUpPins.has(pin.id));
      }
    }
  }

  private getPort(name: 'B' | 'C' | 'D'): AVRIOPort {
    if (name === 'B') return this.portB;
    if (name === 'C') return this.portC;
    return this.portD;
  }

  private readPwmInfo(timer?: string): { active: boolean; duty: number } {
    if (!timer) return { active: false, duty: 0 };
    const d = this.cpu.data;
    switch (timer) {
      case 'OC0A': return { active: (d[0x44] & 0xc0) !== 0, duty: d[0x47] };
      case 'OC0B': return { active: (d[0x44] & 0x30) !== 0, duty: d[0x48] };
      case 'OC1A': return { active: (d[0x80] & 0xc0) !== 0, duty: d[0x88] };
      case 'OC1B': return { active: (d[0x80] & 0x30) !== 0, duty: d[0x8a] };
      case 'OC2A': return { active: (d[0xb0] & 0xc0) !== 0, duty: d[0xb3] };
      case 'OC2B': return { active: (d[0xb0] & 0x30) !== 0, duty: d[0xb4] };
      default: return { active: false, duty: 0 };
    }
  }

  public getSnapshot(): CpuSnapshot {
    const pins: Record<string, LivePinState> = {};
    const boardPins = getBoardPins(this.boardType);

    for (const spec of boardPins) {
      if (!this.usbPowered) {
        pins[spec.id] = {
          id: spec.id,
          mode: spec.category === 'ground' ? 'GND' : spec.category === 'power' ? 'POWER' : 'INPUT',
          digitalValue: 0,
          level: 0,
          voltage: 0,
          isPwmActive: false,
          pwmDuty: 0,
          forcedInput: null,
        };
        continue;
      }

      if (spec.avrPort && spec.avrBit !== undefined) {
        const port = this.getPort(spec.avrPort);
        const state = port.pinState(spec.avrBit);
        const forced = this.forcedDigitalInputs.has(spec.id)
          ? this.forcedDigitalInputs.get(spec.id)!
          : null;
        const pinRegBit =
          spec.avrPort === 'B'
            ? (this.cpu.data[0x23] >> spec.avrBit) & 1
            : spec.avrPort === 'C'
              ? (this.cpu.data[0x26] >> spec.avrBit) & 1
              : (this.cpu.data[0x29] >> spec.avrBit) & 1;

        let mode: PinModeState = 'INPUT';
        let digitalValue: 0 | 1 = 0;
        let level = 0;

        if (state === PinState.High) {
          mode = 'OUTPUT';
          digitalValue = 1;
          level = 1;
        } else if (state === PinState.Low) {
          mode = 'OUTPUT';
          digitalValue = 0;
          level = 0;
        } else if (state === PinState.InputPullUp) {
          mode = 'INPUT_PULLUP';
          digitalValue = pinRegBit as 0 | 1;
          level = digitalValue;
        } else {
          mode = spec.category === 'analog' ? 'ANALOG' : 'INPUT';
          if (spec.category === 'analog' && spec.avrBit < 6) {
            const v = this.wireDrivenAnalog.has(spec.avrBit)
              ? this.wireDrivenAnalog.get(spec.avrBit)!
              : this.analogInputs[spec.avrBit];
            level = v / 5.0;
            digitalValue = v >= 2.5 ? 1 : 0;
          } else {
            digitalValue = pinRegBit as 0 | 1;
            level = digitalValue;
          }
        }

        const pwm = this.readPwmInfo(spec.pwmTimer);
        if (pwm.active && mode === 'OUTPUT') {
          level = pwm.duty / 255;
          digitalValue = pwm.duty >= 128 ? 1 : 0;
        }

        pins[spec.id] = {
          id: spec.id,
          mode,
          digitalValue,
          level,
          voltage: Number((level * 5.0).toFixed(2)),
          isPwmActive: pwm.active && mode === 'OUTPUT',
          pwmDuty: pwm.active && mode === 'OUTPUT' ? pwm.duty : 0,
          forcedInput: forced,
        };
      } else if (spec.category === 'power' || spec.category === 'ground' || spec.category === 'control') {
        const v = spec.fixedVoltage ?? 0;
        pins[spec.id] = {
          id: spec.id,
          mode: spec.category === 'ground' ? 'GND' : 'POWER',
          digitalValue: v > 2.0 ? 1 : 0,
          level: Math.min(1, v / 5.0),
          voltage: v,
          isPwmActive: false,
          pwmDuty: 0,
          forcedInput: null,
        };
      } else if (spec.category === 'analog') {
        // Analog-only pins (Nano A6/A7) and Mega extended A8..A15
        const ch = spec.adcChannel;
        const v =
          ch !== undefined
            ? this.wireDrivenAnalog.has(ch)
              ? this.wireDrivenAnalog.get(ch)!
              : (this.analogInputs[ch] ?? 0)
            : 0;
        pins[spec.id] = {
          id: spec.id,
          mode: 'ANALOG',
          digitalValue: v >= 2.5 ? 1 : 0,
          level: Math.max(0, Math.min(1, v / 5.0)),
          voltage: Number(v.toFixed(2)),
          isPwmActive: false,
          pwmDuty: 0,
          forcedInput: null,
        };
      } else {
        // Mega 2560 extended digital/comms pins (D14..D52)
        const forced = this.forcedDigitalInputs.has(spec.id)
          ? this.forcedDigitalInputs.get(spec.id)!
          : null;
        const v = forced ? 5.0 : 0.0;
        pins[spec.id] = {
          id: spec.id,
          mode: 'INPUT',
          digitalValue: forced ? 1 : 0,
          level: forced ? 1 : 0,
          voltage: v,
          isPwmActive: false,
          pwmDuty: 0,
          forcedInput: forced,
        };
      }
    }

    const d = this.cpu.data;
    const ledLState = this.usbPowered ? (pins['D13']?.level ?? 0) : 0;
    const analogCount = this.boardType === 'arduino-nano' ? 8 : 6;

    return {
      running: this.running && this.usbPowered,
      cycles: this.cpu.cycles,
      pc: this.cpu.pc,
      sp: this.cpu.SP,
      sreg: this.cpu.SREG,
      ddrb: d[0x24],
      portb: d[0x25],
      pinb: d[0x23],
      ddrc: d[0x27],
      portc: d[0x28],
      pinc: d[0x26],
      ddrd: d[0x2a],
      portd: d[0x2b],
      pind: d[0x29],
      ledOn: this.usbPowered,
      ledL: ledLState,
      ledTx: this.usbPowered ? this.txGlow : 0,
      ledRx: this.usbPowered ? this.rxGlow : 0,
      pins,
      analogInputs: this.analogInputs
        .slice(0, analogCount)
        .map((v, ch) => (this.wireDrivenAnalog.has(ch) ? this.wireDrivenAnalog.get(ch)! : v)),
      logicVoltage: 5.0,
      hardwareWarnings: this.circuitWarnings,
    };
  }

  private recordScopeSample() {
    const snap = this.getSnapshot();
    const levels: Record<string, number> = {};
    for (const key of Object.keys(snap.pins)) {
      levels[key] = snap.pins[key].level;
    }
    this.scopeHistory.push({
      timeMs: this.cpu.cycles / 16_000,
      levels,
    });
    if (this.scopeHistory.length > this.maxScopeSamples) {
      this.scopeHistory.shift();
    }
  }

  private emitSnapshot() {
    if (this.onSnapshot) {
      this.onSnapshot(this.getSnapshot());
    }
  }
}
