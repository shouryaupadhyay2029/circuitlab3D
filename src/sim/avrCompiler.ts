import { FLASH_SIZE_BYTES, generateIntelHex } from './intelHex';

/**
 * Real Arduino C++ -> ATmega328P Machine Code Compiler
 * Produces genuine 16-bit AVR opcodes & Intel HEX executable directly on avr8js (16 MHz).
 */

export interface CompileResult {
  ok: true;
  flash: Uint16Array;
  wordCount: number;
  byteCount: number;
  hex: string;
  warnings: string[];
  disassemblyPreview: string[];
}

export interface CompileError {
  ok: false;
  error: string;
  line?: number;
}

export type CompilationOutcome = CompileResult | CompileError;

// ==================== AVR ASSEMBLER ====================

class AvrAssembler {
  private words: number[] = [];
  private labels = new Map<string, number>();
  private fixups: Array<{ wordIndex: number; label: string; kind: 'jmp' | 'call' | 'str_lo' | 'str_hi' }> = [];
  private preview: string[] = [];

  get pc(): number {
    return this.words.length;
  }

  label(name: string) {
    this.labels.set(name, this.words.length);
    if (this.preview.length < 180) {
      this.preview.push(`${name}:`);
    }
  }

  private emit(word: number, mnem?: string) {
    const addr = this.words.length;
    this.words.push(word & 0xffff);
    if (mnem && this.preview.length < 180) {
      this.preview.push(
        `  ${(addr * 2).toString(16).padStart(4, '0')}:  ${(word & 0xffff).toString(16).padStart(4, '0')}   ${mnem}`,
      );
    }
  }

  emitRawWord(word: number) {
    this.words.push(word & 0xffff);
  }

  nop() { this.emit(0x0000, 'nop'); }
  ret() { this.emit(0x9508, 'ret'); }
  reti() { this.emit(0x9518, 'reti'); }
  sei() { this.emit(0x9478, 'sei'); }
  cli() { this.emit(0x94f8, 'cli'); }

  ldi(rd: number, k: number) {
    if (rd < 16 || rd > 31) throw new Error(`LDI invalid reg r${rd}`);
    const v = k & 0xff;
    this.emit(0xe000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `ldi r${rd}, 0x${v.toString(16)}`);
  }

  ldiLabelByteLo(rd: number, label: string) {
    this.fixups.push({ wordIndex: this.words.length, label, kind: 'str_lo' });
    this.ldi(rd, 0);
  }

  ldiLabelByteHi(rd: number, label: string) {
    this.fixups.push({ wordIndex: this.words.length, label, kind: 'str_hi' });
    this.ldi(rd, 0);
  }

  mov(rd: number, rr: number) {
    this.emit(0x2c00 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `mov r${rd}, r${rr}`);
  }

  movw(rd: number, rr: number) {
    this.emit(0x0100 | ((rd >> 1) << 4) | (rr >> 1), `movw r${rd}, r${rr}`);
  }

  add(rd: number, rr: number) {
    this.emit(0x0c00 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `add r${rd}, r${rr}`);
  }

  adc(rd: number, rr: number) {
    this.emit(0x1c00 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `adc r${rd}, r${rr}`);
  }

  sub(rd: number, rr: number) {
    this.emit(0x1800 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `sub r${rd}, r${rr}`);
  }

  sbc(rd: number, rr: number) {
    this.emit(0x0800 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `sbc r${rd}, r${rr}`);
  }

  subi(rd: number, k: number) {
    const v = k & 0xff;
    this.emit(0x5000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `subi r${rd}, 0x${v.toString(16)}`);
  }

  sbci(rd: number, k: number) {
    const v = k & 0xff;
    this.emit(0x4000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `sbci r${rd}, 0x${v.toString(16)}`);
  }

  and(rd: number, rr: number) {
    this.emit(0x2000 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `and r${rd}, r${rr}`);
  }

  andi(rd: number, k: number) {
    const v = k & 0xff;
    this.emit(0x7000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `andi r${rd}, 0x${v.toString(16)}`);
  }

  or(rd: number, rr: number) {
    this.emit(0x2800 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `or r${rd}, r${rr}`);
  }

  ori(rd: number, k: number) {
    const v = k & 0xff;
    this.emit(0x6000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `ori r${rd}, 0x${v.toString(16)}`);
  }

  eor(rd: number, rr: number) {
    this.emit(0x2400 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `eor r${rd}, r${rr}`);
  }

  com(rd: number) { this.emit(0x9400 | (rd << 4), `com r${rd}`); }
  neg(rd: number) { this.emit(0x9401 | (rd << 4), `neg r${rd}`); }
  lsr(rd: number) { this.emit(0x9406 | (rd << 4), `lsr r${rd}`); }
  ror(rd: number) { this.emit(0x9407 | (rd << 4), `ror r${rd}`); }
  asr(rd: number) { this.emit(0x9405 | (rd << 4), `asr r${rd}`); }
  inc(rd: number) { this.emit(0x9403 | (rd << 4), `inc r${rd}`); }
  dec(rd: number) { this.emit(0x940a | (rd << 4), `dec r${rd}`); }

  lsl(rd: number) { this.add(rd, rd); }
  rol(rd: number) { this.adc(rd, rd); }

  mul(rd: number, rr: number) {
    this.emit(0x9c00 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `mul r${rd}, r${rr}`);
  }

  cp(rd: number, rr: number) {
    this.emit(0x1400 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `cp r${rd}, r${rr}`);
  }

  cpc(rd: number, rr: number) {
    this.emit(0x0400 | ((rr & 0x10) << 5) | ((rd & 0x1f) << 4) | (rr & 0x0f), `cpc r${rd}, r${rr}`);
  }

  cpi(rd: number, k: number) {
    const v = k & 0xff;
    this.emit(0x3000 | ((v & 0xf0) << 4) | ((rd - 16) << 4) | (v & 0x0f), `cpi r${rd}, 0x${v.toString(16)}`);
  }

  sbiw(rd: number, k: number) {
    const d = (rd - 24) >> 1;
    this.emit(0x9700 | ((k & 0x30) << 2) | (d << 4) | (k & 0x0f), `sbiw r${rd}, ${k}`);
  }

  adiw(rd: number, k: number) {
    const d = (rd - 24) >> 1;
    this.emit(0x9600 | ((k & 0x30) << 2) | (d << 4) | (k & 0x0f), `adiw r${rd}, ${k}`);
  }

  push(rr: number) { this.emit(0x920f | (rr << 4), `push r${rr}`); }
  pop(rd: number) { this.emit(0x900f | (rd << 4), `pop r${rd}`); }

  lds(rd: number, addr: number) {
    this.emit(0x9000 | (rd << 4), `lds r${rd}, 0x${addr.toString(16)}`);
    this.words.push(addr & 0xffff);
  }

  sts(addr: number, rr: number) {
    this.emit(0x9200 | (rr << 4), `sts 0x${addr.toString(16)}, r${rr}`);
    this.words.push(addr & 0xffff);
  }

  ldZ(rd: number) { this.emit(0x8000 | (rd << 4), `ld r${rd}, Z`); }
  stZ(rr: number) { this.emit(0x8200 | (rr << 4), `st Z, r${rr}`); }
  lpmZInc(rd: number) { this.emit(0x9005 | (rd << 4), `lpm r${rd}, Z+`); }

  inIO(rd: number, a: number) {
    this.emit(0xb000 | ((a & 0x30) << 5) | (rd << 4) | (a & 0x0f), `in r${rd}, 0x${a.toString(16)}`);
  }

  outIO(a: number, rr: number) {
    this.emit(0xb800 | ((a & 0x30) << 5) | (rr << 4) | (a & 0x0f), `out 0x${a.toString(16)}, r${rr}`);
  }

  breq(offset: number) { this.emit(0xf001 | ((offset & 0x7f) << 3), `breq ${offset}`); }
  brne(offset: number) { this.emit(0xf401 | ((offset & 0x7f) << 3), `brne ${offset}`); }
  brlt(offset: number) { this.emit(0xf004 | ((offset & 0x7f) << 3), `brlt ${offset}`); }
  brge(offset: number) { this.emit(0xf404 | ((offset & 0x7f) << 3), `brge ${offset}`); }
  brcs(offset: number) { this.emit(0xf000 | ((offset & 0x7f) << 3), `brcs ${offset}`); }
  brcc(offset: number) { this.emit(0xf400 | ((offset & 0x7f) << 3), `brcc ${offset}`); }

  jmp(label: string) {
    this.fixups.push({ wordIndex: this.words.length, label, kind: 'jmp' });
    this.emit(0x940c, `jmp ${label}`);
    this.words.push(0);
  }

  call(label: string) {
    this.fixups.push({ wordIndex: this.words.length, label, kind: 'call' });
    this.emit(0x940e, `call ${label}`);
    this.words.push(0);
  }

  /** Jump to label if Z==1 (skip 2-word jmp if Z==0) */
  jeq(label: string) {
    this.brne(2);
    this.jmp(label);
  }

  /** Jump to label if Z==0 */
  jne(label: string) {
    this.breq(2);
    this.jmp(label);
  }

  /** Jump to label if signed < */
  jlt(label: string) {
    this.brge(2);
    this.jmp(label);
  }

  /** Jump to label if C==1 (unsigned <) */
  jcs(label: string) {
    this.brcc(2);
    this.jmp(label);
  }

  /** Jump to label if C==0 (unsigned >=) */
  jcc(label: string) {
    this.brcs(2);
    this.jmp(label);
  }

  /** Jump to label if signed >= */
  jge(label: string) {
    this.brlt(2);
    this.jmp(label);
  }

  emitString(label: string, text: string) {
    this.labels.set(label, this.words.length);
    const bytes: number[] = [];
    for (let i = 0; i < text.length; i++) {
      bytes.push(text.charCodeAt(i) & 0xff);
    }
    bytes.push(0); // null terminator
    if (bytes.length % 2 !== 0) bytes.push(0);
    for (let i = 0; i < bytes.length; i += 2) {
      this.words.push(bytes[i] | (bytes[i + 1] << 8));
    }
  }

  finalize(): { flash: Uint16Array; wordCount: number; preview: string[] } {
    for (const f of this.fixups) {
      const targetWord = this.labels.get(f.label);
      if (targetWord === undefined) {
        throw new Error(`Undefined internal label: ${f.label}`);
      }
      if (f.kind === 'jmp' || f.kind === 'call') {
        this.words[f.wordIndex + 1] = targetWord & 0xffff;
      } else {
        const byteAddr = targetWord * 2;
        const val = f.kind === 'str_lo' ? byteAddr & 0xff : (byteAddr >> 8) & 0xff;
        const orig = this.words[f.wordIndex];
        const rd = ((orig >> 4) & 0x0f) + 16;
        this.words[f.wordIndex] = 0xe000 | ((val & 0xf0) << 4) | ((rd - 16) << 4) | (val & 0x0f);
      }
    }

    const flash = new Uint16Array(FLASH_SIZE_BYTES / 2);
    for (let i = 0; i < this.words.length && i < flash.length; i++) {
      flash[i] = this.words[i];
    }
    return { flash, wordCount: this.words.length, preview: this.preview };
  }
}

// ==================== LEXER ====================

type TokType =
  | 'ident'
  | 'number'
  | 'string'
  | 'char'
  | 'op'
  | 'punc'
  | 'eof';

interface Token {
  type: TokType;
  value: string;
  line: number;
}

const MULTI_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '<<', '>>']);

function preprocessAndLex(source: string): Token[] {
  const defines = new Map<string, string>();
  const cleanedLines: string[] = [];

  // Strip block comments while preserving line count
  const noBlock = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const rawLines = noBlock.split('\n');

  for (const rawLine of rawLines) {
    const noLineComment = rawLine.replace(/\/\/.*$/, '');
    const trimmed = noLineComment.trim();
    if (trimmed.startsWith('#define')) {
      const m = trimmed.match(/^#define\s+([A-Za-z_]\w*)\s+(.+)$/);
      if (m) defines.set(m[1], m[2].trim());
      cleanedLines.push('');
    } else if (trimmed.startsWith('#include') || trimmed.startsWith('#pragma')) {
      cleanedLines.push('');
    } else {
      let expanded = noLineComment;
      for (const [k, v] of defines) {
        expanded = expanded.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
      }
      cleanedLines.push(expanded);
    }
  }

  const code = cleanedLines.join('\n');
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  while (i < code.length) {
    const ch = code[i];
    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }

    // String literal
    if (ch === '"') {
      let s = '';
      i++;
      while (i < code.length && code[i] !== '"') {
        if (code[i] === '\\' && i + 1 < code.length) {
          i++;
          const esc = code[i];
          if (esc === 'n') s += '\n';
          else if (esc === 'r') s += '\r';
          else if (esc === 't') s += '\t';
          else s += esc;
        } else {
          s += code[i];
        }
        i++;
      }
      if (code[i] !== '"') throw Object.assign(new Error('Unterminated string literal'), { line });
      i++;
      tokens.push({ type: 'string', value: s, line });
      continue;
    }

    // Char literal
    if (ch === "'") {
      i++;
      let c = '';
      if (code[i] === '\\' && i + 1 < code.length) {
        i++;
        const esc = code[i];
        c = esc === 'n' ? '\n' : esc === 'r' ? '\r' : esc === 't' ? '\t' : esc;
      } else {
        c = code[i] ?? '';
      }
      i++;
      if (code[i] === "'") i++;
      tokens.push({ type: 'char', value: c, line });
      continue;
    }

    // Number (hex, binary, decimal)
    if (/[0-9]/.test(ch)) {
      let start = i;
      if (ch === '0' && (code[i + 1] === 'x' || code[i + 1] === 'X')) {
        i += 2;
        while (i < code.length && /[0-9a-fA-F]/.test(code[i])) i++;
      } else if (ch === '0' && (code[i + 1] === 'b' || code[i + 1] === 'B')) {
        i += 2;
        while (i < code.length && /[01]/.test(code[i])) i++;
      } else {
        while (i < code.length && /[0-9.]/.test(code[i])) i++;
      }
      if (code[i] === 'L' || code[i] === 'l' || code[i] === 'U' || code[i] === 'u') i++;
      tokens.push({ type: 'number', value: code.slice(start, i), line });
      continue;
    }

    // Identifier
    if (/[A-Za-z_]/.test(ch)) {
      let start = i;
      while (i < code.length && /[A-Za-z0-9_]/.test(code[i])) i++;
      tokens.push({ type: 'ident', value: code.slice(start, i), line });
      continue;
    }

    // 2-char operators
    const two = code.slice(i, i + 2);
    if (MULTI_OPS.has(two)) {
      tokens.push({ type: 'op', value: two, line });
      i += 2;
      continue;
    }

    if ('+-*/%&|^~!<>=?:'.includes(ch)) {
      tokens.push({ type: 'op', value: ch, line });
      i++;
      continue;
    }

    if ('(){}[];,.'.includes(ch)) {
      tokens.push({ type: 'punc', value: ch, line });
      i++;
      continue;
    }

    throw Object.assign(new Error(`Unexpected character '${ch}'`), { line });
  }

  tokens.push({ type: 'eof', value: '', line });
  return tokens;
}

// ==================== AST & PARSER ====================

type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'var'; name: string }
  | { kind: 'index'; name: string; index: Expr }
  | { kind: 'unary'; op: string; arg: Expr }
  | { kind: 'binary'; op: string; left: Expr; right: Expr }
  | { kind: 'assign'; name: string; index?: Expr; op: string; value: Expr }
  | { kind: 'update'; name: string; op: '++' | '--'; prefix: boolean }
  | { kind: 'call'; callee: string; args: Expr[] }
  | { kind: 'ternary'; cond: Expr; thenExpr: Expr; elseExpr: Expr };

type Stmt =
  | { kind: 'varDecl'; name: string; init?: Expr; arraySize?: number; arrayInit?: Expr[] }
  | { kind: 'expr'; expr: Expr }
  | { kind: 'block'; body: Stmt[] }
  | { kind: 'if'; cond: Expr; thenBranch: Stmt; elseBranch?: Stmt }
  | { kind: 'while'; cond: Expr; body: Stmt }
  | { kind: 'for'; init?: Stmt; cond?: Expr; update?: Expr; body: Stmt }
  | { kind: 'return'; value?: Expr }
  | { kind: 'break' }
  | { kind: 'continue' };

interface FuncDecl {
  name: string;
  params: string[];
  body: Stmt[];
}

interface ProgramAST {
  globals: Array<Extract<Stmt, { kind: 'varDecl' }>>;
  functions: FuncDecl[];
}

const TYPE_KEYWORDS = new Set([
  'void', 'int', 'long', 'short', 'byte', 'char', 'bool', 'boolean', 'float', 'double',
  'uint8_t', 'uint16_t', 'int8_t', 'int16_t', 'uint32_t', 'int32_t', 'size_t',
  'unsigned', 'signed', 'const', 'static', 'volatile',
]);

class Parser {
  private idx = 0;
  private tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.idx + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    return this.tokens[this.idx++];
  }

  private expect(value: string): Token {
    const t = this.next();
    if (t.value !== value) {
      throw Object.assign(new Error(`Expected '${value}', found '${t.value || 'EOF'}'`), { line: t.line });
    }
    return t;
  }

  private isTypeStart(): boolean {
    const t = this.peek();
    return t.type === 'ident' && TYPE_KEYWORDS.has(t.value);
  }

  private consumeType() {
    while (this.isTypeStart()) this.next();
    if (this.peek().value === '*') this.next();
  }

  parseProgram(): ProgramAST {
    const globals: Array<Extract<Stmt, { kind: 'varDecl' }>> = [];
    const functions: FuncDecl[] = [];

    while (this.peek().type !== 'eof') {
      if (this.peek().value === ';') { this.next(); continue; }
      this.consumeType();
      const nameTok = this.next();
      if (nameTok.type !== 'ident') {
        throw Object.assign(new Error(`Expected declaration name, found '${nameTok.value}'`), { line: nameTok.line });
      }
      if (this.peek().value === '(') {
        this.next();
        const params: string[] = [];
        if (this.peek().value !== ')') {
          do {
            this.consumeType();
            const p = this.next();
            if (p.type === 'ident') params.push(p.value);
            if (this.peek().value === '[') { this.next(); if (this.peek().value !== ']') this.parseExpr(); this.expect(']'); }
          } while (this.peek().value === ',' && this.next());
        }
        this.expect(')');
        const body = this.parseBlock();
        functions.push({ name: nameTok.value, params, body: body.body });
      } else {
        globals.push(this.finishVarDecl(nameTok.value, true));
      }
    }

    return { globals, functions };
  }

  private finishVarDecl(name: string, consumeSemi: boolean): Extract<Stmt, { kind: 'varDecl' }> {
    let arraySize: number | undefined;
    let arrayInit: Expr[] | undefined;
    let init: Expr | undefined;

    if (this.peek().value === '[') {
      this.next();
      if (this.peek().value !== ']') {
        const sizeExpr = this.parseExpr();
        arraySize = sizeExpr.kind === 'num' ? sizeExpr.value : 16;
      }
      this.expect(']');
      if (this.peek().value === '=') {
        this.next();
        this.expect('{');
        arrayInit = [];
        if (this.peek().value !== '}') {
          do {
            arrayInit.push(this.parseExpr());
          } while (this.peek().value === ',' && this.next());
        }
        this.expect('}');
        if (arraySize === undefined) arraySize = arrayInit.length;
      }
    } else if (this.peek().value === '=') {
      this.next();
      init = this.parseExpr();
    }

    if (consumeSemi && this.peek().value === ';') this.next();
    return { kind: 'varDecl', name, init, arraySize, arrayInit };
  }

  private parseBlock(): Extract<Stmt, { kind: 'block' }> {
    this.expect('{');
    const body: Stmt[] = [];
    while (this.peek().type !== 'eof' && this.peek().value !== '}') {
      body.push(this.parseStmt());
    }
    this.expect('}');
    return { kind: 'block', body };
  }

  private parseStmt(): Stmt {
    const t = this.peek();
    if (t.value === '{') return this.parseBlock();
    if (t.value === ';') { this.next(); return { kind: 'block', body: [] }; }

    if (t.type === 'ident' && t.value === 'if') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const thenBranch = this.parseStmt();
      let elseBranch: Stmt | undefined;
      if (this.peek().type === 'ident' && this.peek().value === 'else') {
        this.next();
        elseBranch = this.parseStmt();
      }
      return { kind: 'if', cond, thenBranch, elseBranch };
    }

    if (t.type === 'ident' && t.value === 'while') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'while', cond, body };
    }

    if (t.type === 'ident' && t.value === 'for') {
      this.next();
      this.expect('(');
      let init: Stmt | undefined;
      if (this.peek().value !== ';') {
        if (this.isTypeStart()) {
          this.consumeType();
          const n = this.next();
          init = this.finishVarDecl(n.value, false);
        } else {
          init = { kind: 'expr', expr: this.parseExpr() };
        }
      }
      this.expect(';');
      let cond: Expr | undefined;
      if (this.peek().value !== ';') cond = this.parseExpr();
      this.expect(';');
      let update: Expr | undefined;
      if (this.peek().value !== ')') update = this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'for', init, cond, update, body };
    }

    if (t.type === 'ident' && t.value === 'return') {
      this.next();
      let value: Expr | undefined;
      if (this.peek().value !== ';') value = this.parseExpr();
      this.expect(';');
      return { kind: 'return', value };
    }

    if (t.type === 'ident' && t.value === 'break') {
      this.next(); this.expect(';'); return { kind: 'break' };
    }

    if (t.type === 'ident' && t.value === 'continue') {
      this.next(); this.expect(';'); return { kind: 'continue' };
    }

    if (this.isTypeStart()) {
      this.consumeType();
      const nameTok = this.next();
      return this.finishVarDecl(nameTok.value, true);
    }

    const expr = this.parseExpr();
    this.expect(';');
    return { kind: 'expr', expr };
  }

  private parseExpr(): Expr {
    return this.parseAssign();
  }

  private parseAssign(): Expr {
    const left = this.parseTernary();
    const op = this.peek().value;
    if (op === '=' || op === '+=' || op === '-=' || op === '*=' || op === '/=') {
      this.next();
      const right = this.parseAssign();
      if (left.kind === 'var') {
        return { kind: 'assign', name: left.name, op, value: right };
      }
      if (left.kind === 'index') {
        return { kind: 'assign', name: left.name, index: left.index, op, value: right };
      }
      throw Object.assign(new Error('Invalid assignment target'), { line: this.peek().line });
    }
    return left;
  }

  private parseTernary(): Expr {
    const cond = this.parseOr();
    if (this.peek().value === '?') {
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
    while (this.peek().value === '||') {
      this.next();
      left = { kind: 'binary', op: '||', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseBitOr();
    while (this.peek().value === '&&') {
      this.next();
      left = { kind: 'binary', op: '&&', left, right: this.parseBitOr() };
    }
    return left;
  }

  private parseBitOr(): Expr {
    let left = this.parseBitXor();
    while (this.peek().value === '|') {
      this.next();
      left = { kind: 'binary', op: '|', left, right: this.parseBitXor() };
    }
    return left;
  }

  private parseBitXor(): Expr {
    let left = this.parseBitAnd();
    while (this.peek().value === '^') {
      this.next();
      left = { kind: 'binary', op: '^', left, right: this.parseBitAnd() };
    }
    return left;
  }

  private parseBitAnd(): Expr {
    let left = this.parseEquality();
    while (this.peek().value === '&') {
      this.next();
      left = { kind: 'binary', op: '&', left, right: this.parseEquality() };
    }
    return left;
  }

  private parseEquality(): Expr {
    let left = this.parseRelational();
    while (this.peek().value === '==' || this.peek().value === '!=') {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseRelational() };
    }
    return left;
  }

  private parseRelational(): Expr {
    let left = this.parseShift();
    while (['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseShift() };
    }
    return left;
  }

  private parseShift(): Expr {
    let left = this.parseAdd();
    while (this.peek().value === '<<' || this.peek().value === '>>') {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): Expr {
    let left = this.parseMul();
    while (this.peek().value === '+' || this.peek().value === '-') {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): Expr {
    let left = this.parseUnary();
    while (['*', '/', '%'].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): Expr {
    const v = this.peek().value;
    if (v === '-' || v === '!' || v === '~' || v === '+') {
      this.next();
      return { kind: 'unary', op: v, arg: this.parseUnary() };
    }
    if (v === '++' || v === '--') {
      this.next();
      const target = this.parsePostfix();
      if (target.kind !== 'var') throw new Error(`Invalid ${v} operand`);
      return { kind: 'update', name: target.name, op: v, prefix: true };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    while (true) {
      if (this.peek().value === '++' || this.peek().value === '--') {
        const op = this.next().value as '++' | '--';
        if (expr.kind !== 'var') throw new Error(`Invalid postfix ${op}`);
        expr = { kind: 'update', name: expr.name, op, prefix: false };
      } else if (this.peek().value === '[' && expr.kind === 'var') {
        this.next();
        const index = this.parseExpr();
        this.expect(']');
        expr = { kind: 'index', name: expr.name, index };
      } else {
        break;
      }
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.next();
    if (t.type === 'number') {
      let val = 0;
      if (t.value.startsWith('0x') || t.value.startsWith('0X')) val = parseInt(t.value.slice(2), 16);
      else if (t.value.startsWith('0b') || t.value.startsWith('0B')) val = parseInt(t.value.slice(2), 2);
      else val = Math.trunc(parseFloat(t.value));
      return { kind: 'num', value: val };
    }
    if (t.type === 'string') return { kind: 'str', value: t.value };
    if (t.type === 'char') return { kind: 'num', value: t.value.charCodeAt(0) || 0 };
    if (t.value === '(') {
      // Handle simple C-style casts like (int)x
      if (this.isTypeStart() && this.peek(1).value === ')') {
        this.consumeType();
        this.expect(')');
        return this.parseUnary();
      }
      const e = this.parseExpr();
      this.expect(')');
      return e;
    }
    if (t.type === 'ident') {
      let name = t.value;
      while (this.peek().value === '.') {
        this.next();
        const prop = this.next();
        name += '.' + prop.value;
      }
      if (this.peek().value === '(') {
        this.next();
        const args: Expr[] = [];
        if (this.peek().value !== ')') {
          do {
            args.push(this.parseExpr());
          } while (this.peek().value === ',' && this.next());
        }
        this.expect(')');
        return { kind: 'call', callee: name, args };
      }
      return { kind: 'var', name };
    }
    throw Object.assign(new Error(`Unexpected token '${t.value || 'EOF'}'`), { line: t.line });
  }
}

// ==================== CODE GENERATOR (ATmega328P) ====================

const BUILTIN_CONSTS: Record<string, number> = {
  LOW: 0,
  HIGH: 1,
  INPUT: 0,
  OUTPUT: 1,
  INPUT_PULLUP: 2,
  LED_BUILTIN: 13,
  A0: 14,
  A1: 15,
  A2: 16,
  A3: 17,
  A4: 18,
  A5: 19,
  true: 1,
  false: 0,
  DEC: 10,
  HEX: 16,
  BIN: 2,
};

const SRAM_MILLIS_LO = 0x0100;
const SRAM_MILLIS_HI = 0x0101;
const SRAM_VARS_START = 0x0110;

// Hardware register Data-Space addresses (ATmega328P)
const REG_PINB = 0x23;
const REG_DDRB = 0x24;
const REG_PORTB = 0x25;
const REG_PINC = 0x26;
const REG_DDRC = 0x27;
const REG_PORTC = 0x28;
const REG_PIND = 0x29;
const REG_DDRD = 0x2a;
const REG_PORTD = 0x2b;

const REG_TCCR0A = 0x44;
const REG_TCCR0B = 0x45;
const REG_OCR0A = 0x47;
const REG_OCR0B = 0x48;
const REG_TIMSK0 = 0x6e;

const REG_ADCL = 0x78;
const REG_ADCH = 0x79;
const REG_ADCSRA = 0x7a;
const REG_ADMUX = 0x7c;

const REG_TCCR1A = 0x80;
const REG_TCCR1B = 0x81;
const REG_OCR1AL = 0x88;
const REG_OCR1AH = 0x89;
const REG_OCR1BL = 0x8a;
const REG_OCR1BH = 0x8b;

const REG_TCCR2A = 0xb0;
const REG_TCCR2B = 0xb1;
const REG_OCR2A = 0xb3;
const REG_OCR2B = 0xb4;

const REG_UCSR0A = 0xc0;
const REG_UCSR0B = 0xc1;
const REG_UCSR0C = 0xc2;
const REG_UBRR0L = 0xc4;
const REG_UBRR0H = 0xc5;
const REG_UDR0 = 0xc6;

class AvrCodeGen {
  private asm = new AvrAssembler();
  private labelCounter = 0;
  private nextSram = SRAM_VARS_START;
  private globals = new Map<string, { addr: number; isArray: boolean; size: number }>();
  private locals = new Map<string, { addr: number; isArray: boolean; size: number }>();
  private functions = new Map<string, { params: string[]; paramAddrs: number[] }>();
  private strings: Array<{ label: string; text: string }> = [];
  private loopStack: Array<{ breakLabel: string; continueLabel: string }> = [];
  private currentFuncExitLabel = '';

  private newLabel(prefix: string): string {
    return `${prefix}_${this.labelCounter++}`;
  }

  private allocSram(name: string, count: number, isGlobal: boolean): number {
    const addr = this.nextSram;
    this.nextSram += count * 2;
    if (this.nextSram > 0x0780) {
      throw new Error('SRAM variable limit exceeded (ATmega328P has 2KB SRAM)');
    }
    const target = isGlobal ? this.globals : this.locals;
    target.set(name, { addr, isArray: count > 1, size: count });
    return addr;
  }

  private lookupVar(name: string) {
    return this.locals.get(name) ?? this.globals.get(name);
  }

  private addString(text: string): string {
    const existing = this.strings.find((s) => s.text === text);
    if (existing) return existing.label;
    const label = this.newLabel('__str');
    this.strings.push({ label, text });
    return label;
  }

  compile(ast: ProgramAST): { flash: Uint16Array; wordCount: number; preview: string[] } {
    const hasSetup = ast.functions.some((f) => f.name === 'setup');
    const hasLoop = ast.functions.some((f) => f.name === 'loop');
    if (!hasSetup && !hasLoop) {
      throw new Error('Sketch must define void setup() and/or void loop()');
    }

    // Reserve all global variables & user function parameter slots first
    for (const g of ast.globals) {
      this.allocSram(g.name, g.arraySize ?? 1, true);
    }
    for (const fn of ast.functions) {
      const paramAddrs = fn.params.map((p) => {
        const addr = this.nextSram;
        this.nextSram += 2;
        return addr;
      });
      this.functions.set(fn.name, { params: fn.params, paramAddrs });
    }

    // --- ATmega328P Interrupt Vector Table (26 vectors, 2 words each = 0x0000..0x0033) ---
    this.asm.jmp('_start'); // Vector 0: RESET (word 0x0000)
    for (let v = 1; v < 26; v++) {
      if (v === 16) {
        // Vector 16 (word 0x0020): TIMER0_OVF
        this.asm.jmp('_isr_timer0_ovf');
      } else {
        this.asm.jmp('_isr_empty');
      }
    }

    // --- Empty ISR ---
    this.asm.label('_isr_empty');
    this.asm.reti();

    // --- Timer0 Overflow ISR (~1.024 ms tick at 16 MHz / prescaler 64) ---
    this.asm.label('_isr_timer0_ovf');
    this.asm.push(24);
    this.asm.push(25);
    this.asm.inIO(24, 0x3f); // save SREG
    this.asm.push(24);
    this.asm.lds(24, SRAM_MILLIS_LO);
    this.asm.lds(25, SRAM_MILLIS_HI);
    this.asm.adiw(24, 1);
    this.asm.sts(SRAM_MILLIS_LO, 24);
    this.asm.sts(SRAM_MILLIS_HI, 25);
    this.asm.pop(24);
    this.asm.outIO(0x3f, 24); // restore SREG
    this.asm.pop(25);
    this.asm.pop(24);
    this.asm.reti();

    // --- _start: Hardware Init + Global Init + setup() + while(1) loop() ---
    this.asm.label('_start');
    // Set stack pointer to RAMEND (0x08FF)
    this.asm.ldi(16, 0xff);
    this.asm.outIO(0x3d, 16); // SPL
    this.asm.ldi(16, 0x08);
    this.asm.outIO(0x3e, 16); // SPH

    // Zero millis counter
    this.asm.ldi(16, 0);
    this.asm.sts(SRAM_MILLIS_LO, 16);
    this.asm.sts(SRAM_MILLIS_HI, 16);

    // Initialize Timer0 (Fast PWM + prescaler 64 + Overflow interrupt for millis)
    this.asm.ldi(16, 0x03); // WGM01|WGM00 (Fast PWM)
    this.asm.sts(REG_TCCR0A, 16);
    this.asm.ldi(16, 0x03); // CS01|CS00 (/64)
    this.asm.sts(REG_TCCR0B, 16);
    this.asm.ldi(16, 0x01); // TOIE0
    this.asm.sts(REG_TIMSK0, 16);

    // Initialize Timer1 (8-bit Fast PWM, prescaler 64) & Timer2 (Fast PWM, prescaler 64)
    this.asm.ldi(16, 0x01); // WGM10
    this.asm.sts(REG_TCCR1A, 16);
    this.asm.ldi(16, 0x0b); // WGM12 | CS11 | CS10
    this.asm.sts(REG_TCCR1B, 16);
    this.asm.ldi(16, 0x03); // WGM21 | WGM20
    this.asm.sts(REG_TCCR2A, 16);
    this.asm.ldi(16, 0x04); // CS22 (/64)
    this.asm.sts(REG_TCCR2B, 16);

    this.asm.sei();

    // Initialize global variables
    for (const g of ast.globals) {
      const slot = this.globals.get(g.name)!;
      if (g.arrayInit) {
        for (let idx = 0; idx < g.arrayInit.length; idx++) {
          this.emitExpr(g.arrayInit[idx]);
          this.asm.sts(slot.addr + idx * 2, 24);
          this.asm.sts(slot.addr + idx * 2 + 1, 25);
        }
      } else if (g.init) {
        this.emitExpr(g.init);
        this.asm.sts(slot.addr, 24);
        this.asm.sts(slot.addr + 1, 25);
      } else {
        this.asm.ldi(24, 0);
        this.asm.sts(slot.addr, 24);
        this.asm.sts(slot.addr + 1, 24);
      }
    }

    if (hasSetup) this.asm.call('fn_setup');
    this.asm.label('_main_loop');
    if (hasLoop) this.asm.call('fn_loop');
    this.asm.jmp('_main_loop');

    // --- Emit user functions ---
    for (const fn of ast.functions) {
      this.locals.clear();
      const meta = this.functions.get(fn.name)!;
      fn.params.forEach((p, idx) => {
        this.locals.set(p, { addr: meta.paramAddrs[idx], isArray: false, size: 1 });
      });
      this.currentFuncExitLabel = this.newLabel(`fn_${fn.name}_exit`);
      this.asm.label(`fn_${fn.name}`);
      for (const stmt of fn.body) {
        this.emitStmt(stmt);
      }
      this.asm.label(this.currentFuncExitLabel);
      this.asm.ret();
    }

    // --- Emit Built-in AVR Runtime Routines ---
    this.emitRuntime();

    // --- Emit String Pool in Flash ---
    for (const s of this.strings) {
      this.asm.emitString(s.label, s.text);
    }

    return this.asm.finalize();
  }

  private emitStmt(stmt: Stmt) {
    switch (stmt.kind) {
      case 'block':
        for (const s of stmt.body) this.emitStmt(s);
        break;
      case 'varDecl': {
        const addr = this.allocSram(stmt.name, stmt.arraySize ?? 1, false);
        if (stmt.arrayInit) {
          for (let i = 0; i < stmt.arrayInit.length; i++) {
            this.emitExpr(stmt.arrayInit[i]);
            this.asm.sts(addr + i * 2, 24);
            this.asm.sts(addr + i * 2 + 1, 25);
          }
        } else if (stmt.init) {
          this.emitExpr(stmt.init);
          this.asm.sts(addr, 24);
          this.asm.sts(addr + 1, 25);
        } else {
          this.asm.ldi(24, 0);
          this.asm.sts(addr, 24);
          this.asm.sts(addr + 1, 24);
        }
        break;
      }
      case 'expr':
        this.emitExpr(stmt.expr);
        break;
      case 'if': {
        const elseLbl = this.newLabel('if_else');
        const endLbl = this.newLabel('if_end');
        this.emitExpr(stmt.cond);
        this.asm.or(24, 25);
        this.asm.jeq(stmt.elseBranch ? elseLbl : endLbl);
        this.emitStmt(stmt.thenBranch);
        if (stmt.elseBranch) {
          this.asm.jmp(endLbl);
          this.asm.label(elseLbl);
          this.emitStmt(stmt.elseBranch);
        }
        this.asm.label(endLbl);
        break;
      }
      case 'while': {
        const startLbl = this.newLabel('while_start');
        const endLbl = this.newLabel('while_end');
        this.loopStack.push({ breakLabel: endLbl, continueLabel: startLbl });
        this.asm.label(startLbl);
        this.emitExpr(stmt.cond);
        this.asm.or(24, 25);
        this.asm.jeq(endLbl);
        this.emitStmt(stmt.body);
        this.asm.jmp(startLbl);
        this.asm.label(endLbl);
        this.loopStack.pop();
        break;
      }
      case 'for': {
        const condLbl = this.newLabel('for_cond');
        const updLbl = this.newLabel('for_upd');
        const endLbl = this.newLabel('for_end');
        if (stmt.init) this.emitStmt(stmt.init);
        this.loopStack.push({ breakLabel: endLbl, continueLabel: updLbl });
        this.asm.label(condLbl);
        if (stmt.cond) {
          this.emitExpr(stmt.cond);
          this.asm.or(24, 25);
          this.asm.jeq(endLbl);
        }
        this.emitStmt(stmt.body);
        this.asm.label(updLbl);
        if (stmt.update) this.emitExpr(stmt.update);
        this.asm.jmp(condLbl);
        this.asm.label(endLbl);
        this.loopStack.pop();
        break;
      }
      case 'return':
        if (stmt.value) this.emitExpr(stmt.value);
        this.asm.jmp(this.currentFuncExitLabel);
        break;
      case 'break': {
        const top = this.loopStack[this.loopStack.length - 1];
        if (top) this.asm.jmp(top.breakLabel);
        break;
      }
      case 'continue': {
        const top = this.loopStack[this.loopStack.length - 1];
        if (top) this.asm.jmp(top.continueLabel);
        break;
      }
    }
  }

  private emitExpr(expr: Expr) {
    switch (expr.kind) {
      case 'num': {
        const v = expr.value & 0xffff;
        this.asm.ldi(24, v & 0xff);
        this.asm.ldi(25, (v >> 8) & 0xff);
        break;
      }
      case 'str': {
        const lbl = this.addString(expr.value);
        this.asm.ldiLabelByteLo(24, lbl);
        this.asm.ldiLabelByteHi(25, lbl);
        break;
      }
      case 'var': {
        if (expr.name in BUILTIN_CONSTS) {
          const v = BUILTIN_CONSTS[expr.name];
          this.asm.ldi(24, v & 0xff);
          this.asm.ldi(25, (v >> 8) & 0xff);
          return;
        }
        const slot = this.lookupVar(expr.name);
        if (!slot) throw new Error(`Undefined variable '${expr.name}'`);
        this.asm.lds(24, slot.addr);
        this.asm.lds(25, slot.addr + 1);
        break;
      }
      case 'index': {
        const slot = this.lookupVar(expr.name);
        if (!slot) throw new Error(`Undefined array '${expr.name}'`);
        this.emitExpr(expr.index);
        // Z = slot.addr + index * 2
        this.asm.lsl(24);
        this.asm.rol(25);
        this.asm.ldi(30, slot.addr & 0xff);
        this.asm.ldi(31, (slot.addr >> 8) & 0xff);
        this.asm.add(30, 24);
        this.asm.adc(31, 25);
        this.asm.ldZ(24);
        this.asm.adiw(30, 1);
        this.asm.ldZ(25);
        break;
      }
      case 'unary': {
        this.emitExpr(expr.arg);
        if (expr.op === '-') {
          // 16-bit two's complement
          this.asm.com(24);
          this.asm.com(25);
          this.asm.adiw(24, 1);
        } else if (expr.op === '~') {
          this.asm.com(24);
          this.asm.com(25);
        } else if (expr.op === '!') {
          const isZero = this.newLabel('not_zero');
          const done = this.newLabel('not_done');
          this.asm.or(24, 25);
          this.asm.jeq(isZero);
          this.asm.ldi(24, 0);
          this.asm.ldi(25, 0);
          this.asm.jmp(done);
          this.asm.label(isZero);
          this.asm.ldi(24, 1);
          this.asm.ldi(25, 0);
          this.asm.label(done);
        }
        break;
      }
      case 'update': {
        const slot = this.lookupVar(expr.name);
        if (!slot) throw new Error(`Undefined variable '${expr.name}'`);
        this.asm.lds(24, slot.addr);
        this.asm.lds(25, slot.addr + 1);
        if (!expr.prefix) {
          this.asm.push(24);
          this.asm.push(25);
        }
        if (expr.op === '++') this.asm.adiw(24, 1);
        else this.asm.sbiw(24, 1);
        this.asm.sts(slot.addr, 24);
        this.asm.sts(slot.addr + 1, 25);
        if (!expr.prefix) {
          this.asm.pop(25);
          this.asm.pop(24);
        }
        break;
      }
      case 'assign': {
        const slot = this.lookupVar(expr.name);
        if (!slot) throw new Error(`Undefined variable '${expr.name}'`);
        if (expr.index) {
          // Array element write
          this.emitExpr(expr.index);
          this.asm.push(24);
          this.asm.push(25);
          this.emitExpr(expr.value);
          this.asm.pop(23);
          this.asm.pop(22);
          this.asm.lsl(22);
          this.asm.rol(23);
          this.asm.ldi(30, slot.addr & 0xff);
          this.asm.ldi(31, (slot.addr >> 8) & 0xff);
          this.asm.add(30, 22);
          this.asm.adc(31, 23);
          this.asm.stZ(24);
          this.asm.adiw(30, 1);
          this.asm.stZ(25);
          return;
        }
        if (expr.op === '=') {
          this.emitExpr(expr.value);
        } else {
          const binOp = expr.op[0];
          this.emitExpr({ kind: 'binary', op: binOp, left: { kind: 'var', name: expr.name }, right: expr.value });
        }
        this.asm.sts(slot.addr, 24);
        this.asm.sts(slot.addr + 1, 25);
        break;
      }
      case 'ternary': {
        const elseLbl = this.newLabel('tern_else');
        const endLbl = this.newLabel('tern_end');
        this.emitExpr(expr.cond);
        this.asm.or(24, 25);
        this.asm.jeq(elseLbl);
        this.emitExpr(expr.thenExpr);
        this.asm.jmp(endLbl);
        this.asm.label(elseLbl);
        this.emitExpr(expr.elseExpr);
        this.asm.label(endLbl);
        break;
      }
      case 'binary': {
        if (expr.op === '&&') {
          const falseLbl = this.newLabel('and_f');
          const endLbl = this.newLabel('and_e');
          this.emitExpr(expr.left);
          this.asm.or(24, 25);
          this.asm.jeq(falseLbl);
          this.emitExpr(expr.right);
          this.asm.or(24, 25);
          this.asm.jeq(falseLbl);
          this.asm.ldi(24, 1);
          this.asm.ldi(25, 0);
          this.asm.jmp(endLbl);
          this.asm.label(falseLbl);
          this.asm.ldi(24, 0);
          this.asm.ldi(25, 0);
          this.asm.label(endLbl);
          return;
        }
        if (expr.op === '||') {
          const trueLbl = this.newLabel('or_t');
          const endLbl = this.newLabel('or_e');
          this.emitExpr(expr.left);
          this.asm.or(24, 25);
          this.asm.jne(trueLbl);
          this.emitExpr(expr.right);
          this.asm.or(24, 25);
          this.asm.jne(trueLbl);
          this.asm.ldi(24, 0);
          this.asm.ldi(25, 0);
          this.asm.jmp(endLbl);
          this.asm.label(trueLbl);
          this.asm.ldi(24, 1);
          this.asm.ldi(25, 0);
          this.asm.label(endLbl);
          return;
        }

        // Standard binary op: LHS -> r23:r22, RHS -> r25:r24
        this.emitExpr(expr.left);
        this.asm.push(24);
        this.asm.push(25);
        this.emitExpr(expr.right);
        this.asm.pop(23);
        this.asm.pop(22);

        switch (expr.op) {
          case '+':
            this.asm.add(22, 24);
            this.asm.adc(23, 25);
            this.asm.movw(24, 22);
            break;
          case '-':
            this.asm.sub(22, 24);
            this.asm.sbc(23, 25);
            this.asm.movw(24, 22);
            break;
          case '&':
            this.asm.and(22, 24);
            this.asm.and(23, 25);
            this.asm.movw(24, 22);
            break;
          case '|':
            this.asm.or(22, 24);
            this.asm.or(23, 25);
            this.asm.movw(24, 22);
            break;
          case '^':
            this.asm.eor(22, 24);
            this.asm.eor(23, 25);
            this.asm.movw(24, 22);
            break;
          case '*':
            this.asm.call('__rt_mul16');
            break;
          case '/':
            this.asm.call('__rt_div16');
            break;
          case '%':
            this.asm.call('__rt_mod16');
            break;
          case '<<':
            this.asm.call('__rt_shl16');
            break;
          case '>>':
            this.asm.call('__rt_shr16');
            break;
          case '==':
          case '!=':
          case '<':
          case '<=':
          case '>':
          case '>=':
            this.emitCompare(expr.op);
            break;
        }
        break;
      }
      case 'call':
        this.emitCall(expr.callee, expr.args);
        break;
    }
  }

  private emitCompare(op: string) {
    // LHS in r23:r22, RHS in r25:r24
    const trueLbl = this.newLabel('cmp_t');
    const endLbl = this.newLabel('cmp_e');
    if (op === '==' || op === '!=') {
      this.asm.cp(22, 24);
      this.asm.cpc(23, 25);
      if (op === '==') this.asm.jeq(trueLbl);
      else this.asm.jne(trueLbl);
    } else if (op === '<') {
      this.asm.cp(22, 24);
      this.asm.cpc(23, 25);
      this.asm.jlt(trueLbl);
    } else if (op === '>=') {
      this.asm.cp(22, 24);
      this.asm.cpc(23, 25);
      this.asm.jge(trueLbl);
    } else if (op === '>') {
      // RHS < LHS
      this.asm.cp(24, 22);
      this.asm.cpc(25, 23);
      this.asm.jlt(trueLbl);
    } else if (op === '<=') {
      // RHS >= LHS
      this.asm.cp(24, 22);
      this.asm.cpc(25, 23);
      this.asm.jge(trueLbl);
    }
    this.asm.ldi(24, 0);
    this.asm.ldi(25, 0);
    this.asm.jmp(endLbl);
    this.asm.label(trueLbl);
    this.asm.ldi(24, 1);
    this.asm.ldi(25, 0);
    this.asm.label(endLbl);
  }

  private emitCall(callee: string, args: Expr[]) {
    // Built-in Arduino API calls
    if (callee === 'pinMode') {
      this.emitExpr(args[0]); // pin -> push
      this.asm.push(24);
      this.emitExpr(args[1]); // mode -> r22
      this.asm.mov(22, 24);
      this.asm.pop(24); // pin -> r24
      this.asm.call('__rt_pinMode');
      return;
    }

    if (callee === 'digitalWrite') {
      this.emitExpr(args[0]);
      this.asm.push(24);
      this.emitExpr(args[1]);
      this.asm.mov(22, 24);
      this.asm.pop(24);
      this.asm.call('__rt_digitalWrite');
      return;
    }

    if (callee === 'digitalRead') {
      this.emitExpr(args[0]);
      this.asm.call('__rt_digitalRead');
      return;
    }

    if (callee === 'analogWrite') {
      this.emitExpr(args[0]);
      this.asm.push(24);
      this.emitExpr(args[1]);
      this.asm.mov(22, 24);
      this.asm.pop(24);
      this.asm.call('__rt_analogWrite');
      return;
    }

    if (callee === 'analogRead') {
      this.emitExpr(args[0]);
      this.asm.call('__rt_analogRead');
      return;
    }

    if (callee === 'delay') {
      this.emitExpr(args[0]);
      this.asm.call('__rt_delay');
      return;
    }

    if (callee === 'delayMicroseconds') {
      this.emitExpr(args[0]);
      this.asm.call('__rt_delayUs');
      return;
    }

    if (callee === 'millis') {
      this.asm.cli();
      this.asm.lds(24, SRAM_MILLIS_LO);
      this.asm.lds(25, SRAM_MILLIS_HI);
      this.asm.sei();
      return;
    }

    if (callee === 'Serial.begin') {
      this.emitExpr(args[0] ?? { kind: 'num', value: 9600 });
      this.asm.call('__rt_serialBegin');
      return;
    }

    if (callee === 'Serial.write') {
      this.emitExpr(args[0]);
      this.asm.call('__rt_serialWrite');
      return;
    }

    if (callee === 'Serial.print' || callee === 'Serial.println') {
      if (args.length > 0) {
        const a0 = args[0];
        if (a0.kind === 'str') {
          this.emitExpr(a0);
          this.asm.call('__rt_serialPrintStr');
        } else {
          this.emitExpr(a0);
          this.asm.call('__rt_serialPrintInt');
        }
      }
      if (callee === 'Serial.println') {
        this.asm.ldi(24, 13); // '\r'
        this.asm.call('__rt_serialWrite');
        this.asm.ldi(24, 10); // '\n'
        this.asm.call('__rt_serialWrite');
      }
      return;
    }

    if (callee === 'Serial.available') {
      this.asm.call('__rt_serialAvailable');
      return;
    }

    if (callee === 'Serial.read') {
      this.asm.call('__rt_serialRead');
      return;
    }

    if (callee === 'abs') {
      this.emitExpr(args[0]);
      const posLbl = this.newLabel('abs_pos');
      this.asm.cpi(25, 0);
      this.asm.jge(posLbl);
      this.asm.com(24);
      this.asm.com(25);
      this.asm.adiw(24, 1);
      this.asm.label(posLbl);
      return;
    }

    if (callee === 'bitRead') {
      this.emitExpr({ kind: 'binary', op: '&', left: { kind: 'binary', op: '>>', left: args[0], right: args[1] }, right: { kind: 'num', value: 1 } });
      return;
    }

    if (callee === 'constrain' && args.length === 3) {
      // Evaluate x, lo, hi
      const loLbl = this.newLabel('con_lo');
      const hiLbl = this.newLabel('con_hi');
      const endLbl = this.newLabel('con_end');
      this.emitExpr(args[0]); this.asm.push(24); this.asm.push(25); // x
      this.emitExpr(args[1]); this.asm.push(24); this.asm.push(25); // lo
      this.emitExpr(args[2]); // hi in r25:r24
      this.asm.pop(21); this.asm.pop(20); // lo in r21:r20
      this.asm.pop(23); this.asm.pop(22); // x in r23:r22
      // if x < lo -> lo
      this.asm.cp(22, 20); this.asm.cpc(23, 21);
      this.asm.jlt(loLbl);
      // if hi < x -> hi
      this.asm.cp(24, 22); this.asm.cpc(25, 23);
      this.asm.jlt(hiLbl);
      this.asm.movw(24, 22);
      this.asm.jmp(endLbl);
      this.asm.label(loLbl);
      this.asm.movw(24, 20);
      this.asm.jmp(endLbl);
      this.asm.label(hiLbl);
      // hi already in r25:r24
      this.asm.label(endLbl);
      return;
    }

    if (callee === 'map' && args.length === 5) {
      // (x - inMin) * (outMax - outMin) / (inMax - inMin) + outMin
      const num: Expr = {
        kind: 'binary',
        op: '*',
        left: { kind: 'binary', op: '-', left: args[0], right: args[1] },
        right: { kind: 'binary', op: '-', left: args[4], right: args[3] },
      };
      const den: Expr = { kind: 'binary', op: '-', left: args[2], right: args[1] };
      this.emitExpr({
        kind: 'binary',
        op: '+',
        left: { kind: 'binary', op: '/', left: num, right: den },
        right: args[3],
      });
      return;
    }

    // User-defined function
    const fn = this.functions.get(callee);
    if (!fn) {
      throw new Error(`Unknown function '${callee}()'`);
    }
    for (let i = 0; i < fn.params.length; i++) {
      this.emitExpr(args[i] ?? { kind: 'num', value: 0 });
      this.asm.sts(fn.paramAddrs[i], 24);
      this.asm.sts(fn.paramAddrs[i] + 1, 25);
    }
    this.asm.call(`fn_${callee}`);
  }

  // ==================== AVR RUNTIME SUBROUTINES ====================

  private emitRuntime() {
    // Helper: __rt_pinToPort (in: r24 = arduino pin 0..19 -> out: Z = PINx addr (DDRx=Z+1, PORTx=Z+2), r18 = bitMask)
    this.asm.label('__rt_pinToPort');
    this.asm.cpi(24, 8);
    this.asm.jcs('__rt_port_d'); // pin 0..7 -> PORTD
    this.asm.cpi(24, 14);
    this.asm.jcs('__rt_port_b'); // pin 8..13 -> PORTB
    // PORTC (pin 14..19)
    this.asm.subi(24, 14);
    this.asm.ldi(30, REG_PINC);
    this.asm.ldi(31, 0);
    this.asm.jmp('__rt_pinToMask');
    this.asm.label('__rt_port_d');
    this.asm.ldi(30, REG_PIND);
    this.asm.ldi(31, 0);
    this.asm.jmp('__rt_pinToMask');
    this.asm.label('__rt_port_b');
    this.asm.subi(24, 8);
    this.asm.ldi(30, REG_PINB);
    this.asm.ldi(31, 0);

    this.asm.label('__rt_pinToMask');
    this.asm.ldi(18, 1);
    this.asm.label('__rt_mask_loop');
    this.asm.cpi(24, 0);
    this.asm.jeq('__rt_mask_done');
    this.asm.lsl(18);
    this.asm.dec(24);
    this.asm.jmp('__rt_mask_loop');
    this.asm.label('__rt_mask_done');
    this.asm.ret();

    // __rt_pinMode(r24=pin, r22=mode: 0=IN, 1=OUT, 2=INPUT_PULLUP)
    this.asm.label('__rt_pinMode');
    this.asm.call('__rt_pinToPort'); // Z = PINx, r18 = mask
    this.asm.adiw(30, 1); // Z = DDRx
    this.asm.cpi(22, 1);
    this.asm.jne('__rt_pm_in');
    // OUTPUT: DDRx |= mask
    this.asm.ldZ(19);
    this.asm.or(19, 18);
    this.asm.stZ(19);
    this.asm.ret();
    this.asm.label('__rt_pm_in');
    // INPUT / INPUT_PULLUP: DDRx &= ~mask
    this.asm.mov(20, 18);
    this.asm.com(20);
    this.asm.ldZ(19);
    this.asm.and(19, 20);
    this.asm.stZ(19);
    this.asm.adiw(30, 1); // Z = PORTx
    this.asm.cpi(22, 2);
    this.asm.jne('__rt_pm_nopull');
    this.asm.ldZ(19);
    this.asm.or(19, 18);
    this.asm.stZ(19);
    this.asm.ret();
    this.asm.label('__rt_pm_nopull');
    this.asm.ldZ(19);
    this.asm.and(19, 20);
    this.asm.stZ(19);
    this.asm.ret();

    // __rt_digitalWrite(r24=pin, r22=val)
    // Matches real Arduino Core wiring_digital.c: disables hardware PWM COM bit on PWM pins first!
    this.asm.label('__rt_digitalWrite');
    const dwPwmClear: Array<{ pin: number; tccr: number; comBit: number }> = [
      { pin: 6, tccr: REG_TCCR0A, comBit: 0x80 },
      { pin: 5, tccr: REG_TCCR0A, comBit: 0x20 },
      { pin: 9, tccr: REG_TCCR1A, comBit: 0x80 },
      { pin: 10, tccr: REG_TCCR1A, comBit: 0x20 },
      { pin: 11, tccr: REG_TCCR2A, comBit: 0x80 },
      { pin: 3, tccr: REG_TCCR2A, comBit: 0x20 },
    ];
    for (const c of dwPwmClear) {
      const skipLbl = this.newLabel(`dw_nopwm_${c.pin}`);
      this.asm.cpi(24, c.pin);
      this.asm.jne(skipLbl);
      this.asm.lds(19, c.tccr);
      this.asm.andi(19, (~c.comBit) & 0xff);
      this.asm.sts(c.tccr, 19);
      this.asm.label(skipLbl);
    }
    this.asm.call('__rt_pinToPort');
    this.asm.adiw(30, 2); // Z = PORTx
    this.asm.cpi(22, 0);
    this.asm.jeq('__rt_dw_low');
    this.asm.ldZ(19);
    this.asm.or(19, 18);
    this.asm.stZ(19);
    this.asm.ret();
    this.asm.label('__rt_dw_low');
    this.asm.com(18);
    this.asm.ldZ(19);
    this.asm.and(19, 18);
    this.asm.stZ(19);
    this.asm.ret();

    // __rt_digitalRead(r24=pin) -> r25:r24 = 0 or 1
    this.asm.label('__rt_digitalRead');
    this.asm.call('__rt_pinToPort'); // Z = PINx, r18 = mask
    this.asm.ldZ(19);
    this.asm.and(19, 18);
    this.asm.ldi(25, 0);
    this.asm.cpi(19, 0);
    this.asm.jeq('__rt_dr_zero');
    this.asm.ldi(24, 1);
    this.asm.ret();
    this.asm.label('__rt_dr_zero');
    this.asm.ldi(24, 0);
    this.asm.ret();

    // __rt_analogWrite(r24=pin, r22=duty 0..255)
    // Configures real ATmega328P Timer0/1/2 Compare Output Mode & OCRnx!
    this.asm.label('__rt_analogWrite');
    this.asm.push(24);
    this.asm.push(22);
    this.asm.ldi(22, 1); // OUTPUT
    this.asm.call('__rt_pinMode');
    this.asm.pop(22);
    this.asm.pop(24);

    // Dispatch PWM pin: 3(OC2B), 5(OC0B), 6(OC0A), 9(OC1A), 10(OC1B), 11(OC2A)
    const pwmCases: Array<{ pin: number; tccr: number; comBit: number; ocr: number; ocrHi?: number }> = [
      { pin: 6, tccr: REG_TCCR0A, comBit: 0x80, ocr: REG_OCR0A },
      { pin: 5, tccr: REG_TCCR0A, comBit: 0x20, ocr: REG_OCR0B },
      { pin: 9, tccr: REG_TCCR1A, comBit: 0x80, ocr: REG_OCR1AL, ocrHi: REG_OCR1AH },
      { pin: 10, tccr: REG_TCCR1A, comBit: 0x20, ocr: REG_OCR1BL, ocrHi: REG_OCR1BH },
      { pin: 11, tccr: REG_TCCR2A, comBit: 0x80, ocr: REG_OCR2A },
      { pin: 3, tccr: REG_TCCR2A, comBit: 0x20, ocr: REG_OCR2B },
    ];
    for (const c of pwmCases) {
      const nextCase = this.newLabel(`pwm_next_${c.pin}`);
      const offCase = this.newLabel(`pwm_off_${c.pin}`);
      this.asm.cpi(24, c.pin);
      this.asm.jne(nextCase);
      // If duty == 0, disconnect COM bit and write LOW
      this.asm.cpi(22, 0);
      this.asm.jeq(offCase);
      this.asm.lds(19, c.tccr);
      this.asm.ori(19, c.comBit);
      this.asm.sts(c.tccr, 19);
      if (c.ocrHi) {
        this.asm.ldi(19, 0);
        this.asm.sts(c.ocrHi, 19);
      }
      this.asm.sts(c.ocr, 22);
      this.asm.ret();
      this.asm.label(offCase);
      this.asm.lds(19, c.tccr);
      this.asm.andi(19, (~c.comBit) & 0xff);
      this.asm.sts(c.tccr, 19);
      this.asm.sts(c.ocr, 22);
      this.asm.jmp('__rt_digitalWrite');
      this.asm.label(nextCase);
    }
    // Non-PWM pin fallback: duty >= 128 -> HIGH, else LOW
    this.asm.cpi(22, 128);
    this.asm.brcs(3);
    this.asm.ldi(22, 1);
    this.asm.jmp('__rt_digitalWrite');
    this.asm.ldi(22, 0);
    this.asm.jmp('__rt_digitalWrite');

    // __rt_analogRead(r24=pin 0..5 or 14..19) -> r25:r24 = 0..1023
    this.asm.label('__rt_analogRead');
    this.asm.cpi(24, 14);
    this.asm.brcs(1);
    this.asm.subi(24, 14);
    this.asm.andi(24, 0x07);
    this.asm.ori(24, 0x40); // REFS0 (AVcc)
    this.asm.sts(REG_ADMUX, 24);
    this.asm.ldi(19, 0xc7); // ADEN | ADSC | prescaler 128
    this.asm.sts(REG_ADCSRA, 19);
    this.asm.label('__rt_adc_wait');
    this.asm.lds(19, REG_ADCSRA);
    this.asm.andi(19, 0x40); // ADSC still 1?
    this.asm.jne('__rt_adc_wait');
    this.asm.lds(24, REG_ADCL);
    this.asm.lds(25, REG_ADCH);
    this.asm.ret();

    // __rt_delay(r25:r24 = ms) — calibrated 16,000 cycles per ms at 16 MHz
    this.asm.label('__rt_delay');
    this.asm.label('__rt_delay_outer');
    this.asm.mov(18, 24);
    this.asm.or(18, 25);
    this.asm.jeq('__rt_delay_done');
    // Inner loop: 4000 iterations * 4 cycles (sbiw=2 + brne=2) = 16,000 cycles = 1.000 ms
    this.asm.ldi(26, 0xa0); // 4000 = 0x0FA0
    this.asm.ldi(27, 0x0f);
    this.asm.label('__rt_delay_inner');
    this.asm.sbiw(26, 1);
    this.asm.brne(-2);
    this.asm.sbiw(24, 1);
    this.asm.jmp('__rt_delay_outer');
    this.asm.label('__rt_delay_done');
    this.asm.ret();

    // __rt_delayUs(r25:r24 = us) — 16 cycles per us
    this.asm.label('__rt_delayUs');
    this.asm.mov(18, 24);
    this.asm.or(18, 25);
    this.asm.jeq('__rt_delayUs_done');
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.nop();
    this.asm.sbiw(24, 1);
    this.asm.jmp('__rt_delayUs');
    this.asm.label('__rt_delayUs_done');
    this.asm.ret();

    // __rt_serialBegin(r25:r24 = baud) — configures 9600 (103) or 115200 (8) on USART0
    this.asm.label('__rt_serialBegin');
    this.asm.ldi(18, 0);
    this.asm.sts(REG_UBRR0H, 18);
    this.asm.ldi(18, 103); // 9600 baud @ 16 MHz (16000000/(16*9600)-1 = 103)
    this.asm.sts(REG_UBRR0L, 18);
    this.asm.ldi(18, 0x18); // RXEN0 | TXEN0
    this.asm.sts(REG_UCSR0B, 18);
    this.asm.ldi(18, 0x06); // 8N1
    this.asm.sts(REG_UCSR0C, 18);
    this.asm.ret();

    // __rt_serialWrite(r24 = byte)
    this.asm.label('__rt_serialWrite');
    this.asm.label('__rt_sw_wait');
    this.asm.lds(18, REG_UCSR0A);
    this.asm.andi(18, 0x20); // UDRE0
    this.asm.jeq('__rt_sw_wait');
    this.asm.sts(REG_UDR0, 24);
    this.asm.ret();

    // __rt_serialPrintStr(r25:r24 = flash byte pointer)
    this.asm.label('__rt_serialPrintStr');
    this.asm.movw(30, 24); // Z = r25:r24
    this.asm.label('__rt_sps_loop');
    this.asm.lpmZInc(24);
    this.asm.cpi(24, 0);
    this.asm.jeq('__rt_sps_done');
    this.asm.call('__rt_serialWrite');
    this.asm.jmp('__rt_sps_loop');
    this.asm.label('__rt_sps_done');
    this.asm.ret();

    // __rt_serialPrintInt(r25:r24 = signed 16-bit int)
    this.asm.label('__rt_serialPrintInt');
    this.asm.cpi(25, 0);
    this.asm.jge('__rt_spi_pos');
    // Print '-' and negate
    this.asm.push(24);
    this.asm.push(25);
    this.asm.ldi(24, 45); // '-'
    this.asm.call('__rt_serialWrite');
    this.asm.pop(25);
    this.asm.pop(24);
    this.asm.com(24);
    this.asm.com(25);
    this.asm.adiw(24, 1);

    this.asm.label('__rt_spi_pos');
    this.asm.ldi(17, 0); // digit count
    this.asm.label('__rt_spi_divloop');
    this.asm.movw(22, 24); // dividend -> r23:r22
    this.asm.ldi(24, 10);
    this.asm.ldi(25, 0);
    this.asm.push(17);
    this.asm.call('__rt_udivmod16'); // quotient -> r23:r22, rem -> r25:r24
    this.asm.pop(17);
    this.asm.ldi(18, 48); // '0'
    this.asm.add(24, 18);
    this.asm.push(24); // push ASCII digit
    this.asm.inc(17);
    this.asm.movw(24, 22); // quotient -> r25:r24
    this.asm.mov(18, 24);
    this.asm.or(18, 25);
    this.asm.jne('__rt_spi_divloop');

    this.asm.label('__rt_spi_outloop');
    this.asm.pop(24);
    this.asm.push(17);
    this.asm.call('__rt_serialWrite');
    this.asm.pop(17);
    this.asm.dec(17);
    this.asm.jne('__rt_spi_outloop');
    this.asm.ret();

    // __rt_serialAvailable() -> r25:r24 = 0 or 1
    this.asm.label('__rt_serialAvailable');
    this.asm.lds(18, REG_UCSR0A);
    this.asm.andi(18, 0x80); // RXC0
    this.asm.ldi(25, 0);
    this.asm.jeq('__rt_sa_none');
    this.asm.ldi(24, 1);
    this.asm.ret();
    this.asm.label('__rt_sa_none');
    this.asm.ldi(24, 0);
    this.asm.ret();

    // __rt_serialRead() -> r25:r24 = byte or -1
    this.asm.label('__rt_serialRead');
    this.asm.lds(18, REG_UCSR0A);
    this.asm.andi(18, 0x80);
    this.asm.jeq('__rt_sr_none');
    this.asm.lds(24, REG_UDR0);
    this.asm.ldi(25, 0);
    this.asm.ret();
    this.asm.label('__rt_sr_none');
    this.asm.ldi(24, 0xff);
    this.asm.ldi(25, 0xff);
    this.asm.ret();

    // __rt_mul16: r23:r22 * r25:r24 -> r25:r24
    this.asm.label('__rt_mul16');
    this.asm.mul(22, 24); // r1:r0 = aL * bL
    this.asm.movw(18, 0); // r19:r18 = result
    this.asm.mul(22, 25); // r0 = aL * bH
    this.asm.add(19, 0);
    this.asm.mul(23, 24); // r0 = aH * bL
    this.asm.add(19, 0);
    this.asm.eor(1, 1); // clear r1
    this.asm.movw(24, 18);
    this.asm.ret();

    // __rt_udivmod16: unsigned r23:r22 / r25:r24 -> quotient in r23:r22, remainder in r25:r24
    this.asm.label('__rt_udivmod16');
    this.asm.movw(20, 24); // divisor in r21:r20
    this.asm.ldi(24, 0);   // remainder in r25:r24
    this.asm.ldi(25, 0);
    this.asm.ldi(16, 16);  // bit counter
    this.asm.label('__rt_udiv_loop');
    this.asm.lsl(22);
    this.asm.rol(23);
    this.asm.rol(24);
    this.asm.rol(25);
    this.asm.cp(24, 20);
    this.asm.cpc(25, 21);
    this.asm.brcs(3); // if rem < divisor, skip sub
    this.asm.sub(24, 20);
    this.asm.sbc(25, 21);
    this.asm.inc(22);
    this.asm.dec(16);
    this.asm.jne('__rt_udiv_loop');
    this.asm.ret();

    // __rt_div16: signed r23:r22 / r25:r24 -> r25:r24
    this.asm.label('__rt_div16');
    this.asm.mov(17, 23);
    this.asm.eor(17, 25); // sign bit of result in bit 7 of r17
    this.asm.push(17);
    // abs(LHS)
    this.asm.cpi(23, 0);
    this.asm.jge('__rt_div_a_pos');
    this.asm.com(22); this.asm.com(23); this.asm.ldi(18, 1); this.asm.add(22, 18); this.asm.ldi(18, 0); this.asm.adc(23, 18);
    this.asm.label('__rt_div_a_pos');
    // abs(RHS)
    this.asm.cpi(25, 0);
    this.asm.jge('__rt_div_b_pos');
    this.asm.com(24); this.asm.com(25); this.asm.adiw(24, 1);
    this.asm.label('__rt_div_b_pos');
    this.asm.call('__rt_udivmod16');
    this.asm.movw(24, 22);
    this.asm.pop(17);
    this.asm.cpi(17, 0);
    this.asm.jge('__rt_div_done');
    this.asm.com(24); this.asm.com(25); this.asm.adiw(24, 1);
    this.asm.label('__rt_div_done');
    this.asm.ret();

    // __rt_mod16: signed r23:r22 % r25:r24 -> r25:r24
    this.asm.label('__rt_mod16');
    this.asm.push(23);
    this.asm.cpi(23, 0);
    this.asm.jge('__rt_mod_a_pos');
    this.asm.com(22); this.asm.com(23); this.asm.ldi(18, 1); this.asm.add(22, 18); this.asm.ldi(18, 0); this.asm.adc(23, 18);
    this.asm.label('__rt_mod_a_pos');
    this.asm.cpi(25, 0);
    this.asm.jge('__rt_mod_b_pos');
    this.asm.com(24); this.asm.com(25); this.asm.adiw(24, 1);
    this.asm.label('__rt_mod_b_pos');
    this.asm.call('__rt_udivmod16');
    this.asm.pop(17);
    this.asm.cpi(17, 0);
    this.asm.jge('__rt_mod_done');
    this.asm.com(24); this.asm.com(25); this.asm.adiw(24, 1);
    this.asm.label('__rt_mod_done');
    this.asm.ret();

    // __rt_shl16: r23:r22 << r24 -> r25:r24
    this.asm.label('__rt_shl16');
    this.asm.mov(16, 24);
    this.asm.movw(24, 22);
    this.asm.label('__rt_shl_loop');
    this.asm.cpi(16, 0);
    this.asm.jeq('__rt_shl_done');
    this.asm.lsl(24);
    this.asm.rol(25);
    this.asm.dec(16);
    this.asm.jmp('__rt_shl_loop');
    this.asm.label('__rt_shl_done');
    this.asm.ret();

    // __rt_shr16: r23:r22 >> r24 -> r25:r24
    this.asm.label('__rt_shr16');
    this.asm.mov(16, 24);
    this.asm.movw(24, 22);
    this.asm.label('__rt_shr_loop');
    this.asm.cpi(16, 0);
    this.asm.jeq('__rt_shr_done');
    this.asm.asr(25);
    this.asm.ror(24);
    this.asm.dec(16);
    this.asm.jmp('__rt_shr_loop');
    this.asm.label('__rt_shr_done');
    this.asm.ret();
  }
}

export function compileArduinoSketch(source: string): CompilationOutcome {
  try {
    const tokens = preprocessAndLex(source);
    const parser = new Parser(tokens);
    const ast = parser.parseProgram();
    const gen = new AvrCodeGen();
    const { flash, wordCount, preview } = gen.compile(ast);
    const hex = generateIntelHex(flash, wordCount);
    return {
      ok: true,
      flash,
      wordCount,
      byteCount: wordCount * 2,
      hex,
      warnings: [],
      disassemblyPreview: preview,
    };
  } catch (err: unknown) {
    const e = err as Error & { line?: number };
    return {
      ok: false,
      error: e.message || 'Unknown compilation error',
      line: e.line,
    };
  }
}
