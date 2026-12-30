import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Code2,
  Compass,
  Droplets,
  Flame,
  Gauge,
  GripVertical,
  Lightbulb,
  Mic,
  Monitor,
  Plus,
  Power,
  Radar,
  Radio,
  RefreshCw,
  RotateCw,
  Sparkles,
  Sun,
  Thermometer,
  ToggleRight,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  ARDUINO_BOARD_LIST,
  ESP32_BOARD_LIST,
  RASPBERRY_PI_BOARD_LIST,
  STM32_BOARD_LIST,
  getBoardMeta,
  type ArduinoBoardType,
  type WorkbenchBoardMeta,
} from '../components-sdk/boards/arduinoFamily';
import {
  LED_COLOR_SPECS,
  computeBmp280AltitudeM,
  computeIrAnalogVolts,
  computeLdrOhms,
  computeMq2AnalogVolts,
  computeSoilMoistureVolts,
  computeSoundAnalogVolts,
  computeUltrasonicEchoUs,
  type BreadboardPart,
  type LedColorName,
  type NeoPixelMode,
  type UniversalWire,
} from '../sim/circuitSolver';
import { ComponentArtPlate } from './ComponentArtPlate';

export type DraggablePartKind =
  | ArduinoBoardType
  | 'breadboard'
  | 'led'
  | 'resistor'
  | 'button'
  | 'potentiometer'
  | 'ldr'
  | 'pir'
  | 'ultrasonic'
  | 'dht22'
  | 'mq2'
  | 'mpu6050'
  | 'soil'
  | 'sound'
  | 'ir'
  | 'bmp280'
  | 'servo'
  | 'buzzer'
  | 'relay'
  | 'oled'
  | 'sevenseg'
  | 'neopixel';

const RESISTOR_VALUES = [220, 330, 1000, 10000];
const LED_COLORS: LedColorName[] = ['red', 'green', 'amber', 'blue', 'white'];

function formatOhms(ohms: number) {
  return ohms >= 1000 ? `${ohms / 1000}kΩ` : `${ohms}Ω`;
}

export interface WorkbenchPartsPaletteProps {
  activeBoard: ArduinoBoardType | null;
  hasBreadboard: boolean;
  usbConnected: boolean;
  wireMode: boolean;
  parts: BreadboardPart[];
  wires: UniversalWire[];
  liveExternalLeds: Record<
    string,
    { currentMa: number; anodeV: number; cathodeV: number; overcurrent: boolean }
  >;
  newLedColor: LedColorName;
  newResistorOhms: number;
  onChangeNewLedColor: (c: LedColorName) => void;
  onChangeNewResistorOhms: (ohms: number) => void;
  onAddComponent: (kind: DraggablePartKind) => void;
  onRemoveArduino: () => void;
  onRemoveBreadboard: () => void;
  onToggleUsb: () => void;
  onOpenCodeTab: () => void;
  onToggleWireMode: () => void;
  onStartPlaceMode: (
    mode:
      | 'led'
      | 'resistor'
      | 'button'
      | 'potentiometer'
      | 'ldr'
      | 'pir'
      | 'ultrasonic'
      | 'dht22'
      | 'mq2'
      | 'mpu6050'
      | 'soil'
      | 'sound'
      | 'ir'
      | 'bmp280'
      | 'servo'
      | 'buzzer'
      | 'relay'
      | 'oled'
      | 'sevenseg'
      | 'neopixel',
  ) => void;
  onUpdateLedColor: (id: string, color: LedColorName) => void;
  onUpdateResistorOhms: (id: string, ohms: number) => void;
  onToggleButtonLatch: (id: string) => void;
  onUpdatePotPosition: (id: string, position: number) => void;
  onUpdateLdrLight: (id: string, lightLevel: number) => void;
  onTogglePirMotion: (id: string) => void;
  onUpdateUltrasonicDistance: (id: string, distanceCm: number) => void;
  onToggleUltrasonicPing: (id: string) => void;
  onUpdateDht22: (id: string, patch: { temperatureC?: number; humidityPct?: number }) => void;
  onUpdateMq2Gas: (id: string, gasPpm: number) => void;
  onUpdateMpu6050: (id: string, patch: { pitchDeg?: number; rollDeg?: number }) => void;
  onUpdateSoilMoisture: (id: string, moisturePct: number) => void;
  onUpdateSoundDb: (id: string, soundDb: number) => void;
  onUpdateIrReflectance: (id: string, reflectancePct: number) => void;
  onUpdateBmp280: (id: string, patch: { pressureHpa?: number; temperatureC?: number }) => void;
  onUpdateServoAngle: (id: string, angleDeg: number) => void;
  onTriggerBuzzerTest: (id: string) => void;
  onUpdateBuzzerFreq: (id: string, freqHz: number) => void;
  onToggleRelay: (id: string) => void;
  onUpdateOled: (id: string, patch: { line1?: string; line2?: string; previewOn?: boolean }) => void;
  onUpdateSevenSeg: (id: string, patch: { digit?: number; dp?: boolean }) => void;
  onUpdateNeoPixel: (
    id: string,
    patch: { mode?: NeoPixelMode; colorHex?: string; brightness?: number },
  ) => void;
  onDeletePart: (id: string) => void;
  onLoadDemoCircuit: () => void;
  onClearBench: () => void;
}

type DrawerSectionKey =
  | 'arduino'
  | 'esp32'
  | 'raspberry-pi'
  | 'stm32'
  | 'parts'
  | 'sensors'
  | 'actuators';
type BoardFamilyKey = 'arduino' | 'esp32' | 'raspberry-pi' | 'stm32';

interface BoardFamilyGroup {
  key: BoardFamilyKey;
  index: string;
  label: string;
  specBadge: string;
  previewId: string;
  accentHex: string;
  activeBgClass: string;
  activeBorderClass: string;
  hoverBorderClass: string;
  boards: WorkbenchBoardMeta[];
}

const BOARD_FAMILY_GROUPS: BoardFamilyGroup[] = [
  {
    key: 'arduino',
    index: '01',
    label: 'Arduino Boards',
    specBadge: '5V LOGIC · AVR / RA4M1',
    previewId: 'arduino-uno-r3',
    accentHex: '#007D84',
    activeBgClass: 'bg-[#E6F4F5]/85',
    activeBorderClass: 'border-[#007D84]/60',
    hoverBorderClass: 'hover:border-[#007D84]',
    boards: ARDUINO_BOARD_LIST,
  },
  {
    key: 'esp32',
    index: '02',
    label: 'ESP32 Boards',
    specBadge: '3.3V · WI-FI / BLE / AI',
    previewId: 'esp32-devkit-v1',
    accentHex: '#0369A1',
    activeBgClass: 'bg-[#E0F2FE]/85',
    activeBorderClass: 'border-[#0369A1]/60',
    hoverBorderClass: 'hover:border-[#0369A1]',
    boards: ESP32_BOARD_LIST,
  },
  {
    key: 'raspberry-pi',
    index: '03',
    label: 'Raspberry Pi',
    specBadge: '3.3V · PYTHON / MICROPYTHON',
    previewId: 'raspberry-pi-5',
    accentHex: '#0A7A46',
    activeBgClass: 'bg-[#E6F6EE]/85',
    activeBorderClass: 'border-[#0A7A46]/60',
    hoverBorderClass: 'hover:border-[#0A7A46]',
    boards: RASPBERRY_PI_BOARD_LIST,
  },
  {
    key: 'stm32',
    index: '04',
    label: 'STM32 ARM',
    specBadge: '3.3V · CORTEX-M3/M4 · 5V-FT',
    previewId: 'stm32-blue-pill',
    accentHex: '#1D4ED8',
    activeBgClass: 'bg-[#EBF2FF]/85',
    activeBorderClass: 'border-[#1D4ED8]/60',
    hoverBorderClass: 'hover:border-[#1D4ED8]',
    boards: STM32_BOARD_LIST,
  },
];

export function WorkbenchPartsPalette({
  activeBoard,
  hasBreadboard,
  usbConnected,
  wireMode,
  parts,
  wires,
  liveExternalLeds,
  newLedColor,
  newResistorOhms,
  onChangeNewLedColor,
  onChangeNewResistorOhms,
  onAddComponent,
  onRemoveArduino,
  onRemoveBreadboard,
  onToggleUsb,
  onOpenCodeTab,
  onToggleWireMode,
  onStartPlaceMode,
  onUpdateLedColor,
  onUpdateResistorOhms,
  onToggleButtonLatch,
  onUpdatePotPosition,
  onUpdateLdrLight,
  onTogglePirMotion,
  onUpdateUltrasonicDistance,
  onToggleUltrasonicPing,
  onUpdateDht22,
  onUpdateMq2Gas,
  onUpdateMpu6050,
  onUpdateSoilMoisture,
  onUpdateSoundDb,
  onUpdateIrReflectance,
  onUpdateBmp280,
  onUpdateServoAngle,
  onTriggerBuzzerTest,
  onUpdateBuzzerFreq,
  onToggleRelay,
  onUpdateOled,
  onUpdateSevenSeg,
  onUpdateNeoPixel,
  onDeletePart,
  onLoadDemoCircuit,
  onClearBench,
}: WorkbenchPartsPaletteProps) {
  const [openSection, setOpenSection] = useState<DrawerSectionKey | null>(null);
  const toggleSection = (key: DrawerSectionKey) =>
    setOpenSection((prev) => (prev === key ? null : key));

  const startDrag = (e: React.DragEvent, kind: DraggablePartKind) => {
    e.dataTransfer.setData('application/x-circuitlab-part', kind);
    e.dataTransfer.setData('text/plain', kind);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const activeBoardMeta = activeBoard ? getBoardMeta(activeBoard) : null;
  const benchEmpty = !activeBoard && !hasBreadboard && parts.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3.5">
      {/* Header Prompt */}
      <div className="shrink-0 rounded-lg border border-[#14171A]/14 bg-[#F6F5F1] p-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-[#14171A]">
            COMPONENT DRAWER
          </span>
          <span className="font-mono-tech text-[9.5px] font-semibold text-[#007D84]">
            CLICK FAMILY TO EXPAND
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-[#586069]">
          Select a board family below to browse its boards, or drag/click breadboard parts directly.
          Click <strong className="text-[#14171A]">×</strong> on any placed item to remove it.
        </p>
      </div>

      {/* ==================== QUICK-REMOVE BAR FOR DROPPED COMPONENTS ==================== */}
      {!benchEmpty && (
        <div className="shrink-0 rounded-lg border border-[#14171A]/15 bg-white p-2.5 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#14171A]">
              ON BENCH ({(activeBoard ? 1 : 0) + (hasBreadboard ? 1 : 0) + parts.length}) · CLICK × TO REMOVE
            </span>
            <button
              type="button"
              onClick={onClearBench}
              className="font-mono-tech text-[9px] font-bold text-[#C5221F] hover:underline"
            >
              CLEAR ALL
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeBoardMeta && (
              <button
                type="button"
                onClick={onRemoveArduino}
                className="group inline-flex items-center gap-1 rounded-md border border-[#007D84]/35 bg-[#E6F4F5] px-2 py-1 font-mono-tech text-[10px] font-bold text-[#0B2238] transition-colors hover:border-[#D93025] hover:bg-red-50 hover:text-[#B91C1C]"
                title={`Remove ${activeBoardMeta.name} from bench`}
              >
                <span>{activeBoardMeta.shortName}</span>
                <X className="h-3 w-3 opacity-75 group-hover:opacity-100" />
              </button>
            )}
            {hasBreadboard && (
              <button
                type="button"
                onClick={onRemoveBreadboard}
                className="group inline-flex items-center gap-1 rounded-md border border-[#14171A]/20 bg-[#F6F5F1] px-2 py-1 font-mono-tech text-[10px] font-bold text-[#14171A] transition-colors hover:border-[#D93025] hover:bg-red-50 hover:text-[#B91C1C]"
                title="Remove 400-Tie Breadboard (and mounted parts) from bench"
              >
                <span>BREADBOARD</span>
                <X className="h-3 w-3 opacity-75 group-hover:opacity-100" />
              </button>
            )}
            {parts.map((part) => {
              const label =
                part.kind === 'led'
                  ? `${part.color.toUpperCase()} LED`
                  : part.kind === 'resistor'
                    ? `${formatOhms(part.ohms)} RES`
                    : part.kind === 'potentiometer'
                      ? `POT C${part.col}`
                      : part.kind === 'ldr'
                        ? `LDR`
                        : part.kind === 'pir'
                          ? `PIR C${part.col}`
                          : part.kind === 'ultrasonic'
                            ? `US C${part.col}`
                            : part.kind === 'dht22'
                              ? `DHT C${part.col}`
                              : part.kind === 'mq2'
                                ? `MQ2 C${part.col}`
                                : part.kind === 'mpu6050'
                                  ? `IMU C${part.col}`
                                  : part.kind === 'soil'
                                    ? `SOIL C${part.col}`
                                    : part.kind === 'sound'
                                      ? `MIC C${part.col}`
                                      : part.kind === 'ir'
                                        ? `IR C${part.col}`
                                        : part.kind === 'bmp280'
                                          ? `BMP280 C${part.col}`
                                          : part.kind === 'servo'
                                        ? `SERVO C${part.col}`
                                        : part.kind === 'buzzer'
                                          ? `BUZZER`
                                          : part.kind === 'relay'
                                            ? `RELAY C${part.col}`
                                            : part.kind === 'oled'
                                              ? `OLED C${part.col}`
                                              : part.kind === 'sevenseg'
                                                ? `7-SEG C${part.col}`
                                                : part.kind === 'neopixel'
                                                  ? `RGB C${part.col}`
                                                  : `SWITCH C${part.col}`;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => onDeletePart(part.id)}
                  className="group inline-flex items-center gap-1 rounded-md border border-[#14171A]/18 bg-[#F6F5F1] px-2 py-1 font-mono-tech text-[10px] font-bold text-[#3F474F] transition-colors hover:border-[#D93025] hover:bg-red-50 hover:text-[#B91C1C]"
                  title={`Remove ${label}`}
                >
                  <span>{label}</span>
                  <X className="h-3 w-3 opacity-75 group-hover:opacity-100" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== COLLAPSIBLE BOARD FAMILIES (16 BOARDS IN 4 CLEAN DRAWERS) ==================== */}
      <div className="shrink-0 space-y-1.5">
        <div className="flex items-center justify-between font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#586069]">
          <span>MICROCONTROLLERS &amp; SBCs (16)</span>
          <span className="text-[#007D84]">4 FAMILIES</span>
        </div>

        {BOARD_FAMILY_GROUPS.map((group) => {
          const isOpen = openSection === group.key;
          const activeInFamily = group.boards.find((b) => b.id === activeBoard) ?? null;

          return (
            <div
              key={group.key}
              className={`overflow-hidden rounded-lg border transition-colors ${
                isOpen || activeInFamily
                  ? `${group.activeBorderClass} bg-white shadow-sm`
                  : `border-[#14171A]/15 bg-[#F6F5F1] ${group.hoverBorderClass}`
              }`}
            >
              {/* Tactile Family Accordion Trigger */}
              <button
                type="button"
                onClick={() => toggleSection(group.key)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-[#14171A]/[0.025]"
              >
                <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                  <ComponentArtPlate
                    componentId={group.previewId}
                    alt={group.label}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tech text-[9.5px] font-bold text-[#7A848E]">
                      {group.index}
                    </span>
                    <span className="truncate font-display text-[12.5px] font-bold text-[#14171A]">
                      {group.label}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.2 font-mono-tech text-[9px] font-bold text-white"
                      style={{ backgroundColor: group.accentHex }}
                    >
                      {group.boards.length}
                    </span>
                    {activeInFamily && !isOpen && (
                      <span className="truncate rounded bg-[#14171A]/8 px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold text-[#14171A]">
                        ● {activeInFamily.shortName}
                      </span>
                    )}
                  </div>
                  <div
                    className="mt-0.5 truncate font-mono-tech text-[9px] font-semibold tracking-wider"
                    style={{ color: group.accentHex }}
                  >
                    {group.specBadge}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#586069] transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-[#14171A]' : ''
                  }`}
                />
              </button>

              {/* Smooth Expanding Board List */}
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="overflow-hidden border-t border-[#14171A]/10 bg-[#FAF9F6]"
                  >
                    <div className="space-y-1.5 p-2">
                      {group.boards.map((board) => {
                        const isPlaced = activeBoard === board.id;
                        return (
                          <div
                            key={board.id}
                            draggable={!isPlaced}
                            onDragStart={(e) => startDrag(e, board.id)}
                            className={`group flex items-center gap-2 rounded-lg border p-2 transition-all ${
                              isPlaced
                                ? `${group.activeBorderClass} ${group.activeBgClass}`
                                : `cursor-grab border-[#14171A]/14 bg-white ${group.hoverBorderClass} active:cursor-grabbing`
                            }`}
                          >
                            {!isPlaced && (
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E]" />
                            )}
                            <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                              <ComponentArtPlate
                                componentId={board.id}
                                alt={board.name}
                                className="h-full w-full object-contain"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                                  {board.name}
                                </span>
                                {isPlaced ? (
                                  <div className="flex shrink-0 items-center gap-1">
                                    <span
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold text-white"
                                      style={{ backgroundColor: group.accentHex }}
                                    >
                                      <CheckCircle2 className="h-2.5 w-2.5" />
                                      ACTIVE
                                    </span>
                                    <button
                                      type="button"
                                      onClick={onRemoveArduino}
                                      className="inline-flex items-center gap-0.5 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold text-red-700 transition-colors hover:bg-red-600 hover:text-white"
                                      title={`Remove ${board.name} from bench`}
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                      REMOVE
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onAddComponent(board.id)}
                                    className="hw-key-teal inline-flex shrink-0 items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                                  >
                                    <Plus className="h-2.5 w-2.5" />
                                    {activeBoard ? 'USE' : 'ADD'}
                                  </button>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                                {board.paletteTagline}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* ==================== 5. COLLAPSIBLE BREADBOARD & PASSIVE PARTS ==================== */}
      <div className="shrink-0 space-y-1.5">
        <div className="flex items-center justify-between font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#586069]">
          <span>PARTS, SENSORS &amp; ACTUATORS (19)</span>
          <span className="text-[#007D84]">AUTO-ADDS BREADBOARD</span>
        </div>

        <div
          className={`overflow-hidden rounded-lg border transition-colors ${
            openSection === 'parts' || hasBreadboard
              ? 'border-[#007D84]/55 bg-white shadow-sm'
              : 'border-[#14171A]/15 bg-[#F6F5F1] hover:border-[#007D84]'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleSection('parts')}
            aria-expanded={openSection === 'parts'}
            className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-[#14171A]/[0.025]"
          >
            <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
              <ComponentArtPlate
                componentId="breadboard-400"
                alt="Breadboard & Parts"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech text-[9.5px] font-bold text-[#7A848E]">05</span>
                <span className="truncate font-display text-[12.5px] font-bold text-[#14171A]">
                  Breadboard &amp; Parts
                </span>
                <span className="rounded bg-[#007D84] px-1.5 py-0.2 font-mono-tech text-[9px] font-bold text-white">
                  4
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono-tech text-[9px] font-semibold tracking-wider text-[#007D84]">
                BREADBOARD · LED · RESISTOR · SWITCH
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#586069] transition-transform duration-200 ${
                openSection === 'parts' ? 'rotate-180 text-[#14171A]' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openSection === 'parts' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="overflow-hidden border-t border-[#14171A]/10 bg-[#FAF9F6]"
              >
                <div className="space-y-1.5 p-2">
          {/* 400-Tie Breadboard */}
          <div
            draggable={!hasBreadboard}
            onDragStart={(e) => startDrag(e, 'breadboard')}
            className={`group flex items-center gap-2 rounded-lg border p-2 transition-all ${
              hasBreadboard
                ? 'border-[#007D84]/55 bg-[#E6F4F5]/80'
                : 'cursor-grab border-[#14171A]/15 bg-[#F6F5F1] hover:border-[#007D84] active:cursor-grabbing'
            }`}
          >
            {!hasBreadboard && (
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#007D84]" />
            )}
            <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
              <ComponentArtPlate
                componentId="breadboard-400"
                alt="400-Tie Breadboard"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate font-display text-[12px] font-bold text-[#14171A]">
                  400-Tie Breadboard
                </span>
                {hasBreadboard ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="inline-flex items-center gap-1 rounded bg-[#007D84] px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold text-white">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      ON BENCH
                    </span>
                    <button
                      type="button"
                      onClick={onRemoveBreadboard}
                      className="inline-flex items-center gap-0.5 rounded border border-red-300 bg-red-50 px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold text-red-700 transition-colors hover:bg-red-600 hover:text-white"
                      title="Remove 400-Tie Breadboard from bench"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      REMOVE
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddComponent('breadboard')}
                    className="hw-key-teal inline-flex shrink-0 items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    ADD
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-[9.5px] text-[#586069]">
                30 columns · 4 power rails · 5-hole terminal buses
              </p>
            </div>
          </div>

          {/* 5mm LED */}
          <div
            draggable
            onDragStart={(e) => startDrag(e, 'led')}
            className="group cursor-grab rounded-lg border border-[#14171A]/15 bg-[#F6F5F1] p-2 transition-colors hover:border-[#007D84] active:cursor-grabbing"
          >
            <div className="flex items-center gap-2">
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#007D84]" />
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                <ComponentArtPlate
                  componentId="led-5mm"
                  alt="5mm Domed LED"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display text-[12px] font-bold text-[#14171A]">
                    5mm Domed LED
                  </span>
                  <div className="flex items-center gap-1">
                    {hasBreadboard && (
                      <button
                        type="button"
                        onClick={() => onStartPlaceMode('led')}
                        className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                        title="Click a breadboard hole to choose exact placement"
                      >
                        PICK
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddComponent('led')}
                      className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      DROP
                    </button>
                  </div>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="font-mono-tech text-[9px] text-[#586069]">COLOR:</span>
                  {LED_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChangeNewLedColor(c)}
                      className={`h-3.5 w-3.5 rounded-full transition-transform ${
                        newLedColor === c
                          ? 'scale-125 ring-2 ring-[#14171A]'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: LED_COLOR_SPECS[c].hex }}
                      title={LED_COLOR_SPECS[c].label}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Axial Resistor */}
          <div
            draggable
            onDragStart={(e) => startDrag(e, 'resistor')}
            className="group cursor-grab rounded-lg border border-[#14171A]/15 bg-[#F6F5F1] p-2 transition-colors hover:border-[#007D84] active:cursor-grabbing"
          >
            <div className="flex items-center gap-2">
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#007D84]" />
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                <ComponentArtPlate
                  componentId="resistor-axial"
                  alt="Axial Resistor"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display text-[12px] font-bold text-[#14171A]">
                    Axial Resistor (1/4W)
                  </span>
                  <div className="flex items-center gap-1">
                    {hasBreadboard && (
                      <button
                        type="button"
                        onClick={() => onStartPlaceMode('resistor')}
                        className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                        title="Click a breadboard column to choose exact placement"
                      >
                        PICK
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddComponent('resistor')}
                      className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      DROP
                    </button>
                  </div>
                </div>
                <div className="mt-1 flex items-center gap-1">
                  {RESISTOR_VALUES.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onChangeNewResistorOhms(val)}
                      className={`rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold transition-colors ${
                        newResistorOhms === val
                          ? 'bg-[#14171A] text-white'
                          : 'bg-[#14171A]/10 text-[#3F474F] hover:bg-[#14171A]/20'
                      }`}
                    >
                      {formatOhms(val)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 4-Pin Tactile Pushbutton */}
          <div
            draggable
            onDragStart={(e) => startDrag(e, 'button')}
            className="group cursor-grab rounded-lg border border-[#14171A]/15 bg-[#F6F5F1] p-2 transition-colors hover:border-[#007D84] active:cursor-grabbing"
          >
            <div className="flex items-center gap-2">
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#007D84]" />
              <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                <ComponentArtPlate
                  componentId="tactile-switch"
                  alt="Tactile Pushbutton"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display text-[12px] font-bold text-[#14171A]">
                    4-Pin Tactile Switch
                  </span>
                  <div className="flex items-center gap-1">
                    {hasBreadboard && (
                      <button
                        type="button"
                        onClick={() => onStartPlaceMode('button')}
                        className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                        title="Click a breadboard column to choose exact placement"
                      >
                        PICK
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAddComponent('button')}
                      className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      DROP
                    </button>
                  </div>
                </div>
                <p className="mt-0.5 text-[9.5px] leading-snug text-[#586069]">
                  Momentary or latched closure · Straddles center trench
                </p>
              </div>
            </div>
          </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ==================== 6. COLLAPSIBLE SENSORS DRAWER (9 INTERACTIVE 3D SENSORS) ==================== */}
        <div
          className={`overflow-hidden rounded-lg border transition-colors ${
            openSection === 'sensors' ||
            parts.some(
              (p) =>
                p.kind === 'potentiometer' ||
                p.kind === 'ldr' ||
                p.kind === 'pir' ||
                p.kind === 'ultrasonic' ||
                p.kind === 'dht22' ||
                p.kind === 'mq2' ||
                p.kind === 'mpu6050' ||
                p.kind === 'soil' ||
                p.kind === 'sound' ||
                p.kind === 'ir' ||
                p.kind === 'bmp280',
            )
              ? 'border-[#C2410C]/55 bg-white shadow-sm'
              : 'border-[#14171A]/15 bg-[#F6F5F1] hover:border-[#C2410C]'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleSection('sensors')}
            aria-expanded={openSection === 'sensors'}
            className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-[#14171A]/[0.025]"
          >
            <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
              <ComponentArtPlate
                componentId="pir-hcsr501"
                alt="Sensors"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech text-[9.5px] font-bold text-[#7A848E]">06</span>
                <span className="truncate font-display text-[12.5px] font-bold text-[#14171A]">
                  Sensors
                </span>
                <span className="rounded bg-[#C2410C] px-1.5 py-0.2 font-mono-tech text-[9px] font-bold text-white">
                  11
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono-tech text-[9px] font-semibold tracking-wider text-[#C2410C]">
                POT · LDR · PIR · SONAR · DHT22 · MQ-2 · IMU · SOIL · MIC · IR · BMP280
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#586069] transition-transform duration-200 ${
                openSection === 'sensors' ? 'rotate-180 text-[#14171A]' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openSection === 'sensors' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="overflow-hidden border-t border-[#14171A]/10 bg-[#FAF9F6]"
              >
                <div className="space-y-1.5 p-2">
                  {/* Sensor 1: 10kΩ Rotary Potentiometer */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'potentiometer')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="ldr-potentiometer"
                          alt="10kΩ Potentiometer"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            10kΩ Rotary Potentiometer
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('potentiometer')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('potentiometer')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          3-pin voltage divider (VCC · WIPER · GND) · Analog dial
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 2: GL5528 LDR Photoresistor (Light Sensor) */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'ldr')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="ldr-potentiometer"
                          alt="LDR Photoresistor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            LDR Light Sensor (GL5528)
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('ldr')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('ldr')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          CdS photoresistor · 100kΩ dark → 500Ω bright sun
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 3: HC-SR501 PIR Motion Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'pir')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="pir-hcsr501"
                          alt="HC-SR501 PIR Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            HC-SR501 PIR Motion Sensor
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('pir')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('pir')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          3-pin IR Fresnel (VCC · OUT · GND) · 3.3V digital trigger
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 4: HC-SR04 Ultrasonic Distance Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'ultrasonic')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="hcsr04-ultrasonic"
                          alt="HC-SR04 Ultrasonic Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            HC-SR04 Ultrasonic Sonar
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('ultrasonic')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('ultrasonic')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          4-pin 5V sonar (VCC · TRIG · ECHO · GND) · 2–400 cm
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 5: DHT22 Digital Temp & Humidity Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'dht22')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="dht22-sensor"
                          alt="DHT22 Temp Humidity Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            DHT22 Temp &amp; Humidity
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('dht22')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('dht22')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          4-pin 1-Wire (VCC · DATA · NC · GND) · −40..80°C / %RH
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 6: MQ-2 Gas & Smoke Sensor Module */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'mq2')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="mq2-gas"
                          alt="MQ-2 Gas & Smoke Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            MQ-2 Gas &amp; Smoke Sensor
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('mq2')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('mq2')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          4-pin 5V SnO₂ (VCC · GND · DO · AO) · 0–1000 ppm
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 7: MPU-6050 6-Axis Gyro/Accelerometer IMU */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'mpu6050')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="mpu6050-imu"
                          alt="MPU-6050 6-Axis IMU"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            MPU-6050 6-Axis IMU
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('mpu6050')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('mpu6050')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          4-pin I²C GY-521 (VCC · GND · SCL · SDA) · Pitch/Roll
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 8: Capacitive Soil Moisture Sensor v1.2 */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'soil')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="soil-moisture"
                          alt="Capacitive Soil Moisture Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            Soil Moisture Probe v1.2
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('soil')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('soil')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          3-pin capacitive (VCC · GND · AOUT) · 2.95V dry → 1.15V wet
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 9: KY-037 Sound & Microphone Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'sound')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="sound-ky037"
                          alt="KY-037 Sound & Mic Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            KY-037 Sound / Mic Sensor
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('sound')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('sound')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          4-pin electret mic (AO · GND · VCC · DO) · 30–110 dB
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 10: TCRT5000 IR Obstacle / Line-Follower Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'ir')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="ir-obstacle"
                          alt="TCRT5000 IR Obstacle Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            TCRT5000 IR Obstacle / Line
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('ir')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('ir')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          940nm TX/RX (VCC · GND · DO Active-LOW · AO) · Line/Obstacle
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Sensor 11: GY-BMP280 Barometric Pressure & Altitude Sensor */}
                  <div
                    draggable
                    onDragStart={(e) => startDrag(e, 'bmp280')}
                    className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#C2410C] active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#C2410C]" />
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                        <ComponentArtPlate
                          componentId="bmp280"
                          alt="BMP280 Barometric Pressure Sensor"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                            BMP280 Pressure &amp; Altitude
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {hasBreadboard && (
                              <button
                                type="button"
                                onClick={() => onStartPlaceMode('bmp280')}
                                className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                              >
                                PICK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAddComponent('bmp280')}
                              className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                            >
                              <Plus className="h-2.5 w-2.5" />
                              DROP
                            </button>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">
                          Bosch I²C 0x76 (VCC · GND · SCL · SDA) · 850–1080 hPa
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ==================== 7. COLLAPSIBLE ACTUATORS & DISPLAYS DRAWER (6 LIVE OUTPUTS) ==================== */}
        <div
          className={`overflow-hidden rounded-lg border transition-colors ${
            openSection === 'actuators' ||
            parts.some(
              (p) =>
                p.kind === 'servo' ||
                p.kind === 'buzzer' ||
                p.kind === 'relay' ||
                p.kind === 'oled' ||
                p.kind === 'sevenseg' ||
                p.kind === 'neopixel',
            )
              ? 'border-[#7C3AED]/55 bg-white shadow-sm'
              : 'border-[#14171A]/15 bg-[#F6F5F1] hover:border-[#7C3AED]'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleSection('actuators')}
            aria-expanded={openSection === 'actuators'}
            className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-[#14171A]/[0.025]"
          >
            <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
              <ComponentArtPlate
                componentId="sg90-servo"
                alt="Actuators & Displays"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tech text-[9.5px] font-bold text-[#7A848E]">07</span>
                <span className="truncate font-display text-[12.5px] font-bold text-[#14171A]">
                  Actuators &amp; Displays
                </span>
                <span className="rounded bg-[#7C3AED] px-1.5 py-0.2 font-mono-tech text-[9px] font-bold text-white">
                  6
                </span>
              </div>
              <div className="mt-0.5 truncate font-mono-tech text-[9px] font-semibold tracking-wider text-[#7C3AED]">
                SERVO · BUZZER · RELAY · OLED · 7-SEG · NEOPIXEL
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#586069] transition-transform duration-200 ${
                openSection === 'actuators' ? 'rotate-180 text-[#14171A]' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openSection === 'actuators' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="overflow-hidden border-t border-[#14171A]/10 bg-[#FAF9F6]"
              >
                <div className="space-y-1.5 p-2">
                  {[
                    {
                      kind: 'servo' as const,
                      art: 'sg90-servo',
                      name: 'SG90 Micro Servo (9g)',
                      desc: '3-pin PWM (SIG · 5V · GND) · Rotating 0–180° horn',
                    },
                    {
                      kind: 'buzzer' as const,
                      art: 'piezo-buzzer',
                      name: 'Active Piezo Buzzer',
                      desc: '2-pin (+ / −) · Live Web Audio tone + wave ring',
                    },
                    {
                      kind: 'relay' as const,
                      art: 'relay-5v-module',
                      name: '5V Relay Module (SPDT)',
                      desc: 'Top VCC/GND/IN · Bottom live NO/COM/NC switch',
                    },
                    {
                      kind: 'oled' as const,
                      art: 'ssd1306-oled',
                      name: 'SSD1306 0.96" I²C OLED',
                      desc: '4-pin (GND · VCC · SCL · SDA) · Yellow/Cyan screen',
                    },
                    {
                      kind: 'sevenseg' as const,
                      art: 'seven-segment',
                      name: '7-Segment LED Display',
                      desc: 'Common-cathode (B0·B1·B2·GND) · Glowing 0–9 + DP',
                    },
                    {
                      kind: 'neopixel' as const,
                      art: 'neopixel-strip',
                      name: 'WS2812B 8× RGB NeoPixel',
                      desc: '3-pin addressable (5V · DIN · GND) · Rainbow/Chase',
                    },
                  ].map((item) => (
                    <div
                      key={item.kind}
                      draggable
                      onDragStart={(e) => startDrag(e, item.kind)}
                      className="group cursor-grab rounded-lg border border-[#14171A]/14 bg-white p-2 transition-colors hover:border-[#7C3AED] active:cursor-grabbing"
                    >
                      <div className="flex items-center gap-2">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#88949E] group-hover:text-[#7C3AED]" />
                        <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-[#14171A]/12 bg-[#F8F5EC] p-1">
                          <ComponentArtPlate
                            componentId={item.art}
                            alt={item.name}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-display text-[11.5px] font-bold text-[#14171A]">
                              {item.name}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {hasBreadboard && (
                                <button
                                  type="button"
                                  onClick={() => onStartPlaceMode(item.kind)}
                                  className="hw-key rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#3F474F]"
                                >
                                  PICK
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onAddComponent(item.kind)}
                                className="hw-key-accent inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold"
                              >
                                <Plus className="h-2.5 w-2.5" />
                                DROP
                              </button>
                            </div>
                          </div>
                          <p className="mt-0.5 truncate text-[9.5px] text-[#586069]">{item.desc}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ==================== 3. DYNAMIC ACTIVE BENCH FEATURES ==================== */}
      <div className="shrink-0 border-t border-[#14171A]/12 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono-tech text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#14171A]">
            ACTIVE ON BENCH ({(activeBoard ? 1 : 0) + (hasBreadboard ? 1 : 0) + parts.length})
          </span>
          {wires.length > 0 && (
            <span className="font-mono-tech text-[9.5px] font-semibold text-[#E85D2A]">
              {wires.length} WIRE{wires.length === 1 ? '' : 'S'}
            </span>
          )}
        </div>

        {benchEmpty ? (
          <div className="rounded-lg border border-dashed border-[#14171A]/25 bg-[#F6F5F1]/60 p-3 text-center">
            <p className="font-mono-tech text-[10.5px] text-[#586069]">
              Bench is empty. Drop any <strong>Arduino Board</strong> or{' '}
              <strong>Breadboard</strong> above to unlock live controls.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Active Arduino Board Controls */}
            {activeBoardMeta && (
              <div className="rounded-lg border border-[#14171A]/14 bg-white p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-[12px] font-bold text-[#14171A]">
                      {activeBoardMeta.name} · {activeBoardMeta.clockLabel}
                    </div>
                    <div className="font-mono-tech text-[9.5px] text-[#586069]">
                      {activeBoardMeta.mcu} · {activeBoardMeta.sramLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRemoveArduino}
                    className="text-[#88949E] hover:text-[#D93025]"
                    title="Remove Arduino board from bench"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenCodeTab}
                    className="hw-key-teal inline-flex items-center gap-1 rounded px-2 py-1 font-mono-tech text-[9.5px] font-bold"
                  >
                    <Code2 className="h-3 w-3" />
                    WRITE CODE
                  </button>
                  <button
                    type="button"
                    onClick={onToggleUsb}
                    className="hw-key inline-flex items-center gap-1 rounded px-2 py-1 font-mono-tech text-[9.5px] font-bold text-[#14171A]"
                  >
                    <Power
                      className={`h-3 w-3 ${usbConnected ? 'text-[#0F9D58]' : 'text-[#88929B]'}`}
                    />
                    {usbConnected ? 'USB ON' : 'USB OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleWireMode}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono-tech text-[9.5px] font-bold ${
                      wireMode ? 'bg-[#E85D2A] text-white' : 'hw-key text-[#14171A]'
                    }`}
                  >
                    <Cable className="h-3 w-3" />
                    {wireMode ? 'WIRING ON' : 'WIRE PINS'}
                  </button>
                </div>
              </div>
            )}

            {/* Active Breadboard Controls */}
            {hasBreadboard && (
              <div className="flex items-center justify-between rounded-lg border border-[#14171A]/14 bg-white px-2.5 py-2">
                <div>
                  <div className="font-display text-[12px] font-bold text-[#14171A]">
                    400-Tie Breadboard
                  </div>
                  <div className="font-mono-tech text-[9.5px] text-[#586069]">
                    {parts.length} mounted part{parts.length === 1 ? '' : 's'} · 30 cols
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleWireMode}
                    className={`rounded px-2 py-1 font-mono-tech text-[9.5px] font-bold ${
                      wireMode ? 'bg-[#E85D2A] text-white' : 'hw-key text-[#14171A]'
                    }`}
                  >
                    WIRE
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveBreadboard}
                    className="text-[#88949E] hover:text-[#D93025]"
                    title="Remove Breadboard from bench"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Per-Part Controls (LEDs, Resistors, Pushbuttons) */}
            {parts.map((part) => {
              if (part.kind === 'led') {
                const st = liveExternalLeds[part.id];
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Lightbulb
                          className="h-3.5 w-3.5"
                          style={{ color: LED_COLOR_SPECS[part.color].hex }}
                        />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          LED ({part.anodeHoleId.replace('BB:', '')}→
                          {part.cathodeHoleId.replace('BB:', '')})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-mono-tech text-[10px] font-bold ${
                            st?.overcurrent
                              ? 'text-[#D93025]'
                              : (st?.currentMa ?? 0) > 0.5
                                ? 'text-[#0F9D58]'
                                : 'text-[#7A848E]'
                          }`}
                        >
                          {st?.currentMa.toFixed(1) ?? '0.0'} mA
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove LED"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {st?.overcurrent && (
                      <div className="mt-1 flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold text-red-700">
                        <AlertTriangle className="h-3 w-3" />
                        OVERCURRENT! Wire a 220Ω resistor in series
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {LED_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateLedColor(part.id, c)}
                          className={`h-3 w-3 rounded-full ${
                            part.color === c
                              ? 'ring-2 ring-[#14171A]'
                              : 'opacity-65 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: LED_COLOR_SPECS[c].hex }}
                        />
                      ))}
                    </div>
                  </div>
                );
              }

              if (part.kind === 'resistor') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-[#E85D2A]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          Resistor ({part.holeAId.replace('BB:', '')}↔
                          {part.holeBId.replace('BB:', '')})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove Resistor"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1">
                      {RESISTOR_VALUES.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => onUpdateResistorOhms(part.id, val)}
                          className={`rounded px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                            part.ohms === val
                              ? 'bg-[#E85D2A] text-white'
                              : 'bg-[#14171A]/10 text-[#3F474F] hover:bg-[#14171A]/20'
                          }`}
                        >
                          {formatOhms(val)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              if (part.kind === 'potentiometer') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Gauge className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          10kΩ Pot (a{part.col}:V · a{part.col + 1}:OUT · a{part.col + 2}:G)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove Potentiometer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={part.position}
                        onChange={(e) => onUpdatePotPosition(part.id, parseFloat(e.target.value))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#1D4ED8]"
                      />
                      <span className="w-10 text-right font-mono-tech text-[10px] font-bold text-[#1D4ED8]">
                        {Math.round(part.position * 100)}%
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'ldr') {
                const ldrOhms = computeLdrOhms(part.lightLevel);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sun className="h-3.5 w-3.5 text-[#CA8A04]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          LDR ({part.holeAId.replace('BB:', '')}↔{part.holeBId.replace('BB:', '')})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-tech text-[10px] font-bold text-[#A16207]">
                          {ldrOhms >= 1000 ? `${(ldrOhms / 1000).toFixed(1)}kΩ` : `${ldrOhms}Ω`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove LDR"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="font-mono-tech text-[9px] text-[#586069]">DARK</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={part.lightLevel}
                        onChange={(e) => onUpdateLdrLight(part.id, parseFloat(e.target.value))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#CA8A04]"
                      />
                      <span className="font-mono-tech text-[9px] font-bold text-[#A16207]">SUN</span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'pir') {
                return (
                  <div
                    key={part.id}
                    className="flex items-center justify-between rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Radar
                          className={`h-3.5 w-3.5 ${part.motionDetected ? 'text-[#DC2626]' : 'text-[#0A7A46]'}`}
                        />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          PIR Motion (a{part.col}:V · a{part.col + 1}:OUT · a{part.col + 2}:G)
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTogglePirMotion(part.id)}
                        className={`rounded px-2 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                          part.motionDetected
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                        }`}
                      >
                        {part.motionDetected ? 'MOTION ON' : 'TRIGGER'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove PIR Sensor"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'ultrasonic') {
                const echoUs = computeUltrasonicEchoUs(part.distanceCm);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Radio className="h-3.5 w-3.5 text-[#0E4DA4]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          HC-SR04 (a{part.col}:V · a{part.col + 1}:T · a{part.col + 2}:E · a{part.col + 3}:G)
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleUltrasonicPing(part.id)}
                          className={`rounded px-2 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                            part.pingActive
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                          }`}
                        >
                          {part.pingActive ? 'PING ON' : 'PING'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove Ultrasonic Sensor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={2}
                        max={400}
                        step={1}
                        value={part.distanceCm}
                        onChange={(e) =>
                          onUpdateUltrasonicDistance(part.id, parseInt(e.target.value, 10))
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#0E4DA4]"
                      />
                      <span className="w-24 text-right font-mono-tech text-[9.5px] font-bold text-[#0E4DA4]">
                        {part.distanceCm}cm · {echoUs}µs
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'dht22') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Thermometer className="h-3.5 w-3.5 text-[#0F766E]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          DHT22 (a{part.col}:V · a{part.col + 1}:DAT · a{part.col + 3}:G)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove DHT22 Sensor"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-8 font-mono-tech text-[9px] text-[#586069]">TEMP</span>
                        <input
                          type="range"
                          min={-40}
                          max={80}
                          step={0.5}
                          value={part.temperatureC}
                          onChange={(e) =>
                            onUpdateDht22(part.id, { temperatureC: parseFloat(e.target.value) })
                          }
                          className="h-1.5 flex-1 cursor-pointer accent-[#0F766E]"
                        />
                        <span className="w-14 text-right font-mono-tech text-[9.5px] font-bold text-[#0F766E]">
                          {part.temperatureC.toFixed(1)}°C
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 font-mono-tech text-[9px] text-[#586069]">RH</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={part.humidityPct}
                          onChange={(e) =>
                            onUpdateDht22(part.id, { humidityPct: parseInt(e.target.value, 10) })
                          }
                          className="h-1.5 flex-1 cursor-pointer accent-[#0284C7]"
                        />
                        <span className="w-14 text-right font-mono-tech text-[9.5px] font-bold text-[#0284C7]">
                          {part.humidityPct}%
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'mq2') {
                const alarm = part.gasPpm >= part.thresholdPpm;
                const aoVolts = computeMq2AnalogVolts(part.gasPpm, 5.0);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Flame
                          className={`h-3.5 w-3.5 ${alarm ? 'text-[#DC2626]' : 'text-[#EA580C]'}`}
                        />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          MQ-2 (a{part.col}:V · a{part.col + 1}:G · a{part.col + 2}:DO · a{part.col + 3}:AO)
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold ${
                            alarm ? 'bg-[#DC2626] text-white' : 'bg-[#16A34A]/15 text-[#15803D]'
                          }`}
                        >
                          {alarm ? 'DO: ALARM' : 'DO: SAFE'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove MQ-2 Sensor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        step={10}
                        value={part.gasPpm}
                        onChange={(e) => onUpdateMq2Gas(part.id, parseInt(e.target.value, 10))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#EA580C]"
                      />
                      <span className="w-24 text-right font-mono-tech text-[9.5px] font-bold text-[#C2410C]">
                        {part.gasPpm}ppm · {aoVolts.toFixed(2)}V
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'mpu6050') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Compass className="h-3.5 w-3.5 text-[#0F4DA8]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          MPU-6050 (a{part.col}:V · a{part.col + 1}:G · a{part.col + 2}:SCL · a{part.col + 3}:SDA)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove MPU-6050 IMU"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-10 font-mono-tech text-[9px] text-[#586069]">PITCH</span>
                        <input
                          type="range"
                          min={-90}
                          max={90}
                          step={1}
                          value={part.pitchDeg}
                          onChange={(e) =>
                            onUpdateMpu6050(part.id, { pitchDeg: parseInt(e.target.value, 10) })
                          }
                          className="h-1.5 flex-1 cursor-pointer accent-[#0F4DA8]"
                        />
                        <span className="w-11 text-right font-mono-tech text-[9.5px] font-bold text-[#0F4DA8]">
                          {part.pitchDeg}°
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-10 font-mono-tech text-[9px] text-[#586069]">ROLL</span>
                        <input
                          type="range"
                          min={-90}
                          max={90}
                          step={1}
                          value={part.rollDeg}
                          onChange={(e) =>
                            onUpdateMpu6050(part.id, { rollDeg: parseInt(e.target.value, 10) })
                          }
                          className="h-1.5 flex-1 cursor-pointer accent-[#EA580C]"
                        />
                        <span className="w-11 text-right font-mono-tech text-[9.5px] font-bold text-[#EA580C]">
                          {part.rollDeg}°
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'soil') {
                const aoutV = computeSoilMoistureVolts(part.moisturePct, 3.3);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Droplets className="h-3.5 w-3.5 text-[#0284C7]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          Soil Probe (a{part.col}:V · a{part.col + 1}:G · a{part.col + 2}:AO)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove Soil Moisture Probe"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="font-mono-tech text-[9px] text-[#B45309]">DRY</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={part.moisturePct}
                        onChange={(e) =>
                          onUpdateSoilMoisture(part.id, parseInt(e.target.value, 10))
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#0284C7]"
                      />
                      <span className="w-20 text-right font-mono-tech text-[9.5px] font-bold text-[#0284C7]">
                        {part.moisturePct}% · {aoutV.toFixed(2)}V
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'sound') {
                const triggered = part.soundDb >= part.thresholdDb;
                const aoV = computeSoundAnalogVolts(part.soundDb, 5.0);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Mic
                          className={`h-3.5 w-3.5 ${triggered ? 'text-[#E11D48]' : 'text-[#991B1B]'}`}
                        />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          KY-037 (a{part.col}:AO · a{part.col + 1}:G · a{part.col + 2}:V · a{part.col + 3}:DO)
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSoundDb(part.id, triggered ? 42 : 92)}
                          className={`rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                            triggered
                              ? 'bg-[#E11D48] text-white'
                              : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                          }`}
                        >
                          {triggered ? 'DO: CLAP!' : 'CLAP'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove Sound Sensor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={30}
                        max={110}
                        step={1}
                        value={part.soundDb}
                        onChange={(e) => onUpdateSoundDb(part.id, parseInt(e.target.value, 10))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#E11D48]"
                      />
                      <span className="w-24 text-right font-mono-tech text-[9.5px] font-bold text-[#BE123C]">
                        {part.soundDb}dB · {aoV.toFixed(2)}V
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'ir') {
                const detected = part.reflectancePct >= part.thresholdPct;
                const aoV = computeIrAnalogVolts(part.reflectancePct, 5.0);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Radar className="h-3.5 w-3.5 text-[#7C3AED]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          TCRT5000 IR (a{part.col}:V · a{part.col + 1}:G · a{part.col + 2}:DO · a{part.col + 3}:AO)
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateIrReflectance(part.id, detected ? 12 : 88)}
                          className={`rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                            detected
                              ? 'bg-[#7C3AED] text-white'
                              : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                          }`}
                        >
                          {detected ? 'OBSTACLE' : 'BLACK LINE'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="rounded p-1 text-[#7A848E] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={part.reflectancePct}
                        onChange={(e) => onUpdateIrReflectance(part.id, parseInt(e.target.value, 10))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#7C3AED]"
                      />
                      <span className="w-24 text-right font-mono-tech text-[9.5px] font-bold text-[#6D28D9]">
                        {part.reflectancePct}% · {aoV.toFixed(2)}V
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'bmp280') {
                const altM = computeBmp280AltitudeM(part.pressureHpa);
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Gauge className="h-3.5 w-3.5 text-[#5B21B6]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          BMP280 (a{part.col}:V · a{part.col + 1}:G · a{part.col + 2}:SCL · a{part.col + 3}:SDA)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="rounded p-1 text-[#7A848E] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={850}
                        max={1080}
                        step={0.5}
                        value={part.pressureHpa}
                        onChange={(e) =>
                          onUpdateBmp280(part.id, { pressureHpa: parseFloat(e.target.value) })
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#6D28D9]"
                      />
                      <span className="w-28 text-right font-mono-tech text-[9.5px] font-bold text-[#5B21B6]">
                        {part.pressureHpa.toFixed(1)}hPa · {altM}m
                      </span>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'servo') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <RotateCw className="h-3.5 w-3.5 text-[#1D5FD4]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          SG90 Servo (a{part.col}:SIG · a{part.col + 1}:5V · a{part.col + 2}:G)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove Servo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={180}
                        step={1}
                        value={part.angleDeg}
                        onChange={(e) => onUpdateServoAngle(part.id, parseInt(e.target.value, 10))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#1D5FD4]"
                      />
                      <span className="w-10 text-right font-mono-tech text-[9.5px] font-bold text-[#1D5FD4]">
                        {part.angleDeg}°
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[0, 45, 90, 135, 180].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => onUpdateServoAngle(part.id, deg)}
                          className={`rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold ${
                            part.angleDeg === deg
                              ? 'bg-[#1D5FD4] text-white'
                              : 'bg-[#14171A]/8 text-[#3F474F] hover:bg-[#14171A]/15'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              if (part.kind === 'buzzer') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Volume2 className="h-3.5 w-3.5 text-[#D97706]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          Piezo Buzzer ({part.holePosId.replace('BB:', '')}+ /{' '}
                          {part.holeNegId.replace('BB:', '')}−)
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onTriggerBuzzerTest(part.id)}
                          className={`rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                            part.manualTest
                              ? 'bg-[#D97706] text-white'
                              : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                          }`}
                        >
                          {part.manualTest ? 'BEEP ON' : 'TEST BEEP'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove Buzzer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[1000, 2400, 4000].map((hz) => (
                        <button
                          key={hz}
                          type="button"
                          onClick={() => onUpdateBuzzerFreq(part.id, hz)}
                          className={`rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold ${
                            part.freqHz === hz
                              ? 'bg-[#D97706] text-white'
                              : 'bg-[#14171A]/8 text-[#3F474F] hover:bg-[#14171A]/15'
                          }`}
                        >
                          {hz >= 1000 ? `${(hz / 1000).toFixed(1)}kHz` : `${hz}Hz`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              if (part.kind === 'relay') {
                return (
                  <div
                    key={part.id}
                    className="flex items-center justify-between rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <ToggleRight
                          className={`h-3.5 w-3.5 ${part.manualEnergized ? 'text-[#DC2626]' : 'text-[#0284C7]'}`}
                        />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          5V Relay (Col {part.col}–{part.col + 2})
                        </span>
                      </div>
                      <div className="font-mono-tech text-[9px] text-[#586069]">
                        {part.manualEnergized ? 'COM ↔ NO CLOSED (ACTIVE)' : 'COM ↔ NC CLOSED (IDLE)'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleRelay(part.id)}
                        className={`rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                          part.manualEnergized
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                        }`}
                      >
                        {part.manualEnergized ? 'COIL ON' : 'ENERGIZE'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove Relay"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'oled') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Monitor className="h-3.5 w-3.5 text-[#0284C7]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          SSD1306 OLED (Col {part.col}–{part.col + 3})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateOled(part.id, { previewOn: !part.previewOn })}
                          className={`rounded px-2 py-0.5 font-mono-tech text-[9px] font-bold ${
                            part.previewOn
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-[#14171A]/10 text-[#14171A]'
                          }`}
                        >
                          {part.previewOn ? 'SCREEN ON' : 'POWER OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePart(part.id)}
                          className="text-[#88949E] hover:text-[#D93025]"
                          title="Remove OLED"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        maxLength={18}
                        value={part.line1}
                        onChange={(e) => onUpdateOled(part.id, { line1: e.target.value })}
                        className="rounded border border-[#14171A]/15 bg-[#F6F5F1] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[#14171A]"
                        placeholder="Top yellow line"
                      />
                      <input
                        type="text"
                        maxLength={16}
                        value={part.line2}
                        onChange={(e) => onUpdateOled(part.id, { line2: e.target.value })}
                        className="rounded border border-[#14171A]/15 bg-[#F6F5F1] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[#14171A]"
                        placeholder="Cyan main text"
                      />
                    </div>
                  </div>
                );
              }

              if (part.kind === 'sevenseg') {
                return (
                  <div
                    key={part.id}
                    className="flex items-center justify-between rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#DC2626] font-mono-tech text-[10px] font-bold text-white">
                        {part.digit}
                      </span>
                      <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                        7-Segment (Col {part.col}–{part.col + 3})
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateSevenSeg(part.id, { digit: (part.digit + 9) % 10 })}
                        className="rounded bg-[#14171A]/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold hover:bg-[#14171A]/20"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSevenSeg(part.id, { digit: (part.digit + 1) % 10 })}
                        className="rounded bg-[#14171A]/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold hover:bg-[#14171A]/20"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateSevenSeg(part.id, { dp: !part.dp })}
                        className={`rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold ${
                          part.dp ? 'bg-[#DC2626] text-white' : 'bg-[#14171A]/10 text-[#14171A]'
                        }`}
                      >
                        DP
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="ml-0.5 text-[#88949E] hover:text-[#D93025]"
                        title="Remove 7-Segment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }

              if (part.kind === 'neopixel') {
                return (
                  <div
                    key={part.id}
                    className="rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-[#7C3AED]" />
                        <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                          NeoPixel 8× RGB (Col {part.col}–{part.col + 2})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePart(part.id)}
                        className="text-[#88949E] hover:text-[#D93025]"
                        title="Remove NeoPixel Strip"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {(['rainbow', 'chase', 'solid', 'off'] as NeoPixelMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onUpdateNeoPixel(part.id, { mode: m })}
                            className={`rounded px-1.5 py-0.5 font-mono-tech text-[8.5px] font-bold uppercase ${
                              part.mode === m
                                ? 'bg-[#7C3AED] text-white'
                                : 'bg-[#14171A]/8 text-[#3F474F] hover:bg-[#14171A]/15'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        {['#38BDF8', '#22E57A', '#F97316', '#A855F7', '#F43F5E'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onUpdateNeoPixel(part.id, { colorHex: hex })}
                            className={`h-3.5 w-3.5 rounded-full ${
                              part.colorHex === hex ? 'ring-2 ring-[#14171A] ring-offset-1' : 'opacity-75'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={part.id}
                  className="flex items-center justify-between rounded-lg border border-[#14171A]/14 bg-white p-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <CircleDot className="h-3.5 w-3.5 text-[#007D84]" />
                    <span className="font-display text-[11.5px] font-bold text-[#14171A]">
                      Pushbutton (Col {part.col}–{part.col + 2})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleButtonLatch(part.id)}
                      className={`rounded px-2 py-0.5 font-mono-tech text-[9.5px] font-bold ${
                        part.latched
                          ? 'bg-[#0F9D58] text-white'
                          : 'bg-[#14171A]/10 text-[#14171A] hover:bg-[#14171A]/20'
                      }`}
                    >
                      {part.latched ? 'LATCHED' : 'LATCH'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePart(part.id)}
                      className="text-[#88949E] hover:text-[#D93025]"
                      title="Remove Pushbutton"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Utilities: Optional Demo Loader + Clear Bench */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#14171A]/12 pt-3">
        <button
          type="button"
          onClick={onLoadDemoCircuit}
          className="hw-key flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 font-mono-tech text-[10px] font-bold text-[#3F474F]"
          title="Load optional starter circuit example"
        >
          <RefreshCw className="h-3 w-3" />
          <span>LOAD EXAMPLE</span>
        </button>
        <button
          type="button"
          onClick={onClearBench}
          disabled={benchEmpty && wires.length === 0}
          className="hw-key flex items-center justify-center gap-1 rounded-md px-3 py-1.5 font-mono-tech text-[10px] font-bold text-[#C5221F] disabled:opacity-40"
        >
          <Trash2 className="h-3 w-3" />
          <span>CLEAR ALL</span>
        </button>
      </div>
    </div>
  );
}
