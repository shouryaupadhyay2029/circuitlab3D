import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Binary,
  Boxes,
  Cable,
  CheckCircle2,
  Code2,
  Cpu,
  FileCode2,
  Lock,
  Plus,
  Send,
  Terminal,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  getBoardMeta,
  getBoardPins,
  isEsp32Board,
  isRaspberryPiBoard,
  isStm32Board,
  type ArduinoBoardType,
  type RaspberryPiBoardMeta,
} from '../components-sdk/boards/arduinoFamily';
import type { CpuSnapshot } from '../components-sdk/types';
import type { UniversalWire } from '../sim/circuitSolver';
import type { ScopeSample } from '../sim/arduinoRunner';
import { SKETCH_PRESETS, type SketchPreset } from '../sim/presets';
import { ArduinoCodeEditor } from './ArduinoCodeEditor';
import { LogicAnalyzerCanvas } from './LogicAnalyzerCanvas';
import {
  WorkbenchPartsPalette,
  type WorkbenchPartsPaletteProps,
} from './WorkbenchPartsPalette';

export type ConsoleTab = 'parts' | 'sketch' | 'scope' | 'pins';

interface WorkbenchConsoleProps {
  activeTab: ConsoleTab;
  onChangeTab: (tab: ConsoleTab) => void;
  activeBoard: ArduinoBoardType | null;
  onQuickAddArduino: () => void;
  paletteProps: WorkbenchPartsPaletteProps;
  code: string;
  onChangeCode: (next: string) => void;
  activePresetId: string;
  onSelectPreset: (preset: SketchPreset) => void;
  onLoadBlankSketch: () => void;
  onCompileAndFlash: () => void;
  onLoadHex: (hexText: string) => void;
  compileStatus: {
    ok: boolean;
    message: string;
    byteCount: number;
    hex: string;
    disassembly: string[];
  };
  snapshot: CpuSnapshot;
  scopeSamples: ScopeSample[];
  watchedPins: string[];
  onChangeWatchedPin: (slotIdx: number, pinId: string) => void;
  serialLog: string;
  onClearSerial: () => void;
  onSendSerial: (text: string) => void;
  wires: UniversalWire[];
  onRemoveWire: (id: string) => void;
  selectedPinId: string | null;
  onSelectPin: (pinId: string | null) => void;
  onTogglePinInput: (pinId: string) => void;
  onAnalogVoltageChange: (ch: number, voltage: number) => void;
}

const TABS: Array<{ id: ConsoleTab; label: string; icon: typeof Code2; needsMcu?: boolean }> = [
  { id: 'parts', label: 'PARTS', icon: Boxes },
  { id: 'sketch', label: 'CODE', icon: Code2, needsMcu: true },
  { id: 'scope', label: 'SCOPE', icon: Activity, needsMcu: true },
  { id: 'pins', label: 'PINS', icon: Cpu, needsMcu: true },
];

const SCOPE_PIN_OPTIONS = [
  'D13',
  'D12',
  'D11',
  'D10',
  'D9',
  'D8',
  'D7',
  'D6',
  'D5',
  'D4',
  'D3',
  'D2',
  'A0',
  'A1',
];

function formatHex8(v: number) {
  return '0x' + (v & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

function formatBin8(v: number) {
  return (v & 0xff).toString(2).padStart(8, '0');
}

function McuRequiredGate({
  featureName,
  description,
  onAddArduino,
}: {
  featureName: string;
  description: string;
  onAddArduino: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#14171A]/15 bg-[#F6F5F1] text-[#007D84] shadow-sm">
        <Cpu className="h-6 w-6" />
      </div>
      <h3 className="mt-3 font-display text-[15px] font-bold text-[#14171A]">
        {featureName} Requires an MCU
      </h3>
      <p className="mt-1.5 max-w-[30ch] text-[12px] leading-relaxed text-[#586069]">
        {description}
      </p>
      <button
        type="button"
        onClick={onAddArduino}
        className="hw-key-teal mt-4 inline-flex items-center gap-1.5 rounded-md px-4 py-2 font-mono-tech text-[11px] font-bold tracking-wider"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>DROP ARDUINO UNO ON BENCH</span>
      </button>
    </div>
  );
}

export function WorkbenchConsole({
  activeTab,
  onChangeTab,
  activeBoard,
  onQuickAddArduino,
  paletteProps,
  code,
  onChangeCode,
  activePresetId,
  onSelectPreset,
  onLoadBlankSketch,
  onCompileAndFlash,
  onLoadHex,
  compileStatus,
  snapshot,
  scopeSamples,
  watchedPins,
  onChangeWatchedPin,
  serialLog,
  onClearSerial,
  onSendSerial,
  wires,
  onRemoveWire,
  selectedPinId,
  onSelectPin,
  onTogglePinInput,
  onAnalogVoltageChange,
}: WorkbenchConsoleProps) {
  const [serialInput, setSerialInput] = useState('');
  const [showHexDrawer, setShowHexDrawer] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [hexPaste, setHexPaste] = useState('');
  const serialEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    serialEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [serialLog]);

  const handleSerialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialInput) return;
    onSendSerial(serialInput);
    setSerialInput('');
  };

  const hasArduino = Boolean(activeBoard);
  const isEsp32 = isEsp32Board(activeBoard);
  const isPi = isRaspberryPiBoard(activeBoard);
  const isStm32 = isStm32Board(activeBoard);
  const boardMeta = activeBoard ? getBoardMeta(activeBoard) : null;
  const piMeta = isPi ? (boardMeta as RaspberryPiBoardMeta) : null;
  const boardPins = activeBoard ? getBoardPins(activeBoard) : [];
  const activePreset = SKETCH_PRESETS.find((p) => p.id === activePresetId) ?? null;
  const logicV = isEsp32 || isPi || isStm32 ? 3.3 : 5.0;
  const adcMax = isPi ? 65535 : isEsp32 || isStm32 ? 4095 : 1023;
  const scopePinOptions =
    boardPins.length > 0
      ? boardPins
          .filter((p) => p.category !== 'power' && p.category !== 'ground' && p.category !== 'control')
          .map((p) => p.id)
      : SCOPE_PIN_OPTIONS;
  const adcPins = boardPins.filter((p) => p.adcChannel !== undefined);
  const flashCap = boardMeta?.flashBytes ?? 32256;
  const flashPct = Math.min(100, (compileStatus.byteCount / flashCap) * 100);

  return (
    <aside className="hw-chassis flex h-full w-full flex-col border-l border-[#14171A]/15">
      {/* Segmented 4-Tab Hardware Track */}
      <div className="border-b border-[#14171A]/12 px-3 py-2.5">
        <div className="hw-track grid grid-cols-4 gap-1 rounded-lg p-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const locked = Boolean(tab.needsMcu && !hasArduino);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`relative flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 font-mono-tech text-[10.5px] font-semibold tracking-wider transition-colors ${
                  active
                    ? 'text-[#14171A]'
                    : locked
                      ? 'text-[#8C96A0] hover:text-[#586069]'
                      : 'text-[#586069] hover:text-[#14171A]'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="console-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-md border border-[#14171A]/14 bg-[#F9F8F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(20,23,26,0.12)]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 truncate">{tab.label}</span>
                {locked && <Lock className="relative z-10 h-2.5 w-2.5 shrink-0 opacity-60" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== TAB 1: DRAGGABLE PARTS PALETTE & BENCH FEATURES ==================== */}
      {activeTab === 'parts' && <WorkbenchPartsPalette {...paletteProps} />}

      {/* ==================== TAB 2: CODE BLOCK IDE & COMPILER ==================== */}
      {activeTab === 'sketch' &&
        (!hasArduino ? (
          <McuRequiredGate
            featureName="Arduino C++ Code Block"
            description="Drop an Arduino Uno R3 onto the 3D bench to unlock the ATmega328P C++ editor, compiler, and Intel .HEX flasher."
            onAddArduino={onQuickAddArduino}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-3.5">
            {/* Compact Optional Starter Snippets Drawer */}
            <div className="shrink-0 rounded-lg border border-[#14171A]/12 bg-[#F6F5F1] p-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#14171A] hover:text-[#007D84]"
                >
                  {activePreset ? `TEMPLATE: ${activePreset.name}` : 'CUSTOM PROJECT SKETCH'}{' '}
                  <span className="text-[#007D84]">{showTemplates ? '▲' : '▼'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLoadBlankSketch}
                  className="font-mono-tech text-[9.5px] font-semibold text-[#586069] hover:text-[#14171A]"
                >
                  NEW BLANK
                </button>
              </div>

              {showTemplates && (
                <div className="mt-2 border-t border-[#14171A]/10 pt-2">
                  <div className="grid grid-cols-5 gap-1">
                    {SKETCH_PRESETS.map((preset) => {
                      const isSelected = preset.id === activePresetId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectPreset(preset)}
                          title={preset.name}
                          className={`rounded-md py-1.5 font-mono-tech text-[11px] font-bold transition-all ${
                            isSelected ? 'hw-key-teal' : 'hw-key text-[#3F474F]'
                          }`}
                        >
                          {preset.index}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10.5px] leading-snug text-[#586069]">
                    {activePreset
                      ? activePreset.tagline
                      : 'Pick a starter snippet (01–05) or write your own Arduino C++ below.'}
                  </p>
                </div>
              )}
            </div>

            {/* Syntax-Highlighted Code Block Editor (C++ or Python/MicroPython!) */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#586069]">
                  {isPi
                    ? piMeta?.runtimeKind === 'micropython'
                      ? 'MAIN.PY · MICROPYTHON (RP2040)'
                      : `MAIN.PY · PYTHON 3 (GPIOZERO)`
                    : isStm32
                      ? `MAIN.CPP · ${boardMeta?.shortName ?? 'STM32'} HAL / C++`
                      : `SKETCH.INO · ${boardMeta?.shortName ?? 'ARDUINO'} C++`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowHexDrawer((v) => !v)}
                  className="flex items-center gap-1 font-mono-tech text-[10px] font-semibold text-[#007D84] hover:underline"
                >
                  <Binary className="h-3 w-3" />
                  {showHexDrawer
                    ? isPi
                      ? 'HIDE BYTECODE'
                      : 'HIDE .HEX'
                    : isPi
                      ? 'VIEW BYTECODE'
                      : 'VIEW .HEX / UPLOAD'}
                </button>
              </div>

              <ArduinoCodeEditor
                value={code}
                onChange={onChangeCode}
                language={isPi ? 'python' : 'cpp'}
              />
            </div>

            {/* Collapsible Disassembly / Bytecode Drawer */}
            {showHexDrawer && (
              <div className="shrink-0 rounded-lg border border-[#14171A]/15 bg-[#F6F5F1] p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#14171A]">
                    <FileCode2 className="h-3.5 w-3.5 text-[#007D84]" />
                    {isPi
                      ? 'PYTHON BYTECODE & TARGET RUNTIME'
                      : isStm32
                        ? 'ARM CORTEX-M THUMB DISASSEMBLY'
                        : isEsp32
                          ? 'ESP32 FIRMWARE DISASSEMBLY'
                          : 'AVR DISASSEMBLY & INTEL .HEX'}
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#586069]">
                    {boardMeta?.mcu.toUpperCase() ?? 'ATMEGA328P'}
                  </span>
                </div>
                <pre className="hw-well max-h-24 overflow-auto rounded p-2 font-mono-tech text-[10px] leading-relaxed text-[#9EDCE0]">
                  {compileStatus.disassembly.slice(0, 24).join('\n')}
                </pre>
                {!isPi && !isEsp32 && !isStm32 && (
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      value={hexPaste}
                      onChange={(e) => setHexPaste(e.target.value)}
                      placeholder="Paste raw Arduino IDE .HEX (:100000...)"
                      className="min-w-0 flex-1 rounded border border-[#14171A]/20 bg-white px-2 py-1 font-mono-tech text-[11px] text-[#14171A] outline-none focus:border-[#007D84]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (hexPaste.trim()) {
                          onLoadHex(hexPaste.trim());
                          setHexPaste('');
                        }
                      }}
                      className="hw-key flex items-center gap-1 rounded px-2.5 py-1 font-mono-tech text-[10px] font-bold text-[#14171A]"
                    >
                      <Upload className="h-3 w-3" />
                      FLASH
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Compile Status + Flash Memory Bar + Primary Action */}
            <div className="shrink-0 rounded-lg border border-[#14171A]/14 bg-[#F6F5F1] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {compileStatus.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F9D58]" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#D93025]" />
                  )}
                  <span
                    className={`truncate font-mono-tech text-[11px] font-semibold ${
                      compileStatus.ok ? 'text-[#14171A]' : 'text-[#C5221F]'
                    }`}
                  >
                    {compileStatus.message}
                  </span>
                </div>
                <span className="shrink-0 font-mono-tech text-[10px] text-[#586069]">
                  {compileStatus.byteCount.toLocaleString()} / {flashCap.toLocaleString()} B
                </span>
              </div>

              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DCD9D0]">
                <div
                  className="h-full rounded-full bg-[#007D84] transition-all duration-300"
                  style={{ width: `${Math.max(2, flashPct)}%` }}
                />
              </div>

              <button
                type="button"
                onClick={onCompileAndFlash}
                className="hw-key-teal mt-2.5 flex w-full items-center justify-center gap-2 rounded-md py-2 font-display text-[13px] font-bold tracking-wide"
              >
                <Zap className="h-4 w-4" />
                {isPi
                  ? piMeta?.runtimeKind === 'micropython'
                    ? `RUN MICROPYTHON ON ${boardMeta?.shortName ?? 'PI PICO'}`
                    : `RUN PYTHON ON ${boardMeta?.shortName ?? 'RASPBERRY PI'}`
                  : `COMPILE & FLASH TO ${boardMeta?.shortName ?? 'ARDUINO'}`}
              </button>
            </div>
          </div>
        ))}

      {/* ==================== TAB 3: LOGIC ANALYZER & SERIAL MONITOR ==================== */}
      {activeTab === 'scope' &&
        (!hasArduino ? (
          <McuRequiredGate
            featureName="Logic Analyzer & Serial Monitor"
            description="Drop an Arduino Uno R3 onto the 3D bench to probe live digital/PWM waveforms and stream USART0 serial telemetry."
            onAddArduino={onQuickAddArduino}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#586069]">
                  <Activity className="h-3.5 w-3.5 text-[#E85D2A]" />
                  4-CH REAL-TIME LOGIC ANALYZER
                </span>
                <span className="font-mono-tech text-[10px] text-[#586069]">
                  {snapshot.running ? 'CAPTURING 60Hz' : 'HOLD'}
                </span>
              </div>

              <div className="mb-2 grid grid-cols-4 gap-1.5">
                {watchedPins.map((pinId, idx) => (
                  <select
                    key={idx}
                    value={pinId}
                    onChange={(e) => onChangeWatchedPin(idx, e.target.value)}
                    className="rounded border border-[#14171A]/15 bg-[#F6F5F1] px-1.5 py-1 font-mono-tech text-[10.5px] font-bold text-[#14171A] outline-none focus:border-[#007D84]"
                  >
                    {scopePinOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        CH{idx + 1}: {opt}
                      </option>
                    ))}
                  </select>
                ))}
              </div>

              <LogicAnalyzerCanvas
                samples={scopeSamples}
                channels={watchedPins}
                running={snapshot.running}
              />
            </div>

            <div className="flex min-h-[210px] flex-1 flex-col">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#586069]">
                  <Terminal className="h-3.5 w-3.5 text-[#007D84]" />
                  {isPi
                    ? piMeta?.runtimeKind === 'micropython'
                      ? 'MICROPYTHON REPL / STDOUT'
                      : 'PYTHON 3 CONSOLE / STDOUT'
                    : isStm32
                      ? 'USART1 / SWO MONITOR · 115200 BAUD'
                      : isEsp32
                        ? 'UART0 SERIAL MONITOR · 115200 BAUD'
                        : 'USART0 SERIAL MONITOR · 9600 BAUD'}
                </span>
                <button
                  type="button"
                  onClick={onClearSerial}
                  className="flex items-center gap-1 font-mono-tech text-[10px] font-semibold text-[#586069] hover:text-[#14171A]"
                >
                  <Trash2 className="h-3 w-3" />
                  CLEAR
                </button>
              </div>

              <div className="hw-well flex-1 overflow-y-auto rounded-lg p-3 font-mono-tech text-[11.5px] leading-[1.6] text-[#D8ECEF]">
                {serialLog ? (
                  <pre className="whitespace-pre-wrap break-words font-mono-tech">{serialLog}</pre>
                ) : (
                  <div className="text-[#6E7C88]">
                    {isPi
                      ? `Listening to ${boardMeta?.shortName ?? 'Raspberry Pi'} Python stdout...`
                      : isEsp32
                        ? `Listening on ${boardMeta?.shortName ?? 'ESP32'} UART0 TX (115200 baud)...`
                        : 'Listening on ATmega328P USART0 TX (D1)...'}
                  </div>
                )}
                <div ref={serialEndRef} />
              </div>

              <form onSubmit={handleSerialSubmit} className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={serialInput}
                  onChange={(e) => setSerialInput(e.target.value)}
                  placeholder="Transmit byte to RX (D0)..."
                  className="min-w-0 flex-1 rounded-md border border-[#14171A]/18 bg-[#F8F7F4] px-2.5 py-1.5 font-mono-tech text-[11.5px] text-[#14171A] outline-none focus:border-[#007D84]"
                />
                <button
                  type="submit"
                  className="hw-key-accent flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono-tech text-[11px] font-bold"
                >
                  <Send className="h-3.5 w-3.5" />
                  TX
                </button>
              </form>
            </div>
          </div>
        ))}

      {/* ==================== TAB 4: INTERACTIVE PINS, WIRES & REGISTERS ==================== */}
      {activeTab === 'pins' &&
        (!hasArduino ? (
          <McuRequiredGate
            featureName="GPIO Pins & CPU Registers"
            description="Drop an Arduino Uno R3 onto the 3D bench to inspect live DDR/PORT registers, toggle inputs, and adjust A0–A5 analog voltages."
            onAddArduino={onQuickAddArduino}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
            {/* Live MCU Core Register & Radio Status Bank */}
            <div className="hw-well rounded-lg p-3 text-[#E6EEF2]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7D8C97]">
                  {boardMeta?.mcu ?? 'ATMEGA328P'} · {logicV.toFixed(1)}V LOGIC
                </span>
                <span className="shrink-0 font-mono-tech text-[10px] text-[#22E57A]">
                  {snapshot.ledOn ? (boardMeta?.clockLabel ?? '16 MHz') : 'POWER OFF'}
                </span>
              </div>
              {isEsp32 && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#38BDF8]/12 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#7CECF2]">
                    {snapshot.wifiConnected
                      ? `WI-FI: ${snapshot.wifiSsid || 'ONLINE'} · ${snapshot.wifiIp}`
                      : 'WI-FI RADIO IDLE'}
                  </span>
                  {snapshot.rgbLed && snapshot.rgbLed[0] + snapshot.rgbLed[1] + snapshot.rgbLed[2] > 0 && (
                    <span className="inline-flex items-center gap-1 text-[9.5px] text-white">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/40"
                        style={{
                          backgroundColor: `rgb(${snapshot.rgbLed[0]}, ${snapshot.rgbLed[1]}, ${snapshot.rgbLed[2]})`,
                        }}
                      />
                      RGB
                    </span>
                  )}
                </div>
              )}
              {isPi && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#22E57A]/12 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#7EF4B0]">
                    {piMeta?.runtimeKind === 'micropython'
                      ? 'MICROPYTHON v1.24 · RP2040 · 12-BIT ADC (GP26–28)'
                      : 'DEBIAN LINUX · GPIOZERO · STRICT 3.3V (NO ADC)'}
                  </span>
                </div>
              )}
              {activeBoard === 'arduino-uno-r4-wifi' && (
                <div className="mb-2 flex items-center justify-between rounded bg-amber-500/15 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-amber-300">
                    RA4M1 48 MHz · 8 mA/PIN LIMIT · 12-BIT DAC (A0)
                  </span>
                </div>
              )}
              {activeBoard === 'arduino-leonardo' && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#38BDF8]/12 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#7CECF2]">
                    ATMEGA32U4 · I²C ON D2/D3 · NATIVE USB HID
                  </span>
                </div>
              )}
              {activeBoard === 'arduino-mega-2560' && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#38BDF8]/12 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#7CECF2]">
                    ATMEGA2560 · I²C ON D20/D21 · 54 GPIO · 4 UARTS
                  </span>
                </div>
              )}
              {activeBoard === 'arduino-nano' && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#38BDF8]/12 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#7CECF2]">
                    ATMEGA328P TQFP-32 · 8× ADC (A6/A7 ANALOG-ONLY)
                  </span>
                </div>
              )}
              {isStm32 && (
                <div className="mb-2 flex items-center justify-between rounded bg-[#3B82F6]/15 px-2 py-1 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[#93C5FD]">
                    STM32 ARM · SELECTIVE 5V-FT PINS · PC13 ACTIVE-LOW (3mA MAX)
                  </span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 font-mono-tech text-[11px]">
                <div className="rounded bg-white/[0.04] px-2 py-1.5">
                  <div className="text-[9px] text-[#7D8C97]">PC (FLASH)</div>
                  <div className="font-bold text-white">
                    0x{snapshot.pc.toString(16).toUpperCase().padStart(4, '0')}
                  </div>
                </div>
                <div className="rounded bg-white/[0.04] px-2 py-1.5">
                  <div className="text-[9px] text-[#7D8C97]">SP (SRAM)</div>
                  <div className="font-bold text-white">
                    0x{snapshot.sp.toString(16).toUpperCase().padStart(4, '0')}
                  </div>
                </div>
                <div className="rounded bg-white/[0.04] px-2 py-1.5">
                  <div className="text-[9px] text-[#7D8C97]">
                    {isEsp32 || isPi || isStm32 ? 'STATUS' : 'SREG'}
                  </div>
                  <div className="font-bold text-[#FF9B1A]">{formatHex8(snapshot.sreg)}</div>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 font-mono-tech text-[10px]">
                {[
                  {
                    name: isStm32 ? 'GPIOA' : isEsp32 || isPi ? 'GPIO0-7' : 'PORTB',
                    val: snapshot.portb,
                  },
                  {
                    name: isStm32 ? 'GPIOB' : isEsp32 || isPi ? 'GPIO8-15' : 'PORTD',
                    val: snapshot.portd,
                  },
                  {
                    name: isStm32 ? 'GPIOC' : isEsp32 || isPi ? 'GPIO16-23' : 'PORTC',
                    val: snapshot.portc,
                  },
                ].map((reg) => (
                  <div key={reg.name} className="rounded bg-white/[0.04] px-2 py-1.5">
                    <div className="flex justify-between text-[9px] text-[#7D8C97]">
                      <span>{reg.name}</span>
                      <span>{formatHex8(reg.val)}</span>
                    </div>
                    <div className="mt-0.5 tracking-widest text-[#38BDF8]">
                      {formatBin8(reg.val)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Real-Time Hardware & Electrical Fault Diagnostics */}
            {snapshot.hardwareWarnings && snapshot.hardwareWarnings.length > 0 && (
              <div className="rounded-lg border border-red-400/50 bg-red-50 p-2.5 text-red-900">
                <div className="mb-1 flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-wider text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  HARDWARE DIAGNOSTICS ({snapshot.hardwareWarnings.length})
                </div>
                <ul className="space-y-1 font-mono-tech text-[10px] leading-snug">
                  {snapshot.hardwareWarnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Active 3D Dupont Jumper Wires Netlist */}
            {wires.length > 0 && (
              <div className="rounded-lg border border-[#14171A]/14 bg-[#F6F5F1] p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#14171A]">
                    <Cable className="h-3.5 w-3.5 text-[#E85D2A]" />
                    ACTIVE 3D DUPONT WIRES ({wires.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {wires.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center gap-1.5 rounded-md border border-[#14171A]/12 bg-white px-2 py-1 font-mono-tech text-[10.5px] font-semibold"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: w.color }}
                      />
                      <span>
                        {w.fromId.replace('BB:', '')} ↔ {w.toId.replace('BB:', '')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveWire(w.id)}
                        className="ml-0.5 text-[#7A848E] hover:text-[#D93025]"
                        title="Unplug wire"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Virtual Analog Input Voltage Sliders (or Genuine No-ADC / ADC2-Only Hardware Callout!) */}
            {(isPi && !piMeta?.hasAdc) || (isEsp32 && snapshot.analogInputs.length === 0) ? (
              <div className="rounded-lg border border-amber-400/45 bg-amber-50/90 p-3">
                <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-bold uppercase tracking-[0.12em] text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  {isEsp32
                    ? `NO WI-FI-SAFE ADC1 ON ${boardMeta?.shortName ?? 'ESP32-CAM'}`
                    : `NO BUILT-IN ADC ON ${boardMeta?.shortName ?? 'LINUX PI'}`}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-amber-900/85">
                  {isEsp32 ? (
                    <>
                      All exposed GPIOs on <strong>ESP32-CAM</strong> (IO2, 4, 12–15) share{' '}
                      <strong>ADC2</strong>, which is disabled whenever Wi-Fi is active.
                    </>
                  ) : (
                    <>
                      All 40-pin Linux Raspberry Pi GPIO pins are strictly{' '}
                      <strong>3.3V digital</strong> (never connect 5V!). To read analog sensors,
                      wire an external I2C/SPI ADC (ADS1115 / MCP3008) or use{' '}
                      <strong>Raspberry Pi Pico (GP26–28)</strong>.
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-[#14171A]/14 bg-[#F6F5F1] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#14171A]">
                    VIRTUAL ANALOG INPUTS (
                    {isPi
                      ? '12-BIT READ_U16'
                      : isStm32
                        ? '12-BIT SAR ADC (3.3V-ONLY)'
                        : isEsp32
                          ? '12-BIT ADC1'
                          : '10-BIT ADC'}
                    )
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#586069]">
                    0.0V – {logicV.toFixed(1)}V
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {snapshot.analogInputs.map((v, ch) => {
                    const mappedPin = adcPins.find((p) => p.adcChannel === ch);
                    const chLabel =
                      isEsp32 || isPi || isStm32 ? (mappedPin?.id ?? `ADC${ch}`) : `A${ch}`;
                    const clampedV = Math.min(logicV, v);
                    return (
                      <div key={ch} className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between font-mono-tech text-[10.5px]">
                          <span className="font-bold text-[#14171A]">{chLabel}</span>
                          <span className="text-[#007D84]">
                            {clampedV.toFixed(2)}V · {Math.round((clampedV / logicV) * adcMax)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={logicV}
                          step={0.05}
                          value={clampedV}
                          onChange={(e) => onAnalogVoltageChange(ch, parseFloat(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-[#E85D2A]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Interactive GPIO Pin Matrix */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[#586069]">
                  DIGITAL &amp; ANALOG HEADER PINS
                </span>
                <span className="font-mono-tech text-[10px] text-[#586069]">
                  CLICK TO LOCATE IN 3D
                </span>
              </div>

              <div className="space-y-1">
                {boardPins.filter((p) => p.category !== 'power' && p.category !== 'ground' && p.category !== 'control').map((pin) => {
                  const live = snapshot.pins[pin.id];
                  if (!live) return null;
                  const isSelected = selectedPinId === pin.id;
                  const isInput =
                    live.mode === 'INPUT' ||
                    live.mode === 'INPUT_PULLUP' ||
                    live.mode === 'INPUT_PULLDOWN';
                  return (
                    <div
                      key={pin.id}
                      onClick={() => onSelectPin(isSelected ? null : pin.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-md border px-2.5 py-1.5 font-mono-tech text-[11px] transition-colors ${
                        isSelected
                          ? 'border-[#E85D2A] bg-[#E85D2A]/10'
                          : 'border-[#14171A]/10 bg-[#F6F5F1] hover:border-[#14171A]/25'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor:
                              live.mode === 'DAC'
                                ? '#A855F7'
                                : live.isPwmActive
                                  ? '#FF9B1A'
                                  : live.level > 0.5
                                    ? '#22E57A'
                                    : '#A0AAB4',
                            boxShadow:
                              live.level > 0.1
                                ? `0 0 8px ${
                                    live.mode === 'DAC'
                                      ? '#A855F7'
                                      : live.isPwmActive
                                        ? '#FF9B1A'
                                        : '#22E57A'
                                  }`
                                : 'none',
                          }}
                        />
                        <span className="w-16 font-bold text-[#14171A]">{pin.id}</span>
                        <span className="rounded bg-[#14171A]/[0.07] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#4B535B]">
                          {live.isPwmActive
                            ? `PWM ${Math.round((live.pwmDuty / 255) * 100)}%`
                            : pin.inputOnly
                              ? 'IN-ONLY'
                              : live.mode}
                        </span>
                        {pin.fiveVoltTolerant && (
                          <span className="rounded bg-[#DBEAFE] px-1 py-0.5 text-[8.5px] font-bold text-[#1D4ED8]">
                            5V-FT
                          </span>
                        )}
                        {pin.maxCurrentMa && (
                          <span className="rounded bg-amber-100 px-1 py-0.5 text-[8.5px] font-bold text-amber-800">
                            {pin.maxCurrentMa}mA
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-semibold text-[#14171A]">
                          {live.voltage.toFixed(2)}V
                        </span>
                        {isInput && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTogglePinInput(pin.id);
                            }}
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold transition-colors ${
                              live.forcedInput
                                ? 'bg-[#22E57A] text-[#0A2616]'
                                : 'bg-[#14171A]/12 text-[#14171A] hover:bg-[#14171A]/20'
                            }`}
                          >
                            {live.forcedInput ? `IN: ${logicV}V` : 'IN: 0V'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
    </aside>
  );
}
