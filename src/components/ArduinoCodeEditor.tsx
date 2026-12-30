import { useMemo, useRef } from 'react';

interface ArduinoCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  language?: 'cpp' | 'python';
}

const KEYWORDS = new Set([
  'void', 'int', 'long', 'short', 'byte', 'char', 'bool', 'boolean', 'float', 'double',
  'const', 'static', 'unsigned', 'signed', 'if', 'else', 'for', 'while', 'return', 'break', 'continue',
]);

const ARDUINO_APIS = new Set([
  'setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead',
  'delay', 'delayMicroseconds', 'millis', 'Serial', 'begin', 'print', 'println', 'write',
  'available', 'read', 'map', 'constrain', 'abs', 'bitRead',
  'ledcSetup', 'ledcAttachPin', 'ledcAttach', 'ledcWrite', 'dacWrite', 'neopixelWrite', 'WiFi',
  'HAL_GPIO_WritePin', 'HAL_GPIO_TogglePin', 'HAL_GPIO_ReadPin', 'HAL_Delay', 'HAL_GetTick',
]);

const CONSTANTS = new Set([
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'INPUT_PULLDOWN', 'LED_BUILTIN', 'KEY_BTN',
  'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'true', 'false',
  'GPIOA', 'GPIOB', 'GPIOC', 'GPIO_PIN_SET', 'GPIO_PIN_RESET',
  'GPIO_PIN_0', 'GPIO_PIN_1', 'GPIO_PIN_6', 'GPIO_PIN_8', 'GPIO_PIN_13',
  'PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PA8', 'PA9', 'PA10', 'PA11', 'PA12', 'PA15',
  'PB0', 'PB1', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9', 'PB10', 'PB11', 'PB12', 'PB13', 'PB14', 'PB15',
  'PC13', 'PC14', 'PC15',
]);

const PY_KEYWORDS = new Set([
  'from', 'import', 'as', 'def', 'class', 'if', 'elif', 'else', 'while', 'for', 'in',
  'return', 'break', 'continue', 'pass', 'and', 'or', 'not', 'with', 'try', 'except',
]);

const PY_APIS = new Set([
  'machine', 'gpiozero', 'time', 'utime', 'Pin', 'PWM', 'ADC', 'LED', 'PWMLED', 'Button',
  'DigitalOutputDevice', 'print', 'sleep', 'sleep_ms', 'sleep_us', 'ticks_ms', 'range',
  'freq', 'duty_u16', 'read_u16', 'on', 'off', 'toggle', 'value', 'is_pressed', 'int', 'float', 'str', 'round',
]);

const PY_CONSTANTS = new Set([
  'True', 'False', 'None', 'OUT', 'IN', 'PULL_UP', 'PULL_DOWN', 'pull_up',
]);

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightArduinoCpp(code: string): string {
  const tokenRegex =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[A-Za-z_]\w*|\b0x[0-9a-fA-F]+\b|\b0b[01]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;

  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(code.slice(lastIndex, match.index));
    }
    const tok = match[0];
    const safe = escapeHtml(tok);

    if (tok.startsWith('//') || tok.startsWith('/*')) {
      out += `<span class="text-[#637280] italic">${safe}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      out += `<span class="text-[#7EE7A8]">${safe}</span>`;
    } else if (tok.startsWith('#')) {
      out += `<span class="text-[#C084FC]">${safe}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="text-[#7DD3FC]">${safe}</span>`;
    } else if (KEYWORDS.has(tok)) {
      out += `<span class="text-[#38D6E0] font-semibold">${safe}</span>`;
    } else if (ARDUINO_APIS.has(tok)) {
      out += `<span class="text-[#FF8D57] font-medium">${safe}</span>`;
    } else if (CONSTANTS.has(tok)) {
      out += `<span class="text-[#FACC15] font-semibold">${safe}</span>`;
    } else {
      out += safe;
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < code.length) {
    out += escapeHtml(code.slice(lastIndex));
  }
  return out + '\n';
}

function highlightPython(code: string): string {
  const tokenRegex =
    /(#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0x[0-9a-fA-F_]+\b|\b0b[01_]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;

  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(code.slice(lastIndex, match.index));
    }
    const tok = match[0];
    const safe = escapeHtml(tok);

    if (tok.startsWith('#')) {
      out += `<span class="text-[#637280] italic">${safe}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      out += `<span class="text-[#7EE7A8]">${safe}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="text-[#7DD3FC]">${safe}</span>`;
    } else if (PY_KEYWORDS.has(tok)) {
      out += `<span class="text-[#34D399] font-semibold">${safe}</span>`;
    } else if (PY_APIS.has(tok)) {
      out += `<span class="text-[#FF8D57] font-medium">${safe}</span>`;
    } else if (PY_CONSTANTS.has(tok)) {
      out += `<span class="text-[#FACC15] font-semibold">${safe}</span>`;
    } else {
      out += safe;
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < code.length) {
    out += escapeHtml(code.slice(lastIndex));
  }
  return out + '\n';
}

export function ArduinoCodeEditor({
  value,
  onChange,
  language = 'cpp',
}: ArduinoCodeEditorProps) {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => value.split('\n'), [value]);
  const highlightedHtml = useMemo(
    () => (language === 'python' ? highlightPython(value) : highlightArduinoCpp(value)),
    [value, language],
  );

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = el.scrollTop;
      preRef.current.scrollLeft = el.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = el.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const indent = language === 'python' ? '    ' : '  ';
      const next = value.slice(0, start) + indent + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + indent.length;
      });
    }
  };

  return (
    <div className="hw-well relative flex min-h-0 flex-1 overflow-hidden rounded-lg">
      {/* Line number gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-9 shrink-0 select-none overflow-hidden border-r border-white/[0.07] bg-[#0B0E11] py-3 pr-2 text-right font-mono-tech text-[11px] leading-[1.6] text-[#4B5864]"
      >
        {lines.map((_, idx) => (
          <div key={idx}>{idx + 1}</div>
        ))}
      </div>

      {/* Synchronized Highlight Layer + Transparent Editable Textarea */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 font-mono-tech text-[12px] leading-[1.6] text-[#E6EEF2]"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono-tech text-[12px] leading-[1.6] text-transparent caret-[#E85D2A] outline-none selection:bg-[#00A5B0]/30"
        />
      </div>
    </div>
  );
}
