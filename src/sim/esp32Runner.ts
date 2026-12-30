import {
  ESP32_BOARD_CATALOG,
  type Esp32BoardMeta,
  type Esp32BoardType,
} from '../components-sdk/boards/esp32Family';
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

// ==================== ESP32 C++ LEXER & AST COMPILER ====================

type TokKind =
  | 'num'
  | 'str'
  | 'ident'
  | 'op'
  | 'punct'
  | 'eof';

interface Tok {
  kind: TokKind;
  val: string;
  line: number;
}

type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: string; expr: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }
  | { kind: 'ternary'; cond: Expr; thenExpr: Expr; elseExpr: Expr }
  | { kind: 'assign'; name: string; op: string; value: Expr }
  | { kind: 'update'; name: string; op: '++' | '--'; prefix: boolean }
  | { kind: 'call'; callee: string; args: Expr[] };

type Stmt =
  | { kind: 'block'; body: Stmt[] }
  | { kind: 'vardecl'; name: string; init: Expr | null }
  | { kind: 'expr'; expr: Expr }
  | { kind: 'if'; cond: Expr; thenBranch: Stmt; elseBranch: Stmt | null }
  | { kind: 'while'; cond: Expr; body: Stmt }
  | { kind: 'for'; init: Stmt | null; cond: Expr | null; update: Expr | null; body: Stmt }
  | { kind: 'return'; value: Expr | null }
  | { kind: 'break' }
  | { kind: 'continue' };

interface FuncDecl {
  name: string;
  params: string[];
  body: Stmt[];
}

export interface Esp32Program {
  globals: Array<{ name: string; init: Expr | null }>;
  functions: Map<string, FuncDecl>;
  defines: Map<string, number | string>;
  source: string;
}

export interface Esp32CompileSuccess {
  ok: true;
  program: Esp32Program;
  byteCount: number;
  warnings: string[];
  disassemblyPreview: string[];
}

export interface Esp32CompileFailure {
  ok: false;
  error: string;
  line?: number;
}

export type Esp32CompileOutcome = Esp32CompileSuccess | Esp32CompileFailure;

const TYPE_KEYWORDS = new Set([
  'void',
  'int',
  'long',
  'short',
  'byte',
  'char',
  'float',
  'double',
  'bool',
  'boolean',
  'String',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'size_t',
  'auto',
]);

const MODIFIER_KEYWORDS = new Set(['const', 'unsigned', 'signed', 'static', 'volatile']);

function preprocessEsp32Source(source: string): {
  cleaned: string;
  defines: Map<string, number | string>;
} {
  const defines = new Map<string, number | string>();
  const lines = source.split(/\r?\n/);
  const outLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('#include')) {
      outLines.push('');
      continue;
    }
    if (trimmed.startsWith('#define')) {
      const m = trimmed.match(/^#define\s+([A-Za-z_]\w*)\s+(.+)$/);
      if (m) {
        const name = m[1];
        const rawVal = m[2].replace(/\/\/.*$/, '').trim();
        if (/^".*"$/.test(rawVal)) {
          defines.set(name, rawVal.slice(1, -1));
        } else {
          const n = Number(rawVal);
          if (!Number.isNaN(n)) defines.set(name, n);
        }
      }
      outLines.push('');
      continue;
    }
    outLines.push(rawLine);
  }
  return { cleaned: outLines.join('\n'), defines };
}

function tokenizeEsp32(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  const n = src.length;

  const multiOps = ['==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '++', '--'];

  while (i < n) {
    const ch = src[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n - 1 && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let s = '';
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          const esc = src[i + 1];
          s += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === 'r' ? '\r' : esc;
          i += 2;
        } else {
          if (src[i] === '\n') line++;
          s += src[i++];
        }
      }
      i++;
      toks.push({ kind: 'str', val: s, line });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let s = '';
      if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        s = src.slice(i, i + 2);
        i += 2;
        while (i < n && /[0-9a-fA-F]/.test(src[i])) s += src[i++];
      } else if (ch === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
        i += 2;
        let bits = '';
        while (i < n && /[01]/.test(src[i])) bits += src[i++];
        s = String(parseInt(bits || '0', 2));
      } else {
        while (i < n && /[0-9.]/.test(src[i])) s += src[i++];
      }
      // Consume optional U/L/F suffix
      while (i < n && /[uUlLfF]/.test(src[i])) i++;
      toks.push({ kind: 'num', val: s, line });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = '';
      while (i < n && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      toks.push({ kind: 'ident', val: id, line });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (multiOps.includes(two)) {
      toks.push({ kind: 'op', val: two, line });
      i += 2;
      continue;
    }
    if ('+-*/%&|^~!<>=?:'.includes(ch)) {
      toks.push({ kind: 'op', val: ch, line });
      i++;
      continue;
    }
    if ('(){}[];,.'.includes(ch)) {
      toks.push({ kind: 'punct', val: ch, line });
      i++;
      continue;
    }
    throw Object.assign(new Error(`Unexpected character '${ch}'`), { line });
  }

  toks.push({ kind: 'eof', val: '', line });
  return toks;
}

class Esp32Parser {
  private pos = 0;
  private toks: Tok[];

  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  private peek(offset = 0): Tok {
    return this.toks[Math.min(this.pos + offset, this.toks.length - 1)];
  }

  private next(): Tok {
    const t = this.peek();
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }

  private expect(val: string): Tok {
    const t = this.next();
    if (t.val !== val) {
      throw Object.assign(new Error(`Expected '${val}' but found '${t.val || 'EOF'}'`), {
        line: t.line,
      });
    }
    return t;
  }

  private isTypeStart(offset = 0): boolean {
    const t = this.peek(offset);
    return t.kind === 'ident' && (TYPE_KEYWORDS.has(t.val) || MODIFIER_KEYWORDS.has(t.val));
  }

  private consumeTypeSpec(): void {
    while (this.peek().kind === 'ident' && MODIFIER_KEYWORDS.has(this.peek().val)) {
      this.next();
    }
    if (this.peek().kind === 'ident' && TYPE_KEYWORDS.has(this.peek().val)) {
      this.next();
    }
    // Optional pointer/ref `*` or `&`
    while (this.peek().val === '*' || this.peek().val === '&') this.next();
  }

  public parseProgram(): {
    globals: Array<{ name: string; init: Expr | null }>;
    functions: Map<string, FuncDecl>;
  } {
    const globals: Array<{ name: string; init: Expr | null }> = [];
    const functions = new Map<string, FuncDecl>();

    while (this.peek().kind !== 'eof') {
      if (this.peek().val === ';') {
        this.next();
        continue;
      }
      if (this.isTypeStart()) {
        this.consumeTypeSpec();
        const nameTok = this.next();
        if (nameTok.kind !== 'ident') {
          throw Object.assign(new Error(`Expected identifier, found '${nameTok.val}'`), {
            line: nameTok.line,
          });
        }
        if (this.peek().val === '(') {
          this.next(); // '('
          const params: string[] = [];
          while (this.peek().val !== ')' && this.peek().kind !== 'eof') {
            if (this.isTypeStart()) this.consumeTypeSpec();
            const pTok = this.next();
            if (pTok.kind === 'ident') params.push(pTok.val);
            if (this.peek().val === ',') this.next();
          }
          this.expect(')');
          const body = this.parseBlock();
          functions.set(nameTok.val, { name: nameTok.val, params, body });
        } else {
          let init: Expr | null = null;
          if (this.peek().val === '=') {
            this.next();
            init = this.parseExpr();
          }
          this.expect(';');
          globals.push({ name: nameTok.val, init });
        }
      } else {
        throw Object.assign(
          new Error(`Unexpected top-level token '${this.peek().val}'`),
          { line: this.peek().line },
        );
      }
    }

    return { globals, functions };
  }

  private parseBlock(): Stmt[] {
    this.expect('{');
    const stmts: Stmt[] = [];
    while (this.peek().val !== '}' && this.peek().kind !== 'eof') {
      if (this.peek().val === ';') {
        this.next();
        continue;
      }
      stmts.push(this.parseStmt());
    }
    this.expect('}');
    return stmts;
  }

  private parseStmt(): Stmt {
    const t = this.peek();
    if (t.val === '{') return { kind: 'block', body: this.parseBlock() };
    if (t.kind === 'ident' && t.val === 'if') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const thenBranch = this.parseStmt();
      let elseBranch: Stmt | null = null;
      if (this.peek().kind === 'ident' && this.peek().val === 'else') {
        this.next();
        elseBranch = this.parseStmt();
      }
      return { kind: 'if', cond, thenBranch, elseBranch };
    }
    if (t.kind === 'ident' && t.val === 'while') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'while', cond, body };
    }
    if (t.kind === 'ident' && t.val === 'for') {
      this.next();
      this.expect('(');
      let init: Stmt | null = null;
      if (this.peek().val !== ';') {
        if (this.isTypeStart()) {
          init = this.parseVarDecl();
        } else {
          const e = this.parseExpr();
          this.expect(';');
          init = { kind: 'expr', expr: e };
        }
      } else {
        this.next();
      }
      let cond: Expr | null = null;
      if (this.peek().val !== ';') cond = this.parseExpr();
      this.expect(';');
      let update: Expr | null = null;
      if (this.peek().val !== ')') update = this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'for', init, cond, update, body };
    }
    if (t.kind === 'ident' && t.val === 'return') {
      this.next();
      let value: Expr | null = null;
      if (this.peek().val !== ';') value = this.parseExpr();
      this.expect(';');
      return { kind: 'return', value };
    }
    if (t.kind === 'ident' && t.val === 'break') {
      this.next();
      this.expect(';');
      return { kind: 'break' };
    }
    if (t.kind === 'ident' && t.val === 'continue') {
      this.next();
      this.expect(';');
      return { kind: 'continue' };
    }
    if (this.isTypeStart()) {
      return this.parseVarDecl();
    }
    const expr = this.parseExpr();
    this.expect(';');
    return { kind: 'expr', expr };
  }

  private parseVarDecl(): Stmt {
    this.consumeTypeSpec();
    const nameTok = this.next();
    if (nameTok.kind !== 'ident') {
      throw Object.assign(new Error(`Expected variable name, found '${nameTok.val}'`), {
        line: nameTok.line,
      });
    }
    let init: Expr | null = null;
    if (this.peek().val === '=') {
      this.next();
      init = this.parseExpr();
    }
    this.expect(';');
    return { kind: 'vardecl', name: nameTok.val, init };
  }

  private parseExpr(): Expr {
    return this.parseAssign();
  }

  private parseAssign(): Expr {
    const left = this.parseTernary();
    const op = this.peek().val;
    if (['=', '+=', '-=', '*=', '/=', '%='].includes(op)) {
      if (left.kind !== 'var') {
        throw Object.assign(new Error(`Invalid assignment target`), { line: this.peek().line });
      }
      this.next();
      const right = this.parseAssign();
      return { kind: 'assign', name: left.name, op, value: right };
    }
    return left;
  }

  private parseTernary(): Expr {
    const cond = this.parseOr();
    if (this.peek().val === '?') {
      this.next();
      const thenExpr = this.parseExpr();
      this.expect(':');
      const elseExpr = this.parseTernary();
      return { kind: 'ternary', cond, thenExpr, elseExpr };
    }
    return cond;
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.peek().val === '||') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseBitOr();
    while (this.peek().val === '&&') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseBitOr() };
    }
    return left;
  }

  private parseBitOr(): Expr {
    let left = this.parseBitXor();
    while (this.peek().val === '|') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseBitXor() };
    }
    return left;
  }

  private parseBitXor(): Expr {
    let left = this.parseBitAnd();
    while (this.peek().val === '^') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseBitAnd() };
    }
    return left;
  }

  private parseBitAnd(): Expr {
    let left = this.parseEquality();
    while (this.peek().val === '&') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseEquality() };
    }
    return left;
  }

  private parseEquality(): Expr {
    let left = this.parseRel();
    while (this.peek().val === '==' || this.peek().val === '!=') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseRel() };
    }
    return left;
  }

  private parseRel(): Expr {
    let left = this.parseShift();
    while (['<', '<=', '>', '>='].includes(this.peek().val)) {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseShift() };
    }
    return left;
  }

  private parseShift(): Expr {
    let left = this.parseAdd();
    while (this.peek().val === '<<' || this.peek().val === '>>') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (this.peek().val === '+' || this.peek().val === '-') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.parseUnary();
    while (this.peek().val === '*' || this.peek().val === '/' || this.peek().val === '%') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): Expr {
    const t = this.peek();
    if (t.val === '++' || t.val === '--') {
      this.next();
      const target = this.next();
      if (target.kind !== 'ident') {
        throw Object.assign(new Error(`Expected variable after '${t.val}'`), { line: target.line });
      }
      return { kind: 'update', name: target.val, op: t.val as '++' | '--', prefix: true };
    }
    if (['-', '+', '!', '~'].includes(t.val)) {
      this.next();
      return { kind: 'unary', op: t.val, expr: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.kind === 'num') {
      this.next();
      return { kind: 'num', value: Number(t.val) };
    }
    if (t.kind === 'str') {
      this.next();
      return { kind: 'str', value: t.val };
    }
    if (t.val === '(') {
      this.next();
      // C-style cast like `(int)x`
      if (this.isTypeStart() && this.peek(1).val === ')') {
        this.consumeTypeSpec();
        this.expect(')');
        return this.parseUnary();
      }
      const expr = this.parseExpr();
      this.expect(')');
      return expr;
    }
    if (t.kind === 'ident') {
      this.next();
      let name = t.val;
      // Support dotted API calls like `Serial.println(...)`, `WiFi.begin(...)`
      while (this.peek().val === '.') {
        this.next();
        const prop = this.next();
        name = `${name}.${prop.val}`;
      }
      if (this.peek().val === '(') {
        this.next();
        const args: Expr[] = [];
        while (this.peek().val !== ')' && this.peek().kind !== 'eof') {
          args.push(this.parseExpr());
          if (this.peek().val === ',') this.next();
        }
        this.expect(')');
        return { kind: 'call', callee: name, args };
      }
      if (this.peek().val === '++' || this.peek().val === '--') {
        const op = this.next().val as '++' | '--';
        return { kind: 'update', name, op, prefix: false };
      }
      return { kind: 'var', name };
    }
    throw Object.assign(new Error(`Unexpected token '${t.val || 'EOF'}'`), { line: t.line });
  }
}

export function compileEsp32Sketch(
  source: string,
  boardType: Esp32BoardType = 'esp32-devkit-v1',
): Esp32CompileOutcome {
  try {
    const meta = ESP32_BOARD_CATALOG[boardType];
    const { cleaned, defines } = preprocessEsp32Source(source);
    const toks = tokenizeEsp32(cleaned);
    const parser = new Esp32Parser(toks);
    const { globals, functions } = parser.parseProgram();

    if (!functions.has('setup')) {
      return { ok: false, error: 'Missing required `void setup()` function.' };
    }
    if (!functions.has('loop')) {
      return { ok: false, error: 'Missing required `void loop()` function.' };
    }

    const warnings: string[] = [];
    // Static check for classic ESP32 input-only pin mistakes
    if (/\bpinMode\s*\(\s*(34|35|36|39)\s*,\s*(OUTPUT|INPUT_PULLUP|INPUT_PULLDOWN)\s*\)/.test(source)) {
      warnings.push('GPIO34/35/36/39 are INPUT-ONLY on ESP32 (no OUTPUT driver or pull resistors!).');
    }

    // Realistic ESP-IDF / Arduino-ESP32 firmware image size estimate (~220 KB base Wi-Fi/FreeRTOS image + user code)
    const usesWifi = /\bWiFi\./.test(source);
    const baseSize = usesWifi ? 684_240 : 248_120;
    const byteCount = baseSize + source.length * 14;

    const disassemblyPreview = [
      `; Target: ${meta.name} (${meta.arch} @ ${meta.clockLabel})`,
      `; Logic: 3.3V CMOS · 12-bit SAR ADC (0..4095) · LEDC 16-ch PWM`,
      `0x400d0000 <app_main>:`,
      `  400d0000:  entry    a1, 32`,
      `  400d0003:  call8    initArduino`,
      `  400d0006:  call8    setup`,
      `0x400d0010 <loopTask>:`,
      `  400d0010:  call8    loop`,
      `  400d0013:  call8    vTaskDelay`,
      `  400d0016:  j        0x400d0010 <loopTask>`,
    ];

    return {
      ok: true,
      program: { globals, functions, defines, source },
      byteCount,
      warnings,
      disassemblyPreview,
    };
  } catch (err) {
    const e = err as Error & { line?: number };
    return {
      ok: false,
      error: e.message || 'ESP32 C++ syntax error',
      line: e.line,
    };
  }
}

// ==================== ESP32 REAL-TIME HARDWARE RUNTIME ====================

interface GpioHardwareState {
  mode: 'INPUT' | 'INPUT_PULLUP' | 'INPUT_PULLDOWN' | 'OUTPUT' | 'DAC';
  outputHigh: boolean;
  pwmActive: boolean;
  pwmDuty: number; // 0..255
  dacValue: number; // 0..255 (true analog 0..3.3V on GPIO25/26)
  inputVoltage: number;
}

type Val = number | string;

interface YieldWait {
  waitMs: number;
}

/**
 * Genuine 3.3V ESP32 Hardware Virtual Machine & Circuit Runner.
 * - Real 3.3V logic levels (HIGH=3.3V, LOW=0V, threshold=1.65V)
 * - Real 45kΩ internal INPUT_PULLUP & INPUT_PULLDOWN
 * - Real 12-bit SAR ADC (0..4095 over 0..3.3V) + ADC2/Wi-Fi conflict enforcement
 * - Real Input-Only GPIO34/35/36/39 hardware rejection
 * - Real 8-bit hardware DAC (dacWrite on GPIO25/26)
 * - Real any-pin LEDC PWM + live 3D RGB NeoPixel (neopixelWrite)
 * - Real 5V-on-3.3V-GPIO over-voltage protection warnings
 */
export class Esp32Runner {
  private boardType: Esp32BoardType;
  private program: Esp32Program;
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

  private gpios = new Map<number, GpioHardwareState>();
  private ledcChannels = new Map<number, { pin: number; duty: number }>();
  private adcResolutionBits = 12;

  private wifiConnected = false;
  private wifiSsid = '';
  private wifiIp = '0.0.0.0';

  private forcedDigitalInputs = new Map<string, boolean>();
  private wires: UniversalWire[] = [];
  private parts: BreadboardPart[] = [];
  private analogInputs = [1.65, 0.85, 2.45, 0.0, 0.0, 0.0]; // 0..3.3V sliders
  private wireDrivenAnalog = new Map<number, number>();
  private hardwareWarnings = new Set<string>();
  private circuitWarnings: string[] = [];

  public scopeHistory: ScopeSample[] = [];
  private maxScopeSamples = 240;

  // Live 60fps ref-driven visual state for Three.js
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

  constructor(boardType: Esp32BoardType, program: Esp32Program) {
    this.boardType = boardType;
    this.program = program;
    this.initHardwareState();
  }

  private get meta(): Esp32BoardMeta {
    return ESP32_BOARD_CATALOG[this.boardType];
  }

  private getPinSpecByGpio(gpio: number): ComponentPinSpec | undefined {
    return this.meta.pins.find((p) => p.gpioNum === gpio);
  }

  private initHardwareState() {
    this.gpios.clear();
    this.ledcChannels.clear();
    this.hardwareWarnings.clear();
    this.circuitWarnings = [];
    this.wifiConnected = false;
    this.wifiSsid = '';
    this.wifiIp = '0.0.0.0';
    this.adcResolutionBits = 12;
    this.simTimeMs = 0;
    this.waitUntilMs = 0;
    this.vmCycles = 0;
    this.txGlow = 0;
    this.rxGlow = 0;
    this.liveLeds.rgb = [0, 0, 0];

    for (const pin of this.meta.pins) {
      if (pin.gpioNum !== undefined) {
        this.gpios.set(pin.gpioNum, {
          mode: 'INPUT',
          outputHigh: false,
          pwmActive: false,
          pwmDuty: 0,
          dacValue: 0,
          inputVoltage: 0,
        });
      }
    }

    this.vmGen = this.createVmGenerator();
    this.syncElectricalNetlist();
  }

  public setBoardType(boardType: Esp32BoardType, starterProgram?: Esp32Program) {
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
      this.liveLeds.rgb = [0, 0, 0];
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

  public loadProgram(program: Esp32Program, autoStart = true) {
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

  /** Deterministically advances virtual ESP32 time (used by 60fps loop AND automated unit tests!) */
  public advanceMs(dtMs: number) {
    if (!this.usbPowered) return;
    this.simTimeMs += dtMs;
    const mhz = this.meta.clockLabel.startsWith('160') ? 160_000 : 240_000;
    this.vmCycles += Math.floor(dtMs * mhz);
    this.txGlow = Math.max(0, this.txGlow - dtMs * 0.0085);
    this.rxGlow = Math.max(0, this.rxGlow - dtMs * 0.0085);

    this.syncElectricalNetlist();

    // Advance VM until next delay() or step budget exhausted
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

    const ledPinSpec = this.meta.pins.find((p) => p.id === this.meta.onboardLedPinId);
    if (ledPinSpec?.gpioNum !== undefined) {
      const st = this.gpios.get(ledPinSpec.gpioNum);
      if (st && st.mode === 'OUTPUT') {
        const rawLevel = st.pwmActive ? st.pwmDuty / 255 : st.outputHigh ? 1 : 0;
        this.liveLeds.l = this.meta.onboardLedActiveLow ? 1 - rawLevel : rawLevel;
      } else {
        this.liveLeds.l = 0;
      }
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
      this.emitSerial(`\n[ESP32 HW] ${msg}\n`);
    }
  }

  // ==================== ESP32 3.3V ELECTRICAL NETLIST SYNC ====================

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
          if (st.pwmActive) {
            drivers.set(spec.id, (st.pwmDuty / 255) * 3.3);
          } else {
            drivers.set(spec.id, st.outputHigh ? 3.3 : 0.0);
          }
        } else if (st.mode === 'DAC') {
          drivers.set(spec.id, (st.dacValue / 255) * 3.3);
        } else if (st.mode === 'INPUT_PULLUP' && !spec.inputOnly) {
          pullUpPins.add(spec.id);
        } else if (st.mode === 'INPUT_PULLDOWN' && !spec.inputOnly) {
          pullDownPins.add(spec.id);
        }
      }
    }

    const solved = solveCircuit(drivers, this.wires, this.parts, pullUpPins, boardPins, {
      logicVoltage: 3.3,
      pullUpOhms: 45000,
      pullDownPins,
      hasUnoI2cTie: false,
    });

    this.circuitWarnings = [...solved.shortCircuits, ...solved.overvoltageWarnings];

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

    // Feed resolved external voltages back into ESP32 GPIO input stages & 12-bit ADC channels
    for (const spec of boardPins) {
      if (spec.gpioNum === undefined) continue;
      const st = this.gpios.get(spec.gpioNum);
      if (!st) continue;
      const extV = solved.arduinoInputVoltages.get(spec.id);
      const forced = this.forcedDigitalInputs.get(spec.id);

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

  // ==================== COOPERATIVE ESP32 C++ VM ====================

  private *createVmGenerator(): Generator<YieldWait, void, void> {
    const env = new Map<string, Val>();

    // Built-in ESP32 Arduino constants
    const ledPinSpec = this.meta.pins.find((p) => p.id === this.meta.onboardLedPinId);
    env.set('HIGH', 1);
    env.set('LOW', 0);
    env.set('INPUT', 0);
    env.set('OUTPUT', 1);
    env.set('INPUT_PULLUP', 2);
    env.set('INPUT_PULLDOWN', 3);
    env.set('true', 1);
    env.set('false', 0);
    env.set('LED_BUILTIN', ledPinSpec?.gpioNum ?? 2);
    env.set('WL_CONNECTED', 3);
    env.set('WL_DISCONNECTED', 6);
    env.set('PI', Math.PI);

    // Apply #define macros
    for (const [k, v] of this.program.defines.entries()) {
      env.set(k, v);
    }

    // Initialize global variables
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
      const prevTime = this.simTimeMs;
      yield* this.execBlock(loopFn.body, env);
      // Cooperative yield if user's loop() had no delay()
      if (this.simTimeMs === prevTime) {
        yield { waitMs: 16 };
      }
    }
  }

  private *execBlock(
    stmts: Stmt[],
    env: Map<string, Val>,
  ): Generator<YieldWait, { signal?: 'return' | 'break' | 'continue'; value?: Val }, void> {
    for (const s of stmts) {
      const res = yield* this.execStmt(s, env);
      if (res.signal) return res;
    }
    return {};
  }

  private *execStmt(
    stmt: Stmt,
    env: Map<string, Val>,
  ): Generator<YieldWait, { signal?: 'return' | 'break' | 'continue'; value?: Val }, void> {
    switch (stmt.kind) {
      case 'block':
        return yield* this.execBlock(stmt.body, env);
      case 'vardecl': {
        const v = stmt.init ? yield* this.evalExpr(stmt.init, env) : 0;
        env.set(stmt.name, v);
        return {};
      }
      case 'expr':
        yield* this.evalExpr(stmt.expr, env);
        return {};
      case 'if': {
        const cond = yield* this.evalExpr(stmt.cond, env);
        if (this.isTruthy(cond)) {
          return yield* this.execStmt(stmt.thenBranch, env);
        } else if (stmt.elseBranch) {
          return yield* this.execStmt(stmt.elseBranch, env);
        }
        return {};
      }
      case 'while': {
        let iter = 0;
        while (this.isTruthy(yield* this.evalExpr(stmt.cond, env))) {
          if (++iter > 500) {
            yield { waitMs: 4 };
            iter = 0;
          }
          const res = yield* this.execStmt(stmt.body, env);
          if (res.signal === 'break') break;
          if (res.signal === 'return') return res;
        }
        return {};
      }
      case 'for': {
        if (stmt.init) yield* this.execStmt(stmt.init, env);
        let iter = 0;
        while (!stmt.cond || this.isTruthy(yield* this.evalExpr(stmt.cond, env))) {
          if (++iter > 500) {
            yield { waitMs: 4 };
            iter = 0;
          }
          const res = yield* this.execStmt(stmt.body, env);
          if (res.signal === 'break') break;
          if (res.signal === 'return') return res;
          if (stmt.update) yield* this.evalExpr(stmt.update, env);
        }
        return {};
      }
      case 'return': {
        const v = stmt.value ? yield* this.evalExpr(stmt.value, env) : 0;
        return { signal: 'return', value: v };
      }
      case 'break':
        return { signal: 'break' };
      case 'continue':
        return { signal: 'continue' };
    }
  }

  private isTruthy(v: Val): boolean {
    return typeof v === 'string' ? v.length > 0 : v !== 0;
  }

  private toNum(v: Val): number {
    return typeof v === 'number' ? v : Number(v) || 0;
  }

  private *evalExpr(expr: Expr, env: Map<string, Val>): Generator<YieldWait, Val, void> {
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
        if (expr.op === '~') return ~v;
        return v;
      }
      case 'ternary': {
        const c = yield* this.evalExpr(expr.cond, env);
        return this.isTruthy(c)
          ? yield* this.evalExpr(expr.thenExpr, env)
          : yield* this.evalExpr(expr.elseExpr, env);
      }
      case 'assign': {
        const r = yield* this.evalExpr(expr.value, env);
        const cur = env.get(expr.name) ?? 0;
        let next: Val = r;
        if (expr.op === '+=') {
          next = typeof cur === 'string' || typeof r === 'string'
            ? `${cur}${r}`
            : this.toNum(cur) + this.toNum(r);
        } else if (expr.op === '-=') next = this.toNum(cur) - this.toNum(r);
        else if (expr.op === '*=') next = this.toNum(cur) * this.toNum(r);
        else if (expr.op === '/=') next = this.toNum(r) === 0 ? 0 : this.toNum(cur) / this.toNum(r);
        else if (expr.op === '%=') next = this.toNum(r) === 0 ? 0 : this.toNum(cur) % this.toNum(r);
        env.set(expr.name, next);
        return next;
      }
      case 'update': {
        const cur = this.toNum(env.get(expr.name) ?? 0);
        const next = expr.op === '++' ? cur + 1 : cur - 1;
        env.set(expr.name, next);
        return expr.prefix ? next : cur;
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

  private *invokeBuiltinOrUserFn(
    callee: string,
    args: Val[],
    env: Map<string, Val>,
  ): Generator<YieldWait, Val, void> {
    const n0 = this.toNum(args[0] ?? 0);
    const n1 = this.toNum(args[1] ?? 0);
    const n2 = this.toNum(args[2] ?? 0);
    const n3 = this.toNum(args[3] ?? 0);

    switch (callee) {
      case 'pinMode': {
        const gpio = Math.round(n0);
        const modeNum = Math.round(n1);
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!st || !spec) return 0;

        if (spec.inputOnly && modeNum !== 0) {
          this.warnHardware(
            `GPIO${gpio} is INPUT-ONLY on ${this.meta.shortName} (no OUTPUT driver or internal pull-up/down!).`,
          );
          st.mode = 'INPUT';
          return 0;
        }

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
        const high = n1 !== 0;
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!st || !spec) return 0;
        if (spec.inputOnly) {
          this.warnHardware(`Cannot digitalWrite(GPIO${gpio}) — pin is INPUT-ONLY!`);
          return 0;
        }
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = high;
        // Also light RGB NeoPixel white if driven digitally on RGB pin
        if (this.meta.hasRgbNeoPixel && spec.id === this.meta.rgbPinId) {
          this.liveLeds.rgb = high ? [0, 210, 240] : [0, 0, 0];
        }
        this.syncElectricalNetlist();
        return 0;
      }

      case 'digitalRead': {
        const gpio = Math.round(n0);
        const st = this.gpios.get(gpio);
        if (!st) return 0;
        if (st.mode === 'OUTPUT') return st.outputHigh ? 1 : 0;
        return st.inputVoltage >= 1.65 ? 1 : 0; // 3.3V CMOS threshold (~1.65V)
      }

      case 'analogWrite':
      case 'ledcWrite': {
        let gpio = Math.round(n0);
        const duty = Math.max(0, Math.min(255, Math.round(n1)));
        if (callee === 'ledcWrite' && this.ledcChannels.has(gpio)) {
          const ch = this.ledcChannels.get(gpio)!;
          ch.duty = duty;
          gpio = ch.pin;
        }
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!st || !spec) return 0;
        if (spec.inputOnly) {
          this.warnHardware(`Cannot PWM/analogWrite(GPIO${gpio}) — pin is INPUT-ONLY!`);
          return 0;
        }
        st.mode = 'OUTPUT';
        st.pwmActive = duty > 0 && duty < 255;
        st.pwmDuty = duty;
        st.outputHigh = duty >= 255;
        this.syncElectricalNetlist();
        return 0;
      }

      case 'ledcSetup': {
        const ch = Math.round(n0);
        if (!this.ledcChannels.has(ch)) {
          this.ledcChannels.set(ch, { pin: -1, duty: 0 });
        }
        return n1;
      }

      case 'ledcAttachPin': {
        const pin = Math.round(n0);
        const ch = Math.round(n1);
        this.ledcChannels.set(ch, { pin, duty: 0 });
        return 1;
      }

      case 'ledcAttach': {
        const pin = Math.round(n0);
        this.ledcChannels.set(pin, { pin, duty: 0 });
        return 1;
      }

      case 'dacWrite': {
        const gpio = Math.round(n0);
        const val = Math.max(0, Math.min(255, Math.round(n1)));
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!st || !spec) return 0;
        if (!spec.dacChannel) {
          this.warnHardware(
            `GPIO${gpio} has no hardware DAC on ${this.meta.shortName} (only GPIO25/GPIO26 on classic ESP32!).`,
          );
          return 0;
        }
        st.mode = 'DAC';
        st.pwmActive = false;
        st.dacValue = val;
        this.syncElectricalNetlist();
        return 0;
      }

      case 'neopixelWrite':
      case 'rgbLedWrite': {
        const gpio = Math.round(n0);
        const r = Math.max(0, Math.min(255, Math.round(n1)));
        const g = Math.max(0, Math.min(255, Math.round(n2)));
        const b = Math.max(0, Math.min(255, Math.round(n3)));
        const st = this.gpios.get(gpio);
        if (st) {
          st.mode = 'OUTPUT';
          st.outputHigh = r + g + b > 0;
          st.pwmActive = false;
        }
        this.liveLeds.rgb = [r, g, b];
        this.syncElectricalNetlist();
        return 0;
      }

      case 'analogReadResolution': {
        this.adcResolutionBits = Math.max(9, Math.min(12, Math.round(n0)));
        return 0;
      }

      case 'analogRead': {
        const gpio = Math.round(n0);
        const spec = this.getPinSpecByGpio(gpio);
        const st = this.gpios.get(gpio);
        if (!spec || !st) return 0;
        if (spec.adcUnit === undefined && spec.adcChannel === undefined) {
          this.warnHardware(
            `GPIO${gpio} has no ADC channel on ${this.meta.shortName} (use ADC1 pins!).`,
          );
          return 0;
        }
        if (spec.adcUnit === 2 && this.meta.hasAdc2WifiConflict && this.wifiConnected) {
          this.warnHardware(
            `ADC2 pin GPIO${gpio} conflicts with active Wi-Fi radio! Use ADC1 (GPIO32–39) while Wi-Fi is ON.`,
          );
          return 0;
        }
        const v =
          spec.adcChannel !== undefined && this.wireDrivenAnalog.has(spec.adcChannel)
            ? this.wireDrivenAnalog.get(spec.adcChannel)!
            : st.inputVoltage;
        const maxVal = (1 << this.adcResolutionBits) - 1;
        return Math.max(0, Math.min(maxVal, Math.round((v / 3.3) * maxVal)));
      }

      case 'delay':
        yield { waitMs: Math.max(1, n0) };
        return 0;

      case 'delayMicroseconds':
        yield { waitMs: Math.max(0.05, n0 / 1000) };
        return 0;

      case 'millis':
        return Math.floor(this.simTimeMs);

      case 'micros':
        return Math.floor(this.simTimeMs * 1000);

      case 'Serial.begin':
        this.emitSerial(
          `ESP-ROM:${this.meta.id} (${this.meta.arch} @ ${this.meta.clockLabel}, 3.3V)\n`,
        );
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

      case 'WiFi.begin': {
        this.wifiSsid = String(args[0] ?? 'CircuitLab-IoT');
        this.wifiConnected = true;
        this.wifiIp = '192.168.1.42';
        this.emitSerial(`[Wi-Fi] Connected to "${this.wifiSsid}" · IP ${this.wifiIp} · RSSI -54 dBm\n`);
        return 3; // WL_CONNECTED
      }

      case 'WiFi.disconnect':
        this.wifiConnected = false;
        this.wifiIp = '0.0.0.0';
        return 0;

      case 'WiFi.status':
        return this.wifiConnected ? 3 : 6;

      case 'WiFi.localIP':
        return this.wifiIp;

      case 'WiFi.RSSI':
        return this.wifiConnected ? -54 : -100;

      case 'map': {
        const [x, inMin, inMax, outMin, outMax] = [
          n0,
          n1,
          n2,
          n3,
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

      case 'sin':
        return Math.sin(n0);

      case 'cos':
        return Math.cos(n0);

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
          } else if (st.mode === 'DAC') {
            mode = 'DAC';
            voltage = (st.dacValue / 255) * 3.3;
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

    // Build bit-packed virtual GPIO register previews (GPIO0..7, GPIO8..15, GPIO16..23)
    const packByte = (startGpio: number) => {
      let mask = 0;
      for (let b = 0; b < 8; b++) {
        const st = this.gpios.get(startGpio + b);
        if (st && ((st.mode === 'OUTPUT' && (st.outputHigh || st.pwmDuty >= 128)) || st.inputVoltage >= 1.65)) {
          mask |= 1 << b;
        }
      }
      return mask;
    };

    const allWarnings = Array.from(new Set([...this.circuitWarnings, ...this.hardwareWarnings]));

    const maxAdcCh = this.meta.pins.reduce(
      (max, p) => (p.adcChannel !== undefined ? Math.max(max, p.adcChannel) : max),
      -1,
    );
    const activeAnalogInputs =
      maxAdcCh >= 0
        ? this.analogInputs
            .slice(0, maxAdcCh + 1)
            .map((v, ch) => (this.wireDrivenAnalog.has(ch) ? this.wireDrivenAnalog.get(ch)! : v))
        : [];

    return {
      running: this.running && this.usbPowered,
      cycles: this.vmCycles,
      pc: (0x400d + (this.vmCycles & 0x0fff)) & 0xffff,
      sp: 0x3ffb,
      sreg: (this.wifiConnected ? 0x80 : 0x00) | (allWarnings.length > 0 ? 0x04 : 0x00),
      ddrb: packByte(0),
      portb: packByte(0),
      pinb: packByte(0),
      ddrc: packByte(16),
      portc: packByte(16),
      pinc: packByte(16),
      ddrd: packByte(8),
      portd: packByte(8),
      pind: packByte(8),
      ledOn: this.usbPowered,
      ledL: this.liveLeds.l,
      ledTx: this.usbPowered ? this.txGlow : 0,
      ledRx: this.usbPowered ? this.rxGlow : 0,
      pins,
      analogInputs: activeAnalogInputs,
      logicVoltage: 3.3,
      wifiConnected: this.wifiConnected,
      wifiSsid: this.wifiSsid,
      wifiIp: this.wifiIp,
      rgbLed: this.liveLeds.rgb,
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
