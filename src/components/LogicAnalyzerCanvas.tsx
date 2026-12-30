import { useEffect, useRef } from 'react';
import type { ScopeSample } from '../sim/arduinoRunner';

interface LogicAnalyzerCanvasProps {
  samples: ScopeSample[];
  channels: string[];
  running: boolean;
}

const CHANNEL_COLORS = ['#FF9B1A', '#22E57A', '#38BDF8', '#F472B6'];

export function LogicAnalyzerCanvas({
  samples,
  channels,
  running,
}: LogicAnalyzerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(150, Math.floor(rect.height));

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Deep CRT/OLED instrument background
    ctx.fillStyle = '#0D1115';
    ctx.fillRect(0, 0, w, h);

    // Subtle oscilloscope graticule grid
    ctx.strokeStyle = 'rgba(220, 235, 245, 0.055)';
    ctx.lineWidth = 1;
    const cols = 10;
    for (let c = 1; c < cols; c++) {
      const x = Math.round((c / cols) * w) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const rowHeight = h / channels.length;
    const labelW = 46;
    const plotW = w - labelW - 8;

    channels.forEach((pinId, chIdx) => {
      const top = chIdx * rowHeight;
      const color = CHANNEL_COLORS[chIdx % CHANNEL_COLORS.length];

      // Channel divider hairline
      if (chIdx > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(0, Math.round(top) + 0.5);
        ctx.lineTo(w, Math.round(top) + 0.5);
        ctx.stroke();
      }

      // Left channel badge
      ctx.fillStyle = color;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(pinId, 8, top + rowHeight * 0.38);

      const latest = samples.length > 0 ? (samples[samples.length - 1].levels[pinId] ?? 0) : 0;
      ctx.fillStyle = 'rgba(210, 224, 232, 0.65)';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillText(`${(latest * 5).toFixed(1)}V`, 8, top + rowHeight * 0.72);

      // Baseline 0V dashed reference
      const yLow = top + rowHeight - 8;
      const yHigh = top + 9;
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(labelW, yLow);
      ctx.lineTo(w - 6, yLow);
      ctx.stroke();
      ctx.setLineDash([]);

      if (samples.length < 2) return;

      // Waveform fill under curve
      ctx.beginPath();
      const maxPts = 240;
      const startOffset = Math.max(0, maxPts - samples.length);
      samples.forEach((s, i) => {
        const lvl = s.levels[pinId] ?? 0;
        const x = labelW + ((startOffset + i) / (maxPts - 1)) * plotW;
        const y = yLow - lvl * (yLow - yHigh);
        if (i === 0) {
          ctx.moveTo(x, yLow);
          ctx.lineTo(x, y);
        } else {
          const prevLvl = samples[i - 1].levels[pinId] ?? 0;
          const prevY = yLow - prevLvl * (yLow - yHigh);
          // Crisp digital edge step
          ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
      });
      const lastX = labelW + ((startOffset + samples.length - 1) / (maxPts - 1)) * plotW;
      ctx.lineTo(lastX, yLow);
      ctx.closePath();
      ctx.fillStyle = `${color}1C`;
      ctx.fill();

      // Main glowing trace
      ctx.beginPath();
      samples.forEach((s, i) => {
        const lvl = s.levels[pinId] ?? 0;
        const x = labelW + ((startOffset + i) / (maxPts - 1)) * plotW;
        const y = yLow - lvl * (yLow - yHigh);
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          const prevLvl = samples[i - 1].levels[pinId] ?? 0;
          const prevY = yLow - prevLvl * (yLow - yHigh);
          ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.shadowColor = color;
      ctx.shadowBlur = running ? 6 : 2;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Live head dot
      const headY = yLow - latest * (yLow - yHigh);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(lastX, headY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }, [samples, channels, running]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-[196px] w-full rounded-[6px]"
    />
  );
}
