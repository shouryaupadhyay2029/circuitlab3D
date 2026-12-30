import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Cable,
  Camera,
  CircleDot,
  Cpu,
  Eye,
  EyeOff,
  FolderOpen,
  Lightbulb,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Power,
  RotateCcw,
  StepForward,
  Sun,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  getBoardMeta,
  getBoardPins,
  isAnyBoardId,
  isEsp32Board,
  isRaspberryPiBoard,
  isStm32Board,
  type ArduinoBoardType,
  type Esp32BoardMeta,
  type RaspberryPiBoardMeta,
  type Stm32BoardMeta,
} from '../components-sdk/boards/arduinoFamily';
import { BREADBOARD_HOLE_MAP } from '../components-sdk/breadboard';
import type { CpuSnapshot } from '../components-sdk/types';
import type { AppRoute } from '../components/SiteNavbar';
import { ArduinoUnoRunner, type ScopeSample } from '../sim/arduinoRunner';
import { compileArduinoSketch } from '../sim/avrCompiler';
import { Esp32Runner, compileEsp32Sketch } from '../sim/esp32Runner';
import { PythonBoardRunner, compilePythonSketch } from '../sim/pythonRunner';
import { Stm32Runner, compileStm32Sketch } from '../sim/stm32Runner';
import {
  LED_COLOR_SPECS,
  computeBmp280AltitudeM,
  computeIrAnalogVolts,
  computeLdrOhms,
  computeMq2AnalogVolts,
  computeSoilMoistureVolts,
  computeSoundAnalogVolts,
  computeUltrasonicEchoUs,
  createStarterCircuit,
  type BreadboardPart,
  type LedColorName,
  type NeoPixelMode,
  type UniversalWire,
} from '../sim/circuitSolver';
import { parseIntelHex } from '../sim/intelHex';
import { SKETCH_PRESETS, type SketchPreset } from '../sim/presets';
import { WorkbenchScene, type CameraPresetKey, type PlacePartMode } from '../scene/WorkbenchScene';
import { WIRE_PALETTE } from '../scene/JumperWires3D';
import { WorkbenchConsole, type ConsoleTab } from '../components/WorkbenchConsole';
import { EnvironmentControlDeck } from '../components/EnvironmentControlDeck';
import { ProjectSaveLoadModal } from '../components/ProjectSaveLoadModal';
import type { DraggablePartKind } from '../components/WorkbenchPartsPalette';
import {
  DEFAULT_DATA_MANIPULATION,
  DEFAULT_LAB_ENVIRONMENT,
  evaluateDynamicEnvironment,
  type DataManipulationConfig,
  type EnvironmentPreset,
  type LabEnvironmentState,
} from '../sim/environment';
import {
  deleteSavedProject,
  listSavedProjects,
  loadAutosaveDraft,
  saveAutosaveDraft,
  saveNamedProject,
  type CircuitLabProject,
} from '../utils/projectStorage';
import { soundFx } from '../utils/soundFx';

const RESISTOR_VALUES = [220, 330, 1000, 10000];
const LED_COLORS: LedColorName[] = ['red', 'green', 'amber', 'blue', 'white'];

const CAMERA_BUTTONS: Array<{ id: CameraPresetKey; label: string }> = [
  { id: 'iso', label: 'ISO' },
  { id: 'top', label: 'TOP' },
  { id: 'side', label: 'SIDE' },
  { id: 'macro', label: 'MACRO' },
];

const BLANK_SANDBOX_SKETCH = `// CircuitLab 3D — Custom Arduino Uno R3 Sketch
// 1. Wire your parts on the 3D Breadboard (WIRE tool)
// 2. Write or paste your Arduino C++ code below
// 3. Click "COMPILE & FLASH TO ATMEGA328P" to run live!

void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Arduino Uno R3 Ready!");
}

void loop() {
  digitalWrite(13, HIGH);
  delay(500);
  digitalWrite(13, LOW);
  delay(500);
}
`;

function formatOhms(ohms: number) {
  return ohms >= 1000 ? `${ohms / 1000}kΩ` : `${ohms}Ω`;
}

/** Finds an open breadboard column so dropped components neatly space out without colliding */
function findFreeBreadboardColumn(parts: BreadboardPart[], span = 2, strip: 'top' | 'bot' | 'both' = 'top'): number {
  const occupiedTop = new Set<number>();
  const occupiedBot = new Set<number>();
  const markRange = (set: Set<number>, start: number, end: number) => {
    for (let c = start; c <= end; c++) set.add(c);
  };
  for (const p of parts) {
    if (p.kind === 'led') {
      const m1 = p.anodeHoleId.match(/(\d+)$/);
      const m2 = p.cathodeHoleId.match(/(\d+)$/);
      const isTop = /^BB:[a-e]/.test(p.anodeHoleId);
      const target = isTop ? occupiedTop : occupiedBot;
      if (m1) target.add(Number(m1[1]));
      if (m2) target.add(Number(m2[1]));
    } else if (p.kind === 'resistor') {
      const m1 = p.holeAId.match(/(\d+)$/);
      const m2 = p.holeBId.match(/(\d+)$/);
      if (m1) {
        occupiedTop.add(Number(m1[1]));
        occupiedBot.add(Number(m1[1]));
      }
      if (m2) {
        occupiedTop.add(Number(m2[1]));
        occupiedBot.add(Number(m2[1]));
      }
    } else if (p.kind === 'ldr') {
      const m1 = p.holeAId.match(/(\d+)$/);
      const m2 = p.holeBId.match(/(\d+)$/);
      const isTop = /^BB:[a-e]/.test(p.holeAId);
      const target = isTop ? occupiedTop : occupiedBot;
      if (m1 && m2) markRange(target, Math.min(Number(m1[1]), Number(m2[1])), Math.max(Number(m1[1]), Number(m2[1])) + 1);
    } else if (p.kind === 'button') {
      markRange(occupiedTop, p.col, p.col + 2);
      markRange(occupiedBot, p.col, p.col + 2);
    } else if (p.kind === 'potentiometer') {
      markRange(occupiedTop, p.col - 2, p.col + 4);
    } else if (p.kind === 'pir') {
      markRange(occupiedTop, p.col - 2, p.col + 4);
    } else if (p.kind === 'ultrasonic') {
      markRange(occupiedTop, p.col - 2, p.col + 5);
    } else if (p.kind === 'dht22') {
      markRange(occupiedTop, p.col - 2, p.col + 5);
    } else if (p.kind === 'mq2' || p.kind === 'mpu6050' || p.kind === 'sound' || p.kind === 'ir' || p.kind === 'bmp280') {
      markRange(occupiedTop, p.col - 2, p.col + 5);
    } else if (p.kind === 'soil') {
      markRange(occupiedTop, p.col - 2, p.col + 4);
    } else if (p.kind === 'servo') {
      // SG90 mounting ears extend ±3.6 columns from center (col+1)
      markRange(occupiedTop, p.col - 3, p.col + 5);
    } else if (p.kind === 'buzzer') {
      const m1 = p.holePosId.match(/(\d+)$/);
      const m2 = p.holeNegId.match(/(\d+)$/);
      if (m1 && m2) markRange(occupiedBot, Math.min(Number(m1[1]), Number(m2[1])) - 1, Math.max(Number(m1[1]), Number(m2[1])) + 1);
    } else if (p.kind === 'relay') {
      markRange(occupiedTop, p.col - 2, p.col + 4);
      markRange(occupiedBot, p.col - 2, p.col + 4);
    } else if (p.kind === 'oled' || p.kind === 'sevenseg') {
      markRange(occupiedTop, p.col - 1, p.col + 4);
    } else if (p.kind === 'neopixel') {
      markRange(occupiedBot, p.col - 4, p.col + 6);
    }
  }
  const maxCol = 30 - span;
  const candidates = [2, 7, 13, 19, 25, 4, 10, 16, 22, 26, 1, 8, 15, 20, 24];
  for (const c of candidates) {
    if (c < 1 || c > maxCol) continue;
    let free = true;
    for (let d = 0; d <= span; d++) {
      const col = c + d;
      if (col > 29) free = false;
      if ((strip === 'top' || strip === 'both') && occupiedTop.has(col)) free = false;
      if ((strip === 'bot' || strip === 'both') && occupiedBot.has(col)) free = false;
    }
    if (free) return c;
  }
  // Fallback linear scan
  for (let c = 1; c <= maxCol; c++) {
    let free = true;
    for (let d = 0; d <= span; d++) {
      if ((strip === 'top' || strip === 'both') && occupiedTop.has(c + d)) free = false;
      if ((strip === 'bot' || strip === 'both') && occupiedBot.has(c + d)) free = false;
    }
    if (free) return c;
  }
  return 10;
}

const SIGNAL_WIRE_COLORS = ['#22C55E', '#38BDF8', '#FACC15', '#EC4899'];

/** Picks an intuitive wire color automatically based on power/ground/signal endpoint */
function suggestWireColor(endpointId: string, wireCount: number): string {
  const id = endpointId.toUpperCase();
  if (
    id === '5V' ||
    id === '3V3' ||
    id === 'VIN' ||
    id === 'IOREF' ||
    id.includes('TOP+') ||
    id.includes('BOT+')
  ) {
    return '#E85D2A'; // Power red-orange
  }
  if (id.startsWith('GND') || id.includes('TOP-') || id.includes('BOT-')) {
    return '#475569'; // Ground charcoal
  }
  return SIGNAL_WIRE_COLORS[wireCount % SIGNAL_WIRE_COLORS.length];
}

/** Returns human-readable labels for any placed component legs sharing this breadboard net */
function describePartsOnBreadboardNet(netId: string, parts: BreadboardPart[]): string[] {
  const labels: string[] = [];
  const matchHole = (holeId: string) => BREADBOARD_HOLE_MAP.get(holeId)?.netId === netId;

  for (const p of parts) {
    if (p.kind === 'led') {
      const name = `${p.color.toUpperCase()} LED`;
      if (matchHole(p.anodeHoleId)) labels.push(`${name} (+ Anode)`);
      if (matchHole(p.cathodeHoleId)) labels.push(`${name} (- Cathode)`);
    } else if (p.kind === 'resistor') {
      const name = `${formatOhms(p.ohms)} Resistor`;
      if (matchHole(p.holeAId)) labels.push(`${name} (Top)`);
      if (matchHole(p.holeBId)) labels.push(`${name} (Bottom)`);
    } else if (p.kind === 'ldr') {
      if (matchHole(p.holeAId)) labels.push('LDR (Leg 1)');
      if (matchHole(p.holeBId)) labels.push('LDR (Leg 2)');
    } else if (p.kind === 'buzzer') {
      if (matchHole(p.holePosId)) labels.push('Buzzer (+ Signal)');
      if (matchHole(p.holeNegId)) labels.push('Buzzer (- GND)');
    } else if (p.kind === 'button') {
      if (netId === `NET_BB:T_${p.col}` || netId === `NET_BB:B_${p.col}`) labels.push('Button (Left)');
      if (netId === `NET_BB:T_${p.col + 2}` || netId === `NET_BB:B_${p.col + 2}`) labels.push('Button (Right)');
    } else if (p.kind === 'potentiometer') {
      if (netId === `NET_BB:T_${p.col}`) labels.push('Pot (VCC)');
      else if (netId === `NET_BB:T_${p.col + 1}`) labels.push('Pot (Wiper OUT)');
      else if (netId === `NET_BB:T_${p.col + 2}`) labels.push('Pot (GND)');
    } else if (p.kind === 'pir') {
      if (netId === `NET_BB:T_${p.col}`) labels.push('PIR (VCC)');
      else if (netId === `NET_BB:T_${p.col + 1}`) labels.push('PIR (OUT)');
      else if (netId === `NET_BB:T_${p.col + 2}`) labels.push('PIR (GND)');
    } else if (p.kind === 'ultrasonic') {
      const names = ['VCC', 'TRIG', 'ECHO', 'GND'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`HC-SR04 (${n})`);
      });
    } else if (p.kind === 'dht22') {
      const names = ['VCC', 'DATA', 'NC', 'GND'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`DHT22 (${n})`);
      });
    } else if (p.kind === 'mq2') {
      const names = ['VCC', 'GND', 'DO', 'AO'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`MQ-2 (${n})`);
      });
    } else if (p.kind === 'mpu6050') {
      const names = ['VCC', 'GND', 'SCL', 'SDA'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`MPU6050 (${n})`);
      });
    } else if (p.kind === 'soil') {
      const names = ['VCC', 'GND', 'AOUT'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`Soil (${n})`);
      });
    } else if (p.kind === 'sound') {
      const names = ['AO', 'GND', 'VCC', 'DO'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`KY-037 (${n})`);
      });
    } else if (p.kind === 'ir') {
      const names = ['VCC', 'GND', 'DO', 'AO'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`TCRT5000 (${n})`);
      });
    } else if (p.kind === 'bmp280') {
      const names = ['VCC', 'GND', 'SCL', 'SDA'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`BMP280 (${n})`);
      });
    } else if (p.kind === 'servo') {
      const names = ['SIG', 'VCC', 'GND'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`SG90 Servo (${n})`);
      });
    } else if (p.kind === 'relay') {
      const topNames = ['VCC', 'GND', 'IN'];
      const botNames = ['NO', 'COM', 'NC'];
      topNames.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`Relay (${n})`);
      });
      botNames.forEach((n, i) => {
        if (netId === `NET_BB:B_${p.col + i}`) labels.push(`Relay (${n})`);
      });
    } else if (p.kind === 'oled') {
      const names = ['GND', 'VCC', 'SCL', 'SDA'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`OLED (${n})`);
      });
    } else if (p.kind === 'sevenseg') {
      const names = ['B0', 'B1', 'B2', 'GND'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:T_${p.col + i}`) labels.push(`7-Seg (${n})`);
      });
    } else if (p.kind === 'neopixel') {
      const names = ['VCC', 'DIN', 'GND'];
      names.forEach((n, i) => {
        if (netId === `NET_BB:B_${p.col + i}`) labels.push(`NeoPixel (${n})`);
      });
    }
  }
  return labels;
}

interface WorkbenchPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function WorkbenchPage({ onNavigate }: WorkbenchPageProps) {
  const initialCode = BLANK_SANDBOX_SKETCH;

  // Dynamic Bench Hardware State: Starts clean so user drags & builds freely!
  const [activeBoard, setActiveBoard] = useState<ArduinoBoardType | null>(null);
  const [hasBreadboard, setHasBreadboard] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [emptyPromptDismissed, setEmptyPromptDismissed] = useState<boolean>(false);
  const hasArduino = Boolean(activeBoard);
  const activeBoardMeta = activeBoard ? getBoardMeta(activeBoard) : null;
  const activeBoardPins = activeBoard ? getBoardPins(activeBoard) : [];

  const [activePresetId, setActivePresetId] = useState<string>('custom');
  const [code, setCode] = useState<string>(initialCode);
  const [activeTab, setActiveTab] = useState<ConsoleTab>('parts');
  const [watchedPins, setWatchedPins] = useState<string[]>(['D13', 'D9', 'D10', 'D11']);
  const [serialLog, setSerialLog] = useState('');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredEndpointId, setHoveredEndpointId] = useState<string | null>(null);
  const [showPinProbes, setShowPinProbes] = useState(true);
  const [usbConnected, setUsbConnected] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Interactive wiring & breadboard part placement tools (1-click wiring ON by default!)
  const [wireMode, setWireMode] = useState(true);
  const [autoWireColor, setAutoWireColor] = useState(true);
  const [placeMode, setPlaceMode] = useState<PlacePartMode>('none');
  const [wireColor, setWireColor] = useState(WIRE_PALETTE[0]);
  const [newLedColor, setNewLedColor] = useState<LedColorName>('red');
  const [newResistorOhms, setNewResistorOhms] = useState<number>(220);
  const [pendingWireId, setPendingWireId] = useState<string | null>(null);
  const [hoveredWire, setHoveredWire] = useState<UniversalWire | null>(null);

  const [wires, setWires] = useState<UniversalWire[]>([]);
  const [parts, setParts] = useState<BreadboardPart[]>([]);

  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('iso');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [envState, setEnvState] = useState<LabEnvironmentState>(DEFAULT_LAB_ENVIRONMENT);
  const [dataManip, setDataManip] = useState<DataManipulationConfig>(DEFAULT_DATA_MANIPULATION);
  const [envOpen, setEnvOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectName, setProjectName] = useState<string>('My CircuitLab Project');
  const [currentProjectId, setCurrentProjectId] = useState<string>(() => `proj-${Date.now()}`);
  const [savedProjects, setSavedProjects] = useState<CircuitLabProject[]>(() =>
    listSavedProjects(),
  );
  const [autosaveDraft, setAutosaveDraft] = useState<CircuitLabProject | null>(() =>
    loadAutosaveDraft(),
  );
  const [justSavedToast, setJustSavedToast] = useState(false);
  const [clapActive, setClapActive] = useState(false);
  const clapTimerRef = useRef<number | null>(null);
  const preClapDbRef = useRef<number>(DEFAULT_LAB_ENVIRONMENT.soundDb);
  const envStateRef = useRef<LabEnvironmentState>(DEFAULT_LAB_ENVIRONMENT);
  envStateRef.current = envState;
  const baseEnvRef = useRef<LabEnvironmentState>(DEFAULT_LAB_ENVIRONMENT);
  const dataManipRef = useRef<DataManipulationConfig>(DEFAULT_DATA_MANIPULATION);
  dataManipRef.current = dataManip;
  const manipStartMsRef = useRef<number>(Date.now());
  const isDataManipLive =
    dataManip.running && (dataManip.mode !== 'static' || dataManip.noisePct > 0);

  const syncSensorsToEnvironment = useCallback((nextEnv: LabEnvironmentState) => {
    setParts((prev) => {
      let changed = false;
      const next = prev.map((p) => {
        if (p.kind === 'ldr') {
          const level = Number((nextEnv.lightPct / 100).toFixed(2));
          if (p.lightLevel !== level) {
            changed = true;
            return { ...p, lightLevel: level };
          }
        } else if (p.kind === 'dht22') {
          if (p.temperatureC !== nextEnv.temperatureC || p.humidityPct !== nextEnv.humidityPct) {
            changed = true;
            return { ...p, temperatureC: nextEnv.temperatureC, humidityPct: nextEnv.humidityPct };
          }
        } else if (p.kind === 'mq2') {
          if (p.gasPpm !== nextEnv.gasPpm) {
            changed = true;
            return { ...p, gasPpm: nextEnv.gasPpm };
          }
        } else if (p.kind === 'sound') {
          if (p.soundDb !== nextEnv.soundDb) {
            changed = true;
            return { ...p, soundDb: nextEnv.soundDb };
          }
        } else if (p.kind === 'soil') {
          if (p.moisturePct !== nextEnv.soilMoisturePct) {
            changed = true;
            return { ...p, moisturePct: nextEnv.soilMoisturePct };
          }
        } else if (p.kind === 'bmp280') {
          if (p.temperatureC !== nextEnv.temperatureC) {
            changed = true;
            return { ...p, temperatureC: nextEnv.temperatureC };
          }
        }
        return p;
      });
      return changed ? next : prev;
    });
  }, []);

  const handleUpdateEnv = useCallback(
    (patch: Partial<Omit<LabEnvironmentState, 'activePresetId'>>) => {
      const nextBase: LabEnvironmentState = { ...baseEnvRef.current, ...patch, activePresetId: null };
      baseEnvRef.current = nextBase;
      // If user manually drags a slider while an automated waveform is running on that channel, pause waveform to static
      if (dataManipRef.current.mode !== 'static') {
        setDataManip((prev) => ({ ...prev, mode: 'static' }));
      }
      setEnvState(nextBase);
      syncSensorsToEnvironment(nextBase);
    },
    [syncSensorsToEnvironment],
  );

  const handleApplyEnvPreset = useCallback(
    (preset: EnvironmentPreset) => {
      soundFx.playSwitchClick();
      const next: LabEnvironmentState = { ...preset.values, activePresetId: preset.id };
      baseEnvRef.current = next;
      if (dataManipRef.current.mode !== 'static') {
        setDataManip((prev) => ({ ...prev, mode: 'static' }));
      }
      setEnvState(next);
      syncSensorsToEnvironment(next);
    },
    [syncSensorsToEnvironment],
  );

  const handleUpdateDataManip = useCallback(
    (patch: Partial<DataManipulationConfig>) => {
      soundFx.playSwitchClick();
      setDataManip((prev) => {
        const next: DataManipulationConfig = { ...prev, ...patch };
        if (patch.mode && patch.mode !== prev.mode) {
          manipStartMsRef.current = Date.now();
        }
        // Returning to clean static mode restores the user's exact baseline environment immediately
        if (next.mode === 'static' && next.noisePct === 0) {
          const clean = baseEnvRef.current;
          setEnvState(clean);
          syncSensorsToEnvironment(clean);
        }
        return next;
      });
    },
    [syncSensorsToEnvironment],
  );

  // Zero-load 10 Hz live waveform & sensor noise loop (0 timers when STATIC + 0% noise!)
  useEffect(() => {
    if (!isDataManipLive) return;
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const elapsedSec = (Date.now() - manipStartMsRef.current) / 1000;
      const next = evaluateDynamicEnvironment(baseEnvRef.current, dataManipRef.current, elapsedSec);
      setEnvState(next);
      syncSensorsToEnvironment(next);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [isDataManipLive, syncSensorsToEnvironment]);

  const handleTriggerClap = useCallback(() => {
    soundFx.playClapImpulse();
    if (clapTimerRef.current !== null) {
      window.clearTimeout(clapTimerRef.current);
    } else {
      preClapDbRef.current = envStateRef.current.soundDb;
    }
    setClapActive(true);
    setEnvState((prev) => {
      const next: LabEnvironmentState = { ...prev, soundDb: 104, activePresetId: null };
      syncSensorsToEnvironment(next);
      return next;
    });
    clapTimerRef.current = window.setTimeout(() => {
      clapTimerRef.current = null;
      setClapActive(false);
      const restoreDb = Math.min(preClapDbRef.current, 72);
      setEnvState((prev) => {
        const next: LabEnvironmentState = { ...prev, soundDb: restoreDb };
        syncSensorsToEnvironment(next);
        return next;
      });
    }, 450);
  }, [syncSensorsToEnvironment]);

  useEffect(() => {
    return () => {
      if (clapTimerRef.current !== null) {
        window.clearTimeout(clapTimerRef.current);
      }
    };
  }, []);

  const [compileStatus, setCompileStatus] = useState({
    ok: true,
    message: 'Ready to compile & flash to ATmega328P',
    byteCount: 0,
    hex: '',
    disassembly: [] as string[],
  });

  const runnerRef = useRef<ArduinoUnoRunner | null>(null);
  const espRunnerRef = useRef<Esp32Runner | null>(null);
  const pyRunnerRef = useRef<PythonBoardRunner | null>(null);
  const stmRunnerRef = useRef<Stm32Runner | null>(null);
  const activeBoardRef = useRef<ArduinoBoardType | null>(activeBoard);
  activeBoardRef.current = activeBoard;

  if (!runnerRef.current) {
    const initialCompile = compileArduinoSketch(initialCode);
    const flash = initialCompile.ok ? initialCompile.flash : new Uint16Array(16384);
    runnerRef.current = new ArduinoUnoRunner(flash);
    runnerRef.current.setCircuit([], []);
  }
  const liveLedsRef = useRef<{
    on: number;
    l: number;
    tx: number;
    rx: number;
    rgb?: [number, number, number];
  }>(runnerRef.current.liveLeds);
  const liveExternalLedsRef = useRef(runnerRef.current.liveExternalLeds);
  const liveActuatorsRef = useRef(runnerRef.current.liveActuators);

  const getActiveRunner = useCallback(():
    | ArduinoUnoRunner
    | Esp32Runner
    | PythonBoardRunner
    | Stm32Runner => {
    if (isStm32Board(activeBoardRef.current) && stmRunnerRef.current) {
      return stmRunnerRef.current;
    }
    if (isRaspberryPiBoard(activeBoardRef.current) && pyRunnerRef.current) {
      return pyRunnerRef.current;
    }
    if (isEsp32Board(activeBoardRef.current) && espRunnerRef.current) {
      return espRunnerRef.current;
    }
    return runnerRef.current!;
  }, []);

  const [snapshot, setSnapshot] = useState<CpuSnapshot>(() =>
    runnerRef.current!.getSnapshot(),
  );
  const [scopeSamples, setScopeSamples] = useState<ScopeSample[]>([]);

  useEffect(() => {
    soundFx.enabled = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    runnerRef.current?.setCircuit(wires, parts);
    espRunnerRef.current?.setCircuit(wires, parts);
    pyRunnerRef.current?.setCircuit(wires, parts);
    stmRunnerRef.current?.setCircuit(wires, parts);
  }, [wires, parts]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingWireId) {
          setPendingWireId(null);
        } else if (placeMode !== 'none') {
          setPlaceMode('none');
          setWireMode(true);
        } else {
          setWireMode(false);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') return;
        e.preventDefault();
        setWires((prev) => {
          if (prev.length === 0) return prev;
          soundFx.playWireSnap(false);
          return prev.slice(0, -1);
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingWireId, placeMode]);

  const serialBufferRef = useRef('');
  const serialFlushTimerRef = useRef<number | null>(null);
  const prevActuatorAudioRef = useRef<Record<string, boolean>>({});

  const attachRunnerCallbacks = useCallback(
    (runner: ArduinoUnoRunner | Esp32Runner | PythonBoardRunner | Stm32Runner) => {
    runner.onSerialOutput = (ch) => {
      serialBufferRef.current += ch;
      if (serialFlushTimerRef.current === null) {
        serialFlushTimerRef.current = window.setTimeout(() => {
          const chunk = serialBufferRef.current;
          serialBufferRef.current = '';
          serialFlushTimerRef.current = null;
          setSerialLog((prev) => {
            const next = prev + chunk;
            return next.length > 6000 ? next.slice(-6000) : next;
          });
        }, 32);
      }
    };
    runner.onSnapshot = (snap) => {
      // Trigger realistic relay click & piezo tone audio when driven electrically by code/sensors!
      const prevMap = prevActuatorAudioRef.current;
      for (const [id, st] of Object.entries(runner.liveActuators)) {
        if (st.kind === 'relay') {
          const on = Boolean(st.energized);
          if (prevMap[id] !== undefined && prevMap[id] !== on) {
            soundFx.playRelayClick(on);
          }
          prevMap[id] = on;
        } else if (st.kind === 'buzzer') {
          const on = Boolean(st.powered);
          if (prevMap[id] === false && on) {
            soundFx.playBuzzerTone(st.freqHz ?? 2400, 0.28);
          }
          prevMap[id] = on;
        }
      }
      setSnapshot(snap);
      setScopeSamples([...runner.scopeHistory]);
    };
  }, []);

  // Attach runner listeners on mount
  useEffect(() => {
    const runner = runnerRef.current!;
    const initial = compileArduinoSketch(initialCode);
    if (initial.ok) {
      setCompileStatus({
        ok: true,
        message: 'Sketch compiled · Ready on Arduino Uno',
        byteCount: initial.byteCount,
        hex: initial.hex,
        disassembly: initial.disassemblyPreview,
      });
    }

    attachRunnerCallbacks(runner);
    runner.stop();

    return () => {
      runner.stop();
      espRunnerRef.current?.stop();
      pyRunnerRef.current?.stop();
      stmRunnerRef.current?.stop();
      if (serialFlushTimerRef.current !== null) {
        window.clearTimeout(serialFlushTimerRef.current);
        serialFlushTimerRef.current = null;
      }
    };
  }, [initialCode, attachRunnerCallbacks]);

  const flashCompiledCode = useCallback(
    (
      sourceCode: string,
      label?: string,
      overrideBoard?: ArduinoBoardType,
      overrideCircuit?: { wires: UniversalWire[]; parts: BreadboardPart[] },
    ) => {
      const targetBoard = overrideBoard ?? activeBoardRef.current;
      const effWires = overrideCircuit?.wires ?? wires;
      const effParts = overrideCircuit?.parts ?? parts;

      // ===== GENUINE 3.3V STM32 ARM CORTEX-M3/M4F (HAL + ARDUINO C++) RUNTIME =====
      if (isStm32Board(targetBoard)) {
        const res = compileStm32Sketch(sourceCode, targetBoard);
        if (!res.ok) {
          setCompileStatus((prev) => ({
            ...prev,
            ok: false,
            message: `${res.line ? `Line ${res.line}: ` : ''}${res.error}`,
          }));
          return;
        }
        runnerRef.current?.stop();
        espRunnerRef.current?.stop();
        pyRunnerRef.current?.stop();
        if (!stmRunnerRef.current) {
          stmRunnerRef.current = new Stm32Runner(targetBoard, res.program);
          attachRunnerCallbacks(stmRunnerRef.current);
        } else {
          stmRunnerRef.current.setBoardType(targetBoard, res.program);
        }
        stmRunnerRef.current.setCircuit(effWires, effParts);
        liveLedsRef.current = stmRunnerRef.current.liveLeds;
        liveExternalLedsRef.current = stmRunnerRef.current.liveExternalLeds;
        liveActuatorsRef.current = stmRunnerRef.current.liveActuators;

        setSerialLog('');
        soundFx.playPowerBoot(true);
        stmRunnerRef.current.setUsbPowered(true);
        setUsbConnected(true);
        stmRunnerRef.current.loadProgram(res.program, true);
        const meta = getBoardMeta(targetBoard) as Stm32BoardMeta;
        setCompileStatus({
          ok: true,
          message: label
            ? `Flashed "${label}" · ${meta.clockLabel} (${meta.arch})`
            : `Flashed ${meta.shortName} · ${meta.clockLabel}`,
          byteCount: res.byteCount,
          hex: `; ${meta.name} ARM Thumb Image (${res.byteCount.toLocaleString()} bytes)`,
          disassembly: res.disassemblyPreview,
        });
        return;
      }

      // ===== GENUINE 3.3V RASPBERRY PI MICROPYTHON / PYTHON (GPIOZERO) RUNTIME =====
      if (isRaspberryPiBoard(targetBoard)) {
        const res = compilePythonSketch(sourceCode, targetBoard);
        if (!res.ok) {
          setCompileStatus((prev) => ({
            ...prev,
            ok: false,
            message: `${res.line ? `Line ${res.line}: ` : ''}${res.error}`,
          }));
          return;
        }
        runnerRef.current?.stop();
        espRunnerRef.current?.stop();
        stmRunnerRef.current?.stop();
        if (!pyRunnerRef.current) {
          pyRunnerRef.current = new PythonBoardRunner(targetBoard, res.program);
          attachRunnerCallbacks(pyRunnerRef.current);
        } else {
          pyRunnerRef.current.setBoardType(targetBoard, res.program);
        }
        pyRunnerRef.current.setCircuit(effWires, effParts);
        liveLedsRef.current = pyRunnerRef.current.liveLeds;
        liveExternalLedsRef.current = pyRunnerRef.current.liveExternalLeds;
        liveActuatorsRef.current = pyRunnerRef.current.liveActuators;

        setSerialLog('');
        soundFx.playPowerBoot(true);
        pyRunnerRef.current.setUsbPowered(true);
        setUsbConnected(true);
        pyRunnerRef.current.loadProgram(res.program, true);
        const meta = getBoardMeta(targetBoard) as RaspberryPiBoardMeta;
        const runtimeTag = meta.runtimeKind === 'micropython' ? 'MicroPython' : 'Python 3';
        setCompileStatus({
          ok: true,
          message: label
            ? `Running "${label}" · ${runtimeTag} (${meta.clockLabel})`
            : `Running ${runtimeTag} on ${meta.shortName} · 3.3V`,
          byteCount: res.byteCount,
          hex: `; ${meta.name} ${runtimeTag} Bytecode (${res.byteCount.toLocaleString()} bytes)`,
          disassembly: res.disassemblyPreview,
        });
        return;
      }

      // ===== GENUINE 3.3V ESP32 C++ VM RUNTIME =====
      if (isEsp32Board(targetBoard)) {
        const res = compileEsp32Sketch(sourceCode, targetBoard);
        if (!res.ok) {
          setCompileStatus((prev) => ({
            ...prev,
            ok: false,
            message: `${res.line ? `Line ${res.line}: ` : ''}${res.error}`,
          }));
          return;
        }
        runnerRef.current?.stop();
        pyRunnerRef.current?.stop();
        stmRunnerRef.current?.stop();
        if (!espRunnerRef.current) {
          espRunnerRef.current = new Esp32Runner(targetBoard, res.program);
          attachRunnerCallbacks(espRunnerRef.current);
        } else {
          espRunnerRef.current.setBoardType(targetBoard, res.program);
        }
        espRunnerRef.current.setCircuit(effWires, effParts);
        liveLedsRef.current = espRunnerRef.current.liveLeds;
        liveExternalLedsRef.current = espRunnerRef.current.liveExternalLeds;
        liveActuatorsRef.current = espRunnerRef.current.liveActuators;

        setSerialLog('');
        soundFx.playPowerBoot(true);
        espRunnerRef.current.setUsbPowered(true);
        setUsbConnected(true);
        espRunnerRef.current.loadProgram(res.program, true);
        const meta = getBoardMeta(targetBoard) as Esp32BoardMeta;
        setCompileStatus({
          ok: true,
          message: label
            ? `Flashed "${label}" · 3.3V ${meta.clockLabel}`
            : `Flashed ${meta.shortName} · 3.3V ${meta.clockLabel}`,
          byteCount: res.byteCount,
          hex: `; ESP32 ${meta.arch} Firmware Image (${res.byteCount.toLocaleString()} bytes)`,
          disassembly: res.disassemblyPreview,
        });
        return;
      }

      // ===== GENUINE 5V AVR8JS MACHINE CODE RUNTIME (ARDUINO FAMILY) =====
      const res = compileArduinoSketch(sourceCode);
      if (!res.ok) {
        setCompileStatus((prev) => ({
          ...prev,
          ok: false,
          message: `${res.line ? `Line ${res.line}: ` : ''}${res.error}`,
        }));
        return;
      }
      espRunnerRef.current?.stop();
      pyRunnerRef.current?.stop();
      stmRunnerRef.current?.stop();
      liveLedsRef.current = runnerRef.current!.liveLeds;
      liveExternalLedsRef.current = runnerRef.current!.liveExternalLeds;
      liveActuatorsRef.current = runnerRef.current!.liveActuators;
      setSerialLog('');
      soundFx.playPowerBoot(true);
      runnerRef.current!.setBoardType(targetBoard ?? 'arduino-uno-r3');
      runnerRef.current!.setCircuit(effWires, effParts);
      runnerRef.current!.setUsbPowered(true);
      setUsbConnected(true);
      runnerRef.current!.loadProgram(res.flash, true);
      setCompileStatus({
        ok: true,
        message: label ? `Flashed "${label}"` : 'Compiled & Flashed OK · 16 MHz',
        byteCount: res.byteCount,
        hex: res.hex,
        disassembly: res.disassemblyPreview,
      });
    },
    [attachRunnerCallbacks, wires, parts],
  );

  // Build portable .circuitlab.json snapshot of the entire bench (board + breadboard + parts + wires + code + 3D ENV)
  const buildCurrentProject = useCallback(
    (overrideName?: string): CircuitLabProject => ({
      version: 1,
      app: 'circuitlab-3d',
      id: currentProjectId,
      name: (overrideName ?? projectName).trim() || 'Untitled Circuit',
      savedAt: new Date().toISOString(),
      activeBoard,
      hasBreadboard,
      parts,
      wires,
      code,
      envState,
    }),
    [currentProjectId, projectName, activeBoard, hasBreadboard, parts, wires, code, envState],
  );

  // Crash-safe debounced browser Auto-Save whenever the user builds/wires/codes on the bench
  useEffect(() => {
    if (!activeBoard && !hasBreadboard && parts.length === 0 && wires.length === 0) return;
    const timer = window.setTimeout(() => {
      const draft = buildCurrentProject();
      saveAutosaveDraft(draft);
      setAutosaveDraft(draft);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeBoard, hasBreadboard, parts, wires, code, envState, buildCurrentProject]);

  const handleSaveProjectToBrowser = useCallback(
    (name: string) => {
      soundFx.playWireSnap(true);
      const nextProj = buildCurrentProject(name);
      setProjectName(nextProj.name);
      const updated = saveNamedProject(nextProj);
      setSavedProjects(updated);
      setJustSavedToast(true);
      window.setTimeout(() => setJustSavedToast(false), 1800);
    },
    [buildCurrentProject],
  );

  const handleDeleteSavedProject = useCallback((id: string) => {
    soundFx.playSwitchClick();
    setSavedProjects(deleteSavedProject(id));
  }, []);

  const handleLoadProject = useCallback(
    (project: CircuitLabProject) => {
      soundFx.playPowerBoot(true);
      runnerRef.current?.stop();
      espRunnerRef.current?.stop();
      pyRunnerRef.current?.stop();
      stmRunnerRef.current?.stop();

      activeBoardRef.current = project.activeBoard;
      setActiveBoard(project.activeBoard);
      setHasBreadboard(project.hasBreadboard);
      setParts(project.parts);
      setWires(project.wires);
      setCode(project.code);
      baseEnvRef.current = project.envState;
      setDataManip(DEFAULT_DATA_MANIPULATION);
      setEnvState(project.envState);
      setProjectName(project.name);
      setCurrentProjectId(project.id);
      setEmptyPromptDismissed(true);
      setSelectedPinId(null);
      setSelectedPartId(null);
      setPendingWireId(null);
      setWireMode(true);
      setPlaceMode('none');
      setSerialLog('');

      if (project.activeBoard) {
        setUsbConnected(true);
        const sketchToRun = project.code.trim()
          ? project.code
          : getBoardMeta(project.activeBoard).starterSketch;
        flashCompiledCode(sketchToRun, project.name, project.activeBoard, {
          wires: project.wires,
          parts: project.parts,
        });
      }
    },
    [flashCompiledCode],
  );

  // Add component via Drag-and-Drop onto 3D ESD mat OR clicking + ADD / + DROP in PARTS drawer
  const handleAddComponent = useCallback(
    (kind: DraggablePartKind) => {
      if (isAnyBoardId(kind)) {
        const boardId = kind as ArduinoBoardType;
        const meta = getBoardMeta(boardId);
        const validPinIds = new Set(meta.pins.map((p) => p.id));
        activeBoardRef.current = boardId;
        setActiveBoard(boardId);
        setSelectedPinId(null);
        setPendingWireId(null);

        // Keep breadboard wires & any board wires whose pin IDs also exist on the new board!
        const nextWires = wires.filter(
          (w) =>
            (w.fromId.startsWith('BB:') || validPinIds.has(w.fromId)) &&
            (w.toId.startsWith('BB:') || validPinIds.has(w.toId)),
        );
        setWires(nextWires);
        setUsbConnected(true);

        if (isStm32Board(boardId)) {
          const stmMeta = meta as Stm32BoardMeta;
          setActivePresetId('custom');
          setCode(stmMeta.starterSketch);
          setWatchedPins(stmMeta.defaultWatchedPins);
          flashCompiledCode(stmMeta.starterSketch, `${stmMeta.shortName} Boot`, boardId);
        } else if (isRaspberryPiBoard(boardId)) {
          const piMeta = meta as RaspberryPiBoardMeta;
          setActivePresetId('custom');
          setCode(piMeta.starterSketch);
          setWatchedPins(piMeta.defaultWatchedPins);
          flashCompiledCode(piMeta.starterSketch, `${piMeta.shortName} Boot`, boardId);
        } else if (isEsp32Board(boardId)) {
          const espMeta = meta as Esp32BoardMeta;
          setActivePresetId('custom');
          setCode(espMeta.starterSketch);
          setWatchedPins(espMeta.defaultWatchedPins);
          flashCompiledCode(espMeta.starterSketch, `${espMeta.shortName} Boot`, boardId);
        } else {
          espRunnerRef.current?.stop();
          pyRunnerRef.current?.stop();
          stmRunnerRef.current?.stop();
          runnerRef.current?.setBoardType(boardId);
          runnerRef.current?.setCircuit(nextWires, parts);
          const wasOtherFamily =
            isEsp32Board(activeBoard) ||
            isRaspberryPiBoard(activeBoard) ||
            isStm32Board(activeBoard);
          const nextCode =
            activePresetId === 'custom' || wasOtherFamily ? meta.starterSketch : code;
          if (activePresetId === 'custom' || wasOtherFamily) {
            setActivePresetId('custom');
            setCode(meta.starterSketch);
          }
          setWatchedPins(['D13', 'D9', 'D10', 'D11']);
          flashCompiledCode(nextCode, `${meta.name} Boot`, boardId);
        }
        return;
      }

      if (kind === 'breadboard') {
        if (!hasBreadboard) {
          setHasBreadboard(true);
          soundFx.playWireSnap(true);
        }
        return;
      }

      // Auto-mount the 400-tie breadboard if the user drops an LED, Resistor, or Pushbutton first!
      if (!hasBreadboard) {
        setHasBreadboard(true);
      }

      setParts((prev) => {
        if (kind === 'led') {
          const col = findFreeBreadboardColumn(prev, 2, 'bot');
          const part: BreadboardPart = {
            id: `led-${Date.now()}`,
            kind: 'led',
            color: newLedColor,
            anodeHoleId: `BB:h${col}`,
            cathodeHoleId: `BB:h${col + 2}`,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'resistor') {
          const col = findFreeBreadboardColumn(prev, 1, 'both');
          const part: BreadboardPart = {
            id: `res-${Date.now()}`,
            kind: 'resistor',
            ohms: newResistorOhms,
            holeAId: `BB:e${col}`,
            holeBId: `BB:f${col}`,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'potentiometer') {
          const col = findFreeBreadboardColumn(prev, 2, 'top');
          const part: BreadboardPart = {
            id: `pot-${Date.now()}`,
            kind: 'potentiometer',
            col,
            totalOhms: 10000,
            position: 0.5,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'ldr') {
          const col = findFreeBreadboardColumn(prev, 2, 'bot');
          const part: BreadboardPart = {
            id: `ldr-${Date.now()}`,
            kind: 'ldr',
            holeAId: `BB:g${col}`,
            holeBId: `BB:g${col + 2}`,
            lightLevel: Number((envStateRef.current.lightPct / 100).toFixed(2)),
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'pir') {
          const col = findFreeBreadboardColumn(prev, 3, 'top');
          const part: BreadboardPart = {
            id: `pir-${Date.now()}`,
            kind: 'pir',
            col,
            motionDetected: false,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'ultrasonic') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `us-${Date.now()}`,
            kind: 'ultrasonic',
            col: Math.min(26, col),
            distanceCm: 45,
            pingActive: false,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'dht22') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `dht-${Date.now()}`,
            kind: 'dht22',
            col: Math.min(26, col),
            temperatureC: envStateRef.current.temperatureC,
            humidityPct: envStateRef.current.humidityPct,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'mq2') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `mq2-${Date.now()}`,
            kind: 'mq2',
            col: Math.min(26, col),
            gasPpm: envStateRef.current.gasPpm,
            thresholdPpm: 300,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'mpu6050') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `mpu-${Date.now()}`,
            kind: 'mpu6050',
            col: Math.min(26, col),
            pitchDeg: 0,
            rollDeg: 0,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'soil') {
          const col = findFreeBreadboardColumn(prev, 3, 'top');
          const part: BreadboardPart = {
            id: `soil-${Date.now()}`,
            kind: 'soil',
            col: Math.min(27, col),
            moisturePct: envStateRef.current.soilMoisturePct,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'sound') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `snd-${Date.now()}`,
            kind: 'sound',
            col: Math.min(26, col),
            soundDb: envStateRef.current.soundDb,
            thresholdDb: 75,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'ir') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `ir-${Date.now()}`,
            kind: 'ir',
            col: Math.min(26, col),
            reflectancePct: 18,
            thresholdPct: 50,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'bmp280') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `bmp-${Date.now()}`,
            kind: 'bmp280',
            col: Math.min(26, col),
            pressureHpa: 1013.25,
            temperatureC: envStateRef.current.temperatureC,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'servo') {
          const col = findFreeBreadboardColumn(prev, 5, 'top');
          const part: BreadboardPart = {
            id: `srv-${Date.now()}`,
            kind: 'servo',
            col: Math.min(25, Math.max(3, col)),
            angleDeg: 90,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'buzzer') {
          const col = findFreeBreadboardColumn(prev, 3, 'bot');
          const part: BreadboardPart = {
            id: `buz-${Date.now()}`,
            kind: 'buzzer',
            holePosId: `BB:g${col}`,
            holeNegId: `BB:g${col + 2}`,
            freqHz: 2400,
            manualTest: false,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'relay') {
          const col = findFreeBreadboardColumn(prev, 4, 'both');
          const part: BreadboardPart = {
            id: `rel-${Date.now()}`,
            kind: 'relay',
            col: Math.min(26, Math.max(3, col)),
            manualEnergized: false,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'oled') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `oled-${Date.now()}`,
            kind: 'oled',
            col: Math.min(26, col),
            line1: 'CIRCUITLAB 3D',
            line2: 'OLED READY 0x3C',
            previewOn: true,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'sevenseg') {
          const col = findFreeBreadboardColumn(prev, 4, 'top');
          const part: BreadboardPart = {
            id: `seg-${Date.now()}`,
            kind: 'sevenseg',
            col: Math.min(26, col),
            digit: 8,
            dp: true,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        if (kind === 'neopixel') {
          const col = findFreeBreadboardColumn(prev, 6, 'bot');
          const part: BreadboardPart = {
            id: `neo-${Date.now()}`,
            kind: 'neopixel',
            col: Math.min(24, Math.max(15, col)),
            mode: 'rainbow',
            colorHex: '#38BDF8',
            brightness: 0.9,
          };
          setSelectedPartId(part.id);
          setSelectedPinId(null);
          return [...prev, part];
        }
        const col = findFreeBreadboardColumn(prev, 2, 'both');
        const part: BreadboardPart = {
          id: `btn-${Date.now()}`,
          kind: 'button',
          col,
          pressed: false,
        };
        setSelectedPartId(part.id);
        setSelectedPinId(null);
        return [...prev, part];
      });
      soundFx.playWireSnap(true);
    },
    [activeBoard, activePresetId, hasBreadboard, code, wires, parts, newLedColor, newResistorOhms, flashCompiledCode],
  );

  const handleRemoveArduino = () => {
    soundFx.playPowerBoot(false);
    runnerRef.current?.stop();
    espRunnerRef.current?.stop();
    pyRunnerRef.current?.stop();
    stmRunnerRef.current?.stop();
    activeBoardRef.current = null;
    setActiveBoard(null);
    setSelectedPinId(null);
    setPendingWireId(null);
    setWires((prev) => prev.filter((w) => w.fromId.startsWith('BB:') && w.toId.startsWith('BB:')));
  };

  const handleRemoveBreadboard = () => {
    soundFx.playWireSnap(false);
    setHasBreadboard(false);
    setParts([]);
    setSelectedPartId(null);
    setPlaceMode('none');
    setPendingWireId(null);
    setWires((prev) =>
      prev.filter((w) => !w.fromId.startsWith('BB:') && !w.toId.startsWith('BB:')),
    );
  };

  const handleSelectPreset = (preset: SketchPreset) => {
    soundFx.playSwitchClick();
    setActivePresetId(preset.id);
    setCode(preset.code);
    setWatchedPins(preset.watchedPins);
    if (hasArduino) {
      flashCompiledCode(preset.code, preset.name);
    }
  };

  const handleLoadBlankSketch = () => {
    soundFx.playSwitchClick();
    setActivePresetId('custom');
    setCode(activeBoardMeta ? activeBoardMeta.starterSketch : BLANK_SANDBOX_SKETCH);
  };

  const handleLoadHex = (hexText: string) => {
    try {
      const { flash, byteCount } = parseIntelHex(hexText);
      setSerialLog('');
      soundFx.playPowerBoot(true);
      runnerRef.current!.loadProgram(flash, true);
      setCompileStatus({
        ok: true,
        message: `Loaded raw Intel .HEX (${byteCount} B)`,
        byteCount,
        hex: hexText,
        disassembly: ['; Raw Intel HEX binary loaded directly into ATmega328P Flash'],
      });
    } catch (err: unknown) {
      const e = err as Error;
      setCompileStatus((prev) => ({
        ...prev,
        ok: false,
        message: `HEX Error: ${e.message}`,
      }));
    }
  };

  const handleToggleUsb = () => {
    if (!hasArduino) return;
    const next = !usbConnected;
    setUsbConnected(next);
    soundFx.playPowerBoot(next);
    if (next) {
      setSerialLog('');
    } else {
      // Cutting board power immediately releases any manually latched buzzer/relay test states
      setParts((prev) =>
        prev.map((p) => {
          if (p.kind === 'buzzer' && p.manualTest) return { ...p, manualTest: false };
          if (p.kind === 'relay' && p.manualEnergized) return { ...p, manualEnergized: false };
          return p;
        }),
      );
    }
    getActiveRunner().setUsbPowered(next);
  };

  const handleToggleRun = () => {
    if (!hasArduino) return;
    soundFx.playSwitchClick();
    const runner = getActiveRunner();
    if (runner.isRunning()) runner.stop();
    else runner.start();
  };

  const handleReset = () => {
    if (!hasArduino) return;
    soundFx.playSwitchClick();
    setSerialLog('');
    getActiveRunner().reset();
  };

  const handleStep = () => {
    if (!hasArduino) return;
    soundFx.playSwitchClick();
    const runner = getActiveRunner();
    if (runner.isRunning()) runner.stop();
    runner.stepOneInstruction();
  };

  const handleTogglePinInput = (pinId: string) => {
    soundFx.playSwitchClick();
    const current = snapshot.pins[pinId]?.forcedInput ?? false;
    getActiveRunner().setForcedDigitalInput(pinId, !current);
  };

  const handleWireEndpoint = (endpointId: string) => {
    if (!pendingWireId) {
      soundFx.playSwitchClick();
      if (autoWireColor) {
        setWireColor(suggestWireColor(endpointId, wires.length));
      }
      setPendingWireId(endpointId);
    } else if (pendingWireId === endpointId) {
      setPendingWireId(null);
    } else {
      const exists = wires.some(
        (w) =>
          (w.fromId === pendingWireId && w.toId === endpointId) ||
          (w.fromId === endpointId && w.toId === pendingWireId),
      );
      if (!exists) {
        const finalColor = autoWireColor
          ? suggestWireColor(
              pendingWireId.toUpperCase().includes('5V') ||
                pendingWireId.toUpperCase().includes('3V3') ||
                pendingWireId.toUpperCase().includes('GND') ||
                pendingWireId.includes('top+') ||
                pendingWireId.includes('top-') ||
                pendingWireId.includes('bot+') ||
                pendingWireId.includes('bot-')
                ? pendingWireId
                : endpointId,
              wires.length,
            )
          : wireColor;
        setWires((prev) => [
          ...prev,
          {
            id: `w-${Date.now()}`,
            fromId: pendingWireId,
            toId: endpointId,
            color: finalColor,
          },
        ]);
        soundFx.playWireSnap(true);
      }
      setPendingWireId(null);
    }
  };

  const handleArduinoPinClick = (pinId: string) => {
    // 1-Click Direct Wiring whenever not placing a breadboard component!
    if (wireMode || placeMode === 'none') {
      if (!wireMode) setWireMode(true);
      handleWireEndpoint(pinId);
      return;
    }
    setSelectedPartId(null);
    setSelectedPinId(pinId);
    const live = snapshot.pins[pinId];
    const spec = activeBoardPins.find((p) => p.id === pinId);
    if (
      (spec?.avrPort || spec?.gpioNum !== undefined) &&
      (live?.mode === 'INPUT' || live?.mode === 'INPUT_PULLUP' || live?.mode === 'INPUT_PULLDOWN')
    ) {
      handleTogglePinInput(pinId);
    } else {
      soundFx.playSwitchClick();
    }
  };

  const handleBreadboardHoleClick = (holeId: string) => {
    // 1-Click Direct Wiring whenever not actively placing a component!
    if (placeMode === 'none') {
      if (!wireMode) setWireMode(true);
      handleWireEndpoint(holeId);
      return;
    }

    const hole = BREADBOARD_HOLE_MAP.get(holeId);
    if (!hole) return;

    if (placeMode === 'led') {
      const isMain = !hole.row.startsWith('top') && !hole.row.startsWith('bot');
      const row = isMain ? hole.row : 'h';
      const col = isMain ? Math.min(28, hole.col) : Math.min(28, Math.max(2, hole.col));
      const newPart: BreadboardPart = {
        id: `led-${Date.now()}`,
        kind: 'led',
        color: newLedColor,
        anodeHoleId: `BB:${row}${col}`,
        cathodeHoleId: `BB:${row}${col + 2}`,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'resistor') {
      const col = Math.min(30, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `res-${Date.now()}`,
        kind: 'resistor',
        ohms: newResistorOhms,
        holeAId: `BB:e${col}`,
        holeBId: `BB:f${col}`,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'button') {
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `btn-${Date.now()}`,
        kind: 'button',
        col,
        pressed: false,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'potentiometer') {
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `pot-${Date.now()}`,
        kind: 'potentiometer',
        col,
        totalOhms: 10000,
        position: 0.5,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'ldr') {
      const isMain = !hole.row.startsWith('top') && !hole.row.startsWith('bot');
      const row = isMain ? hole.row : 'g';
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `ldr-${Date.now()}`,
        kind: 'ldr',
        holeAId: `BB:${row}${col}`,
        holeBId: `BB:${row}${col + 2}`,
        lightLevel: 0.5,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'pir') {
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `pir-${Date.now()}`,
        kind: 'pir',
        col,
        motionDetected: false,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'ultrasonic') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `us-${Date.now()}`,
        kind: 'ultrasonic',
        col,
        distanceCm: 45,
        pingActive: false,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'dht22') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `dht-${Date.now()}`,
        kind: 'dht22',
        col,
        temperatureC: 24.5,
        humidityPct: 52,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'mq2') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `mq2-${Date.now()}`,
        kind: 'mq2',
        col,
        gasPpm: 120,
        thresholdPpm: 300,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'mpu6050') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `mpu-${Date.now()}`,
        kind: 'mpu6050',
        col,
        pitchDeg: 0,
        rollDeg: 0,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'soil') {
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `soil-${Date.now()}`,
        kind: 'soil',
        col,
        moisturePct: 48,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'sound') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `snd-${Date.now()}`,
        kind: 'sound',
        col,
        soundDb: envStateRef.current.soundDb,
        thresholdDb: 75,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'ir') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `ir-${Date.now()}`,
        kind: 'ir',
        col,
        reflectancePct: 18,
        thresholdPct: 50,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'bmp280') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `bmp-${Date.now()}`,
        kind: 'bmp280',
        col,
        pressureHpa: 1013.25,
        temperatureC: envStateRef.current.temperatureC,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'servo') {
      const col = Math.min(27, Math.max(2, hole.col));
      const newPart: BreadboardPart = { id: `srv-${Date.now()}`, kind: 'servo', col, angleDeg: 90 };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'buzzer') {
      const isMain = !hole.row.startsWith('top') && !hole.row.startsWith('bot');
      const row = isMain ? hole.row : 'g';
      const col = Math.min(28, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `buz-${Date.now()}`,
        kind: 'buzzer',
        holePosId: `BB:${row}${col}`,
        holeNegId: `BB:${row}${col + 2}`,
        freqHz: 2400,
        manualTest: false,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'relay') {
      const col = Math.min(27, Math.max(2, hole.col));
      const newPart: BreadboardPart = {
        id: `rel-${Date.now()}`,
        kind: 'relay',
        col,
        manualEnergized: false,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'oled') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `oled-${Date.now()}`,
        kind: 'oled',
        col,
        line1: 'CIRCUITLAB 3D',
        line2: 'OLED READY 0x3C',
        previewOn: true,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'sevenseg') {
      const col = Math.min(27, Math.max(1, hole.col));
      const newPart: BreadboardPart = {
        id: `seg-${Date.now()}`,
        kind: 'sevenseg',
        col,
        digit: 8,
        dp: true,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }

    if (placeMode === 'neopixel') {
      const col = Math.min(24, Math.max(5, hole.col));
      const newPart: BreadboardPart = {
        id: `neo-${Date.now()}`,
        kind: 'neopixel',
        col,
        mode: 'rainbow',
        colorHex: '#38BDF8',
        brightness: 0.9,
      };
      setParts((prev) => [...prev, newPart]);
      setSelectedPartId(newPart.id);
      setSelectedPinId(null);
      soundFx.playWireSnap(true);
      return;
    }
  };

  const handleRemoveWire = (id: string) => {
    soundFx.playWireSnap(false);
    setWires((prev) => prev.filter((w) => w.id !== id));
  };

  const handleButtonPressChange = (id: string, pressed: boolean) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'button' ? { ...p, pressed } : p)),
    );
  };

  const handleToggleButtonLatch = (id: string) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) =>
        p.id === id && p.kind === 'button' ? { ...p, latched: !p.latched } : p,
      ),
    );
  };

  const handleUpdateResistorOhms = (id: string, ohms: number) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'resistor' ? { ...p, ohms } : p)),
    );
  };

  const handleUpdateLedColor = (id: string, color: LedColorName) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'led' ? { ...p, color } : p)),
    );
  };

  const handleUpdatePotPosition = (id: string, position: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'potentiometer' ? { ...p, position } : p)),
    );
  };

  const handleUpdateLdrLight = (id: string, lightLevel: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'ldr' ? { ...p, lightLevel } : p)),
    );
  };

  const handleTogglePirMotion = (id: string) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) =>
        p.id === id && p.kind === 'pir' ? { ...p, motionDetected: !p.motionDetected } : p,
      ),
    );
  };

  const handleUpdateUltrasonicDistance = (id: string, distanceCm: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'ultrasonic' ? { ...p, distanceCm } : p)),
    );
  };

  const handleToggleUltrasonicPing = (id: string) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) =>
        p.id === id && p.kind === 'ultrasonic' ? { ...p, pingActive: !p.pingActive } : p,
      ),
    );
  };

  const handleUpdateDht22 = (
    id: string,
    patch: { temperatureC?: number; humidityPct?: number },
  ) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'dht22' ? { ...p, ...patch } : p)),
    );
  };

  const handleUpdateMq2Gas = (id: string, gasPpm: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'mq2' ? { ...p, gasPpm } : p)),
    );
  };

  const handleUpdateMpu6050 = (
    id: string,
    patch: { pitchDeg?: number; rollDeg?: number },
  ) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'mpu6050' ? { ...p, ...patch } : p)),
    );
  };

  const handleUpdateSoilMoisture = (id: string, moisturePct: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'soil' ? { ...p, moisturePct } : p)),
    );
  };

  const handleUpdateSoundDb = (id: string, soundDb: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'sound' ? { ...p, soundDb } : p)),
    );
  };

  const handleUpdateIrReflectance = (id: string, reflectancePct: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'ir' ? { ...p, reflectancePct } : p)),
    );
  };

  const handleToggleIrObstacle = (id: string) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) =>
        p.id === id && p.kind === 'ir'
          ? { ...p, reflectancePct: p.reflectancePct >= p.thresholdPct ? 12 : 88 }
          : p,
      ),
    );
  };

  const handleUpdateBmp280 = (
    id: string,
    patch: { pressureHpa?: number; temperatureC?: number },
  ) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'bmp280' ? { ...p, ...patch } : p)),
    );
  };

  const handleUpdateServoAngle = (id: string, angleDeg: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'servo' ? { ...p, angleDeg } : p)),
    );
  };

  const handleTriggerBuzzerTest = (id: string) => {
    setParts((prev) =>
      prev.map((p) => {
        if (p.id === id && p.kind === 'buzzer') {
          const next = !p.manualTest;
          if (next) soundFx.playBuzzerTone(p.freqHz, 0.24);
          return { ...p, manualTest: next };
        }
        return p;
      }),
    );
  };

  const handleUpdateBuzzerFreq = (id: string, freqHz: number) => {
    soundFx.playBuzzerTone(freqHz, 0.14);
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'buzzer' ? { ...p, freqHz } : p)),
    );
  };

  const handleToggleRelay = (id: string) => {
    setParts((prev) =>
      prev.map((p) => {
        if (p.id === id && p.kind === 'relay') {
          const next = !p.manualEnergized;
          soundFx.playRelayClick(next);
          return { ...p, manualEnergized: next };
        }
        return p;
      }),
    );
  };

  const handleUpdateOled = (
    id: string,
    patch: { line1?: string; line2?: string; previewOn?: boolean },
  ) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'oled' ? { ...p, ...patch } : p)),
    );
  };

  const handleUpdateSevenSeg = (id: string, patch: { digit?: number; dp?: boolean }) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'sevenseg' ? { ...p, ...patch } : p)),
    );
  };

  const handleStepSevenSeg = (id: string) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'sevenseg' ? { ...p, digit: (p.digit + 1) % 10 } : p)),
    );
  };

  const handleUpdateNeoPixel = (
    id: string,
    patch: { mode?: NeoPixelMode; colorHex?: string; brightness?: number },
  ) => {
    soundFx.playSwitchClick();
    setParts((prev) =>
      prev.map((p) => (p.id === id && p.kind === 'neopixel' ? { ...p, ...patch } : p)),
    );
  };

  const handleDeletePart = (id: string) => {
    soundFx.playWireSnap(false);
    setParts((prev) => prev.filter((p) => p.id !== id));
    if (selectedPartId === id) setSelectedPartId(null);
  };

  const handleLoadDemoCircuit = () => {
    const fresh = createStarterCircuit();
    espRunnerRef.current?.stop();
    pyRunnerRef.current?.stop();
    stmRunnerRef.current?.stop();
    activeBoardRef.current = 'arduino-uno-r3';
    setActiveBoard('arduino-uno-r3');
    runnerRef.current?.setBoardType('arduino-uno-r3');
    setHasBreadboard(true);
    setParts(fresh.parts);
    setWires(fresh.wires);
    setSelectedPartId(null);
    setPendingWireId(null);
    const demoPreset = SKETCH_PRESETS[0];
    setActivePresetId(demoPreset.id);
    setCode(demoPreset.code);
    setWatchedPins(demoPreset.watchedPins);
    flashCompiledCode(demoPreset.code, demoPreset.name, 'arduino-uno-r3');
  };

  const handleClearBench = () => {
    runnerRef.current?.stop();
    espRunnerRef.current?.stop();
    pyRunnerRef.current?.stop();
    stmRunnerRef.current?.stop();
    activeBoardRef.current = null;
    setActiveBoard(null);
    setHasBreadboard(false);
    setParts([]);
    setWires([]);
    setSelectedPartId(null);
    setSelectedPinId(null);
    setPendingWireId(null);
    setWireMode(false);
    setPlaceMode('none');
    setEmptyPromptDismissed(false);
    soundFx.playWireSnap(false);
  };

  const handleStartCustomProject = () => {
    soundFx.playSwitchClick();
    setEmptyPromptDismissed(true);
    setConsoleOpen(true);
    setActiveTab('parts');
  };

  const handleAnalogVoltageChange = (ch: number, voltage: number) => {
    getActiveRunner().setAnalogInputVoltage(ch, voltage);
  };

  const handleCameraPreset = (preset: CameraPresetKey) => {
    soundFx.playSwitchClick();
    setCameraPreset(preset);
    setCameraTrigger((n) => n + 1);
  };

  // HTML5 Drag & Drop handlers on the 3D ESD Workbench canvas container
  const handleCanvasDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleCanvasDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragOver(false);
    }
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const kind = (e.dataTransfer.getData('application/x-circuitlab-part') ||
      e.dataTransfer.getData('text/plain')) as DraggablePartKind;
    if (
      isAnyBoardId(kind) ||
      kind === 'breadboard' ||
      kind === 'led' ||
      kind === 'resistor' ||
      kind === 'button' ||
      kind === 'potentiometer' ||
      kind === 'ldr' ||
      kind === 'pir' ||
      kind === 'ultrasonic' ||
      kind === 'dht22' ||
      kind === 'mq2' ||
      kind === 'mpu6050' ||
      kind === 'soil' ||
      kind === 'sound' ||
      kind === 'ir' ||
      kind === 'bmp280' ||
      kind === 'servo' ||
      kind === 'buzzer' ||
      kind === 'relay' ||
      kind === 'oled' ||
      kind === 'sevenseg' ||
      kind === 'neopixel'
    ) {
      handleAddComponent(kind);
    }
  };

  const clockHz = isStm32Board(activeBoard)
    ? (activeBoardMeta as Stm32BoardMeta).clockHz
    : isRaspberryPiBoard(activeBoard)
      ? activeBoard === 'raspberry-pi-5'
        ? 2_400_000_000
        : activeBoard === 'raspberry-pi-4b'
          ? 1_800_000_000
          : activeBoard === 'raspberry-pi-zero-2w'
            ? 1_000_000_000
            : 133_000_000
      : isEsp32Board(activeBoard)
        ? activeBoardMeta?.clockLabel.startsWith('160')
          ? 160_000_000
          : 240_000_000
        : activeBoard === 'arduino-uno-r4-wifi'
          ? 48_000_000
          : 16_000_000;
  const elapsedSec = (snapshot.cycles / clockHz).toFixed(2);
  const selectedPart = selectedPartId ? parts.find((p) => p.id === selectedPartId) ?? null : null;
  const hoveredUnoPin =
    hasArduino && hoveredEndpointId && !hoveredEndpointId.startsWith('BB:')
      ? activeBoardPins.find((p) => p.id === hoveredEndpointId) ?? null
      : null;
  const hoveredBbHole =
    hasBreadboard && hoveredEndpointId && hoveredEndpointId.startsWith('BB:')
      ? BREADBOARD_HOLE_MAP.get(hoveredEndpointId) ?? null
      : null;
  const inspectedUnoPin =
    hoveredUnoPin ??
    (hasArduino && selectedPinId
      ? activeBoardPins.find((p) => p.id === selectedPinId) ?? null
      : null);
  const inspectedUnoLive = inspectedUnoPin ? snapshot.pins[inspectedUnoPin.id] ?? null : null;
  const overcurrentLed = Object.values(liveExternalLedsRef.current).find((st) => st.overcurrent);
  const benchIsEmpty = !hasArduino && !hasBreadboard;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#ECEAE4] text-[#14171A]">
      {/* ==================== WORKBENCH TOP HARDWARE TRANSPORT BAR ==================== */}
      <header className="hw-chassis z-20 flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-[#14171A]/15 px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hw-key flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-[#14171A]"
            title="Back to Home"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">HOME</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('components')}
            className="hw-key hidden shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono-tech text-[10.5px] font-bold uppercase tracking-wider text-[#007D84] md:flex"
            title="Browse Pinout Atlas"
          >
            <Boxes className="h-3.5 w-3.5" />
            <span>COMPONENTS</span>
          </button>

          <div className="hidden h-5 w-px bg-[#14171A]/12 sm:block" />

          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#14171A] text-[#F6F5F1] shadow-sm">
              <Cpu className="h-4 w-4 text-[#00B2BC]" />
            </div>
            <div className="leading-tight">
              <div className="whitespace-nowrap font-display text-[13.5px] font-bold tracking-[-0.02em] text-[#14171A]">
                CIRCUITLAB <span className="text-[#007D84]">3D</span>
              </div>
              <div className="hidden whitespace-nowrap font-mono-tech text-[9px] font-semibold uppercase tracking-[0.14em] text-[#586069] xl:block">
                {benchIsEmpty
                  ? 'PERFORM · EMPTY ESD SANDBOX'
                  : `PERFORM · ${[activeBoardMeta?.shortName ?? null, hasBreadboard ? 'BREADBOARD' : null]
                      .filter(Boolean)
                      .join(' + ')}`}
              </div>
            </div>
          </div>

          {/* Live MCU Clock Status Well (shown only once an Arduino MCU is placed!) */}
          {hasArduino && (
            <div className="hw-well ml-1 hidden shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 py-1 font-mono-tech text-[11px] text-[#E6EEF2] lg:flex">
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: !usbConnected
                      ? '#64748B'
                      : snapshot.running
                        ? '#22E57A'
                        : '#F59E0B',
                    boxShadow: !usbConnected
                      ? 'none'
                      : snapshot.running
                        ? '0 0 8px #22E57A'
                        : '0 0 6px #F59E0B',
                  }}
                />
                <span className="text-[10px] font-bold tracking-wider">
                  {!usbConnected ? 'NO PWR' : snapshot.running ? 'RUN' : 'HALT'}
                </span>
              </span>
              <span className="text-[#5C6974]">|</span>
              <span className="text-[#9EE8F0]">{elapsedSec}s</span>
              <span className="text-[#5C6974]">|</span>
              <span className="text-[#B6C2CC]">
                {(snapshot.cycles / 1_000_000).toFixed(1)}M CYC
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Dynamic MCU Transport Controls (unlocked when Arduino Uno is on the bench!) */}
          {hasArduino ? (
            <>
              <button
                type="button"
                onClick={handleToggleUsb}
                className={`hw-key flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-bold tracking-wider ${
                  usbConnected ? 'text-[#006F76]' : 'text-[#7A848E]'
                }`}
              >
                <Power
                  className={`h-3.5 w-3.5 ${usbConnected ? 'text-[#0F9D58]' : 'text-[#88929B]'}`}
                />
                <span className="hidden sm:inline">{usbConnected ? 'USB 5V' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleRun}
                disabled={!usbConnected}
                className={`${
                  snapshot.running ? 'hw-key text-[#14171A]' : 'hw-key-accent'
                } flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono-tech text-[11px] font-bold tracking-wider disabled:opacity-45`}
              >
                {snapshot.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{snapshot.running ? 'PAUSE' : 'RUN'}</span>
              </button>

              <button
                type="button"
                onClick={handleStep}
                disabled={!usbConnected}
                className="hw-key hidden items-center gap-1 rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold text-[#14171A] disabled:opacity-45 sm:flex"
              >
                <StepForward className="h-3.5 w-3.5" />
                <span>STEP</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={!usbConnected}
                className="hw-key flex items-center gap-1 rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold text-[#14171A] disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">RESET</span>
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-1.5 rounded-md border border-[#14171A]/12 bg-[#F6F5F1] px-2.5 py-1 font-mono-tech text-[10px] font-semibold text-[#586069] sm:flex">
              <Boxes className="h-3.5 w-3.5 text-[#007D84]" />
              <span>DROP COMPONENTS FROM PARTS DRAWER →</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.playSwitchClick();
              setSavedProjects(listSavedProjects());
              setAutosaveDraft(loadAutosaveDraft());
              setProjectsOpen(true);
            }}
            title="Save, Load, Export or Share your experiment (.circuitlab.json)"
            className="hw-key flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-bold tracking-wider text-[#14171A]"
          >
            <FolderOpen
              className={`h-3.5 w-3.5 ${justSavedToast ? 'text-[#0F9D58]' : 'text-[#007D84]'}`}
            />
            <span>{justSavedToast ? 'SAVED!' : 'SAVE / LOAD'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playSwitchClick();
              setEnvOpen((v) => !v);
            }}
            title="Toggle 3D Room Environment & Data Manipulation Controller"
            className={`${
              envOpen ? 'hw-key-accent' : 'hw-key text-[#14171A]'
            } flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-bold tracking-wider`}
          >
            {envState.lightPct < 25 ? (
              <Moon className="h-3.5 w-3.5 text-[#38BDF8]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#D97706]" />
            )}
            <span>ENV</span>
            {isDataManipLive && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#22E57A]" title="Live Waveform / Noise Active" />
            )}
            <span className="hidden text-[10px] opacity-75 md:inline">
              {Math.round(envState.lightPct)}%
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="hw-key hidden items-center justify-center rounded-md p-1.5 text-[#4B535B] sm:flex"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <div className="mx-0.5 h-5 w-px bg-[#14171A]/15" />

          <button
            type="button"
            onClick={() => {
              soundFx.playSwitchClick();
              setConsoleOpen((v) => !v);
            }}
            className="hw-key flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold text-[#14171A]"
          >
            {consoleOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
            <span className="hidden xl:inline">{consoleOpen ? 'HIDE PANEL' : 'PARTS & CODE'}</span>
          </button>
        </div>
      </header>

      {/* ==================== MAIN SPLIT WORKBENCH ==================== */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main
          className="relative min-w-0 flex-1"
          onDragOver={handleCanvasDragOver}
          onDragLeave={handleCanvasDragLeave}
          onDrop={handleCanvasDrop}
          onContextMenu={(e) => {
            if (pendingWireId) {
              e.preventDefault();
              setPendingWireId(null);
            }
          }}
        >
          <WorkbenchScene
            activeBoard={activeBoard}
            hasBreadboard={hasBreadboard}
            isDragOver={isDragOver}
            envState={envState}
            snapshot={snapshot}
            liveLedsRef={liveLedsRef}
            liveExternalLedsRef={liveExternalLedsRef}
            liveActuatorsRef={liveActuatorsRef}
            usbConnected={usbConnected}
            wires={wires}
            parts={parts}
            wireMode={wireMode}
            placeMode={placeMode}
            wireColor={wireColor}
            pendingWireId={pendingWireId}
            hoveredWireId={hoveredWire?.id ?? null}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            selectedPinId={selectedPinId}
            selectedPartId={selectedPartId}
            hoveredEndpointId={hoveredEndpointId}
            showPinProbes={showPinProbes}
            onEndpointClick={handleArduinoPinClick}
            onBreadboardHoleClick={handleBreadboardHoleClick}
            onClearSelection={() => {
              setSelectedPinId(null);
              setSelectedPartId(null);
              setPendingWireId(null);
            }}
            onHoverEndpoint={setHoveredEndpointId}
            onHoverWire={setHoveredWire}
            onRemoveWire={handleRemoveWire}
            onSelectPart={(p) => {
              soundFx.playSwitchClick();
              setSelectedPartId(p.id);
              setSelectedPinId(null);
            }}
            onButtonPressChange={handleButtonPressChange}
            onTogglePirMotion={handleTogglePirMotion}
            onToggleUltrasonicPing={handleToggleUltrasonicPing}
            onToggleIrObstacle={handleToggleIrObstacle}
            onTriggerBuzzerTest={handleTriggerBuzzerTest}
            onToggleRelay={handleToggleRelay}
            onStepSevenSeg={handleStepSevenSeg}
            onHardwareReset={handleReset}
            onToggleUsb={handleToggleUsb}
            onStm32KeyChange={(pressed) => {
              soundFx.playSwitchClick();
              stmRunnerRef.current?.setUserKeyPressed(pressed);
            }}
          />

          {/* Live 3D Room Environment & Data Manipulation Control Deck (toggled from top-bar ENV button!) */}
          {envOpen && (
            <EnvironmentControlDeck
              env={envState}
              dataManip={dataManip}
              parts={parts}
              clapActive={clapActive}
              onUpdateEnv={handleUpdateEnv}
              onUpdateDataManip={handleUpdateDataManip}
              onApplyPreset={handleApplyEnvPreset}
              onTriggerClap={handleTriggerClap}
              onClose={() => setEnvOpen(false)}
            />
          )}

          {/* Clean Empty-Bench Onboarding Overlay (disappears on Custom Project or as soon as ANY component is dropped!) */}
          {benchIsEmpty && !emptyPromptDismissed && !isDragOver && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="pointer-events-auto max-w-lg rounded-xl border border-[#7CECF2]/25 bg-[#10161C]/88 p-5 text-center text-[#E6EEF2] shadow-2xl backdrop-blur-md">
                <div className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.18em] text-[#7CECF2]">
                  EMPTY 3D ESD WORKBENCH
                </div>
                <h2 className="mt-1.5 font-display text-[19px] font-bold text-white">
                  Build your circuit from scratch.
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#A8B8C4]">
                  Drag components from the <strong className="text-white">PARTS</strong> panel on
                  the right onto this mat (or click <strong className="text-white">+ ADD</strong>).
                  Features like wiring, resistance controls, and the Arduino C++ code block unlock
                  automatically based on what you place.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 font-mono-tech text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      handleAddComponent('arduino-uno-r3');
                      handleAddComponent('breadboard');
                    }}
                    className="rounded-md bg-[#007D84] px-3.5 py-2 font-bold text-white transition-colors hover:bg-[#00949C]"
                  >
                    + ADD UNO R3 &amp; BREADBOARD
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDemoCircuit}
                    className="rounded-md border border-white/20 bg-white/5 px-3 py-2 font-semibold text-[#C8D6E0] transition-colors hover:bg-white/10"
                  >
                    LOAD EXAMPLE CIRCUIT
                  </button>
                  <button
                    type="button"
                    onClick={handleStartCustomProject}
                    className="rounded-md border border-[#E85D2A]/70 bg-[#E85D2A]/18 px-3.5 py-2 font-bold text-[#FFD5C4] transition-colors hover:bg-[#E85D2A] hover:text-white"
                  >
                    CUSTOM PROJECT
                  </button>
                  {autosaveDraft && (
                    <button
                      type="button"
                      onClick={() => handleLoadProject(autosaveDraft)}
                      className="rounded-md border border-[#7CECF2]/55 bg-[#0E3148]/85 px-3.5 py-2 font-bold text-[#7CECF2] transition-colors hover:bg-[#144766] hover:text-white"
                    >
                      RESTORE LAST DRAFT
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Top Floating Bar: Dynamic LED Status + Guided Lab Checklist + Context-Aware Wiring/Part Toolbar */}
          <div className="pointer-events-none absolute left-3.5 right-3.5 top-3.5 flex flex-wrap items-start justify-between gap-2">
            <div className="flex max-w-[330px] flex-col gap-1.5">
              {hasArduino && (
                <div className="pointer-events-auto flex w-fit items-center gap-3 rounded-lg border border-white/12 bg-[#12161A]/86 px-3 py-1.5 font-mono-tech text-[10.5px] text-[#DCE6EC] shadow-xl backdrop-blur-md">
                  {[
                    { label: 'ON', color: '#22E57A', val: snapshot.ledOn ? 1 : 0 },
                    {
                      label: isStm32Board(activeBoard)
                        ? 'PC13 (LOW=ON)'
                        : isRaspberryPiBoard(activeBoard)
                          ? `ACT (${(activeBoardMeta as RaspberryPiBoardMeta).onboardLedPinId})`
                          : isEsp32Board(activeBoard)
                            ? `${(activeBoardMeta as Esp32BoardMeta).hasRgbNeoPixel ? 'RGB' : activeBoard === 'esp32-cam' ? 'FLASH' : 'LED'} (${(activeBoardMeta as Esp32BoardMeta).onboardLedPinId})`
                            : 'L (D13)',
                      color: isStm32Board(activeBoard)
                        ? activeBoard === 'stm32-black-pill'
                          ? '#38BDF8'
                          : '#22E57A'
                        : isRaspberryPiBoard(activeBoard)
                          ? '#22E57A'
                          : isEsp32Board(activeBoard)
                            ? activeBoard === 'esp32-cam'
                              ? '#FFF8E1'
                              : '#38BDF8'
                            : '#FF9B1A',
                      val: snapshot.ledL,
                    },
                    { label: 'TX', color: '#FF9B1A', val: snapshot.ledTx },
                    { label: 'RX', color: '#FF9B1A', val: snapshot.ledRx },
                  ].map((led) => (
                    <div key={led.label} className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full transition-all duration-75"
                        style={{
                          backgroundColor: led.val > 0.08 ? led.color : '#333A42',
                          boxShadow:
                            led.val > 0.08
                              ? `0 0 ${Math.round(4 + led.val * 10)}px ${led.color}`
                              : 'none',
                        }}
                      />
                      <span className="font-semibold tracking-wider">{led.label}</span>
                    </div>
                  ))}
                </div>
              )}

              {overcurrentLed && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-red-400/55 bg-red-950/90 px-3 py-1.5 font-mono-tech text-[10.5px] font-semibold text-red-200 shadow-xl backdrop-blur-md">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                  <span>
                    LED OVERCURRENT ({overcurrentLed.currentMa}mA) · ADD 220Ω RESISTOR!
                  </span>
                </div>
              )}

              {snapshot.hardwareWarnings && snapshot.hardwareWarnings.length > 0 && (
                <div className="pointer-events-auto flex items-start gap-2 rounded-lg border border-red-400/75 bg-red-950/95 px-3 py-2 font-mono-tech text-[10.5px] font-bold leading-snug text-red-100 shadow-2xl backdrop-blur-md">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                  <div className="space-y-1">
                    {snapshot.hardwareWarnings.map((w, i) => (
                      <div key={i}>{w}</div>
                    ))}
                  </div>
                </div>
              )}

              {isStm32Board(activeBoard) && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#60A5FA]/45 bg-[#0A1933]/90 px-3 py-1 font-mono-tech text-[10px] font-semibold text-[#93C5FD] shadow-xl backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#3B82F6] shadow-[0_0_8px_#3B82F6]" />
                  <span>
                    {(activeBoardMeta as Stm32BoardMeta).arch.toUpperCase()} · 3.3V + 5V-FT PINS
                  </span>
                </div>
              )}

              {isRaspberryPiBoard(activeBoard) && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#22E57A]/45 bg-[#0A2214]/90 px-3 py-1 font-mono-tech text-[10px] font-semibold text-[#7EF4B0] shadow-xl backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#22E57A] shadow-[0_0_8px_#22E57A]" />
                  <span>
                    {(activeBoardMeta as RaspberryPiBoardMeta).runtimeKind === 'micropython'
                      ? 'MICROPYTHON · RP2040 · 3.3V LOGIC'
                      : 'PYTHON 3 (GPIOZERO) · STRICT 3.3V (NO ADC)'}
                  </span>
                </div>
              )}

              {snapshot.wifiConnected && isEsp32Board(activeBoard) && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#38BDF8]/45 bg-[#0A2233]/90 px-3 py-1 font-mono-tech text-[10px] font-semibold text-[#7CECF2] shadow-xl backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
                  <span>
                    WI-FI ONLINE · {snapshot.wifiIp} · 3.3V LOGIC
                  </span>
                </div>
              )}

              {snapshot.hardwareWarnings && snapshot.hardwareWarnings.length > 0 && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-400/55 bg-amber-950/90 px-3 py-1.5 font-mono-tech text-[10px] font-semibold text-amber-200 shadow-xl backdrop-blur-md">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{snapshot.hardwareWarnings[0]}</span>
                </div>
              )}

              {/* Instant 1-Click Remove Chips on the 3D Viewport (always visible even when CODE/SCOPE/PINS is open!) */}
              {(activeBoardMeta || hasBreadboard) && (
                <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                  {activeBoardMeta && (
                    <button
                      type="button"
                      onClick={handleRemoveArduino}
                      className="group inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#12161A]/86 px-2.5 py-1 font-mono-tech text-[9.5px] font-bold text-[#DCE6EC] shadow-lg backdrop-blur-md transition-colors hover:border-red-400/65 hover:bg-red-950/90 hover:text-red-200"
                      title={`Remove ${activeBoardMeta.name} from 3D bench`}
                    >
                      <span>{activeBoardMeta.shortName}</span>
                      <X className="h-3 w-3 text-[#88949E] group-hover:text-red-300" />
                    </button>
                  )}
                  {hasBreadboard && (
                    <button
                      type="button"
                      onClick={handleRemoveBreadboard}
                      className="group inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#12161A]/86 px-2.5 py-1 font-mono-tech text-[9.5px] font-bold text-[#DCE6EC] shadow-lg backdrop-blur-md transition-colors hover:border-red-400/65 hover:bg-red-950/90 hover:text-red-200"
                      title="Remove 400-Tie Breadboard from 3D bench"
                    >
                      <span>BREADBOARD</span>
                      <X className="h-3 w-3 text-[#88949E] group-hover:text-red-300" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Dynamic 3D Wiring & Placement Toolbar (unlocks as boards are placed!) */}
            {(hasArduino || hasBreadboard) && (
              <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/12 bg-[#12161A]/90 p-1 shadow-xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSwitchClick();
                      setWireMode((v) => !v);
                      setPlaceMode('none');
                      setPendingWireId(null);
                    }}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono-tech text-[10.5px] font-bold tracking-wider transition-colors ${
                      wireMode ? 'bg-[#E85D2A] text-white' : 'text-[#DCE6EC] hover:bg-white/10'
                    }`}
                  >
                    <Cable className="h-3.5 w-3.5" />
                    <span>{wireMode ? (pendingWireId ? 'PICK END' : 'WIRE ON') : 'WIRE'}</span>
                  </button>

                  {hasBreadboard && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playSwitchClick();
                          setWireMode(false);
                          setPendingWireId(null);
                          setPlaceMode((m) => (m === 'led' ? 'none' : 'led'));
                        }}
                        className={`flex items-center gap-1 rounded-md px-2 py-1 font-mono-tech text-[10.5px] font-bold tracking-wider transition-colors ${
                          placeMode === 'led'
                            ? 'bg-[#008991] text-white'
                            : 'text-[#DCE6EC] hover:bg-white/10'
                        }`}
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        <span>+ LED</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playSwitchClick();
                          setWireMode(false);
                          setPendingWireId(null);
                          setPlaceMode((m) => (m === 'resistor' ? 'none' : 'resistor'));
                        }}
                        className={`flex items-center gap-1 rounded-md px-2 py-1 font-mono-tech text-[10.5px] font-bold tracking-wider transition-colors ${
                          placeMode === 'resistor'
                            ? 'bg-[#008991] text-white'
                            : 'text-[#DCE6EC] hover:bg-white/10'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>+ RES</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playSwitchClick();
                          setWireMode(false);
                          setPendingWireId(null);
                          setPlaceMode((m) => (m === 'button' ? 'none' : 'button'));
                        }}
                        className={`flex items-center gap-1 rounded-md px-2 py-1 font-mono-tech text-[10.5px] font-bold tracking-wider transition-colors ${
                          placeMode === 'button'
                            ? 'bg-[#008991] text-white'
                            : 'text-[#DCE6EC] hover:bg-white/10'
                        }`}
                      >
                        <CircleDot className="h-3.5 w-3.5" />
                        <span>+ BTN</span>
                      </button>
                    </>
                  )}

                  <div className="mx-0.5 h-4 w-px bg-white/15" />

                  <button
                    type="button"
                    disabled={wires.length === 0}
                    onClick={() => {
                      if (wires.length === 0) return;
                      soundFx.playWireSnap(false);
                      setWires((prev) => prev.slice(0, -1));
                    }}
                    className="rounded-md p-1.5 text-[#98A6B0] hover:bg-white/10 hover:text-white disabled:opacity-35"
                    title="Undo last wire (Ctrl+Z)"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleClearBench}
                    className="rounded-md p-1.5 text-[#98A6B0] hover:bg-white/10 hover:text-red-400"
                    title="Clear entire ESD bench"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {wireMode && (
                  <div className="flex items-center gap-1.5 rounded-md border border-white/12 bg-[#12161A]/90 px-2.5 py-1 font-mono-tech text-[10px] text-[#B8C6D0] backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => setAutoWireColor((v) => !v)}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition-colors ${
                        autoWireColor
                          ? 'bg-[#007D84] text-white'
                          : 'bg-white/10 text-[#98A6B0] hover:text-white'
                      }`}
                      title="Auto-pick Red for 5V/3.3V, Black for GND, vivid colors for signals"
                    >
                      AUTO
                    </button>
                    {WIRE_PALETTE.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setAutoWireColor(false);
                          setWireColor(c);
                        }}
                        className={`h-3.5 w-3.5 rounded-full transition-transform ${
                          !autoWireColor && wireColor === c
                            ? 'scale-125 ring-2 ring-white'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <span className="ml-1 text-[#7E8D98]">CLICK ANY 2 PINS</span>
                  </div>
                )}

                {pendingWireId && (
                  <div className="flex items-center gap-2 rounded-md border border-[#38BDF8]/65 bg-[#0A1F2E]/95 px-2.5 py-1 font-mono-tech text-[10px] font-bold text-[#E0F2FE] shadow-xl backdrop-blur-md">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: wireColor }}
                    />
                    <span>
                      FROM {pendingWireId.replace('BB:', '').toUpperCase()} → CLICK TARGET PIN
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingWireId(null)}
                      className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] text-white hover:bg-red-500/70"
                    >
                      ESC
                    </button>
                  </div>
                )}

                {placeMode === 'led' && (
                  <div className="flex items-center gap-1.5 rounded-md border border-white/12 bg-[#12161A]/90 px-2.5 py-1 font-mono-tech text-[10px] text-[#B8C6D0] backdrop-blur-md">
                    <span>CLICK BREADBOARD ROW · LED:</span>
                    {LED_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewLedColor(c)}
                        className={`h-3.5 w-3.5 rounded-full transition-transform ${
                          newLedColor === c
                            ? 'scale-125 ring-2 ring-white'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: LED_COLOR_SPECS[c].hex }}
                      />
                    ))}
                  </div>
                )}

                {placeMode === 'resistor' && (
                  <div className="flex items-center gap-1 rounded-md border border-white/12 bg-[#12161A]/90 px-2.5 py-1 font-mono-tech text-[10px] text-[#B8C6D0] backdrop-blur-md">
                    <span>CLICK BREADBOARD COL · Ω:</span>
                    {RESISTOR_VALUES.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setNewResistorOhms(val)}
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          newResistorOhms === val ? 'bg-[#E85D2A] text-white' : 'hover:bg-white/10'
                        }`}
                      >
                        {formatOhms(val)}
                      </button>
                    ))}
                  </div>
                )}

                {placeMode === 'button' && (
                  <div className="rounded-md border border-white/12 bg-[#12161A]/90 px-2.5 py-1 font-mono-tech text-[10px] text-[#7CECF2] backdrop-blur-md">
                    CLICK ANY BREADBOARD COLUMN TO PLACE 4-PIN TACTILE SWITCH
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Rock-Steady Bottom-Left Telemetry / Selected Part Card */}
          {hoveredWire ? (
            <div className="pointer-events-none absolute bottom-14 left-3.5 z-10 flex items-center gap-2.5 rounded-lg border border-red-400/45 bg-[#12161A]/94 px-3 py-2 font-mono-tech text-[11px] text-[#E6EEF2] shadow-2xl backdrop-blur-md">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: hoveredWire.color }} />
              <span className="font-bold text-white">
                WIRE {hoveredWire.fromId.replace('BB:', '')} ↔ {hoveredWire.toId.replace('BB:', '')}
              </span>
              <span className="text-red-300">· CLICK WIRE TO UNPLUG</span>
            </div>
          ) : selectedPart && !hoveredEndpointId ? (
            <div className="absolute bottom-14 left-3.5 z-10 w-[295px] rounded-lg border border-white/15 bg-[#12161A]/94 p-3 font-mono-tech text-[11px] text-[#E6EEF2] shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="font-display text-[13px] font-bold text-white">
                  {selectedPart.kind === 'led'
                    ? `5mm LED (${LED_COLOR_SPECS[selectedPart.color].label})`
                    : selectedPart.kind === 'resistor'
                      ? `Axial Resistor (${formatOhms(selectedPart.ohms)})`
                      : selectedPart.kind === 'potentiometer'
                        ? `10kΩ Potentiometer (Col ${selectedPart.col}–${selectedPart.col + 2})`
                        : selectedPart.kind === 'ldr'
                          ? `LDR Light Sensor (${formatOhms(computeLdrOhms(selectedPart.lightLevel))})`
                          : selectedPart.kind === 'pir'
                            ? `HC-SR501 PIR Motion (Col ${selectedPart.col}–${selectedPart.col + 2})`
                            : selectedPart.kind === 'ultrasonic'
                              ? `HC-SR04 Ultrasonic (Col ${selectedPart.col}–${selectedPart.col + 3})`
                              : selectedPart.kind === 'dht22'
                                ? `DHT22 Temp/RH (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                : selectedPart.kind === 'mq2'
                                  ? `MQ-2 Gas/Smoke (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                  : selectedPart.kind === 'mpu6050'
                                    ? `MPU-6050 6-Axis IMU (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                    : selectedPart.kind === 'soil'
                                      ? `Soil Moisture v1.2 (Col ${selectedPart.col}–${selectedPart.col + 2})`
                                      : selectedPart.kind === 'sound'
                                        ? `KY-037 Sound/Mic (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                        : selectedPart.kind === 'ir'
                                          ? `TCRT5000 IR Obstacle (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                          : selectedPart.kind === 'bmp280'
                                            ? `GY-BMP280 Barometer (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                            : selectedPart.kind === 'servo'
                                          ? `SG90 Micro Servo (Col ${selectedPart.col}–${selectedPart.col + 2})`
                                          : selectedPart.kind === 'buzzer'
                                            ? `Active Piezo Buzzer (${selectedPart.freqHz} Hz)`
                                            : selectedPart.kind === 'relay'
                                              ? `5V Relay Module (Col ${selectedPart.col}–${selectedPart.col + 2})`
                                              : selectedPart.kind === 'oled'
                                                ? `SSD1306 0.96" OLED (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                                : selectedPart.kind === 'sevenseg'
                                                  ? `7-Segment Display (Col ${selectedPart.col}–${selectedPart.col + 3})`
                                                  : selectedPart.kind === 'neopixel'
                                                    ? `WS2812B 8× RGB Strip (Col ${selectedPart.col}–${selectedPart.col + 2})`
                                                    : `Tactile Pushbutton (Col ${selectedPart.col}–${selectedPart.col + 2})`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPartId(null)}
                  className="text-[#7E8C97] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {selectedPart.kind === 'led' &&
                (() => {
                  const st = liveExternalLedsRef.current[selectedPart.id];
                  return (
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="text-[#9AA8B2]">
                          A: {st?.anodeV.toFixed(2) ?? '0.00'}V · K:{' '}
                          {st?.cathodeV.toFixed(2) ?? '0.00'}V
                        </span>
                        <span
                          className={`font-bold ${
                            st?.overcurrent
                              ? 'text-red-400'
                              : (st?.currentMa ?? 0) > 0.5
                                ? 'text-[#22E57A]'
                                : 'text-[#8896A2]'
                          }`}
                        >
                          {st?.currentMa.toFixed(1) ?? '0.0'} mA
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-white/10 pt-2">
                        <div className="flex items-center gap-1.5">
                          {LED_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => handleUpdateLedColor(selectedPart.id, c)}
                              className={`h-4 w-4 rounded-full ${
                                selectedPart.color === c
                                  ? 'ring-2 ring-white'
                                  : 'opacity-70 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: LED_COLOR_SPECS[c].hex }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePart(selectedPart.id)}
                          className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                        >
                          REMOVE
                        </button>
                      </div>
                    </div>
                  );
                })()}

              {selectedPart.kind === 'resistor' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Terminals: {selectedPart.holeAId.replace('BB:', '')} ↔{' '}
                    {selectedPart.holeBId.replace('BB:', '')}
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div className="flex items-center gap-1">
                      {RESISTOR_VALUES.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleUpdateResistorOhms(selectedPart.id, val)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            selectedPart.ohms === val
                              ? 'bg-[#E85D2A] text-white'
                              : 'bg-white/10 text-[#C6D2DC] hover:bg-white/20'
                          }`}
                        >
                          {formatOhms(val)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'button' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Hold button cap in 3D for momentary press, or latch closed below.
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleButtonLatch(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.latched
                          ? 'bg-[#22E57A] text-[#092414]'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.latched ? 'LATCHED (CLOSED)' : 'LATCH CLOSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'potentiometer' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC) · a{selectedPart.col + 1} (WIPER) · a
                    {selectedPart.col + 2} (GND)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedPart.position}
                      onChange={(e) =>
                        handleUpdatePotPosition(selectedPart.id, parseFloat(e.target.value))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                    />
                    <span className="font-bold text-[#7CECF2]">
                      {Math.round(selectedPart.position * 100)}%
                    </span>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'ldr' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Leads: {selectedPart.holeAId.replace('BB:', '')} ↔{' '}
                    {selectedPart.holeBId.replace('BB:', '')} · Live:{' '}
                    <strong className="text-[#FDE047]">
                      {formatOhms(computeLdrOhms(selectedPart.lightLevel))}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-[#8896A2]">DARK</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={selectedPart.lightLevel}
                      onChange={(e) =>
                        handleUpdateLdrLight(selectedPart.id, parseFloat(e.target.value))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#FACC15]"
                    />
                    <span className="text-[9px] font-bold text-[#FDE047]">SUN</span>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'pir' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC 3.3–5V) · a{selectedPart.col + 1} (OUT 3.3V) · a
                    {selectedPart.col + 2} (GND)
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePirMotion(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.motionDetected
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.motionDetected ? 'MOTION ACTIVE (3.3V)' : 'TRIGGER MOTION'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'ultrasonic' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC 5V) · a{selectedPart.col + 1} (TRIG) · a
                    {selectedPart.col + 2} (ECHO 5V) · a{selectedPart.col + 3} (GND)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={2}
                      max={400}
                      step={1}
                      value={selectedPart.distanceCm}
                      onChange={(e) =>
                        handleUpdateUltrasonicDistance(
                          selectedPart.id,
                          parseInt(e.target.value, 10),
                        )
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                    />
                    <span className="font-bold text-[#7CECF2]">
                      {selectedPart.distanceCm}cm ({computeUltrasonicEchoUs(selectedPart.distanceCm)}
                      µs)
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleUltrasonicPing(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.pingActive
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.pingActive ? 'ECHO ACTIVE (5V)' : 'TEST SONAR PING'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'dht22' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC) · a{selectedPart.col + 1} (DATA 1-Wire) · a
                    {selectedPart.col + 2} (NC) · a{selectedPart.col + 3} (GND)
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-8 text-[9px] text-[#8896A2]">TEMP</span>
                      <input
                        type="range"
                        min={-40}
                        max={80}
                        step={0.5}
                        value={selectedPart.temperatureC}
                        onChange={(e) =>
                          handleUpdateDht22(selectedPart.id, {
                            temperatureC: parseFloat(e.target.value),
                          })
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#14B8A6]"
                      />
                      <span className="w-12 text-right font-bold text-[#5EEAD4]">
                        {selectedPart.temperatureC.toFixed(1)}°C
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-8 text-[9px] text-[#8896A2]">RH</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={selectedPart.humidityPct}
                        onChange={(e) =>
                          handleUpdateDht22(selectedPart.id, {
                            humidityPct: parseInt(e.target.value, 10),
                          })
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                      />
                      <span className="w-12 text-right font-bold text-[#7CECF2]">
                        {selectedPart.humidityPct}%
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'mq2' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC 5V) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (DO) · a{selectedPart.col + 3} (AO)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      step={10}
                      value={selectedPart.gasPpm}
                      onChange={(e) =>
                        handleUpdateMq2Gas(selectedPart.id, parseInt(e.target.value, 10))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#F97316]"
                    />
                    <span className="font-bold text-[#FDBA74]">
                      {selectedPart.gasPpm}ppm ({computeMq2AnalogVolts(selectedPart.gasPpm).toFixed(2)}V)
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[9.5px] font-bold ${
                        selectedPart.gasPpm >= selectedPart.thresholdPpm
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-[#16A34A]/25 text-[#86EFAC]'
                      }`}
                    >
                      {selectedPart.gasPpm >= selectedPart.thresholdPpm
                        ? 'DO: LOW (ALARM!)'
                        : 'DO: HIGH (CLEAN AIR)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'mpu6050' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (SCL) · a{selectedPart.col + 3} (SDA)
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[9px] text-[#8896A2]">PITCH</span>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={1}
                        value={selectedPart.pitchDeg}
                        onChange={(e) =>
                          handleUpdateMpu6050(selectedPart.id, {
                            pitchDeg: parseInt(e.target.value, 10),
                          })
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                      />
                      <span className="w-10 text-right font-bold text-[#7CECF2]">
                        {selectedPart.pitchDeg}°
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[9px] text-[#8896A2]">ROLL</span>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={1}
                        value={selectedPart.rollDeg}
                        onChange={(e) =>
                          handleUpdateMpu6050(selectedPart.id, {
                            rollDeg: parseInt(e.target.value, 10),
                          })
                        }
                        className="h-1.5 flex-1 cursor-pointer accent-[#F97316]"
                      />
                      <span className="w-10 text-right font-bold text-[#FDBA74]">
                        {selectedPart.rollDeg}°
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'soil' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC 3.3–5V) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (AOUT)
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-[#FBBF24]">DRY</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={selectedPart.moisturePct}
                      onChange={(e) =>
                        handleUpdateSoilMoisture(selectedPart.id, parseInt(e.target.value, 10))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                    />
                    <span className="font-bold text-[#7CECF2]">
                      {selectedPart.moisturePct}% (
                      {computeSoilMoistureVolts(selectedPart.moisturePct).toFixed(2)}V)
                    </span>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'sound' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (AO) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (VCC) · a{selectedPart.col + 3} (DO)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={30}
                      max={110}
                      step={1}
                      value={selectedPart.soundDb}
                      onChange={(e) =>
                        handleUpdateSoundDb(selectedPart.id, parseInt(e.target.value, 10))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#F43F5E]"
                    />
                    <span className="font-bold text-[#FDA4AF]">
                      {selectedPart.soundDb}dB (
                      {computeSoundAnalogVolts(selectedPart.soundDb).toFixed(2)}V)
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSoundDb(
                          selectedPart.id,
                          selectedPart.soundDb >= selectedPart.thresholdDb ? 42 : 92,
                        )
                      }
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.soundDb >= selectedPart.thresholdDb
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.soundDb >= selectedPart.thresholdDb
                        ? 'DO: HIGH (CLAP!)'
                        : 'SIMULATE CLAP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'ir' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (DO Active-LOW) · a{selectedPart.col + 3} (AO)
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-[#94A3B8]">BLK</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={selectedPart.reflectancePct}
                      onChange={(e) =>
                        handleUpdateIrReflectance(selectedPart.id, parseInt(e.target.value, 10))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#A855F7]"
                    />
                    <span className="font-bold text-[#D8B4FE]">
                      {selectedPart.reflectancePct}% (
                      {computeIrAnalogVolts(selectedPart.reflectancePct).toFixed(2)}V)
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleIrObstacle(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.reflectancePct >= selectedPart.thresholdPct
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.reflectancePct >= selectedPart.thresholdPct
                        ? 'DO: LOW (OBSTACLE!)'
                        : 'PLACE OBSTACLE'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'bmp280' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (VCC) · a{selectedPart.col + 1} (GND) · a
                    {selectedPart.col + 2} (SCL) · a{selectedPart.col + 3} (SDA) · I²C 0x76
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={850}
                      max={1080}
                      step={0.5}
                      value={selectedPart.pressureHpa}
                      onChange={(e) =>
                        handleUpdateBmp280(selectedPart.id, {
                          pressureHpa: parseFloat(e.target.value),
                        })
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#A78BFA]"
                    />
                    <span className="font-bold text-[#DDD6FE]">
                      {selectedPart.pressureHpa.toFixed(1)} hPa ·{' '}
                      {computeBmp280AltitudeM(selectedPart.pressureHpa)}m
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <span className="text-[10px] text-[#9AA8B2]">
                      Temp: <strong className="text-white">{selectedPart.temperatureC.toFixed(1)}°C</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'servo' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col} (SIG PWM) · a{selectedPart.col + 1} (5V) · a
                    {selectedPart.col + 2} (GND)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={1}
                      value={selectedPart.angleDeg}
                      onChange={(e) =>
                        handleUpdateServoAngle(selectedPart.id, parseInt(e.target.value, 10))
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-[#38BDF8]"
                    />
                    <span className="font-bold text-[#7CECF2]">{selectedPart.angleDeg}°</span>
                  </div>
                  <div className="flex justify-end border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'buzzer' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Leads: {selectedPart.holePosId.replace('BB:', '')} (+) ·{' '}
                    {selectedPart.holeNegId.replace('BB:', '')} (−)
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleTriggerBuzzerTest(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.manualTest
                          ? 'bg-[#F59E0B] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.manualTest ? 'BEEP ACTIVE' : 'TEST BEEP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'relay' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Coil: a{selectedPart.col}:V · a{selectedPart.col + 1}:G · a
                    {selectedPart.col + 2}:IN | Switch: j{selectedPart.col}:NO · j
                    {selectedPart.col + 1}:COM · j{selectedPart.col + 2}:NC
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleToggleRelay(selectedPart.id)}
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.manualEnergized
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.manualEnergized ? 'COIL ON (COM↔NO)' : 'ENERGIZE COIL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'oled' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col}:GND · a{selectedPart.col + 1}:VCC · a
                    {selectedPart.col + 2}:SCL · a{selectedPart.col + 3}:SDA (0x3C)
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateOled(selectedPart.id, { previewOn: !selectedPart.previewOn })
                      }
                      className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                        selectedPart.previewOn
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {selectedPart.previewOn ? 'SCREEN ON' : 'SCREEN OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'sevenseg' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: a{selectedPart.col}:B0 · a{selectedPart.col + 1}:B1 · a
                    {selectedPart.col + 2}:B2 · a{selectedPart.col + 3}:GND
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleStepSevenSeg(selectedPart.id)}
                      className="rounded bg-[#EF4444] px-2.5 py-1 text-[10px] font-bold text-white"
                    >
                      DIGIT: {selectedPart.digit} (NEXT)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}

              {selectedPart.kind === 'neopixel' && (
                <div className="mt-2 space-y-2">
                  <div className="text-[10px] text-[#9AA8B2]">
                    Pins: j{selectedPart.col}:5V · j{selectedPart.col + 1}:DIN · j
                    {selectedPart.col + 2}:GND
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div className="flex items-center gap-1">
                      {(['rainbow', 'chase', 'solid', 'off'] as NeoPixelMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleUpdateNeoPixel(selectedPart.id, { mode: m })}
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            selectedPart.mode === m
                              ? 'bg-[#7C3AED] text-white'
                              : 'bg-white/10 text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePart(selectedPart.id)}
                      className="rounded bg-red-500/20 px-2 py-1 text-[9.5px] font-bold text-red-300 hover:bg-red-500/35"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : hoveredBbHole ? (
            (() => {
              const sharedParts = describePartsOnBreadboardNet(hoveredBbHole.netId, parts);
              return (
                <div className="pointer-events-none absolute bottom-14 left-3.5 z-10 rounded-lg border border-white/15 bg-[#12161A]/95 px-3 py-2 font-mono-tech text-[11px] text-[#E6EEF2] shadow-2xl backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-[12.5px] font-bold text-white">
                      {hoveredBbHole.label}
                    </span>
                    <span className="rounded bg-[#007D84]/35 px-1.5 py-0.5 text-[9.5px] font-bold text-[#7CECF2]">
                      {hoveredBbHole.id.replace('BB:', '').toUpperCase()}
                    </span>
                  </div>
                  {sharedParts.length > 0 ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold text-[#22E57A]">
                      <span>SHARED COLUMN:</span>
                      <span>{sharedParts.join(' · ')}</span>
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[10px] text-[#8FA0AC]">
                      {hoveredBbHole.row.endsWith('+')
                        ? 'Red (+) Power Rail · connects whole row'
                        : hoveredBbHole.row.endsWith('-')
                          ? 'Blue (-) Ground Rail · connects whole row'
                          : 'Empty 5-hole strip'}
                    </div>
                  )}
                  <div className="mt-0.5 text-[9.5px] text-[#9AA8B2]">
                    {placeMode !== 'none'
                      ? `Click to snap ${placeMode.toUpperCase()} into this column`
                      : pendingWireId
                        ? `Click to connect ${pendingWireId.replace('BB:', '')} ↔ ${hoveredBbHole.id.replace('BB:', '')}`
                        : 'Click to start a 3D jumper wire'}
                  </div>
                </div>
              );
            })()
          ) : inspectedUnoPin && inspectedUnoLive ? (
            <div className="absolute bottom-14 left-3.5 z-10 w-[285px] rounded-lg border border-white/15 bg-[#12161A]/94 p-3 font-mono-tech text-[11px] text-[#E6EEF2] shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-display text-[13px] font-bold text-white">
                    {inspectedUnoPin.label}
                  </span>
                  <span className="rounded bg-[#007D84]/35 px-1.5 py-0.5 text-[9.5px] font-bold text-[#7CECF2]">
                    {inspectedUnoLive.isPwmActive
                      ? `PWM ${Math.round((inspectedUnoLive.pwmDuty / 255) * 100)}%`
                      : inspectedUnoLive.mode}
                  </span>
                </div>
                {selectedPinId && !hoveredEndpointId && (
                  <button
                    type="button"
                    onClick={() => setSelectedPinId(null)}
                    className="text-[#7E8C97] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-1 text-[10px] leading-snug text-[#9AA8B2]">
                {inspectedUnoPin.description}
              </p>
              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
                <span className="text-[12px] font-bold text-[#FF9B1A]">
                  {inspectedUnoLive.voltage.toFixed(2)}V
                </span>
                <div className="flex items-center gap-1.5">
                  {wireMode ? (
                    <span className="text-[9.5px] font-bold text-[#38BDF8]">
                      {pendingWireId ? 'CLICK TO FINISH WIRE' : 'CLICK TO START WIRE'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setWireMode(true);
                        setPendingWireId(inspectedUnoPin.id);
                      }}
                      className="rounded bg-white/10 px-2 py-1 text-[9.5px] font-bold text-white hover:bg-[#E85D2A]"
                    >
                      WIRE FROM PIN
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* Bottom-Left Context Hint Bar */}
          {benchIsEmpty && emptyPromptDismissed ? (
            <div className="pointer-events-none absolute bottom-3.5 left-3.5 flex items-center gap-2 rounded-lg border border-[#7CECF2]/25 bg-[#12161A]/85 px-3 py-1.5 font-mono-tech text-[10px] text-[#B8C6D0] backdrop-blur-md">
              <span className="font-bold text-[#7CECF2]">CUSTOM PROJECT</span>
              <span className="text-white/25">·</span>
              <span>DRAG OR CLICK ANY COMPONENT FROM THE PARTS PANEL →</span>
            </div>
          ) : !benchIsEmpty ? (
            <div className="pointer-events-none absolute bottom-3.5 left-3.5 hidden items-center gap-2 rounded-lg border border-white/10 bg-[#12161A]/80 px-3 py-1.5 font-mono-tech text-[10px] text-[#A2B0BA] backdrop-blur-md xl:flex">
              <span>DRAG PARTS FROM RIGHT PANEL</span>
              <span className="text-white/25">·</span>
              <span className="text-[#F28C63]">WIRE PINS &amp; SOCKETS</span>
              {hasArduino && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="text-[#7CECF2]">
                    {isRaspberryPiBoard(activeBoard)
                      ? 'RUN PYTHON IN CODE TAB'
                      : 'FLASH C++ IN CODE TAB'}
                  </span>
                </>
              )}
            </div>
          ) : null}

          {/* Bottom-Right Camera Presets & 3D Pin Probes Toggle */}
          <div className="absolute bottom-3.5 right-3.5 flex items-center gap-1.5">
            {hasArduino && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playSwitchClick();
                  setShowPinProbes((v) => !v);
                }}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono-tech text-[10.5px] font-semibold backdrop-blur-md transition-colors ${
                  showPinProbes
                    ? 'border-[#00A5B0]/60 bg-[#007D84]/25 text-[#CCF5F7]'
                    : 'border-white/12 bg-[#12161A]/80 text-[#98A6B0] hover:text-white'
                }`}
              >
                {showPinProbes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">3D PROBES</span>
              </button>
            )}

            <div className="flex items-center gap-0.5 rounded-md border border-white/12 bg-[#12161A]/85 p-0.5 backdrop-blur-md">
              <Camera className="mx-1.5 h-3.5 w-3.5 text-[#7F8E99]" />
              {CAMERA_BUTTONS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleCameraPreset(cam.id)}
                  className={`rounded px-2 py-1 font-mono-tech text-[10px] font-bold tracking-wider transition-colors ${
                    cameraPreset === cam.id
                      ? 'bg-[#E85D2A] text-white'
                      : 'text-[#A8B5BF] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        </main>

        {consoleOpen && (
          <div className="absolute inset-y-0 right-0 z-10 w-[min(100vw,420px)] shadow-2xl md:static md:w-[420px] md:shrink-0 md:shadow-none">
            <WorkbenchConsole
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              activeBoard={activeBoard}
              onQuickAddArduino={() => handleAddComponent('arduino-uno-r3')}
              paletteProps={{
                activeBoard,
                hasBreadboard,
                usbConnected,
                wireMode,
                parts,
                wires,
                liveExternalLeds: liveExternalLedsRef.current,
                newLedColor,
                newResistorOhms,
                onChangeNewLedColor: setNewLedColor,
                onChangeNewResistorOhms: setNewResistorOhms,
                onAddComponent: handleAddComponent,
                onRemoveArduino: handleRemoveArduino,
                onRemoveBreadboard: handleRemoveBreadboard,
                onToggleUsb: handleToggleUsb,
                onOpenCodeTab: () => setActiveTab('sketch'),
                onToggleWireMode: () => {
                  soundFx.playSwitchClick();
                  setWireMode((v) => !v);
                  setPlaceMode('none');
                  setPendingWireId(null);
                },
                onStartPlaceMode: (mode) => {
                  soundFx.playSwitchClick();
                  setWireMode(false);
                  setPendingWireId(null);
                  setPlaceMode(mode);
                },
                onUpdateLedColor: handleUpdateLedColor,
                onUpdateResistorOhms: handleUpdateResistorOhms,
                onToggleButtonLatch: handleToggleButtonLatch,
                onUpdatePotPosition: handleUpdatePotPosition,
                onUpdateLdrLight: handleUpdateLdrLight,
                onTogglePirMotion: handleTogglePirMotion,
                onUpdateUltrasonicDistance: handleUpdateUltrasonicDistance,
                onToggleUltrasonicPing: handleToggleUltrasonicPing,
                onUpdateDht22: handleUpdateDht22,
                onUpdateMq2Gas: handleUpdateMq2Gas,
                onUpdateMpu6050: handleUpdateMpu6050,
                onUpdateSoilMoisture: handleUpdateSoilMoisture,
                onUpdateSoundDb: handleUpdateSoundDb,
                onUpdateIrReflectance: handleUpdateIrReflectance,
                onUpdateBmp280: handleUpdateBmp280,
                onUpdateServoAngle: handleUpdateServoAngle,
                onTriggerBuzzerTest: handleTriggerBuzzerTest,
                onUpdateBuzzerFreq: handleUpdateBuzzerFreq,
                onToggleRelay: handleToggleRelay,
                onUpdateOled: handleUpdateOled,
                onUpdateSevenSeg: handleUpdateSevenSeg,
                onUpdateNeoPixel: handleUpdateNeoPixel,
                onDeletePart: handleDeletePart,
                onLoadDemoCircuit: handleLoadDemoCircuit,
                onClearBench: handleClearBench,
              }}
              code={code}
              onChangeCode={setCode}
              activePresetId={activePresetId}
              onSelectPreset={handleSelectPreset}
              onLoadBlankSketch={handleLoadBlankSketch}
              onCompileAndFlash={() => flashCompiledCode(code)}
              onLoadHex={handleLoadHex}
              compileStatus={compileStatus}
              snapshot={snapshot}
              scopeSamples={scopeSamples}
              watchedPins={watchedPins}
              onChangeWatchedPin={(slot, pinId) =>
                setWatchedPins((prev) => prev.map((p, i) => (i === slot ? pinId : p)))
              }
              serialLog={serialLog}
              onClearSerial={() => setSerialLog('')}
              onSendSerial={(txt) => getActiveRunner().sendSerial(txt)}
              wires={wires}
              onRemoveWire={handleRemoveWire}
              selectedPinId={selectedPinId}
              onSelectPin={setSelectedPinId}
              onTogglePinInput={handleTogglePinInput}
              onAnalogVoltageChange={handleAnalogVoltageChange}
            />
          </div>
        )}
      </div>
      {/* Save / Load / Share Experiment Modal */}
      {projectsOpen && (
        <ProjectSaveLoadModal
          currentName={projectName}
          activeBoard={activeBoard}
          hasBreadboard={hasBreadboard}
          partsCount={parts.length}
          wiresCount={wires.length}
          codeBytes={new Blob([code]).size}
          savedProjects={savedProjects}
          autosaveDraft={autosaveDraft}
          onChangeName={setProjectName}
          onBuildCurrentProject={buildCurrentProject}
          onSaveToBrowser={handleSaveProjectToBrowser}
          onLoadProject={handleLoadProject}
          onDeleteProject={handleDeleteSavedProject}
          onClose={() => setProjectsOpen(false)}
        />
      )}
    </div>
  );
}
