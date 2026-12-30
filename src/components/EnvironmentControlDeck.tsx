import { memo } from 'react';
import {
  Droplets,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Thermometer,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import {
  ENVIRONMENT_PRESETS,
  computeEnvironmentLux,
  formatLux,
  type EnvironmentPreset,
  type LabEnvironmentState,
} from '../sim/environment';
import type { BreadboardPart } from '../sim/circuitSolver';

interface EnvironmentControlDeckProps {
  env: LabEnvironmentState;
  parts: BreadboardPart[];
  clapActive: boolean;
  onUpdateEnv: (patch: Partial<Omit<LabEnvironmentState, 'activePresetId'>>) => void;
  onApplyPreset: (preset: EnvironmentPreset) => void;
  onTriggerClap: () => void;
  onClose: () => void;
}

export const EnvironmentControlDeck = memo(function EnvironmentControlDeck({
  env,
  parts,
  clapActive,
  onUpdateEnv,
  onApplyPreset,
  onTriggerClap,
  onClose,
}: EnvironmentControlDeckProps) {
  const lux = computeEnvironmentLux(env.lightPct);
  const hasLdr = parts.some((p) => p.kind === 'ldr');
  const hasDht = parts.some((p) => p.kind === 'dht22');
  const hasBmp = parts.some((p) => p.kind === 'bmp280');
  const hasMq2 = parts.some((p) => p.kind === 'mq2');
  const hasSound = parts.some((p) => p.kind === 'sound');
  const hasSoil = parts.some((p) => p.kind === 'soil');

  return (
    <div className="pointer-events-auto absolute left-3 top-[82px] z-20 w-[306px] max-w-[calc(100%-24px)] rounded-xl border border-white/14 bg-[#10161D]/92 p-3 text-[#E6EEF2] shadow-[0_18px_42px_rgba(0,0,0,0.52)] backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md border border-[#7CECF2]/30 bg-[#0B2238]">
            {env.lightPct < 25 ? (
              <Moon className="h-3.5 w-3.5 text-[#38BDF8]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#FACC15]" />
            )}
          </div>
          <div>
            <div className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] text-white">
              3D LAB ENVIRONMENT
            </div>
            <div className="font-mono-tech text-[9px] text-[#8DA2B5]">
              LIVE ROOM LIGHTING &amp; SENSOR SYNC
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close Environment Deck"
          className="rounded-md p-1 text-[#94A3B8] transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 5 One-Click Scenario Presets */}
      <div className="mt-2.5">
        <div className="mb-1.5 flex items-center justify-between font-mono-tech text-[9px] font-bold uppercase tracking-[0.14em] text-[#7F93A6]">
          <span className="flex items-center gap-1">
            <Sparkles className="h-2.5 w-2.5 text-[#7CECF2]" />
            SCENARIO PRESETS
          </span>
          <span className="text-[#64748B]">1-CLICK WORLD</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {ENVIRONMENT_PRESETS.map((preset) => {
            const active = env.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onApplyPreset(preset)}
                className={`flex flex-col items-center justify-center rounded-md border px-1 py-1.5 font-mono-tech text-[8.5px] font-bold tracking-wider transition ${
                  active
                    ? 'border-[#7CECF2]/70 bg-[#0E3148] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'border-white/10 bg-[#161E27] text-[#9FB1C1] hover:border-white/25 hover:text-white'
                }`}
              >
                <span
                  className="mb-1 h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: preset.accent,
                    boxShadow: active ? `0 0 8px ${preset.accent}` : 'none',
                  }}
                />
                <span className="truncate">{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Calibrated Sliders */}
      <div className="mt-3 space-y-2.5">
        {/* 1. Ambient Light Intensity (0–100% / 0–10k lux -> 3D Studio Lights + LDR) */}
        <div className="rounded-lg border border-white/8 bg-[#151D26]/90 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px]">
            <span className="flex items-center gap-1.5 font-bold text-[#FDE047]">
              <Sun className="h-3 w-3" />
              LIGHT INTENSITY
              {hasLdr && (
                <span className="rounded bg-[#FACC15]/20 px-1 py-0.5 text-[8px] text-[#FDE047]">
                  → LDR
                </span>
              )}
            </span>
            <span className="font-bold text-white">
              {Math.round(env.lightPct)}% · {formatLux(lux)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(env.lightPct)}
            onChange={(e) => onUpdateEnv({ lightPct: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#FACC15]"
          />
          <div className="mt-0.5 flex justify-between font-mono-tech text-[8.5px] text-[#64748B]">
            <span>0% PITCH DARK</span>
            <span>50% STUDIO</span>
            <span>100% NOON</span>
          </div>
        </div>

        {/* 2. Temperature & Humidity (-> DHT22) */}
        <div className="rounded-lg border border-white/8 bg-[#151D26]/90 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px]">
            <span className="flex items-center gap-1.5 font-bold text-[#38BDF8]">
              <Thermometer className="h-3 w-3" />
              TEMP &amp; HUMIDITY
              {(hasDht || hasBmp) && (
                <span className="rounded bg-[#38BDF8]/20 px-1 py-0.5 text-[8px] text-[#7CECF2]">
                  → {[hasDht ? 'DHT22' : null, hasBmp ? 'BMP280' : null].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
            <span className="font-bold text-white">
              {env.temperatureC.toFixed(1)}°C · {Math.round(env.humidityPct)}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <input
                type="range"
                min={-10}
                max={60}
                step={0.5}
                value={env.temperatureC}
                onChange={(e) => onUpdateEnv({ temperatureC: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[#F97316]"
              />
              <div className="flex justify-between font-mono-tech text-[8px] text-[#64748B]">
                <span>-10°C</span>
                <span>+60°C</span>
              </div>
            </div>
            <div>
              <input
                type="range"
                min={10}
                max={95}
                step={1}
                value={Math.round(env.humidityPct)}
                onChange={(e) => onUpdateEnv({ humidityPct: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[#38BDF8]"
              />
              <div className="flex justify-between font-mono-tech text-[8px] text-[#64748B]">
                <span>10% RH</span>
                <span>95% RH</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Room Gas / Smoke (-> MQ-2) */}
        <div className="rounded-lg border border-white/8 bg-[#151D26]/90 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px]">
            <span className="flex items-center gap-1.5 font-bold text-[#FB923C]">
              <Flame className="h-3 w-3" />
              SMOKE / GAS
              {hasMq2 && (
                <span
                  className={`rounded px-1 py-0.5 text-[8px] ${
                    env.gasPpm >= 300
                      ? 'bg-[#EF4444]/30 text-[#FCA5A5]'
                      : 'bg-[#FB923C]/20 text-[#FDBA74]'
                  }`}
                >
                  {env.gasPpm >= 300 ? '→ MQ-2 ALARM' : '→ MQ-2'}
                </span>
              )}
            </span>
            <span
              className={`font-bold ${env.gasPpm >= 300 ? 'text-[#FCA5A5]' : 'text-white'}`}
            >
              {Math.round(env.gasPpm)} ppm
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            step={10}
            value={Math.round(env.gasPpm)}
            onChange={(e) => onUpdateEnv({ gasPpm: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#EF4444]"
          />
        </div>

        {/* 4. Ambient Sound + 1-Click CLAP! Impulse (-> KY-037) */}
        <div className="rounded-lg border border-white/8 bg-[#151D26]/90 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px]">
            <span className="flex items-center gap-1.5 font-bold text-[#FB7185]">
              <Volume2 className="h-3 w-3" />
              SOUND
              {hasSound && (
                <span className="rounded bg-[#F43F5E]/20 px-1 py-0.5 text-[8px] text-[#FDA4AF]">
                  → KY-037
                </span>
              )}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-white">{Math.round(env.soundDb)} dB</span>
              <button
                type="button"
                onClick={onTriggerClap}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider transition ${
                  clapActive
                    ? 'bg-[#F43F5E] text-white shadow-[0_0_12px_rgba(244,63,94,0.75)]'
                    : 'border border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#FDA4AF] hover:bg-[#F43F5E]/30 hover:text-white'
                }`}
              >
                <Waves className="h-2.5 w-2.5" />
                CLAP!
              </button>
            </div>
          </div>
          <input
            type="range"
            min={30}
            max={110}
            step={1}
            value={Math.round(env.soundDb)}
            onChange={(e) => onUpdateEnv({ soundDb: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#F43F5E]"
          />
        </div>

        {/* 5. Soil Moisture (-> Capacitive Soil Probe) */}
        <div className="rounded-lg border border-white/8 bg-[#151D26]/90 px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between font-mono-tech text-[10px]">
            <span className="flex items-center gap-1.5 font-bold text-[#34D399]">
              <Droplets className="h-3 w-3" />
              SOIL MOISTURE
              {hasSoil && (
                <span className="rounded bg-[#10B981]/20 px-1 py-0.5 text-[8px] text-[#6EE7B7]">
                  → SOIL
                </span>
              )}
            </span>
            <span className="font-bold text-white">{Math.round(env.soilMoisturePct)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(env.soilMoisturePct)}
            onChange={(e) => onUpdateEnv({ soilMoisturePct: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#10B981]"
          />
        </div>
      </div>
    </div>
  );
});
