import {
  RASPBERRY_PI_BOARD_CATALOG,
  type RaspberryPiBoardMeta,
  type RaspberryPiBoardType,
} from '../components-sdk/boards/raspberryPiFamily';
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

// ==================== PYTHON / MICROPYTHON LEXER & AST ====================

type PyTokKind =
  | 'num'
  | 'str'
  | 'ident'
  | 'op'
  | 'punct'
  | 'newline'
  | 'indent'
  | 'dedent'
  | 'eof';

interface PyTok {
  kind: PyTokKind;
  val: string;
  line: number;
}

interface PyCallArg {
  keyword?: string;
  value: PyExpr;
}

type PyExpr =
  | { kind: 'num'; value: number }
  | { kind: 'bool'; value: boolean }
  | { kind: 'none' }
  | { kind: 'str'; value: string }
  | { kind: 'var'; name: string }
  | { kind: 'attr'; object: PyExpr; attr: string }
  | { kind: 'unary'; op: string; expr: PyExpr }
  | { kind: 'binary'; op: string; left: PyExpr; right: PyExpr }
  | { kind: 'ternary'; cond: PyExpr; thenExpr: PyExpr; elseExpr: PyExpr }
  | { kind: 'call'; callee: PyExpr; args: PyCallArg[] };

type PyStmt =
  | { kind: 'pass' }
  | { kind: 'import'; text: string }
  | { kind: 'assign'; target: PyExpr; op: string; value: PyExpr }
  | { kind: 'expr'; expr: PyExpr }
  | {
      kind: 'if';
      branches: Array<{ cond: PyExpr; body: PyStmt[] }>;
      elseBody: PyStmt[] | null;
    }
  | { kind: 'while'; cond: PyExpr; body: PyStmt[] }
  | { kind: 'for'; varName: string; iterExpr: PyExpr; body: PyStmt[] }
  | { kind: 'def'; name: string; params: string[]; body: PyStmt[] }
  | { kind: 'return'; value: PyExpr | null }
  | { kind: 'break' }
  | { kind: 'continue' };

export interface PythonProgram {
  body: PyStmt[];
  source: string;
}

export interface PythonCompileSuccess {
  ok: true;
  program: PythonProgram;
  byteCount: number;
  warnings: string[];
  disassemblyPreview: string[];
}

export interface PythonCompileFailure {
  ok: false;
  error: string;
  line?: number;
}

export type PythonCompileOutcome = PythonCompileSuccess | PythonCompileFailure;

function tokenizePython(source: string): PyTok[] {
  const toks: PyTok[] = [];
  const rawLines = source.split(/\r?\n/);
  const indentStack = [0];
  let parenDepth = 0;

  const multiOps = ['==', '!=', '<=', '>=', '//', '**', '<<', '>>', '+=', '-=', '*=', '/=', '%='];

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const lineNum = lineIdx + 1;
    const raw = rawLines[lineIdx];

    // Check blank or comment-only line
    const stripped = raw.trim();
    if (!stripped || stripped.startsWith('#')) {
      continue;
    }

    // Measure leading indentation (tabs count as 4 spaces)
    if (parenDepth === 0) {
      let indent = 0;
      let k = 0;
      while (k < raw.length && (raw[k] === ' ' || raw[k] === '\t')) {
        indent += raw[k] === '\t' ? 4 : 1;
        k++;
      }

      const top = indentStack[indentStack.length - 1];
      if (indent > top) {
        indentStack.push(indent);
        toks.push({ kind: 'indent', val: '', line: lineNum });
      } else if (indent < top) {
        while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          toks.push({ kind: 'dedent', val: '', line: lineNum });
        }
        if (indent !== indentStack[indentStack.length - 1]) {
          throw Object.assign(new Error(`IndentationError: unindent does not match outer block`), {
            line: lineNum,
          });
        }
      }
    }

    let i = 0;
    const n = raw.length;
    while (i < n) {
      const ch = raw[i];
      if (ch === ' ' || ch === '\t') {
        i++;
        continue;
      }
      if (ch === '#') {
        break;
      }
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i++;
        let s = '';
        while (i < n && raw[i] !== quote) {
          if (raw[i] === '\\' && i + 1 < n) {
            const esc = raw[i + 1];
            s += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === 'r' ? '\r' : esc;
            i += 2;
          } else {
            s += raw[i++];
          }
        }
        if (i >= n) {
          throw Object.assign(new Error(`SyntaxError: unterminated string literal`), {
            line: lineNum,
          });
        }
        i++;
        toks.push({ kind: 'str', val: s, line: lineNum });
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(raw[i + 1] ?? ''))) {
        let s = '';
        if (ch === '0' && (raw[i + 1] === 'x' || raw[i + 1] === 'X')) {
          s = raw.slice(i, i + 2);
          i += 2;
          while (i < n && /[0-9a-fA-F_]/.test(raw[i])) {
            if (raw[i] !== '_') s += raw[i];
            i++;
          }
        } else if (ch === '0' && (raw[i + 1] === 'b' || raw[i + 1] === 'B')) {
          i += 2;
          let bits = '';
          while (i < n && /[01_]/.test(raw[i])) {
            if (raw[i] !== '_') bits += raw[i];
            i++;
          }
          s = String(parseInt(bits || '0', 2));
        } else {
          while (i < n && /[0-9._]/.test(raw[i])) {
            if (raw[i] !== '_') s += raw[i];
            i++;
          }
        }
        toks.push({ kind: 'num', val: s, line: lineNum });
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let id = '';
        while (i < n && /[A-Za-z0-9_]/.test(raw[i])) id += raw[i++];
        toks.push({ kind: 'ident', val: id, line: lineNum });
        continue;
      }
      const two = raw.slice(i, i + 2);
      if (multiOps.includes(two)) {
        toks.push({ kind: 'op', val: two, line: lineNum });
        i += 2;
        continue;
      }
      if ('+-*/%&|^~<>='.includes(ch)) {
        toks.push({ kind: 'op', val: ch, line: lineNum });
        i++;
        continue;
      }
      if ('()[]{},.:;'.includes(ch)) {
        if (ch === '(' || ch === '[' || ch === '{') parenDepth++;
        if (ch === ')' || ch === ']' || ch === '}') parenDepth = Math.max(0, parenDepth - 1);
        toks.push({ kind: 'punct', val: ch, line: lineNum });
        i++;
        continue;
      }
      throw Object.assign(new Error(`SyntaxError: unexpected character '${ch}'`), {
        line: lineNum,
      });
    }

    if (parenDepth === 0) {
      toks.push({ kind: 'newline', val: '\n', line: lineNum });
    }
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    toks.push({ kind: 'dedent', val: '', line: rawLines.length });
  }
  toks.push({ kind: 'eof', val: '', line: rawLines.length });
  return toks;
}

class PythonParser {
  private pos = 0;
  private toks: PyTok[];

  constructor(toks: PyTok[]) {
    this.toks = toks;
  }

  private peek(offset = 0): PyTok {
    return this.toks[Math.min(this.pos + offset, this.toks.length - 1)];
  }

  private next(): PyTok {
    const t = this.peek();
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }

  private expect(val: string): PyTok {
    const t = this.next();
    if (t.val !== val) {
      throw Object.assign(
        new Error(`SyntaxError: expected '${val}' but found '${t.val || t.kind}'`),
        { line: t.line },
      );
    }
    return t;
  }

  private skipNewlines() {
    while (this.peek().kind === 'newline') this.next();
  }

  public parseModule(): PyStmt[] {
    const stmts: PyStmt[] = [];
    this.skipNewlines();
    while (this.peek().kind !== 'eof') {
      stmts.push(this.parseStmt());
      this.skipNewlines();
    }
    return stmts;
  }

  private parseSuite(): PyStmt[] {
    this.expect(':');
    if (this.peek().kind !== 'newline') {
      // Single-line suite like `if x: led.on()`
      const single = this.parseSimpleStmt();
      return [single];
    }
    this.skipNewlines();
    const ind = this.next();
    if (ind.kind !== 'indent') {
      throw Object.assign(new Error(`IndentationError: expected an indented block`), {
        line: ind.line,
      });
    }
    const body: PyStmt[] = [];
    this.skipNewlines();
    while (this.peek().kind !== 'dedent' && this.peek().kind !== 'eof') {
      body.push(this.parseStmt());
      this.skipNewlines();
    }
    if (this.peek().kind === 'dedent') this.next();
    return body;
  }

  private parseStmt(): PyStmt {
    const t = this.peek();
    if (t.kind === 'ident') {
      if (t.val === 'if') return this.parseIf();
      if (t.val === 'while') return this.parseWhile();
      if (t.val === 'for') return this.parseFor();
      if (t.val === 'def') return this.parseDef();
    }
    return this.parseSimpleStmt();
  }

  private parseSimpleStmt(): PyStmt {
    const t = this.peek();
    if (t.kind === 'ident') {
      if (t.val === 'import' || t.val === 'from') {
        let txt = '';
        while (this.peek().kind !== 'newline' && this.peek().kind !== 'eof') {
          txt += (txt ? ' ' : '') + this.next().val;
        }
        if (this.peek().kind === 'newline') this.next();
        return { kind: 'import', text: txt };
      }
      if (t.val === 'pass') {
        this.next();
        if (this.peek().kind === 'newline') this.next();
        return { kind: 'pass' };
      }
      if (t.val === 'break') {
        this.next();
        if (this.peek().kind === 'newline') this.next();
        return { kind: 'break' };
      }
      if (t.val === 'continue') {
        this.next();
        if (this.peek().kind === 'newline') this.next();
        return { kind: 'continue' };
      }
      if (t.val === 'return') {
        this.next();
        let value: PyExpr | null = null;
        if (this.peek().kind !== 'newline' && this.peek().kind !== 'eof') {
          value = this.parseExpr();
        }
        if (this.peek().kind === 'newline') this.next();
        return { kind: 'return', value };
      }
    }

    const expr = this.parseExpr();
    const op = this.peek().val;
    if (['=', '+=', '-=', '*=', '/=', '%='].includes(op)) {
      if (expr.kind !== 'var' && expr.kind !== 'attr') {
        throw Object.assign(new Error(`SyntaxError: cannot assign to expression`), {
          line: this.peek().line,
        });
      }
      this.next();
      const val = this.parseExpr();
      if (this.peek().kind === 'newline') this.next();
      return { kind: 'assign', target: expr, op, value: val };
    }

    if (this.peek().kind === 'newline') this.next();
    return { kind: 'expr', expr };
  }

  private parseIf(): PyStmt {
    this.expect('if');
    const branches: Array<{ cond: PyExpr; body: PyStmt[] }> = [];
    const firstCond = this.parseExpr();
    const firstBody = this.parseSuite();
    branches.push({ cond: firstCond, body: firstBody });

    this.skipNewlines();
    while (this.peek().kind === 'ident' && this.peek().val === 'elif') {
      this.next();
      const cond = this.parseExpr();
      const body = this.parseSuite();
      branches.push({ cond, body });
      this.skipNewlines();
    }

    let elseBody: PyStmt[] | null = null;
    if (this.peek().kind === 'ident' && this.peek().val === 'else') {
      this.next();
      elseBody = this.parseSuite();
    }
    return { kind: 'if', branches, elseBody };
  }

  private parseWhile(): PyStmt {
    this.expect('while');
    const cond = this.parseExpr();
    const body = this.parseSuite();
    return { kind: 'while', cond, body };
  }

  private parseFor(): PyStmt {
    this.expect('for');
    const v = this.next();
    if (v.kind !== 'ident') {
      throw Object.assign(new Error(`SyntaxError: expected loop variable name`), { line: v.line });
    }
    this.expect('in');
    const iterExpr = this.parseExpr();
    const body = this.parseSuite();
    return { kind: 'for', varName: v.val, iterExpr, body };
  }

  private parseDef(): PyStmt {
    this.expect('def');
    const nameTok = this.next();
    if (nameTok.kind !== 'ident') {
      throw Object.assign(new Error(`SyntaxError: expected function name`), {
        line: nameTok.line,
      });
    }
    this.expect('(');
    const params: string[] = [];
    while (this.peek().val !== ')' && this.peek().kind !== 'eof') {
      const p = this.next();
      if (p.kind === 'ident') params.push(p.val);
      if (this.peek().val === '=') {
        // Consume optional default value
        this.next();
        this.parseExpr();
      }
      if (this.peek().val === ',') this.next();
    }
    this.expect(')');
    const body = this.parseSuite();
    return { kind: 'def', name: nameTok.val, params, body };
  }

  private parseExpr(): PyExpr {
    return this.parseTernary();
  }

  private parseTernary(): PyExpr {
    const thenExpr = this.parseOr();
    if (this.peek().kind === 'ident' && this.peek().val === 'if') {
      this.next();
      const cond = this.parseOr();
      this.expect('else');
      const elseExpr = this.parseTernary();
      return { kind: 'ternary', cond, thenExpr, elseExpr };
    }
    return thenExpr;
  }

  private parseOr(): PyExpr {
    let left = this.parseAnd();
    while (this.peek().kind === 'ident' && this.peek().val === 'or') {
      this.next();
      left = { kind: 'binary', op: 'or', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): PyExpr {
    let left = this.parseNot();
    while (this.peek().kind === 'ident' && this.peek().val === 'and') {
      this.next();
      left = { kind: 'binary', op: 'and', left, right: this.parseNot() };
    }
    return left;
  }

  private parseNot(): PyExpr {
    if (this.peek().kind === 'ident' && this.peek().val === 'not') {
      this.next();
      return { kind: 'unary', op: 'not', expr: this.parseNot() };
    }
    return this.parseCompare();
  }

  private parseCompare(): PyExpr {
    let left = this.parseBitOr();
    while (['==', '!=', '<', '<=', '>', '>='].includes(this.peek().val)) {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseBitOr() };
    }
    return left;
  }

  private parseBitOr(): PyExpr {
    let left = this.parseBitXor();
    while (this.peek().val === '|') {
      this.next();
      left = { kind: 'binary', op: '|', left, right: this.parseBitXor() };
    }
    return left;
  }

  private parseBitXor(): PyExpr {
    let left = this.parseBitAnd();
    while (this.peek().val === '^') {
      this.next();
      left = { kind: 'binary', op: '^', left, right: this.parseBitAnd() };
    }
    return left;
  }

  private parseBitAnd(): PyExpr {
    let left = this.parseShift();
    while (this.peek().val === '&') {
      this.next();
      left = { kind: 'binary', op: '&', left, right: this.parseShift() };
    }
    return left;
  }

  private parseShift(): PyExpr {
    let left = this.parseAdd();
    while (this.peek().val === '<<' || this.peek().val === '>>') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): PyExpr {
    let left = this.parseMul();
    while (this.peek().val === '+' || this.peek().val === '-') {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): PyExpr {
    let left = this.parseUnary();
    while (['*', '/', '//', '%'].includes(this.peek().val)) {
      const op = this.next().val;
      left = { kind: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): PyExpr {
    const t = this.peek();
    if (['-', '+', '~'].includes(t.val)) {
      this.next();
      return { kind: 'unary', op: t.val, expr: this.parseUnary() };
    }
    return this.parsePower();
  }

  private parsePower(): PyExpr {
    const left = this.parsePostfix();
    if (this.peek().val === '**') {
      this.next();
      return { kind: 'binary', op: '**', left, right: this.parseUnary() };
    }
    return left;
  }

  private parsePostfix(): PyExpr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.peek().val === '.') {
        this.next();
        const attr = this.next();
        if (attr.kind !== 'ident') {
          throw Object.assign(new Error(`SyntaxError: expected attribute name after '.'`), {
            line: attr.line,
          });
        }
        expr = { kind: 'attr', object: expr, attr: attr.val };
      } else if (this.peek().val === '(') {
        this.next();
        const args: PyCallArg[] = [];
        while (this.peek().val !== ')' && this.peek().kind !== 'eof') {
          if (this.peek().kind === 'ident' && this.peek(1).val === '=') {
            const kw = this.next().val;
            this.next(); // '='
            args.push({ keyword: kw, value: this.parseExpr() });
          } else {
            args.push({ value: this.parseExpr() });
          }
          if (this.peek().val === ',') this.next();
        }
        this.expect(')');
        expr = { kind: 'call', callee: expr, args };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): PyExpr {
    const t = this.peek();
    if (t.kind === 'num') {
      this.next();
      return { kind: 'num', value: Number(t.val) };
    }
    if (t.kind === 'str') {
      this.next();
      return { kind: 'str', value: t.val };
    }
    if (t.kind === 'ident') {
      this.next();
      if (t.val === 'True') return { kind: 'bool', value: true };
      if (t.val === 'False') return { kind: 'bool', value: false };
      if (t.val === 'None') return { kind: 'none' };
      return { kind: 'var', name: t.val };
    }
    if (t.val === '(') {
      this.next();
      const inner = this.parseExpr();
      this.expect(')');
      return inner;
    }
    throw Object.assign(new Error(`SyntaxError: unexpected token '${t.val || t.kind}'`), {
      line: t.line,
    });
  }
}

export function compilePythonSketch(
  source: string,
  boardType: RaspberryPiBoardType = 'raspberry-pi-pico',
): PythonCompileOutcome {
  try {
    const meta = RASPBERRY_PI_BOARD_CATALOG[boardType];
    const toks = tokenizePython(source);
    const parser = new PythonParser(toks);
    const body = parser.parseModule();

    const warnings: string[] = [];
    if (!meta.hasAdc && /\bADC\s*\(/.test(source)) {
      warnings.push(
        `${meta.shortName} has NO built-in ADC! Use an external I2C/SPI ADC (ADS1115/MCP3008) or Raspberry Pi Pico.`,
      );
    }

    const baseSize = meta.runtimeKind === 'micropython' ? 14_400 : 28_600;
    const byteCount = baseSize + source.length * 12;

    const disassemblyPreview =
      meta.runtimeKind === 'micropython'
        ? [
            `; Target: ${meta.name} (${meta.arch} @ ${meta.clockLabel})`,
            `; Runtime: MicroPython v1.24 · 3.3V CMOS · 12-bit SAR ADC (GP26–28)`,
            `0000: LOAD_CONST    "machine"`,
            `0004: IMPORT_NAME   Pin, PWM, ADC`,
            `0008: CALL_FUNCTION Pin("LED", Pin.OUT)`,
            `0012: SETUP_LOOP    while True`,
            `0016: CALL_METHOD   pwm.duty_u16`,
            `0020: CALL_FUNCTION time.sleep`,
          ]
        : [
            `; Target: ${meta.name} (${meta.arch} @ ${meta.clockLabel})`,
            `; Runtime: CPython 3.12 · Debian Linux · gpiozero / libgpiod · STRICT 3.3V`,
            `0000: IMPORT_NAME   gpiozero (LED, PWMLED, Button)`,
            `0004: OPEN_CHIP     /dev/gpiochip0 (BCM 40-Pin Header)`,
            `0008: SETUP_LOOP    while True`,
            `0012: STORE_ATTR    pwm.value`,
            `0016: CALL_FUNCTION time.sleep`,
          ];

    return {
      ok: true,
      program: { body, source },
      byteCount,
      warnings,
      disassemblyPreview,
    };
  } catch (err) {
    const e = err as Error & { line?: number };
    return {
      ok: false,
      error: e.message || 'Python syntax error',
      line: e.line,
    };
  }
}

// ==================== PYTHON / MICROPYTHON RUNTIME VALUES ====================

interface GpioHardwareState {
  mode: 'INPUT' | 'INPUT_PULLUP' | 'INPUT_PULLDOWN' | 'OUTPUT';
  outputHigh: boolean;
  pwmActive: boolean;
  pwmDuty: number; // 0..255
  pwmVoltage: number; // exact continuous 0..3.3V from duty_u16 / PWMLED.value
  inputVoltage: number;
}

type PyObj =
  | { objKind: 'pin'; gpio: number; isOnboardLed: boolean }
  | { objKind: 'pwm'; gpio: number; freqHz: number; dutyU16: number }
  | { objKind: 'adc'; gpio: number; adcChannel: number; unsupported: boolean }
  | { objKind: 'led'; gpio: number; isOnboardLed: boolean }
  | { objKind: 'pwmled'; gpio: number; level: number }
  | { objKind: 'button'; gpio: number; pullUp: boolean }
  | { objKind: 'module'; name: 'machine' | 'gpiozero' | 'time' }
  | { objKind: 'class'; name: 'Pin' | 'PWM' | 'ADC' | 'LED' | 'PWMLED' | 'Button' }
  | { objKind: 'range'; start: number; stop: number; step: number }
  | { objKind: 'userfn'; params: string[]; body: PyStmt[] };

type PyVal = number | string | boolean | null | PyObj;

interface YieldWait {
  waitMs: number;
}

interface ExecResult {
  flow: 'normal' | 'break' | 'continue' | 'return';
  value?: PyVal;
}

/**
 * Genuine 3.3V Raspberry Pi MicroPython (RP2040) & Python 3 (`gpiozero`) VM Runner.
 * - Real 3.3V CMOS logic (HIGH=3.3V, threshold=1.65V) + 50kΩ internal pull-up / pull-down
 * - Real MicroPython `machine.Pin`, `machine.PWM` (duty_u16), `machine.ADC` (read_u16 on GP26–28)
 * - Real Linux `gpiozero` `LED`, `PWMLED`, `Button(pull_up=...)` on 40-pin BCM header
 * - Real NO-ADC hardware enforcement on Pi 5 / Pi 4B / Zero 2 W
 * - Real 5V-to-3.3V over-voltage diagnostics via nodal `solveCircuit`
 */
export class PythonBoardRunner {
  private boardType: RaspberryPiBoardType;
  private program: PythonProgram;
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
  private onboardLedLevel = 0; // GP25 (Pico/Pico W) or GPIO17 mirror on Linux Pis
  private forcedDigitalInputs = new Map<string, boolean>();
  private wires: UniversalWire[] = [];
  private parts: BreadboardPart[] = [];
  private analogInputs = [1.65, 0.85, 2.45]; // 3× 12-bit ADC channels (GP26, GP27, GP28)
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

  constructor(boardType: RaspberryPiBoardType, program: PythonProgram) {
    this.boardType = boardType;
    this.program = program;
    this.initHardwareState();
  }

  private get meta(): RaspberryPiBoardMeta {
    return RASPBERRY_PI_BOARD_CATALOG[this.boardType];
  }

  private getPinSpecByGpio(gpio: number): ComponentPinSpec | undefined {
    return this.meta.pins.find((p) => p.gpioNum === gpio);
  }

  private ensureGpio(gpio: number): GpioHardwareState {
    let st = this.gpios.get(gpio);
    if (!st) {
      st = {
        mode: 'INPUT',
        outputHigh: false,
        pwmActive: false,
        pwmDuty: 0,
        pwmVoltage: 0,
        inputVoltage: 0,
      };
      this.gpios.set(gpio, st);
    }
    return st;
  }

  private initHardwareState() {
    this.gpios.clear();
    this.hardwareWarnings.clear();
    this.circuitWarnings = [];
    this.onboardLedLevel = 0;
    this.simTimeMs = 0;
    this.waitUntilMs = 0;
    this.vmCycles = 0;
    this.txGlow = 0;
    this.rxGlow = 0;
    this.liveLeds.l = 0;
    this.liveLeds.rgb = [0, 0, 0];

    for (const pin of this.meta.pins) {
      if (pin.gpioNum !== undefined) {
        // Real Linux Raspberry Pi 5 / 4B / Zero 2 W have physical 1.8kΩ hardware I2C pull-ups on GPIO2 (SDA) & GPIO3 (SCL)!
        const hasPhysicalI2cPullUp =
          this.meta.runtimeKind === 'python-linux' && (pin.gpioNum === 2 || pin.gpioNum === 3);
        this.gpios.set(pin.gpioNum, {
          mode: hasPhysicalI2cPullUp ? 'INPUT_PULLUP' : 'INPUT',
          outputHigh: false,
          pwmActive: false,
          pwmDuty: 0,
          pwmVoltage: 0,
          inputVoltage: hasPhysicalI2cPullUp ? 3.3 : 0,
        });
      }
    }
    // Always register Pico's internal GP25 onboard LED even though it is not routed to a header pin
    if (this.boardType === 'raspberry-pi-pico' && !this.gpios.has(25)) {
      this.gpios.set(25, {
        mode: 'OUTPUT',
        outputHigh: false,
        pwmActive: false,
        pwmDuty: 0,
        pwmVoltage: 0,
        inputVoltage: 0,
      });
    }

    this.vmGen = this.createVmGenerator();
    this.syncElectricalNetlist();
  }

  public setBoardType(boardType: RaspberryPiBoardType, starterProgram?: PythonProgram) {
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

  public loadProgram(program: PythonProgram, autoStart = true) {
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
    const khzPerMs =
      this.boardType === 'raspberry-pi-5'
        ? 2_400_000
        : this.boardType === 'raspberry-pi-4b'
          ? 1_800_000
          : this.boardType === 'raspberry-pi-zero-2w'
            ? 1_000_000
            : 133_000;
    this.vmCycles += Math.floor(dtMs * khzPerMs);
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

    if (this.boardType === 'raspberry-pi-pico') {
      const gp25 = this.gpios.get(25);
      if (gp25 && gp25.mode === 'OUTPUT') {
        this.onboardLedLevel = gp25.pwmActive
          ? gp25.pwmVoltage / 3.3
          : gp25.outputHigh
            ? 1
            : 0;
      }
      this.liveLeds.l = this.onboardLedLevel;
    } else {
      // On Linux Raspberry Pi SBCs, mirror ACT LED activity + GPIO17 output status
      const gp17 = this.gpios.get(17);
      const gpioLevel =
        gp17 && gp17.mode === 'OUTPUT'
          ? gp17.pwmActive
            ? gp17.pwmVoltage / 3.3
            : gp17.outputHigh
              ? 1
              : 0
          : 0;
      this.onboardLedLevel = Math.max(gpioLevel, this.txGlow * 0.7);
      this.liveLeds.l = this.onboardLedLevel;
    }
  }

  public sendSerial(text: string) {
    if (!this.usbPowered) return;
    for (let i = 0; i < text.length; i++) {
      this.rxQueue.push(text.charCodeAt(i) & 0xff);
    }
    this.rxGlow = 1.0;
    this.emitSerial(`>>> ${text}\n`);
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
      this.emitSerial(`\n[PI HW WARNING] ${msg}\n`);
    }
  }

  // ==================== 3.3V RASPBERRY PI ELECTRICAL NETLIST ====================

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
            drivers.set(spec.id, st.pwmVoltage);
          } else {
            drivers.set(spec.id, st.outputHigh ? 3.3 : 0.0);
          }
        } else if (st.mode === 'INPUT_PULLUP') {
          pullUpPins.add(spec.id);
        } else if (st.mode === 'INPUT_PULLDOWN') {
          pullDownPins.add(spec.id);
        }
      }
    }

    const solved = solveCircuit(drivers, this.wires, this.parts, pullUpPins, boardPins, {
      logicVoltage: 3.3,
      pullUpOhms: 50000,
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

  // ==================== COOPERATIVE PYTHON / MICROPYTHON VM ====================

  private *createVmGenerator(): Generator<YieldWait, void, void> {
    const env = new Map<string, PyVal>();

    // Built-in modules and classes (available whether imported via `from ... import ...` or `import ...`)
    env.set('machine', { objKind: 'module', name: 'machine' });
    env.set('gpiozero', { objKind: 'module', name: 'gpiozero' });
    env.set('time', { objKind: 'module', name: 'time' });
    env.set('utime', { objKind: 'module', name: 'time' });
    env.set('Pin', { objKind: 'class', name: 'Pin' });
    env.set('PWM', { objKind: 'class', name: 'PWM' });
    env.set('ADC', { objKind: 'class', name: 'ADC' });
    env.set('LED', { objKind: 'class', name: 'LED' });
    env.set('PWMLED', { objKind: 'class', name: 'PWMLED' });
    env.set('Button', { objKind: 'class', name: 'Button' });

    yield* this.execBlock(this.program.body, env);
  }

  private *execBlock(stmts: PyStmt[], env: Map<string, PyVal>): Generator<YieldWait, ExecResult, void> {
    for (const stmt of stmts) {
      const res = yield* this.execStmt(stmt, env);
      if (res.flow !== 'normal') return res;
    }
    return { flow: 'normal' };
  }

  private *execStmt(stmt: PyStmt, env: Map<string, PyVal>): Generator<YieldWait, ExecResult, void> {
    switch (stmt.kind) {
      case 'pass':
      case 'import':
        return { flow: 'normal' };

      case 'def':
        env.set(stmt.name, { objKind: 'userfn', params: stmt.params, body: stmt.body });
        return { flow: 'normal' };

      case 'expr':
        yield* this.evalExpr(stmt.expr, env);
        return { flow: 'normal' };

      case 'assign': {
        const rhs = yield* this.evalExpr(stmt.value, env);
        if (stmt.target.kind === 'var') {
          const cur = env.get(stmt.target.name) ?? 0;
          const next = this.applyCompoundOp(stmt.op, cur, rhs);
          env.set(stmt.target.name, next);
        } else if (stmt.target.kind === 'attr') {
          const obj = yield* this.evalExpr(stmt.target.object, env);
          this.setObjAttr(obj, stmt.target.attr, rhs);
        }
        return { flow: 'normal' };
      }

      case 'if': {
        for (const br of stmt.branches) {
          const cond = yield* this.evalExpr(br.cond, env);
          if (this.isTruthy(cond)) {
            return yield* this.execBlock(br.body, env);
          }
        }
        if (stmt.elseBody) {
          return yield* this.execBlock(stmt.elseBody, env);
        }
        return { flow: 'normal' };
      }

      case 'while': {
        let guard = 0;
        while (this.isTruthy(yield* this.evalExpr(stmt.cond, env))) {
          guard++;
          const res = yield* this.execBlock(stmt.body, env);
          if (res.flow === 'break') break;
          if (res.flow === 'return') return res;
          if (guard % 8 === 0) {
            yield { waitMs: 16 };
          }
        }
        return { flow: 'normal' };
      }

      case 'for': {
        const iter = yield* this.evalExpr(stmt.iterExpr, env);
        if (iter && typeof iter === 'object' && iter.objKind === 'range') {
          let guard = 0;
          const { start, stop, step } = iter;
          if (step === 0) return { flow: 'normal' };
          for (let v = start; step > 0 ? v < stop : v > stop; v += step) {
            guard++;
            env.set(stmt.varName, v);
            const res = yield* this.execBlock(stmt.body, env);
            if (res.flow === 'break') break;
            if (res.flow === 'return') return res;
            if (guard > 2048) {
              yield { waitMs: 16 };
              guard = 0;
            }
          }
        }
        return { flow: 'normal' };
      }

      case 'return': {
        const value = stmt.value ? yield* this.evalExpr(stmt.value, env) : null;
        return { flow: 'return', value };
      }

      case 'break':
        return { flow: 'break' };

      case 'continue':
        return { flow: 'continue' };
    }
  }

  private applyCompoundOp(op: string, cur: PyVal, rhs: PyVal): PyVal {
    if (op === '=') return rhs;
    if (op === '+=' && (typeof cur === 'string' || typeof rhs === 'string')) {
      return `${cur ?? ''}${rhs ?? ''}`;
    }
    const l = this.toNum(cur);
    const r = this.toNum(rhs);
    switch (op) {
      case '+=':
        return l + r;
      case '-=':
        return l - r;
      case '*=':
        return l * r;
      case '/=':
        return r === 0 ? 0 : l / r;
      case '%=':
        return r === 0 ? 0 : l % r;
      default:
        return rhs;
    }
  }

  private setObjAttr(obj: PyVal, attr: string, val: PyVal) {
    if (!obj || typeof obj !== 'object') return;
    if (obj.objKind === 'pwmled' && attr === 'value') {
      const level = Math.max(0, Math.min(1, this.toNum(val)));
      obj.level = level;
      const st = this.ensureGpio(obj.gpio);
      st.mode = 'OUTPUT';
      st.pwmActive = level > 0 && level < 1;
      st.pwmDuty = Math.round(level * 255);
      st.pwmVoltage = level * 3.3;
      st.outputHigh = level >= 1;
      this.syncElectricalNetlist();
      return;
    }
    if (obj.objKind === 'led' && attr === 'value') {
      const high = this.toNum(val) > 0;
      const st = this.ensureGpio(obj.gpio);
      st.mode = 'OUTPUT';
      st.pwmActive = false;
      st.outputHigh = high;
      this.syncElectricalNetlist();
    }
  }

  private getObjAttr(obj: PyVal, attr: string): PyVal {
    if (!obj || typeof obj !== 'object') return null;

    if (obj.objKind === 'class' && obj.name === 'Pin') {
      if (attr === 'IN') return 0;
      if (attr === 'OUT') return 1;
      if (attr === 'PULL_UP') return 2;
      if (attr === 'PULL_DOWN') return 3;
      return 0;
    }

    if (obj.objKind === 'module') {
      if (obj.name === 'machine') {
        if (attr === 'Pin' || attr === 'PWM' || attr === 'ADC') {
          return { objKind: 'class', name: attr };
        }
      }
      if (obj.name === 'gpiozero') {
        if (attr === 'LED' || attr === 'PWMLED' || attr === 'Button') {
          return { objKind: 'class', name: attr };
        }
      }
      return null;
    }

    if (obj.objKind === 'button') {
      if (attr === 'is_pressed') {
        const st = this.ensureGpio(obj.gpio);
        const isHigh = st.inputVoltage >= 1.65;
        return obj.pullUp ? !isHigh : isHigh;
      }
      if (attr === 'value') {
        const st = this.ensureGpio(obj.gpio);
        const isHigh = st.inputVoltage >= 1.65;
        return (obj.pullUp ? !isHigh : isHigh) ? 1 : 0;
      }
    }

    if (obj.objKind === 'led') {
      if (attr === 'is_lit' || attr === 'value') {
        const st = this.ensureGpio(obj.gpio);
        return st.outputHigh ? 1 : 0;
      }
    }

    if (obj.objKind === 'pwmled') {
      if (attr === 'value') return obj.level;
    }

    return null;
  }

  private toNum(v: PyVal): number {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  }

  private isTruthy(v: PyVal): boolean {
    if (v === null || v === false || v === 0 || v === '') return false;
    return true;
  }

  private formatPyVal(v: PyVal): string {
    if (v === null) return 'None';
    if (v === true) return 'True';
    if (v === false) return 'False';
    if (typeof v === 'number') {
      return Number.isInteger(v) ? String(v) : Number(v.toFixed(3)).toString();
    }
    if (typeof v === 'string') return v;
    return `<${v.objKind}>`;
  }

  private *evalExpr(expr: PyExpr, env: Map<string, PyVal>): Generator<YieldWait, PyVal, void> {
    switch (expr.kind) {
      case 'num':
        return expr.value;
      case 'bool':
        return expr.value;
      case 'none':
        return null;
      case 'str':
        return expr.value;
      case 'var':
        return env.has(expr.name) ? env.get(expr.name)! : 0;
      case 'attr': {
        const obj = yield* this.evalExpr(expr.object, env);
        return this.getObjAttr(obj, expr.attr);
      }
      case 'unary': {
        const v = yield* this.evalExpr(expr.expr, env);
        if (expr.op === '-') return -this.toNum(v);
        if (expr.op === '+') return +this.toNum(v);
        if (expr.op === '~') return ~(this.toNum(v) | 0);
        if (expr.op === 'not') return !this.isTruthy(v);
        return v;
      }
      case 'ternary': {
        const c = yield* this.evalExpr(expr.cond, env);
        return this.isTruthy(c)
          ? yield* this.evalExpr(expr.thenExpr, env)
          : yield* this.evalExpr(expr.elseExpr, env);
      }
      case 'binary': {
        if (expr.op === 'and') {
          const l = yield* this.evalExpr(expr.left, env);
          return this.isTruthy(l) ? yield* this.evalExpr(expr.right, env) : l;
        }
        if (expr.op === 'or') {
          const l = yield* this.evalExpr(expr.left, env);
          return this.isTruthy(l) ? l : yield* this.evalExpr(expr.right, env);
        }
        const lv = yield* this.evalExpr(expr.left, env);
        const rv = yield* this.evalExpr(expr.right, env);
        if (expr.op === '+' && (typeof lv === 'string' || typeof rv === 'string')) {
          return `${this.formatPyVal(lv)}${this.formatPyVal(rv)}`;
        }
        const l = this.toNum(lv);
        const r = this.toNum(rv);
        switch (expr.op) {
          case '+':
            return l + r;
          case '-':
            return l - r;
          case '*':
            return l * r;
          case '/':
            return r === 0 ? 0 : l / r;
          case '//':
            return r === 0 ? 0 : Math.floor(l / r);
          case '%':
            return r === 0 ? 0 : ((l % r) + r) % r;
          case '**':
            return Math.pow(l, r);
          case '<<':
            return (l | 0) << (r | 0);
          case '>>':
            return (l | 0) >> (r | 0);
          case '&':
            return (l | 0) & (r | 0);
          case '|':
            return (l | 0) | (r | 0);
          case '^':
            return (l | 0) ^ (r | 0);
          case '==':
            return lv === rv || l === r;
          case '!=':
            return lv !== rv && l !== r;
          case '<':
            return l < r;
          case '<=':
            return l <= r;
          case '>':
            return l > r;
          case '>=':
            return l >= r;
          default:
            return 0;
        }
      }
      case 'call': {
        const posArgs: PyVal[] = [];
        const kwArgs = new Map<string, PyVal>();
        for (const a of expr.args) {
          const val = yield* this.evalExpr(a.value, env);
          if (a.keyword) kwArgs.set(a.keyword, val);
          else posArgs.push(val);
        }

        // Method call on an object or module: `obj.method(...)`
        if (expr.callee.kind === 'attr') {
          const targetObj = yield* this.evalExpr(expr.callee.object, env);
          return yield* this.invokeMethod(targetObj, expr.callee.attr, posArgs, kwArgs);
        }

        // Direct function or constructor call: `Pin(...)`, `LED(...)`, `sleep(...)`, `print(...)`
        if (expr.callee.kind === 'var') {
          return yield* this.invokeDirectCall(expr.callee.name, posArgs, kwArgs, env);
        }

        return null;
      }
    }
  }

  private *invokeDirectCall(
    name: string,
    args: PyVal[],
    kwArgs: Map<string, PyVal>,
    env: Map<string, PyVal>,
  ): Generator<YieldWait, PyVal, void> {
    switch (name) {
      case 'print': {
        const line = args.map((a) => this.formatPyVal(a)).join(' ');
        this.emitSerial(`${line}\n`);
        return null;
      }
      case 'sleep': {
        const sec = this.toNum(args[0] ?? 0.05);
        yield { waitMs: Math.max(1, sec * 1000) };
        return null;
      }
      case 'sleep_ms': {
        const ms = this.toNum(args[0] ?? 10);
        yield { waitMs: Math.max(1, ms) };
        return null;
      }
      case 'sleep_us': {
        const us = this.toNum(args[0] ?? 50);
        yield { waitMs: Math.max(0.05, us / 1000) };
        return null;
      }
      case 'ticks_ms':
        return Math.floor(this.simTimeMs);
      case 'range': {
        if (args.length === 1) {
          return { objKind: 'range', start: 0, stop: Math.round(this.toNum(args[0])), step: 1 };
        }
        return {
          objKind: 'range',
          start: Math.round(this.toNum(args[0] ?? 0)),
          stop: Math.round(this.toNum(args[1] ?? 0)),
          step: Math.round(this.toNum(args[2] ?? 1)),
        };
      }
      case 'int':
        return Math.trunc(this.toNum(args[0] ?? 0));
      case 'float':
        return this.toNum(args[0] ?? 0);
      case 'str':
        return this.formatPyVal(args[0] ?? '');
      case 'abs':
        return Math.abs(this.toNum(args[0] ?? 0));
      case 'min':
        return Math.min(...args.map((a) => this.toNum(a)));
      case 'max':
        return Math.max(...args.map((a) => this.toNum(a)));
      case 'round': {
        const x = this.toNum(args[0] ?? 0);
        const d = Math.round(this.toNum(args[1] ?? 0));
        const p = Math.pow(10, d);
        return Math.round(x * p) / p;
      }
      case 'Pin':
        return this.constructPin(args, kwArgs);
      case 'PWM':
        return this.constructPwm(args);
      case 'ADC':
        return this.constructAdc(args);
      case 'LED':
      case 'DigitalOutputDevice':
        return this.constructLed(args);
      case 'PWMLED':
        return this.constructPwmLed(args);
      case 'Button':
        return this.constructButton(args, kwArgs);
      default: {
        const fnVal = env.get(name);
        if (fnVal && typeof fnVal === 'object' && fnVal.objKind === 'userfn') {
          const localEnv = new Map(env);
          fnVal.params.forEach((p, idx) => {
            localEnv.set(p, args[idx] ?? null);
          });
          const res = yield* this.execBlock(fnVal.body, localEnv);
          return res.value ?? null;
        }
        return null;
      }
    }
  }

  private *invokeMethod(
    obj: PyVal,
    method: string,
    args: PyVal[],
    kwArgs: Map<string, PyVal>,
  ): Generator<YieldWait, PyVal, void> {
    if (!obj || typeof obj !== 'object') return null;

    if (obj.objKind === 'module') {
      if (obj.name === 'time') {
        if (method === 'sleep') {
          yield { waitMs: Math.max(1, this.toNum(args[0] ?? 0.05) * 1000) };
          return null;
        }
        if (method === 'sleep_ms') {
          yield { waitMs: Math.max(1, this.toNum(args[0] ?? 10)) };
          return null;
        }
        if (method === 'sleep_us') {
          yield { waitMs: Math.max(0.05, this.toNum(args[0] ?? 50) / 1000) };
          return null;
        }
        if (method === 'ticks_ms') return Math.floor(this.simTimeMs);
      }
      if (obj.name === 'machine') {
        if (method === 'Pin') return this.constructPin(args, kwArgs);
        if (method === 'PWM') return this.constructPwm(args);
        if (method === 'ADC') return this.constructAdc(args);
      }
      if (obj.name === 'gpiozero') {
        if (method === 'LED' || method === 'DigitalOutputDevice') return this.constructLed(args);
        if (method === 'PWMLED') return this.constructPwmLed(args);
        if (method === 'Button') return this.constructButton(args, kwArgs);
      }
      return null;
    }

    if (obj.objKind === 'pin' || obj.objKind === 'led') {
      const st = this.ensureGpio(obj.gpio);
      if (method === 'on' || method === 'high') {
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = true;
        this.syncElectricalNetlist();
        return null;
      }
      if (method === 'off' || method === 'low') {
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = false;
        this.syncElectricalNetlist();
        return null;
      }
      if (method === 'toggle') {
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = !st.outputHigh;
        this.syncElectricalNetlist();
        return null;
      }
      if (method === 'value') {
        if (args.length === 0) {
          if (st.mode === 'OUTPUT') return st.outputHigh ? 1 : 0;
          return st.inputVoltage >= 1.65 ? 1 : 0;
        }
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.outputHigh = this.toNum(args[0]) !== 0;
        this.syncElectricalNetlist();
        return null;
      }
      return null;
    }

    if (obj.objKind === 'pwm') {
      const st = this.ensureGpio(obj.gpio);
      if (method === 'freq') {
        if (args.length === 0) return obj.freqHz;
        obj.freqHz = Math.max(10, Math.round(this.toNum(args[0])));
        return null;
      }
      if (method === 'duty_u16') {
        if (args.length === 0) return obj.dutyU16;
        const u16 = Math.max(0, Math.min(65535, Math.round(this.toNum(args[0]))));
        obj.dutyU16 = u16;
        const frac = u16 / 65535;
        st.mode = 'OUTPUT';
        st.pwmActive = u16 > 0 && u16 < 65535;
        st.pwmDuty = Math.round(frac * 255);
        st.pwmVoltage = frac * 3.3;
        st.outputHigh = u16 >= 65535;
        this.syncElectricalNetlist();
        return null;
      }
      if (method === 'deinit') {
        st.pwmActive = false;
        st.pwmDuty = 0;
        st.pwmVoltage = 0;
        this.syncElectricalNetlist();
        return null;
      }
      return null;
    }

    if (obj.objKind === 'pwmled') {
      const st = this.ensureGpio(obj.gpio);
      if (method === 'on') {
        obj.level = 1;
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.pwmDuty = 255;
        st.pwmVoltage = 3.3;
        st.outputHigh = true;
        this.syncElectricalNetlist();
      } else if (method === 'off') {
        obj.level = 0;
        st.mode = 'OUTPUT';
        st.pwmActive = false;
        st.pwmDuty = 0;
        st.pwmVoltage = 0;
        st.outputHigh = false;
        this.syncElectricalNetlist();
      } else if (method === 'toggle') {
        const next = obj.level > 0.05 ? 0 : 1;
        this.setObjAttr(obj, 'value', next);
      }
      return null;
    }

    if (obj.objKind === 'adc') {
      if (method === 'read_u16') {
        if (obj.unsupported || !this.meta.hasAdc) {
          this.warnHardware(
            `${this.meta.shortName} has NO built-in ADC! Use ADS1115/MCP3008 over I2C/SPI or switch to Raspberry Pi Pico.`,
          );
          return 0;
        }
        const st = this.ensureGpio(obj.gpio);
        const v = this.wireDrivenAnalog.has(obj.adcChannel)
          ? this.wireDrivenAnalog.get(obj.adcChannel)!
          : st.inputVoltage;
        return Math.max(0, Math.min(65535, Math.round((v / 3.3) * 65535)));
      }
      return 0;
    }

    return null;
  }

  private resolveGpioFromArg(arg: PyVal): { gpio: number; isOnboardLed: boolean } {
    if (typeof arg === 'string') {
      const upper = arg.toUpperCase();
      if (upper === 'LED' || upper === 'WL_GPIO0') {
        return { gpio: this.boardType === 'raspberry-pi-pico' ? 25 : 17, isOnboardLed: true };
      }
      const m = upper.match(/\d+/);
      return { gpio: m ? Number(m[0]) : 15, isOnboardLed: false };
    }
    if (arg && typeof arg === 'object' && arg.objKind === 'pin') {
      return { gpio: arg.gpio, isOnboardLed: arg.isOnboardLed };
    }
    const g = Math.round(this.toNum(arg));
    return { gpio: g, isOnboardLed: this.boardType === 'raspberry-pi-pico' && g === 25 };
  }

  private constructPin(args: PyVal[], kwArgs: Map<string, PyVal>): PyObj {
    const { gpio, isOnboardLed } = this.resolveGpioFromArg(args[0] ?? 15);
    const modeArg = kwArgs.has('mode') ? this.toNum(kwArgs.get('mode')!) : this.toNum(args[1] ?? 0);
    const pullArg = kwArgs.has('pull') ? this.toNum(kwArgs.get('pull')!) : this.toNum(args[2] ?? -1);
    const st = this.ensureGpio(gpio);
    if (modeArg === 1) {
      st.mode = 'OUTPUT';
    } else if (pullArg === 2) {
      st.mode = 'INPUT_PULLUP';
    } else if (pullArg === 3) {
      st.mode = 'INPUT_PULLDOWN';
    } else {
      st.mode = 'INPUT';
    }
    st.pwmActive = false;
    this.syncElectricalNetlist();
    return { objKind: 'pin', gpio, isOnboardLed };
  }

  private constructPwm(args: PyVal[]): PyObj {
    const { gpio } = this.resolveGpioFromArg(args[0] ?? 15);
    const st = this.ensureGpio(gpio);
    st.mode = 'OUTPUT';
    this.syncElectricalNetlist();
    return { objKind: 'pwm', gpio, freqHz: 1000, dutyU16: 0 };
  }

  private constructAdc(args: PyVal[]): PyObj {
    if (!this.meta.hasAdc) {
      this.warnHardware(
        `${this.meta.shortName} has NO built-in ADC! Linux Raspberry Pi GPIO pins are strictly 3.3V digital — use external ADS1115/MCP3008 or Pi Pico.`,
      );
      return { objKind: 'adc', gpio: 26, adcChannel: 0, unsupported: true };
    }
    const { gpio } = this.resolveGpioFromArg(args[0] ?? 26);
    // MicroPython Pico allows ADC(26)/ADC(0), ADC(27)/ADC(1), ADC(28)/ADC(2)
    let resolvedGpio = gpio;
    let ch = -1;
    if (gpio === 26 || gpio === 0) {
      resolvedGpio = 26;
      ch = 0;
    } else if (gpio === 27 || gpio === 1) {
      resolvedGpio = 27;
      ch = 1;
    } else if (gpio === 28 || gpio === 2) {
      resolvedGpio = 28;
      ch = 2;
    } else {
      this.warnHardware(
        `GP${gpio} has no ADC on RP2040! Only GP26 (ADC0), GP27 (ADC1), and GP28 (ADC2) support analog input.`,
      );
      return { objKind: 'adc', gpio, adcChannel: 0, unsupported: true };
    }
    const st = this.ensureGpio(resolvedGpio);
    st.mode = 'INPUT';
    this.syncElectricalNetlist();
    return { objKind: 'adc', gpio: resolvedGpio, adcChannel: ch, unsupported: false };
  }

  private constructLed(args: PyVal[]): PyObj {
    const { gpio, isOnboardLed } = this.resolveGpioFromArg(args[0] ?? 17);
    const st = this.ensureGpio(gpio);
    st.mode = 'OUTPUT';
    st.pwmActive = false;
    this.syncElectricalNetlist();
    return { objKind: 'led', gpio, isOnboardLed };
  }

  private constructPwmLed(args: PyVal[]): PyObj {
    const { gpio } = this.resolveGpioFromArg(args[0] ?? 18);
    const st = this.ensureGpio(gpio);
    st.mode = 'OUTPUT';
    st.pwmActive = true;
    st.pwmDuty = 0;
    st.pwmVoltage = 0;
    this.syncElectricalNetlist();
    return { objKind: 'pwmled', gpio, level: 0 };
  }

  private constructButton(args: PyVal[], kwArgs: Map<string, PyVal>): PyObj {
    const { gpio } = this.resolveGpioFromArg(args[0] ?? 27);
    const pullUp = kwArgs.has('pull_up') ? this.isTruthy(kwArgs.get('pull_up')!) : true;
    const st = this.ensureGpio(gpio);
    st.mode = pullUp ? 'INPUT_PULLUP' : 'INPUT_PULLDOWN';
    st.pwmActive = false;
    this.syncElectricalNetlist();
    return { objKind: 'button', gpio, pullUp };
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
            voltage = st.pwmActive ? st.pwmVoltage : st.outputHigh ? 3.3 : 0;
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

    const packByte = (startGpio: number) => {
      let mask = 0;
      for (let b = 0; b < 8; b++) {
        const st = this.gpios.get(startGpio + b);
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
      pc: (0x2000 + (this.vmCycles & 0x0fff)) & 0xffff,
      sp: 0x2004,
      sreg: allWarnings.length > 0 ? 0x04 : 0x01,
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
      analogInputs: this.meta.hasAdc
        ? this.analogInputs.map((v, ch) =>
            this.wireDrivenAnalog.has(ch) ? this.wireDrivenAnalog.get(ch)! : v,
          )
        : [],
      logicVoltage: 3.3,
      wifiConnected: this.boardType !== 'raspberry-pi-pico',
      wifiSsid: this.boardType !== 'raspberry-pi-pico' ? 'RaspberryPi-LAN' : '',
      wifiIp: this.boardType !== 'raspberry-pi-pico' ? '192.168.1.50' : '0.0.0.0',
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
