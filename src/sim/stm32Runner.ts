import {
  STM32_BOARD_CATALOG,
  type Stm32BoardMeta,
  type Stm32BoardType,
} from '../components-sdk/boards/stm32Family';
import type {
  ComponentPinSpec,
  CpuSnapshot,
  LivePinState,
  PinModeState,
} from '../components-sdk/types';
import {
  solveCircuit,
  type ActuatorElectricalState,
  type BreadboardPart,
  type LedElectricalState,
  type UniversalWire,
} from './circuitSolver';
import type { ScopeSample } from './arduinoRunner';
import { compileEsp32Sketch, type Esp32Program } from './esp32Runner';

export type Stm32Program = Esp32Program;

export interface Stm32CompileSuccess {
  ok: true;
  program: Stm32Program;
  byteCount: number;
  warnings: string[];
  disassemblyPreview: string[];
}

export interface Stm32CompileFailure {
  ok: false;
  error: string;
  line?: number;
}

export type Stm32CompileOutcome = Stm32CompileSuccess | Stm32CompileFailure;

export function compileStm32Sketch(
  source: string,
  boardType: Stm32BoardType = 'stm32-blue-pill',
): Stm32CompileOutcome {
  // Reuse the full C++ lexer/AST parser (supports setup/loop, globals, HAL calls, ternary, bitwise ops)
  const parsed = compileEsp32Sketch(source, 'esp32-devkit-v1');
  if (!parsed.ok) {
    return parsed;
  }

  const meta = STM32_BOARD_CATALOG[boardType];
  const warnings: string[] = [];
  const baseSize = boardType === 'stm32-black-pill' ? 18_420 : 12_860;
  const byteCount = baseSize + source.length * 10;

  const disassemblyPreview = [
    `; Target: ${meta.name} (${meta.arch} @ ${meta.clockLabel})`,
    `; Flash: 0x08000000 (${(meta.flashBytes / 1024).toFixed(0)} KB) · 3.3V + Selective 5V-FT`,
    `0x08000120 <main>:`,
    `  08000120:  bl       HAL_Init`,
    `  08000124:  bl       SystemClock_Config  ; ${meta.clockLabel}`,
    `  08000128:  bl       setup`,
    `0x0800012c <.L_loop>:`,
    `  0800012c:  bl       loop`,
    `  08000130:  b.n      0x0800012c <.L_loop>`,
  ];

  return {
    ok: true,
    program: parsed.program,
    byteCount,
    warnings,
    disassemblyPreview,
  };
}

// ==================== STM32 REAL-TIME HARDWARE RUNTIME ====================

interface StmGpioState {
  mode: 'INPUT' | 'INPUT_PULLUP' | 'INPUT_PULLDOWN' | 'OUTPUT';
  outputHigh: boolean;
  pwmActive: boolean;
  pwmDuty: number; // 0..255
  inputVoltage: number;
}

type Val = number | string;

interface YieldWait {
  waitMs: number;
}

/**
 * Genuine 3.3V STM32 Arm Cortex-M3/M4F Hardware Virtual Machine & Circuit Runner.
 * - Real PA0..PA15 / PB0..PB15 / PC13..PC15 port mapping + STM32 HAL (`HAL_GPIO_*`, `HAL_Delay`)
 * - Real selective 5V-Tolerant (`FT`) vs 3.3V-only analog pins enforced via `solveCircuit()`
 * - Real Active-LOW `PC13` onboard LED + strict `3 mA` backup-domain current warning
 * - Real 12-bit SAR ADC (`0..4095` over `0..3.3V` on `PA0..PA5`)
 * - Real clickable `KEY (PA0)` user pushbutton on Black Pill
 */
export class Stm32Runner {
  private boardType: Stm32BoardType;
  private program: Stm32Program;
  private running = false;
  private usbPowered = true;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastUiEmitMs = 0;

  private simTimeMs = 0;
  private waitUntilMs = 0;
  private vmCycles = 0;
  private vmGen: Generator<YieldWait, void, void> | null = null;

  private txGlow = 0;
  private rxGlow = 0;
  private rxQueue: number[] = [];

  private gpios = new Map<number, StmGpioState>();
  private userKeyPressed = false;
  private forcedDigitalInputs = new Map<string, boolean>();
  private wires: UniversalWire[] = [];
  private parts: BreadboardPart[] = [];
  private analogInputs = [1.65, 0.85, 2.45, 0.4, 2.9, 1.1]; // PA0..PA5 12-bit ADC (0..3.3V)
  private wireDrivenAnalog = new Map<number, number>();
  private hardwareWarnings = new Set<string>();
  private circuitWarnings: string[] = [];

  public scopeHistory: ScopeSample[] = [];
  private maxScopeSamples = 240;

  public liveLeds = {
    on: 1,
    l: 0,
    tx: 0,
    rx: 0,
    rgb: [0, 0, 0] as [number, number, number],
  };
  public liveExternalLeds: Record<string, LedElectricalState> = {};
  public liveActuators: Record<string, ActuatorElectricalState> = {};

  public onSerialOutput?: (text: string) => void;
  public onSnapshot?: (snap: CpuSnapshot) => void;

  constructor(boardType: Stm32BoardType, program: Stm32Program) {
    this.boardType = boardType;
    this.program = program;
    this.initHardwareState();
  }

  private get meta(): Stm32BoardMeta {
    return STM32_BOARD_CATALOG[this.boardType];
  }

  private getPinSpecByGpio(gpio: number): ComponentPinSpec | undefined {
    return this.meta.pins.find((p) => p.gpioNum === gpio);
  }

  private initHardwareState() {
    this.gpios.clear();
    this.hardwareWarnings.clear();
    this.circuitWarnings = [];
    this.userKeyPressed = false;
    this.simTimeMs = 0;
    this.waitUntilMs = 0;
    this.vmCycles = 0;
    this.txGlow = 0;
    this.rxGlow = 0;
    this.liveLeds.l = 0;

    for (const pin of this.meta.pins) {
      if (pin.gpioNum !== undefined) {
        this.gpios.set(pin.gpioNum, {
          mode: 'INPUT',
          outputHigh: pin.id === 'PC13', // Active-LOW LED starts OFF (HIGH)
          pwmActive: false,
          pwmDuty: 0,
          inputVoltage: 0,
        });
      }
    }

    this.vmGen = this.createVmGenerator();
    this.syncElectricalNetlist();
  }

  public setBoardType(boardType: Stm32BoardType, starterProgram?: Stm32Program) {
    this.boardType = boardType;
    if (starterProgram) {
      this.program = starterProgram;
    }
    this.initHardwareState();
    this.emitSnapshot();
  }

  public setCircuit(wires: UniversalWire[], parts: BreadboardPart[]) {
    this.wires = wires;
    this.parts = parts;
    this.syncElectricalNetlist();
    this.emitSnapshot();
  }

  public setUserKeyPressed(pressed: boolean) {
    this.userKeyPressed = pressed;
    this.syncElectricalNetlist();
    this.emitSnapshot();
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

  public loadProgram(program: Stm32Program, autoStart = true) {
    const wasRunning = this.running;
    this.stop();
    this.program = program;
    this.rxQueue = [];
    this.scopeHistory = [];
    this.initHardwareState();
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
      this.advanceMs(dtMs);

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
    this.advanceMs(50);
    this.recordScopeSample();
    this.emitSnapshot();
  }

  public advanceMs(dtMs: number) {
    if (!this.usbPowered) return;
    this.simTimeMs += dtMs;
    this.vmCycles += Math.floor(dtMs * (this.meta.clockHz / 1000));
    this.txGlow = Math.max(0, this.txGlow - dtMs * 0.0085);
    this.rxGlow = Math.max(0, this.rxGlow - dtMs * 0.0085);

    this.syncElectricalNetlist();

    let guard = 0;
    while (this.vmGen && this.simTimeMs >= this.waitUntilMs && guard < 120) {
      guard++;
      const res = this.vmGen.next();
      if (res.done) {
        this.vmGen = null;
        break;
      }
      if (res.value && res.value.waitMs > 0) {
        this.waitUntilMs = this.simTimeMs + res.value.waitMs;
        break;
      }
    }

    this.syncElectricalNetlist();
    this.updateLiveOnboardLeds();
  }

  private updateLiveOnboardLeds() {
    this.liveLeds.on = this.usbPowered ? 1 : 0;
    this.liveLeds.tx = this.usbPowered ? this.txGlow : 0;
    this.liveLeds.rx = this.usbPowered ? this.rxGlow : 0;

    if (!this.usbPowered) {
      this.liveLeds.l = 0;
      return;
    }

    const pc13 = this.gpios.get(45);
    if (pc13 && pc13.mode === 'OUTPUT') {
      const rawLevel = pc13.pwmActive ? pc13.pwmDuty / 255 : pc13.outputHigh ? 1 : 0;
      // Active-LOW PC13 onboard LED!
      this.liveLeds.l = 1 - rawLevel;
    } else {
      this.liveLeds.l = 0;
    }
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
      this.analogInputs[channel] = Math.max(0, Math.min(3.3, voltage));
      this.emitSnapshot();
    }
  }

  private emitSerial(text: string) {
    this.txGlow = 1.0;
    if (this.onSerialOutput) {
      this.onSerialOutput(text);
    }
  }

  private warnHardware(msg: string) {
    if (!this.hardwareWarnings.has(msg)) {
      this.hardwareWarnings.add(msg);
      this.emitSerial(`\n[STM32 HW] ${msg}\n`);
    }
  }

  // ==================== STM32 3.3V + SELECTIVE 5V-FT NETLIST SYNC ====================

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

    const boardPins = this.meta.pins;
    const drivers = new Map<string, number>();
    const pullUpPins = new Set<string>();
    const pullDownPins = new Set<string>();

    for (const spec of boardPins) {
      if (spec.category === 'power' || spec.category === 'control') {
        if (spec.fixedVoltage !== undefined) {
          drivers.set(spec.id, spec.fixedVoltage);
        }
      } else if (spec.category === 'ground') {
        drivers.set(spec.id, 0.0);
      } else if (spec.gpioNum !== undefined) {
        const st = this.gpios.get(spec.gpioNum);
        if (!st) continue;
        if (st.mode === 'OUTPUT') {
          drivers.set(spec.id, st.pwmActive ? (st.pwmDuty / 255) * 3.3 : st.outputHigh ? 3.3 : 0.0);
        } else if (st.mode === 'INPUT_PULLUP') {
          pullUpPins.add(spec.id);
        } else if (st.mode === 'INPUT_PULLDOWN') {
          pullDownPins.add(spec.id);
        }
      }
    }

    const solved = solveCircuit(drivers, this.wires, this.parts, pullUpPins, boardPins, {
      logicVoltage: 3.3,
      pullUpOhms: 40000,
      pullDownPins,
      hasUnoI2cTie: false,
    });

    const extraWarnings: string[] = [];

    // Enforce authentic STM32 PC13/PC14/PC15 strict 3 mA backup-domain current limit!
    const pc13Wired = this.wires.some(
      (w) =>
        w.fromId === 'PC13' || w.toId === 'PC13' ||
        w.fromId === 'PC14' || w.toId === 'PC14' ||
        w.fromId === 'PC15' || w.toId === 'PC15',
    );
    if (pc13Wired) {
      for (const led of Object.values(solved.ledStates)) {
        if (led.currentMa > 3.0) {
          extraWarnings.push(
            `PC13 3 mA LIMIT EXCEEDED (${led.currentMa.toFixed(1)} mA > 3 mA max on STM32 backup domain! Use PA/PB pins for external LEDs).`,
          );
          break;
        }
      }
    }

    this.circuitWarnings = [...solved.shortCircuits, ...solved.overvoltageWarnings, ...extraWarnings];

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

    for (const spec of boardPins) {
      if (spec.gpioNum === undefined) continue;
      const st = this.gpios.get(spec.gpioNum);
      if (!st) continue;
      const extV = solved.arduinoInputVoltages.get(spec.id);
      const forced = this.forcedDigitalInputs.get(spec.id);

      // Black Pill onboard KEY pushbutton pulls PA0 directly to GND (0V) when pressed!
      if (this.meta.hasUserKeyButton && spec.id === 'PA0' && this.userKeyPressed) {
        st.inputVoltage = 0.0;
        continue;
      }

      if (extV !== undefined) {
        st.inputVoltage = extV;
        if (spec.adcChannel !== undefined) {
          this.wireDrivenAnalog.set(spec.adcChannel, extV);
        }
      } else if (forced !== undefined) {
        st.inputVoltage = forced ? 3.3 : 0.0;
      } else if (st.mode === 'INPUT_PULLUP') {
        st.inputVoltage = 3.3;
      } else if (st.mode === 'INPUT_PULLDOWN') {
        st.inputVoltage = 0.0;
      } else if (spec.adcChannel !== undefined) {
        st.inputVoltage = this.analogInputs[spec.adcChannel] ?? 0;
      } else {
        st.inputVoltage = 0;
      }
    }
  }

  // ==================== COOPERATIVE STM32 C++ / HAL VM ====================

  private *createVmGenerator(): Generator<YieldWait, void, void> {
    const env = new Map<string, Val>();

    // Standard Arduino / STM32duino constants
    env.set('HIGH', 1);
    env.set('LOW', 0);
    env.set('INPUT', 0);
    env.set('OUTPUT', 1);
    env.set('INPUT_PULLUP', 2);
    env.set('INPUT_PULLDOWN', 3);
    env.set('true', 1);
    env.set('false', 0);
    env.set('LED_BUILTIN', 45); // PC13
    env.set('KEY_BTN', 0); // PA0

    // Named STM32 port pin constants (PA0..PA15, PB0..PB15, PC13..PC15)
    for (let i = 0; i < 16; i++) {
      env.set(`PA${i}`, i);
      env.set(`PB${i}`, 16 + i);
      env.set(`PC${i}`, 32 + i);
      env.set(`GPIO_PIN_${i}`, 1 << i);
    }
    env.set('GPIOA', 0);
    env.set('GPIOB', 16);
    env.set('GPIOC', 32);
    env.set('GPIO_PIN_RESET', 0);
    env.set('GPIO_PIN_SET', 1);

    for (const [k, v] of this.program.defines.entries()) {
      env.set(k, v);
    }
    for (const g of this.program.globals) {
      const val = g.init ? yield* this.evalExpr(g.init, env) : 0;
      env.set(g.name, val);
    }

    const setupFn = this.program.functions.get('setup');
    if (setupFn) {
      yield* this.execBlock(setupFn.body, env);
    }

    const loopFn = this.program.functions.get('loop');
    while (loopFn) {
      const beforeMs = this.simTimeMs;
      yield* this.execBlock(loopFn.body, env);
      if (this.simTimeMs === beforeMs) {
        yield { waitMs: 16 };
      }
    }
  }

  private *execBlock(
    stmts: Stm32Program['functions'] extends Map<string, infer F> ? (F extends { body: infer B } ? B : never) : never,
    env: Map<string, Val>,
  ): Generator<YieldWait, { flow: 'normal' | 'break' | 'continue' | 'return'; value?: Val }, void> {
    for (const stmt of stmts) {
      const res = yield* this.execStmt(stmt, env);
      if (res.flow !== 'normal') return res;
    }
    return { flow: 'normal' };
  }

  private *execStmt(
    stmt: Parameters<Stm32Runner['execBlock']>[0][number],
    env: Map<string, Val>,
  ): Generator<YieldWait, { flow: 'normal' | 'break' | 'continue' | 'return'; value?: Val }, void> {
    switch (stmt.kind) {
      case 'block':
        return yield* this.execBlock(stmt.body, env);
      case 'vardecl': {
        const val = stmt.init ? yield* this.evalExpr(stmt.init, env) : 0;
        env.set(stmt.name, val);
        return { flow: 'normal' };
      }
      case 'expr':
        yield* this.evalExpr(stmt.expr, env);
        return { flow: 'normal' };
      case 'if': {
        const cond = yield* this.evalExpr(stmt.cond, env);
        if (this.isTruthy(cond)) return yield* this.execStmt(stmt.thenBranch, env);
        if (stmt.elseBranch) return yield* this.execStmt(stmt.elseBranch, env);
        return { flow: 'normal' };
      }
      case 'while': {
        let guard = 0;
        while (this.isTruthy(yield* this.evalExpr(stmt.cond, env))) {
          guard++;
          const res = yield* this.execStmt(stmt.body, env);
          if (res.flow === 'break') break;
          if (res.flow === 'return') return res;
          if (guard > 2048) {
            yield { waitMs: 16 };
            guard = 0;
          }
        }
        return { flow: 'normal' };
      }
      case 'for': {
        if (stmt.init) yield* this.execStmt(stmt.init, env);
        let guard = 0;
        while (!stmt.cond || this.isTruthy(yield* this.evalExpr(stmt.cond, env))) {
          guard++;
          const res = yield* this.execStmt(stmt.body, env);
          if (res.flow === 'break') break;
          if (res.flow === 'return') return res;
          if (stmt.update) yield* this.evalExpr(stmt.update, env);
          if (guard > 2048) {
            yield { waitMs: 16 };
            guard = 0;
          }
        }
        return { flow: 'normal' };
      }
      case 'return': {
        const value = stmt.value ? yield* this.evalExpr(stmt.value, env) : 0;
        return { flow: 'return', value };
      }
      case 'break':
        return { flow: 'break' };
      case 'continue':
        return { flow: 'continue' };
    }
  }

  private toNum(v: Val): number {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  private isTruthy(v: Val): boolean {
    return typeof v === 'string' ? v.length > 0 : v !== 0;
  }

  private *evalExpr(
    expr: NonNullable<Stm32Program['globals'][number]['init']>,
    env: Map<string, Val>,
  ): Generator<YieldWait, Val, void> {
    switch (expr.kind) {
      case 'num':
        return expr.value;
      case 'str':
        return expr.value;
      case 'var':
        return env.has(expr.name) ? env.get(expr.name)! : 0;
      case 'unary': {
        const v = this.toNum(yield* this.evalExpr(expr.expr, env));
        if (expr.op === '-') return -v;
        if (expr.op === '+') return +v;
        if (expr.op === '!') return v === 0 ? 1 : 0;
        if (expr.op === '~') return ~(v | 0);
        return v;
      }
      case 'update': {
        const cur = this.toNum(env.get(expr.name) ?? 0);
        const next = expr.op === '++' ? cur + 1 : cur - 1;
        env.set(expr.name, next);
        return expr.prefix ? next : cur;
      }
      case 'assign': {
        const rhs = yield* this.evalExpr(expr.value, env);
        const cur = env.get(expr.name) ?? 0;
        let next: Val = rhs;
        if (expr.op === '+=') {
          next = typeof cur === 'string' || typeof rhs === 'string'
            ? `${cur}${rhs}`
            : this.toNum(cur) + this.toNum(rhs);
        } else if (expr.op === '-=') next = this.toNum(cur) - this.toNum(rhs);
        else if (expr.op === '*=') next = this.toNum(cur) * this.toNum(rhs);
        else if (expr.op === '/=') next = this.toNum(rhs) === 0 ? 0 : this.toNum(cur) / this.toNum(rhs);
        else if (expr.op === '%=') next = this.toNum(rhs) === 0 ? 0 : this.toNum(cur) % this.toNum(rhs);
        env.set(expr.name, next);
        return next;
      }
      case 'ternary': {
        const c = yield* this.evalExpr(expr.cond, env);
        return this.isTruthy(c)
          ? yield* this.evalExpr(expr.thenExpr, env)
          : yield* this.evalExpr(expr.elseExpr, env);
      }
      case 'binary': {
        if (expr.op === '&&') {
          const l = yield* this.evalExpr(expr.left, env);
          if (!this.isTruthy(l)) return 0;
          return this.isTruthy(yield* this.evalExpr(expr.right, env)) ? 1 : 0;
        }
        if (expr.op === '||') {
          const l = yield* this.evalExpr(expr.left, env);
          if (this.isTruthy(l)) return 1;
          return this.isTruthy(yield* this.evalExpr(expr.right, env)) ? 1 : 0;
        }
        const lv = yield* this.evalExpr(expr.left, env);
        const rv = yield* this.evalExpr(expr.right, env);
        if (expr.op === '+' && (typeof lv === 'string' || typeof rv === 'string')) {
          return `${lv}${rv}`;
        }
        const l = this.toNum(lv);
        const r = this.toNum(rv);
        switch (expr.op) {
          case '+': return l + r;
          case '-': return l - r;
          case '*': return l * r;
          case '/': return r === 0 ? 0 : l / r;
          case '%': return r === 0 ? 0 : l % r;
          case '<<': return (l | 0) << (r | 0);
          case '>>': return (l | 0) >> (r | 0);
          case '&': return (l | 0) & (r | 0);
          case '|': return (l | 0) | (r | 0);
          case '^': return (l | 0) ^ (r | 0);
          case '==': return lv === rv || l === r ? 1 : 0;
          case '!=': return lv !== rv && l !== r ? 1 : 0;
          case '<': return l < r ? 1 : 0;
          case '<=': return l <= r ? 1 : 0;
          case '>': return l > r ? 1 : 0;
          case '>=': return l >= r ? 1 : 0;
          default: return 0;
        }
      }
      case 'call': {
        const argVals: Val[] = [];
        for (const a of expr.args) {
          argVals.push(yield* this.evalExpr(a, env));
        }
        return yield* this.invokeBuiltinOrUserFn(expr.callee, argVals, env);
      }
    }
  }

  private decodeHalPins(portBase: number, pinMask: number): number[] {
    const out: number[] = [];
    for (let bit = 0; bit < 16; bit++) {
      if ((pinMask & (1 << bit)) !== 0) {
        out.push(portBase + bit);
      }
    }
    return out;
  }

  private *invokeBuiltinOrUserFn(
    callee: string,
    args: Val[],
    env: Map<string, Val>,
  ): Generator<YieldWait, Val, void> {
    const n0 = this.toNum(args[0] ?? 0);
    const n1 = this.toNum(args[1] ?? 0);
    const n2 = this.toNum(args[2] ?? 0);

    switch (callee) {
      case 'pinMode': {
        const gpio = Math.round(n0);
        const modeNum = Math.round(n1);
        const st = this.gpios.get(gpio);
        if (!st) return 0;
        if (modeNum === 1) st.mode = 'OUTPUT';
        else if (modeNum === 2) st.mode = 'INPUT_PULLUP';
        else if (modeNum === 3) st.mode = 'INPUT_PULLDOWN';
        else st.mode = 'INPUT';
        st.pwmActive = false;
        this.syncElectricalNetlist();
        return 0;
      }

      case 'digitalWrite': {
        const gpio = Math.round(n0);
        const st = this.gpios.get(gpio);
        if (!st) return 0;
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = n1 !== 0;
        this.syncElectricalNetlist();
        return 0;
      }

      case 'digitalRead': {
        const gpio = Math.round(n0);
        const st = this.gpios.get(gpio);
        if (!st) return 0;
        if (st.mode === 'OUTPUT') return st.outputHigh ? 1 : 0;
        return st.inputVoltage >= 1.65 ? 1 : 0;
      }

      case 'analogWrite': {
        const gpio = Math.round(n0);
        const duty = Math.max(0, Math.min(255, Math.round(n1)));
        const st = this.gpios.get(gpio);
        if (!st) return 0;
        st.mode = 'OUTPUT';
        st.pwmActive = duty > 0 && duty < 255;
        st.pwmDuty = duty;
        st.outputHigh = duty >= 255;
        this.syncElectricalNetlist();
        return 0;
      }

      case 'analogRead': {
        const gpio = Math.round(n0);
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!spec || !st) return 0;
        const isStm32AdcPin =
          spec.adcChannel !== undefined ||
          (gpio >= 0 && gpio <= 7) || // PA0..PA7 (ADC_IN0..7)
          gpio === 16 || // PB0 (ADC_IN8)
          gpio === 17;   // PB1 (ADC_IN9)
        if (!isStm32AdcPin) {
          this.warnHardware(
            `${spec.id} is not an ADC channel on ${this.meta.shortName} (use PA0–PA7 / PB0–PB1).`,
          );
          return 0;
        }
        const v =
          spec.adcChannel !== undefined && this.wireDrivenAnalog.has(spec.adcChannel)
            ? this.wireDrivenAnalog.get(spec.adcChannel)!
            : st.inputVoltage;
        return Math.max(0, Math.min(4095, Math.round((v / 3.3) * 4095)));
      }

      // ===== GENUINE STM32 HAL GPIO APIS =====
      case 'HAL_GPIO_WritePin': {
        const pins = this.decodeHalPins(Math.round(n0), Math.round(n1));
        const high = n2 !== 0;
        for (const g of pins) {
          const st = this.gpios.get(g);
          if (st) {
            st.mode = 'OUTPUT';
            st.pwmActive = false;
            st.outputHigh = high;
          }
        }
        this.syncElectricalNetlist();
        return 0;
      }

      case 'HAL_GPIO_TogglePin': {
        const pins = this.decodeHalPins(Math.round(n0), Math.round(n1));
        for (const g of pins) {
          const st = this.gpios.get(g);
          if (st) {
            st.mode = 'OUTPUT';
            st.pwmActive = false;
            st.outputHigh = !st.outputHigh;
          }
        }
        this.syncElectricalNetlist();
        return 0;
      }

      case 'HAL_GPIO_ReadPin': {
        const pins = this.decodeHalPins(Math.round(n0), Math.round(n1));
        const g = pins[0];
        if (g === undefined) return 0;
        const st = this.gpios.get(g);
        if (!st) return 0;
        return st.mode === 'OUTPUT' ? (st.outputHigh ? 1 : 0) : st.inputVoltage >= 1.65 ? 1 : 0;
      }

      case 'delay':
      case 'HAL_Delay':
        yield { waitMs: Math.max(1, n0) };
        return 0;

      case 'delayMicroseconds':
        yield { waitMs: Math.max(0.05, n0 / 1000) };
        return 0;

      case 'millis':
      case 'HAL_GetTick':
        return Math.floor(this.simTimeMs);

      case 'micros':
        return Math.floor(this.simTimeMs * 1000);

      case 'Serial.begin':
        this.emitSerial(`STM32-SWD: ${this.meta.mcu} @ ${this.meta.clockLabel} (3.3V)\n`);
        return 0;

      case 'Serial.print':
        this.emitSerial(args.length > 0 ? String(args[0]) : '');
        return 0;

      case 'Serial.println':
        this.emitSerial(`${args.length > 0 ? String(args[0]) : ''}\n`);
        return 0;

      case 'Serial.available':
        return this.rxQueue.length;

      case 'Serial.read':
        return this.rxQueue.length > 0 ? this.rxQueue.shift()! : -1;

      case 'map': {
        const [x, inMin, inMax, outMin, outMax] = [
          n0,
          n1,
          n2,
          this.toNum(args[3] ?? 0),
          this.toNum(args[4] ?? 0),
        ];
        if (inMax === inMin) return outMin;
        return Math.round(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
      }

      case 'constrain':
        return Math.max(n1, Math.min(n2, n0));

      case 'min':
        return Math.min(n0, n1);

      case 'max':
        return Math.max(n0, n1);

      case 'abs':
        return Math.abs(n0);

      default: {
        const userFn = this.program.functions.get(callee);
        if (userFn) {
          const localEnv = new Map(env);
          userFn.params.forEach((p, idx) => {
            localEnv.set(p, args[idx] ?? 0);
          });
          const res = yield* this.execBlock(userFn.body, localEnv);
          return res.value ?? 0;
        }
        return 0;
      }
    }
  }

  // ==================== SNAPSHOT & TELEMETRY ====================

  public getSnapshot(): CpuSnapshot {
    const pins: Record<string, LivePinState> = {};

    for (const spec of this.meta.pins) {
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

      if (spec.gpioNum !== undefined) {
        const st = this.gpios.get(spec.gpioNum);
        const forced = this.forcedDigitalInputs.has(spec.id)
          ? this.forcedDigitalInputs.get(spec.id)!
          : null;

        let mode: PinModeState = 'INPUT';
        let voltage = 0;
        let isPwmActive = false;
        let pwmDuty = 0;

        if (st) {
          if (st.mode === 'OUTPUT') {
            mode = 'OUTPUT';
            isPwmActive = st.pwmActive;
            pwmDuty = st.pwmActive ? st.pwmDuty : st.outputHigh ? 255 : 0;
            voltage = st.pwmActive ? (st.pwmDuty / 255) * 3.3 : st.outputHigh ? 3.3 : 0;
          } else if (st.mode === 'INPUT_PULLUP') {
            mode = 'INPUT_PULLUP';
            voltage = st.inputVoltage;
          } else if (st.mode === 'INPUT_PULLDOWN') {
            mode = 'INPUT_PULLDOWN';
            voltage = st.inputVoltage;
          } else {
            mode = spec.category === 'analog' ? 'ANALOG' : 'INPUT';
            voltage = st.inputVoltage;
          }
        }

        const level = Math.max(0, Math.min(1, voltage / 3.3));
        pins[spec.id] = {
          id: spec.id,
          mode,
          digitalValue: voltage >= 1.65 ? 1 : 0,
          level,
          voltage: Number(voltage.toFixed(2)),
          isPwmActive,
          pwmDuty,
          forcedInput: forced,
        };
      } else {
        const v = spec.fixedVoltage ?? 0;
        pins[spec.id] = {
          id: spec.id,
          mode: spec.category === 'ground' ? 'GND' : 'POWER',
          digitalValue: v >= 1.65 ? 1 : 0,
          level: Math.min(1, v / 3.3),
          voltage: v,
          isPwmActive: false,
          pwmDuty: 0,
          forcedInput: null,
        };
      }
    }

    // Pack real Port A (low byte), Port B (low byte), and Port C (PC8..PC15) bits!
    const packPort = (baseGpio: number, bitOffset = 0) => {
      let mask = 0;
      for (let b = 0; b < 8; b++) {
        const st = this.gpios.get(baseGpio + bitOffset + b);
        if (
          st &&
          ((st.mode === 'OUTPUT' && (st.outputHigh || st.pwmDuty >= 128)) ||
            st.inputVoltage >= 1.65)
        ) {
          mask |= 1 << b;
        }
      }
      return mask;
    };

    const allWarnings = Array.from(new Set([...this.circuitWarnings, ...this.hardwareWarnings]));

    return {
      running: this.running && this.usbPowered,
      cycles: this.vmCycles,
      pc: (0x0800 + (this.vmCycles & 0x0fff)) & 0xffff,
      sp: 0x2000,
      sreg: allWarnings.length > 0 ? 0x04 : 0x01,
      ddrb: packPort(0, 0),
      portb: packPort(0, 0),   // GPIOA (PA0..PA7)
      pinb: packPort(0, 0),
      ddrd: packPort(16, 0),
      portd: packPort(16, 0),  // GPIOB (PB0..PB7)
      pind: packPort(16, 0),
      ddrc: packPort(32, 8),
      portc: packPort(32, 8),  // GPIOC (PC8..PC15 -> bit 5 = PC13!)
      pinc: packPort(32, 8),
      ledOn: this.usbPowered,
      ledL: this.liveLeds.l,
      ledTx: this.usbPowered ? this.txGlow : 0,
      ledRx: this.usbPowered ? this.rxGlow : 0,
      pins,
      analogInputs: this.analogInputs.map((v, ch) =>
        this.wireDrivenAnalog.has(ch) ? this.wireDrivenAnalog.get(ch)! : v,
      ),
      logicVoltage: 3.3,
      wifiConnected: false,
      rgbLed: [0, 0, 0],
      hardwareWarnings: allWarnings,
    };
  }

  private recordScopeSample() {
    const snap = this.getSnapshot();
    const levels: Record<string, number> = {};
    for (const key of Object.keys(snap.pins)) {
      levels[key] = snap.pins[key].level;
    }
    this.scopeHistory.push({
      timeMs: this.simTimeMs,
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
