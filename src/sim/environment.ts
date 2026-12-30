export type EnvironmentPresetId =
  | 'daylight'
  | 'midnight'
  | 'gas-leak'
  | 'greenhouse'
  | 'loud-room';

export interface LabEnvironmentState {
  lightPct: number; // 0..100% ambient room light intensity (0..10,000 lx)
  temperatureC: number; // -10..60 °C
  humidityPct: number; // 10..95 % RH
  gasPpm: number; // 0..1000 ppm (MQ-2 smoke/LPG)
  soundDb: number; // 30..110 dB (KY-037 ambient + clap)
  soilMoisturePct: number; // 0..100 %
  activePresetId: EnvironmentPresetId | null;
}

export interface EnvironmentPreset {
  id: EnvironmentPresetId;
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
  values: Omit<LabEnvironmentState, 'activePresetId'>;
}

export const DEFAULT_LAB_ENVIRONMENT: LabEnvironmentState = {
  lightPct: 78,
  temperatureC: 24.5,
  humidityPct: 50,
  gasPpm: 115,
  soundDb: 44,
  soilMoisturePct: 48,
  activePresetId: 'daylight',
};

export const ENVIRONMENT_PRESETS: EnvironmentPreset[] = [
  {
    id: 'daylight',
    label: 'Daylight Lab',
    shortLabel: 'DAYLIGHT',
    description: 'Bright studio lighting, normal room climate & clean air',
    accent: '#FACC15',
    values: {
      lightPct: 82,
      temperatureC: 24.0,
      humidityPct: 48,
      gasPpm: 110,
      soundDb: 42,
      soilMoisturePct: 45,
    },
  },
  {
    id: 'midnight',
    label: 'Midnight Dark',
    shortLabel: 'MIDNIGHT',
    description: 'Pitch-dim room lights — triggers LDR night-lamps & makes LEDs pop',
    accent: '#38BDF8',
    values: {
      lightPct: 5,
      temperatureC: 16.5,
      humidityPct: 62,
      gasPpm: 95,
      soundDb: 32,
      soilMoisturePct: 52,
    },
  },
  {
    id: 'gas-leak',
    label: 'Kitchen Gas Leak',
    shortLabel: 'GAS LEAK',
    description: '760 ppm LPG/smoke hazard — trips MQ-2 active-LOW alarm immediately',
    accent: '#EF4444',
    values: {
      lightPct: 62,
      temperatureC: 31.5,
      humidityPct: 55,
      gasPpm: 760,
      soundDb: 58,
      soilMoisturePct: 34,
    },
  },
  {
    id: 'greenhouse',
    label: 'Rainy Greenhouse',
    shortLabel: 'GREENHOUSE',
    description: 'High humidity (88% RH) & wet soil (86%) for climate/irrigation rigs',
    accent: '#10B981',
    values: {
      lightPct: 44,
      temperatureC: 28.5,
      humidityPct: 88,
      gasPpm: 135,
      soundDb: 50,
      soilMoisturePct: 86,
    },
  },
  {
    id: 'loud-room',
    label: 'Loud Room',
    shortLabel: 'LOUD',
    description: '94 dB acoustic floor — trips KY-037 sound comparator continuously',
    accent: '#F43F5E',
    values: {
      lightPct: 74,
      temperatureC: 26.0,
      humidityPct: 50,
      gasPpm: 150,
      soundDb: 94,
      soilMoisturePct: 42,
    },
  },
];

/** Calibrated non-linear lux curve (0% -> 0 lx, 50% -> ~950 lx, 80% -> ~5,000 lx, 100% -> 10,000 lx) */
export function computeEnvironmentLux(lightPct: number): number {
  const n = Math.max(0, Math.min(1, lightPct / 100));
  if (n <= 0.005) return 0;
  return Math.round(10000 * Math.pow(n, 2.35));
}

export function formatLux(lux: number): string {
  if (lux >= 1000) return `${(lux / 1000).toFixed(1)}k lx`;
  return `${lux} lx`;
}

// ==================== PHASE 2: DYNAMIC DATA MANIPULATION ENGINE ====================

export type DataWaveformMode = 'static' | 'day-night' | 'sine' | 'burst';

export type DataManipulationTarget =
  | 'lightPct'
  | 'temperatureC'
  | 'gasPpm'
  | 'soundDb'
  | 'soilMoisturePct';

export interface DataManipulationConfig {
  mode: DataWaveformMode;
  target: DataManipulationTarget;
  /** Cycles per second (0.08..0.50 Hz; 0.16 Hz ≈ 6.25s period) */
  speedHz: number;
  /** Real-world bipolar sensor jitter amplitude (0..25 % of channel span) */
  noisePct: number;
  /** Master play/pause gate for live waveform + noise ticks */
  running: boolean;
}

export const DEFAULT_DATA_MANIPULATION: DataManipulationConfig = {
  mode: 'static',
  target: 'lightPct',
  speedHz: 0.16,
  noisePct: 0,
  running: true,
};

export interface DataChannelMeta {
  key: DataManipulationTarget;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  unit: string;
  accent: string;
}

export const DATA_MANIPULATION_CHANNELS: DataChannelMeta[] = [
  { key: 'lightPct', label: 'Light', shortLabel: 'LIGHT', min: 0, max: 100, unit: '%', accent: '#FACC15' },
  { key: 'temperatureC', label: 'Temp', shortLabel: 'TEMP', min: -10, max: 60, unit: '°C', accent: '#F97316' },
  { key: 'gasPpm', label: 'Gas', shortLabel: 'GAS', min: 0, max: 1000, unit: 'ppm', accent: '#EF4444' },
  { key: 'soundDb', label: 'Sound', shortLabel: 'SOUND', min: 30, max: 110, unit: 'dB', accent: '#F43F5E' },
  { key: 'soilMoisturePct', label: 'Soil', shortLabel: 'SOIL', min: 0, max: 100, unit: '%', accent: '#10B981' },
];

export const DATA_CHANNEL_MAP: Record<DataManipulationTarget, DataChannelMeta> = {
  lightPct: DATA_MANIPULATION_CHANNELS[0],
  temperatureC: DATA_MANIPULATION_CHANNELS[1],
  gasPpm: DATA_MANIPULATION_CHANNELS[2],
  soundDb: DATA_MANIPULATION_CHANNELS[3],
  soilMoisturePct: DATA_MANIPULATION_CHANNELS[4],
};

function clampChannel(key: DataManipulationTarget, val: number): number {
  const meta = DATA_CHANNEL_MAP[key];
  const clamped = Math.max(meta.min, Math.min(meta.max, val));
  return key === 'temperatureC' ? Number(clamped.toFixed(1)) : Math.round(clamped);
}

/** Normalized 0..1 wave value at phase t in [0, 1) */
export function evaluateNormalizedWaveform(mode: DataWaveformMode, phase01: number): number {
  const p = ((phase01 % 1) + 1) % 1;
  if (mode === 'day-night') {
    // Smooth cosine solar arc: starts near noon (0.94), sweeps down to midnight (0.04), rises back to noon
    const cosWave = 0.5 + 0.5 * Math.cos(p * Math.PI * 2);
    // Slightly steepen dusk/dawn transitions for dramatic 3D room dimming
    return 0.04 + 0.92 * Math.pow(cosWave, 1.15);
  }
  if (mode === 'sine') {
    return 0.5 + 0.45 * Math.sin(p * Math.PI * 2);
  }
  if (mode === 'burst') {
    // Two asymmetric real-world spike bursts per cycle (sharp attack + exponential decay)
    const spike = (center: number, width: number, amp: number) => {
      const dt = p - center;
      if (dt < -width * 0.18 || dt > width) return 0;
      if (dt < 0) return amp * (1 + dt / (width * 0.18));
      return amp * Math.exp(-dt / (width * 0.28));
    };
    const baseline = 0.14;
    const v = baseline + spike(0.24, 0.28, 0.82) + spike(0.7, 0.22, 0.58);
    return Math.max(0, Math.min(1, v));
  }
  return 0.5;
}

/**
 * Evaluates live environment state from clean baseline + active waveform + triangular thermal sensor noise.
 * randA, randB in [0, 1) produce zero-mean center-weighted noise (randA - randB) in (-1, +1).
 */
export function evaluateDynamicEnvironment(
  base: LabEnvironmentState,
  cfg: DataManipulationConfig,
  elapsedSec: number,
  randA = Math.random(),
  randB = Math.random(),
): LabEnvironmentState {
  if (!cfg.running || (cfg.mode === 'static' && cfg.noisePct <= 0)) {
    return base;
  }

  const phase = elapsedSec * Math.max(0.04, Math.min(1.0, cfg.speedHz));
  const noiseUnit = randA - randB; // [-1, 1] triangular real-world noise distribution
  const noiseFrac = Math.max(0, Math.min(25, cfg.noisePct)) / 100;

  const next: LabEnvironmentState = { ...base, activePresetId: null };

  if (cfg.mode === 'day-night') {
    const sunNorm = evaluateNormalizedWaveform('day-night', phase);
    const lightRaw = sunNorm * 100 + noiseUnit * noiseFrac * 100;
    const tempRaw = 16.0 + sunNorm * 15.0 + noiseUnit * noiseFrac * 12.0;
    next.lightPct = clampChannel('lightPct', lightRaw);
    next.temperatureC = clampChannel('temperatureC', tempRaw);
    return next;
  }

  if (cfg.mode === 'sine' || cfg.mode === 'burst') {
    const meta = DATA_CHANNEL_MAP[cfg.target];
    const span = meta.max - meta.min;
    const waveNorm = evaluateNormalizedWaveform(cfg.mode, phase);
    const raw = meta.min + waveNorm * span + noiseUnit * noiseFrac * span;
    next[cfg.target] = clampChannel(cfg.target, raw);
    return next;
  }

  // Static mode with live sensor noise > 0%: inject realistic jitter around the selected target channel
  const meta = DATA_CHANNEL_MAP[cfg.target];
  const span = meta.max - meta.min;
  const jitter = noiseUnit * noiseFrac * span;
  next[cfg.target] = clampChannel(cfg.target, base[cfg.target] + jitter);
  return next;
}

/** Precomputes a crisp 0..1 sparkline polyline for the ENV deck waveform preview */
export function buildWaveformPreviewPoints(
  cfg: DataManipulationConfig,
  sampleCount = 44,
): number[] {
  const pts: number[] = [];
  const noiseFrac = Math.max(0, Math.min(25, cfg.noisePct)) / 100;
  for (let i = 0; i < sampleCount; i++) {
    const p = i / (sampleCount - 1);
    const base = cfg.mode === 'static' ? 0.5 : evaluateNormalizedWaveform(cfg.mode, p);
    // Deterministic high-frequency pseudo-noise for crisp sparkline visualization
    const deterministicJitter = Math.sin(i * 12.9898 + 1.3) * Math.cos(i * 78.233) * noiseFrac * 0.85;
    pts.push(Math.max(0.04, Math.min(0.96, base + deterministicJitter)));
  }
  return pts;
}
