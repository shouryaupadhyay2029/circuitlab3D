import { memo, useMemo } from 'react';
import * as THREE from 'three';

const NO_RAYCAST = () => null;

let cachedBenchMatTex: THREE.CanvasTexture | null = null;
let cachedWalnutTex: THREE.CanvasTexture | null = null;
let cachedPsuScreenTex: THREE.CanvasTexture | null = null;

/**
 * High-DPI 2048x1668 bespoke ESD silicone workbench mat texture.
 * Non-tiled, calibrated to world coordinates X: [-8.1, +8.1], Z: [-6.6, +6.6]
 * so MCU Bay (Zone A) and Breadboard Bay (Zone B) align directly with placed hardware!
 */
function getEsdDeskMatTexture(): THREE.CanvasTexture {
  if (cachedBenchMatTex) return cachedBenchMatTex;

  const w = 2048;
  const h = 1668;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const wx = (x: number) => ((x + 8.1) / 16.2) * w;
  const wz = (z: number) => ((z + 6.6) / 13.2) * h;

  // 1. Rich anti-static petrol-slate silicone gradient (warmer & deeper than generic grey)
  const bg = ctx.createRadialGradient(w * 0.48, h * 0.46, 90, w * 0.5, h * 0.5, w * 0.68);
  bg.addColorStop(0, '#23323C');
  bg.addColorStop(0.55, '#1C2831');
  bg.addColorStop(1, '#151E25');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle matte rubber micro-grain (deterministic hash, zero randomness flicker)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  for (let i = 0; i < 4200; i++) {
    const gx = ((i * 7919) % w);
    const gy = ((i * 6271) % h);
    ctx.fillRect(gx, gy, 2, 2);
  }

  // 2. Outer double-rule engineering border inset
  const pad = 42;
  ctx.strokeStyle = 'rgba(184, 224, 236, 0.16)';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.strokeStyle = 'rgba(184, 224, 236, 0.06)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);

  // 3. Precision engineering dot-matrix + subtle 10mm major lines inside working area
  const gridLeft = wx(-6.9);
  const gridRight = wx(5.7);
  const gridTop = wz(-5.7);
  const gridBot = wz(5.85);

  ctx.strokeStyle = 'rgba(184, 224, 236, 0.045)';
  ctx.lineWidth = 1;
  for (let x = -6.5; x <= 5.5; x += 0.5) {
    const px = wx(x);
    ctx.beginPath();
    ctx.moveTo(px, gridTop);
    ctx.lineTo(px, gridBot);
    ctx.stroke();
  }
  for (let z = -5.5; z <= 5.5; z += 0.5) {
    const py = wz(z);
    ctx.beginPath();
    ctx.moveTo(gridLeft, py);
    ctx.lineTo(gridRight, py);
    ctx.stroke();
  }

  // Crisp cyan registration dots at 1-unit (10mm) intersections
  ctx.fillStyle = 'rgba(124, 236, 242, 0.24)';
  for (let x = -6.0; x <= 5.0; x += 1.0) {
    for (let z = -5.0; z <= 5.0; z += 1.0) {
      ctx.beginPath();
      ctx.arc(wx(x), wz(z), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Calibrated Silkscreen Bay Zones (aligned directly with UNO_BOARD_POS and BB_BOARD_POS!)
  const drawBayFrame = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    tag: string,
    sub: string,
    accent: string,
  ) => {
    const px1 = wx(x1);
    const py1 = wz(z1);
    const px2 = wx(x2);
    const py2 = wz(z2);
    const bw = px2 - px1;
    const bh = py2 - py1;

    // Subtle tinted recessed mat zone
    ctx.fillStyle = 'rgba(8, 16, 22, 0.22)';
    ctx.fillRect(px1, py1, bw, bh);

    // Dashed perimeter outline
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(184, 224, 236, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px1, py1, bw, bh);
    ctx.restore();

    // Precision L-corner alignment brackets
    const L = 26;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    // TL
    ctx.moveTo(px1, py1 + L);
    ctx.lineTo(px1, py1);
    ctx.lineTo(px1 + L, py1);
    // TR
    ctx.moveTo(px2 - L, py1);
    ctx.lineTo(px2, py1);
    ctx.lineTo(px2, py1 + L);
    // BL
    ctx.moveTo(px1, py2 - L);
    ctx.lineTo(px1, py2);
    ctx.lineTo(px1 + L, py2);
    // BR
    ctx.moveTo(px2 - L, py2);
    ctx.lineTo(px2, py2);
    ctx.lineTo(px2, py2 - L);
    ctx.stroke();

    // Center subtle crosshair
    const cx = (px1 + px2) / 2;
    const cy = (py1 + py2) / 2;
    ctx.strokeStyle = 'rgba(184, 224, 236, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 18);
    ctx.lineTo(cx, cy + 18);
    ctx.stroke();

    // Zone Header Silkscreen
    ctx.fillStyle = accent;
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(tag, px1 + 14, py1 - 10);

    ctx.fillStyle = 'rgba(184, 224, 236, 0.45)';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(sub, px2 - 12, py1 - 10);
  };

  drawBayFrame(
    -5.5,
    -5.45,
    5.1,
    -0.45,
    'ZONE A · CONTROLLER / SBC BAY',
    'ARDUINO · ESP32 · RASPBERRY PI · STM32',
    'rgba(56, 189, 248, 0.58)',
  );

  drawBayFrame(
    -4.55,
    0.15,
    4.55,
    5.82,
    'ZONE B · 400-TIE BREADBOARD & SENSORS',
    '2.54MM PITCH · 30 COLS · 5V / 3.3V',
    'rgba(232, 93, 42, 0.62)',
  );

  // 5. Millimeter Ruler Scales along Bottom & Left Perimeter (genuine precision lab mat feel!)
  const rulerY = h - pad - 24;
  ctx.strokeStyle = 'rgba(184, 224, 236, 0.34)';
  ctx.fillStyle = 'rgba(184, 224, 236, 0.48)';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  for (let mm = 0; mm <= 120; mm += 2) {
    const xWorld = -6.0 + mm * 0.1;
    const px = wx(xWorld);
    const isMajor = mm % 10 === 0;
    const isMid = mm % 5 === 0;
    const tickH = isMajor ? 18 : isMid ? 12 : 7;
    ctx.lineWidth = isMajor ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(px, rulerY + 18);
    ctx.lineTo(px, rulerY + 18 - tickH);
    ctx.stroke();
    if (isMajor) {
      ctx.fillText(`${mm}`, px, rulerY - 4);
    }
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(124, 236, 242, 0.55)';
  ctx.fillText('MM SCALE', wx(6.25), rulerY + 14);

  // Left vertical scale (-50..+50 mm)
  const rulerX = pad + 26;
  ctx.textAlign = 'left';
  for (let mm = -50; mm <= 50; mm += 2) {
    const py = wz(mm * 0.1);
    const isMajor = mm % 10 === 0;
    const tickW = isMajor ? 16 : 7;
    ctx.strokeStyle = 'rgba(184, 224, 236, 0.30)';
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(rulerX, py);
    ctx.lineTo(rulerX + tickW, py);
    ctx.stroke();
    if (isMajor && mm !== 0) {
      ctx.fillStyle = 'rgba(184, 224, 236, 0.40)';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(`${mm > 0 ? '+' : ''}${mm}`, rulerX + 20, py + 4);
    }
  }

  // 6. Top-Left ESD Technical Legend Silkscreen
  ctx.fillStyle = 'rgba(226, 242, 248, 0.72)';
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CIRCUITLAB 3D', pad + 110, pad + 36);
  ctx.fillStyle = 'rgba(124, 236, 242, 0.55)';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('ESD-SAFE SILICONE BENCH MAT · 10⁶–10⁹ Ω/SQ · GND BONDED', pad + 110, pad + 58);

  // ESD Grounding Symbol near top-left snap stud
  const gx = wx(-7.25);
  const gy = wz(-5.85);
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(gx, gy, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(234, 179, 8, 0.72)';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ESD GND', gx, gy + 38);

  // 7. Bottom-Right Quick-Reference Silkscreen (Ohm's Law + EIA Resistor Color Chart!)
  const refX = wx(5.4);
  const refY = wz(4.35);
  ctx.strokeStyle = 'rgba(184, 224, 236, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(refX, refY, 260, 148);
  ctx.fillStyle = 'rgba(184, 224, 236, 0.62)';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText("OHM'S LAW & LED REF", refX + 12, refY + 24);
  ctx.fillStyle = 'rgba(184, 224, 236, 0.44)';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('V = I · R   |   P = V · I', refX + 12, refY + 46);
  ctx.fillText('5V LED: 220Ω–330Ω (~14mA)', refX + 12, refY + 66);
  ctx.fillText('3.3V IO: MAX 3.3V INPUT', refX + 12, refY + 86);

  // Miniature EIA color-code swatch bar
  const eiaColors = [
    '#18181B',
    '#7C3F19',
    '#DC2626',
    '#F97316',
    '#EAB308',
    '#16A34A',
    '#2563EB',
    '#9333EA',
    '#6B7280',
    '#F8FAFC',
  ];
  eiaColors.forEach((hex, idx) => {
    const sx = refX + 12 + idx * 23.5;
    ctx.fillStyle = hex;
    ctx.fillRect(sx, refY + 102, 18, 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx, refY + 102, 18, 16);
    ctx.fillStyle = 'rgba(184, 224, 236, 0.58)';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(idx), sx + 9, refY + 134);
  });

  // 8. Top-Right Tray Labels beside the 4 physical molded silicone organizer wells
  ctx.fillStyle = 'rgba(184, 224, 236, 0.45)';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PARTS WELLS', wx(6.9), wz(-5.85));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedBenchMatTex = tex;
  return tex;
}

/**
 * Rich architectural smoked-walnut wood desk surface texture (cached once at module scope).
 */
function getWalnutDeskTexture(): THREE.CanvasTexture {
  if (cachedWalnutTex) return cachedWalnutTex;

  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base smoked walnut tone
  ctx.fillStyle = '#33271E';
  ctx.fillRect(0, 0, w, h);

  // Horizontal butcher-block wood planks with subtle tone variation
  const plankCount = 8;
  const plankH = h / plankCount;
  const tones = ['#382B21', '#2F241B', '#3D2F24', '#33271E', '#3A2C22', '#2E231B', '#3B2D22', '#32261D'];

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    ctx.fillStyle = tones[p % tones.length];
    ctx.fillRect(0, y0, w, plankH);

    // Organic fine wood grain fibers
    for (let f = 0; f < 46; f++) {
      const fy = y0 + (f / 46) * plankH;
      const alpha = 0.04 + ((f * 17 + p * 31) % 10) * 0.008;
      ctx.strokeStyle = f % 2 === 0 ? `rgba(18, 12, 8, ${alpha})` : `rgba(115, 86, 62, ${alpha * 0.7})`;
      ctx.lineWidth = 1 + (f % 3);
      ctx.beginPath();
      ctx.moveTo(0, fy);
      for (let x = 0; x <= w; x += 64) {
        const wave = Math.sin(x * 0.006 + p * 2.1 + f * 0.4) * 3.5;
        ctx.lineTo(x, fy + wave);
      }
      ctx.stroke();
    }

    // Crisp subtle plank seam groove
    ctx.fillStyle = 'rgba(12, 8, 5, 0.35)';
    ctx.fillRect(0, y0, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.anisotropy = 8;
  cachedWalnutTex = tex;
  return tex;
}

/**
 * Crisp OLED readout texture for the rear Benchtop DC Power Supply dock.
 */
function getPsuDisplayTexture(): THREE.CanvasTexture {
  if (cachedPsuScreenTex) return cachedPsuScreenTex;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#071118';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 180);

  // CH1 5.00V
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('CH1 · USB 5V RAIL', 22, 34);
  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7CECF2';
  ctx.fillText('5.00V', 20, 94);
  ctx.fillStyle = '#22E57A';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText('0.14A', 22, 146);

  // Divider
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 20);
  ctx.lineTo(256, 172);
  ctx.stroke();

  // CH2 3.30V
  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('CH2 · 3.3V LOGIC', 274, 34);
  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FDE047';
  ctx.fillText('3.30V', 272, 94);
  ctx.fillStyle = '#22E57A';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('CV · ACTIVE', 274, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPsuScreenTex = tex;
  return tex;
}

/**
 * Complete Architectural 3D Electronics Engineering Lab Workbench Environment.
 * All geometry is static, memoized, and NO_RAYCAST so hover/drag/orbit runs at locked 60–120fps.
 */
export const LabWorkbenchEnvironment = memo(function LabWorkbenchEnvironment() {
  const matTex = useMemo(() => getEsdDeskMatTexture(), []);
  const walnutTex = useMemo(() => getWalnutDeskTexture(), []);
  const psuTex = useMemo(() => getPsuDisplayTexture(), []);

  return (
    <group>
      {/* ==================== 1. SOLID SMOKED-WALNUT ARCHITECT'S LAB DESK ==================== */}
      <mesh position={[0, -0.38, 0.6]} receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[38, 0.56, 25]} />
        <meshStandardMaterial map={walnutTex} roughness={0.62} metalness={0.04} />
      </mesh>

      {/* Brushed Anodized Aluminum Desk Front Bevel Trim */}
      <mesh position={[0, -0.14, 13.12]} raycast={NO_RAYCAST}>
        <boxGeometry args={[38, 0.12, 0.08]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.28} />
      </mesh>

      {/* Rear Architectural Desk Tool Riser & Acoustic Studio Backsplash */}
      <group position={[0, -0.1, -9.4]}>
        {/* Matte charcoal rear riser wall */}
        <mesh position={[0, 1.15, -0.35]} receiveShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[38, 2.5, 0.5]} />
          <meshStandardMaterial color="#181F26" roughness={0.78} metalness={0.12} />
        </mesh>
        {/* Top brushed aluminum shelf cap */}
        <mesh position={[0, 2.42, -0.25]} raycast={NO_RAYCAST}>
          <boxGeometry args={[38, 0.08, 0.85]} />
          <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.32} />
        </mesh>
        {/* Subtle Warm Architectural Under-Shelf LED Task Strip (gives warm horizon rim glow!) */}
        <mesh position={[0, 2.34, 0.12]} raycast={NO_RAYCAST}>
          <boxGeometry args={[22, 0.045, 0.045]} />
          <meshStandardMaterial
            color="#FFEAD0"
            emissive="#FDBA74"
            emissiveIntensity={1.65}
            toneMapped={false}
          />
        </mesh>
        {/* Horizontal anodized aluminum peg-rail channel */}
        <mesh position={[0, 0.88, -0.08]} raycast={NO_RAYCAST}>
          <boxGeometry args={[32, 0.09, 0.06]} />
          <meshStandardMaterial color="#64748B" metalness={0.86} roughness={0.26} />
        </mesh>
      </group>

      {/* ==================== 2. SCULPTED 3D SILICONE ESD SOLDERING MAT ==================== */}
      <group position={[0, 0, 0]}>
        {/* Thick Molded Silicone Rubber Base (top sits cleanly at Y = -0.006) */}
        <mesh position={[0, -0.056, 0]} receiveShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[16.5, 0.1, 13.5]} />
          <meshStandardMaterial color="#162129" roughness={0.82} metalness={0.04} />
        </mesh>

        {/* High-Res Calibrated Top Surface Silkscreen Plane */}
        <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={NO_RAYCAST}>
          <planeGeometry args={[16.2, 13.2]} />
          <meshStandardMaterial map={matTex} roughness={0.84} metalness={0.04} />
        </mesh>

        {/* Raised Molded Silicone Perimeter Lip (4 beveled rails) */}
        {[
          { pos: [0, 0.025, -6.72] as [number, number, number], size: [16.5, 0.065, 0.12] as [number, number, number] },
          { pos: [0, 0.025, 6.72] as [number, number, number], size: [16.5, 0.065, 0.12] as [number, number, number] },
          { pos: [-8.22, 0.025, 0] as [number, number, number], size: [0.12, 0.065, 13.56] as [number, number, number] },
          { pos: [8.22, 0.025, 0] as [number, number, number], size: [0.12, 0.065, 13.56] as [number, number, number] },
        ].map((lip, idx) => (
          <mesh key={idx} position={lip.pos} receiveShadow raycast={NO_RAYCAST}>
            <boxGeometry args={lip.size} />
            <meshStandardMaterial color="#1F2E38" roughness={0.74} metalness={0.08} />
          </mesh>
        ))}

        {/* 4 Molded Silicone Component Organizer Wells along Top-Right Mat Edge */}
        {[-4.75, -3.35, -1.95, -0.55].map((wz, idx) => (
          <group key={idx} position={[6.9, 0.015, wz]}>
            {/* Outer raised silicone divider rim */}
            <mesh raycast={NO_RAYCAST}>
              <boxGeometry args={[1.65, 0.055, 1.12]} />
              <meshStandardMaterial color="#1F2E38" roughness={0.76} />
            </mesh>
            {/* Dark recessed well floor */}
            <mesh position={[0, 0.012, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[1.42, 0.045, 0.88]} />
              <meshStandardMaterial color="#111920" roughness={0.9} />
            </mesh>
            {/* Tiny resting hardware bits inside wells 0 and 1 */}
            {idx === 0 && (
              <>
                <mesh position={[-0.32, 0.075, -0.14]} rotation={[0.1, 0.4, Math.PI / 2]} raycast={NO_RAYCAST}>
                  <cylinderGeometry args={[0.06, 0.06, 0.28, 6]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.22} />
                </mesh>
                <mesh position={[0.18, 0.075, 0.12]} rotation={[0, -0.6, Math.PI / 2]} raycast={NO_RAYCAST}>
                  <cylinderGeometry args={[0.06, 0.06, 0.28, 6]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.22} />
                </mesh>
              </>
            )}
            {idx === 1 && (
              <>
                <mesh position={[-0.2, 0.06, 0.05]} raycast={NO_RAYCAST}>
                  <cylinderGeometry args={[0.14, 0.14, 0.06, 14]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.24} />
                </mesh>
                <mesh position={[0.25, 0.06, -0.1]} raycast={NO_RAYCAST}>
                  <cylinderGeometry args={[0.14, 0.14, 0.06, 14]} />
                  <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.24} />
                </mesh>
              </>
            )}
          </group>
        ))}

        {/* 10mm Brass ESD Grounding Snap Stud (Top-Left Corner) + Ground Cord */}
        <group position={[-7.25, 0.01, -5.85]}>
          <mesh raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.22, 0.24, 0.06, 20]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.06, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.13, 0.15, 0.08, 16]} />
            <meshStandardMaterial color="#181C20" roughness={0.45} />
          </mesh>
          {/* Grounding cord leading off to rear bench bus */}
          <mesh position={[-0.1, 0.04, -1.6]} rotation={[Math.PI / 2, 0, 0.06]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.032, 0.032, 3.2, 8]} />
            <meshStandardMaterial color="#14181C" roughness={0.6} />
          </mesh>
        </group>
      </group>

      {/* ==================== 3. PERIPHERAL HARDWARE STUDIO PROPS (OUTSIDE ACTIVE ZONE) ==================== */}

      {/* 3a. Rear-Left Benchtop Dual-Rail DC Power Supply Unit */}
      <group position={[-4.8, -0.1, -7.95]} rotation={[0, 0.08, 0]}>
        {/* Matte anodized aluminum chassis */}
        <mesh position={[0, 0.68, 0]} castShadow receiveShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[4.4, 1.36, 1.9]} />
          <meshStandardMaterial color="#212830" roughness={0.46} metalness={0.35} />
        </mesh>
        {/* Front recessed dark bezel */}
        <mesh position={[0, 0.68, 0.96]} raycast={NO_RAYCAST}>
          <boxGeometry args={[4.12, 1.14, 0.04]} />
          <meshStandardMaterial color="#11161C" roughness={0.55} />
        </mesh>
        {/* Glowing Dual-Rail OLED Voltage/Current Display */}
        <mesh position={[-0.55, 0.78, 0.99]} raycast={NO_RAYCAST}>
          <planeGeometry args={[2.55, 0.78]} />
          <meshBasicMaterial map={psuTex} toneMapped={false} />
        </mesh>
        {/* Twin Knurled Rotary Voltage/Current Knobs */}
        {[1.32, 1.32].map((kx, idx) => (
          <group key={idx} position={[kx, idx === 0 ? 0.96 : 0.44, 1.04]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.17, 0.19, 0.16, 18]} />
              <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.24} />
            </mesh>
            <mesh position={[0, 0, 0.085]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.12, 0.12, 0.02, 16]} />
              <meshStandardMaterial color="#1E252D" roughness={0.4} />
            </mesh>
          </group>
        ))}
        {/* 3 Banana Binding Posts (+5V Red, GND Black, +3.3V Amber) */}
        {[
          { x: -1.45, color: '#DC2626' },
          { x: -0.95, color: '#1E293B' },
          { x: -0.45, color: '#EA580C' },
        ].map((post, idx) => (
          <mesh key={idx} position={[post.x, 0.25, 1.03]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.095, 0.095, 0.16, 14]} />
            <meshStandardMaterial color={post.color} roughness={0.35} metalness={0.2} />
          </mesh>
        ))}
        {/* Orange power rocker switch */}
        <mesh position={[0.45, 0.25, 1.01]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.24, 0.18, 0.08]} />
          <meshStandardMaterial color="#E85D2A" emissive="#E85D2A" emissiveIntensity={0.45} roughness={0.35} />
        </mesh>
      </group>

      {/* 3b. Rear-Right Precision Solder Wire Spool & Brass Tip Cleaner */}
      <group position={[5.6, -0.1, -7.85]}>
        {/* Anodized brass-wool tip cleaner dome cup */}
        <mesh position={[-1.05, 0.34, 0.15]} castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.52, 0.6, 0.68, 24]} />
          <meshStandardMaterial color="#1F2937" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[-1.05, 0.69, 0.15]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.36, 0.36, 0.06, 20]} />
          <meshStandardMaterial color="#C89B3C" metalness={0.85} roughness={0.42} />
        </mesh>

        {/* Blue & Silver Rosin-Core Solder Spool */}
        <group position={[0.55, 0.45, -0.05]}>
          <mesh castShadow raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.58, 0.58, 0.08, 24]} />
            <meshStandardMaterial color="#0284C7" roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.78, 0]} castShadow raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.58, 0.58, 0.08, 24]} />
            <meshStandardMaterial color="#0284C7" roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.39, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.46, 0.46, 0.72, 24]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.22} />
          </mesh>
        </group>
      </group>

      {/* 3c. Right Desk Margin: Machined Precision Hex Screwdriver (Teenage-Engineering accent!) */}
      <group position={[9.55, 0.06, 1.45]} rotation={[0, -0.18, 0]}>
        {/* Anodized gunmetal handle */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.16, 0.16, 2.5, 16]} />
          <meshStandardMaterial color="#27313B" metalness={0.78} roughness={0.32} />
        </mesh>
        {/* Signature orange anodized grip collar */}
        <mesh position={[0, 0, -0.95]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.17, 0.17, 0.28, 16]} />
          <meshStandardMaterial color="#E85D2A" metalness={0.45} roughness={0.3} />
        </mesh>
        {/* Polished chrome shaft */}
        <mesh position={[0, 0, -2.35]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.048, 0.048, 2.2, 12]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.96} roughness={0.14} />
        </mesh>
      </group>

      {/* 3d. Left Desk Margin: Machined Aluminum Magnetic Parts Dish */}
      <group position={[-9.65, -0.05, 1.85]}>
        <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.92, 0.82, 0.16, 28]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.86} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.06, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.78, 0.74, 0.06, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.78} roughness={0.36} />
        </mesh>
        {/* 3 tiny brass M2.5 screws resting inside the magnetic tray */}
        {[
          [-0.24, 0.11, -0.16],
          [0.18, 0.11, 0.22],
          [0.28, 0.11, -0.22],
        ].map(([sx, sy, sz], i) => (
          <mesh key={i} position={[sx, sy, sz]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.075, 0.075, 0.05, 12]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.94} roughness={0.2} />
          </mesh>
        ))}
      </group>
    </group>
  );
});
