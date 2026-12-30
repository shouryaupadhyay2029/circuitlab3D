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
