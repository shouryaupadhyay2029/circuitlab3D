import * as THREE from 'three';

let cachedPotTopTex: THREE.CanvasTexture | null = null;
let cachedLdrFaceTex: THREE.CanvasTexture | null = null;
let cachedPirPcbTex: THREE.CanvasTexture | null = null;
let cachedUsFrontTex: THREE.CanvasTexture | null = null;
let cachedUsBackTex: THREE.CanvasTexture | null = null;
let cachedSonarMeshTex: THREE.CanvasTexture | null = null;
let cachedDhtFrontTex: THREE.CanvasTexture | null = null;
let cachedDhtBackTex: THREE.CanvasTexture | null = null;
let cachedMq2PcbTex: THREE.CanvasTexture | null = null;
let cachedMq2MeshTex: THREE.CanvasTexture | null = null;
let cachedMpu6050Tex: THREE.CanvasTexture | null = null;
let cachedSoilTex: THREE.CanvasTexture | null = null;
let cachedSoundTex: THREE.CanvasTexture | null = null;
let cachedMicFeltTex: THREE.CanvasTexture | null = null;
let cachedServoLabelTex: THREE.CanvasTexture | null = null;
let cachedBuzzerTopTex: THREE.CanvasTexture | null = null;
let cachedRelayPcbTex: THREE.CanvasTexture | null = null;
let cachedRelayCubeTex: THREE.CanvasTexture | null = null;
let cachedOledPcbTex: THREE.CanvasTexture | null = null;
let cachedOledBackPcbTex: THREE.CanvasTexture | null = null;
let cachedNeoPixelPcbTex: THREE.CanvasTexture | null = null;
let cachedIrPcbTex: THREE.CanvasTexture | null = null;
let cachedBmp280PcbTex: THREE.CanvasTexture | null = null;

function drawGoldPad(ctx: CanvasRenderingContext2D, x: number, y: number, rOuter: number, rInner: number) {
  ctx.fillStyle = '#D9B650';
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0B1117';
  ctx.beginPath();
  ctx.arc(x, y, rInner, 0, Math.PI * 2);
  ctx.fill();
}

/** 1. Bourns B10K Potentiometer top face with crisp radial 0..10 calibration scale */
export function getPotTopTexture(): THREE.CanvasTexture {
  if (cachedPotTopTex) return cachedPotTopTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 240, 30, 256, 256, 330);
  grad.addColorStop(0, '#2563EB');
  grad.addColorStop(1, '#163FA8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle molded chamfer inset border
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Radial 270-degree calibration scale (-135° to +135° around top-facing -Z pointer)
  const cx = 256;
  const cy = 256;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    // Matches Potentiometer3D pointer: 0% = -135° (bottom-left), 50% = 0° (top), 100% = +135° (bottom-right)
    const ang = -Math.PI / 2 + (t - 0.5) * (Math.PI * 1.5);
    const isMajor = i % 2 === 0;
    const r0 = 152;
    const r1 = isMajor ? 186 : 172;
    ctx.strokeStyle = isMajor ? 'rgba(255,255,255,0.88)' : 'rgba(191,219,254,0.52)';
    ctx.lineWidth = isMajor ? 5 : 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.stroke();
  }

  // Printed legend
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('B10K', cx, 444);
  ctx.fillStyle = 'rgba(191,219,254,0.78)';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('VCC   OUT   GND', cx, 478);

  // Corner mold dimples
  for (const [dx, dy] of [[44, 44], [468, 44], [44, 468], [468, 468]]) {
    ctx.fillStyle = 'rgba(10,20,55,0.45)';
    ctx.beginPath();
    ctx.arc(dx, dy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedPotTopTex = tex;
  return tex;
}

/** 2. Photorealistic GL5528 CdS LDR wafer face with D-pads & interdigitated serpentine track */
export function getLdrFaceTexture(): THREE.CanvasTexture {
  if (cachedLdrFaceTex) return cachedLdrFaceTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm translucent ceramic alumina substrate
  const rad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  rad.addColorStop(0, '#F0D7B0');
  rad.addColorStop(0.78, '#DFBE8C');
  rad.addColorStop(1, '#B8915E');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Tinned silver D-shaped outer side electrode buses
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.arc(256, 256, 232, -Math.PI * 0.34, Math.PI * 0.34);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(256, 256, 232, Math.PI * 0.66, Math.PI * 1.34);
  ctx.fill();

  // Inner ceramic window cut
  ctx.fillStyle = '#E8CCA0';
  ctx.beginPath();
  ctx.arc(256, 256, 198, 0, Math.PI * 2);
  ctx.fill();

  // Crisp reddish-ochre CdS photo-conductive serpentine meander
  ctx.strokeStyle = '#9C3016';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const rows = [108, 168, 228, 288, 348, 404];
  ctx.moveTo(106, rows[0]);
  rows.forEach((ry, i) => {
    const right = i % 2 === 0 ? 406 : 106;
    ctx.lineTo(right, ry);
    if (i < rows.length - 1) ctx.lineTo(right, rows[i + 1]);
  });
  ctx.stroke();

  // Fine copper-orange specular ridge along CdS track center
  ctx.strokeStyle = '#C94E2B';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Metallic silver interdigitated comb electrodes between serpentine folds
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 8;
  ctx.lineCap = 'butt';
  [138, 198, 258, 318, 376].forEach((ry, idx) => {
    ctx.beginPath();
    if (idx % 2 === 0) {
      ctx.moveTo(68, ry);
      ctx.lineTo(394, ry);
    } else {
      ctx.moveTo(118, ry);
      ctx.lineTo(444, ry);
    }
    ctx.stroke();
  });

  // Outer translucent epoxy rim shadow
  ctx.strokeStyle = 'rgba(92, 58, 24, 0.38)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 244, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedLdrFaceTex = tex;
  return tex;
}

/** 3. HC-SR501 PIR Emerald FR4 PCB with copper traces, ENIG pads, trimpot legends & BISS0001 silkscreen */
export function getPirPcbTexture(): THREE.CanvasTexture {
  if (cachedPirPcbTex) return cachedPirPcbTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0B7B42');
  grad.addColorStop(1, '#075D31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Authentic routed PCB copper traces under solder mask
  ctx.strokeStyle = 'rgba(42, 185, 110, 0.36)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const traces: Array<Array<[number, number]>> = [
    [[78, 96], [140, 148], [210, 148], [210, 440]],
    [[434, 96], [372, 148], [302, 148], [302, 440]],
    [[256, 256], [256, 444]],
    [[78, 390], [160, 390], [210, 440]],
    [[434, 390], [352, 390], [302, 440]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Crisp white silkscreen outer frame & circular Fresnel seat ring
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, size - 28, size - 28);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 266, 178, 0, Math.PI * 2);
  ctx.stroke();

  // 4 Corner ENIG gold mounting holes
  for (const [mx, my] of [[42, 42], [470, 42], [42, 470], [470, 470]]) {
    drawGoldPad(ctx, mx, my, 18, 9);
  }
  // Scattered ENIG gold vias
  for (const [vx, vy] of [[156, 76], [356, 76], [96, 256], [416, 256], [140, 420], [372, 420]]) {
    drawGoldPad(ctx, vx, vy, 7, 3);
  }

  // Silkscreen legends
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HC-SR501', 256, 56);
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('SX (SENS)', 112, 156);
  ctx.fillText('TX (TIME)', 400, 156);
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText('VCC   OUT   GND', 256, 484);

  // Header gold pads along bottom edge
  for (const px of [170, 256, 342]) {
    drawGoldPad(ctx, px, 444, 15, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedPirPcbTex = tex;
  return tex;
}

/** 4a. HC-SR04 Ultrasonic Front Silkscreen (1024x512 cobalt PCB + traces + ENIG mounting holes) */
export function getUltrasonicFrontTexture(): THREE.CanvasTexture {
  if (cachedUsFrontTex) return cachedUsFrontTex;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0F52B0');
  grad.addColorStop(1, '#0A3B86');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle routed PCB copper traces
  ctx.strokeStyle = 'rgba(96, 175, 255, 0.28)';
  ctx.lineWidth = 7;
  const traces: Array<Array<[number, number]>> = [
    [[230, 256], [420, 256], [462, 440]],
    [[794, 256], [604, 256], [562, 440]],
    [[512, 92], [512, 440]],
    [[372, 440], [372, 340], [230, 340]],
    [[652, 440], [652, 340], [794, 340]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Crisp double silkscreen border
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // 4 Corner ENIG gold mounting holes
  for (const [mx, my] of [[52, 52], [w - 52, 52], [52, h - 52], [w - 52, h - 52]]) {
    drawGoldPad(ctx, mx, my, 24, 12);
  }

  // Transducer outer silkscreen rings + T / R markings
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(230, 256, 178, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(794, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HC-SR04', 512, 252);
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(219,234,254,0.88)';
  ctx.fillText('4.000MHz', 512, 166);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 48px "JetBrains Mono", monospace';
  ctx.fillText('T', 230, 476);
  ctx.fillText('R', 794, 476);

  // 4-Pin Bottom Header Gold Pads + Silkscreen
  const labels = ['VCC', 'TRIG', 'ECHO', 'GND'];
  const xs = [372, 465, 559, 652];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 456, 18, 9);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 424);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedUsFrontTex = tex;
  return tex;
}

/** 4b. HC-SR04 Back Silkscreen (3 real SMD ICs: MAX232, LM324, EM78P153 + traces) */
export function getUltrasonicBackTexture(): THREE.CanvasTexture {
  if (cachedUsBackTex) return cachedUsBackTex;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0A3E8D';
  ctx.fillRect(0, 0, w, h);

  // Routed back copper traces
  ctx.strokeStyle = 'rgba(100, 180, 255, 0.34)';
  ctx.lineWidth = 6;
  for (let y = 130; y <= 370; y += 48) {
    ctx.beginPath();
    ctx.moveTo(140, y);
    ctx.lineTo(884, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // 4 Corner mounting holes
  for (const [mx, my] of [[52, 52], [w - 52, 52], [52, h - 52], [w - 52, h - 52]]) {
    drawGoldPad(ctx, mx, my, 24, 12);
  }

  // 3 Authentic SOIC-16/14 IC Silkscreen Boxes + Pin Pads
  const chips = [
    { x: 185, name: 'MAX232' },
    { x: 440, name: 'LM324' },
    { x: 695, name: 'STC11' },
  ];
  chips.forEach((c) => {
    ctx.fillStyle = '#181E24';
    ctx.fillRect(c.x, 165, 145, 168);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.strokeRect(c.x, 165, 145, 168);
    // Silver gull-wing pins left & right
    ctx.fillStyle = '#CBD5E1';
    for (let p = 0; p < 7; p++) {
      ctx.fillRect(c.x - 16, 178 + p * 22, 16, 9);
      ctx.fillRect(c.x + 145, 178 + p * 22, 16, 9);
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(c.name, c.x + 72, 256);
  });

  // Back header label
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ULTRASONIC RANGING MODULE · 5V DC · 40kHz', 512, 466);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedUsBackTex = tex;
  return tex;
}

/** 4c. Fine metallic woven acoustic steel mesh for HC-SR04 sonar barrels */
export function getSonarMeshTexture(): THREE.CanvasTexture {
  if (cachedSonarMeshTex) return cachedSonarMeshTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  rad.addColorStop(0, '#0F172A');
  rad.addColorStop(0.45, '#1E293B');
  rad.addColorStop(1, '#334155');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Subtle internal metallic acoustic cone ring behind mesh
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 52, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp woven steel diagonal + orthogonal micro-mesh
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i <= size; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Dark inner bevel shadow around edge
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedSonarMeshTex = tex;
  return tex;
}

/** 5a. Crisp AM2302 / DHT22 Front Vented Louver Face (showing subtle internal green PCB behind louvers!) */
export function getDht22FrontTexture(): THREE.CanvasTexture {
  if (cachedDhtFrontTex) return cachedDhtFrontTex;
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(1, '#E8EEF5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Molded front bezel step
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Crisp typographic silkscreen
  ctx.fillStyle = '#1E293B';
  ctx.font = '800 50px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('DHT22', 256, 94);
  ctx.fillStyle = '#64748B';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('AM2302 · ±0.5°C · 0–100%RH', 256, 134);

  // Recessed louvered intake window frame
  ctx.fillStyle = '#DCE4EE';
  ctx.fillRect(48, 166, 416, 384);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 166, 416, 384);

  // 5x4 Deeply shaded intake vents revealing dark-green internal PCB + black NTC bead!
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      const vx = 68 + c * 98;
      const vy = 186 + r * 72;
      // Deep shadow cavity
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(vx, vy, 78, 48);
      // Glimpse of internal emerald capacitive sensor PCB inside middle columns
      if (c === 1 || c === 2) {
        ctx.fillStyle = r === 1 || r === 2 ? '#0B5E38' : '#133228';
        ctx.fillRect(vx + 6, vy + 12, 66, 30);
        // White ceramic humidity element visible inside row 2
        if (r === 2 && c === 1) {
          ctx.fillStyle = '#CBD5E1';
          ctx.fillRect(vx + 16, vy + 18, 44, 18);
        }
      }
      // Top molded white overhang lip shadow
      ctx.fillStyle = '#475569';
      ctx.fillRect(vx, vy, 78, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(vx, vy + 48, 78, 4);
    }
  }

  // Pinout legend along bottom lip
  ctx.fillStyle = '#334155';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.fillText('VCC   DAT   NC   GND', 256, 602);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedDhtFrontTex = tex;
  return tex;
}

/** 5b. AM2302 Molded Rear Case Texture */
export function getDht22BackTexture(): THREE.CanvasTexture {
  if (cachedDhtBackTex) return cachedDhtBackTex;
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF2F7';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Subtle embossed technical spec text on back
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ASAIR AM2302', 256, 260);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('DC 3.3V – 5.5V', 256, 310);
  ctx.fillText('TEMP: -40 ~ +80°C', 256, 354);
  ctx.fillText('HUMI: 0 ~ 100% RH', 256, 398);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDhtBackTex = tex;
  return tex;
}

/** 6a. MQ-2 Gas & Smoke Breakout PCB Silkscreen (512x512 cobalt FR4 + traces + LM393 & LED legends) */
export function getMq2PcbTexture(): THREE.CanvasTexture {
  if (cachedMq2PcbTex) return cachedMq2PcbTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1B43A8');
  grad.addColorStop(1, '#102B73');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Routed PCB copper traces
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.34)';
  ctx.lineWidth = 7;
  const traces: Array<Array<[number, number]>> = [
    [[180, 256], [340, 256], [340, 444]],
    [[180, 310], [260, 310], [260, 444]],
    [[370, 140], [370, 340], [418, 340]],
    [[118, 444], [118, 330], [180, 280]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  // Mounting hole ENIG gold rings
  drawGoldPad(ctx, 44, 44, 20, 10);
  drawGoldPad(ctx, 468, 44, 20, 10);

  // Circular silkscreen under MQ-2 mesh barrel
  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(192, 260, 134, 0, Math.PI * 2);
  ctx.stroke();

  // Silkscreen markings
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MQ-2 GAS', 256, 54);
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(219,234,254,0.9)';
  ctx.fillText('LM393', 402, 274);
  ctx.fillText('PWR   DO', 404, 384);

  // 4-Pin Bottom Header Gold Pads + Silkscreen
  const labels = ['VCC', 'GND', 'DO', 'AO'];
  const xs = [118, 210, 302, 394];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 456, 15, 7);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 492);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMq2PcbTex = tex;
  return tex;
}

/** 6b. High-DPI Stainless Steel Double-Layer Explosion-Proof Woven Mesh for MQ-2 Barrel */
export function getMq2MeshTexture(): THREE.CanvasTexture {
  if (cachedMq2MeshTex) return cachedMq2MeshTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, size, size);

  // Fine woven stainless steel crosshatch
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 4.2;
  for (let i = -size; i < size * 2; i += 14) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Bright metallic specular highlight dots at every wire crossing!
  ctx.fillStyle = '#F1F5F9';
  for (let y = 0; y < size; y += 14) {
    for (let x = 0; x < size; x += 14) {
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMq2MeshTex = tex;
  return tex;
}

/** 7. GY-521 MPU-6050 6-Axis IMU Royal-Blue FR4 PCB Silkscreen (768x768 with copper traces, I2C pull-up legends & ENIG pads) */
export function getMpu6050PcbTexture(): THREE.CanvasTexture {
  if (cachedMpu6050Tex) return cachedMpu6050Tex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0F56C2');
  grad.addColorStop(1, '#083276');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Authentic routed PCB copper traces fanning out from center QFN-24 MEMS chip
  ctx.strokeStyle = 'rgba(116, 192, 255, 0.34)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const traces: Array<Array<[number, number]>> = [
    [[384, 384], [174, 540], [174, 672]],
    [[384, 384], [312, 540], [312, 672]],
    [[384, 384], [456, 540], [456, 672]],
    [[384, 384], [594, 540], [594, 672]],
    [[384, 384], [160, 210], [160, 120]],
    [[384, 384], [610, 230], [610, 440]],
    [[384, 240], [540, 240]],
    [[240, 384], [150, 384]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Crisp double white silkscreen border
  ctx.strokeStyle = 'rgba(255,255,255,0.84)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Two top ENIG gold mounting holes
  drawGoldPad(ctx, 82, 86, 34, 17);
  drawGoldPad(ctx, 686, 86, 34, 17);

  // Scattered ENIG gold vias around QFN-24 perimeter
  for (const [vx, vy] of [
    [256, 256], [512, 256], [256, 512], [512, 512],
    [384, 196], [204, 340], [560, 340], [460, 580],
  ]) {
    drawGoldPad(ctx, vx, vy, 9, 4);
  }

  // Crisp white X & Y accelerometer coordinate arrows (signature GY-521 detail!)
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(116, 504);
  ctx.lineTo(116, 304);
  ctx.moveTo(96, 330);
  ctx.lineTo(116, 298);
  ctx.lineTo(136, 330);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(116, 504);
  ctx.lineTo(306, 504);
  ctx.moveTo(280, 484);
  ctx.lineTo(312, 504);
  ctx.lineTo(280, 524);
  ctx.stroke();
  ctx.font = '800 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Y', 116, 274);
  ctx.fillText('X', 344, 516);

  // Silkscreen titles & SMD legends
  ctx.font = '800 46px "JetBrains Mono", monospace';
  ctx.fillText('GY-521', 384, 92);
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(219,234,254,0.92)';
  ctx.fillText('MPU-6050 · 6-AXIS IMU', 384, 138);
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('U2 3V3', 610, 212);
  ctx.fillText('4.7k I2C', 610, 348);
  ctx.fillText('PWR', 632, 524);

  // Bottom 4-pin header silkscreen + ENIG gold pads
  const labels = ['VCC', 'GND', 'SCL', 'SDA'];
  const xs = [174, 312, 456, 594];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 678, 24, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 736);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMpu6050Tex = tex;
  return tex;
}

/** 8. Capacitive Soil Moisture Sensor v1.2 Matte-Black PCB Silkscreen (paired with physical raised metallic gold plates!) */
export function getSoilProbeTexture(): THREE.CanvasTexture {
  if (cachedSoilTex) return cachedSoilTex;
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1B2129');
  grad.addColorStop(1, '#0F1319');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark copper routing under matte-black solder mask
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 6;
  for (const x of [132, 256, 380]) {
    ctx.beginPath();
    ctx.moveTo(x, 650);
    ctx.lineTo(x, 930);
    ctx.stroke();
  }

  // Outer crisp white silkscreen outline
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Dielectric sensing zone subtle border & water-wave depth icons
  ctx.fillStyle = 'rgba(217, 182, 80, 0.16)';
  ctx.fillRect(42, 60, w - 84, 456);

  // Dashed immersion depth warning line
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(32, 548);
  ctx.lineTo(w - 32, 548);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SOIL MOISTURE v1.2', 256, 598);
  ctx.fillStyle = '#7CECF2';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('▲ MAX IMMERSION LINE ▲', 256, 534);
  ctx.fillStyle = 'rgba(203,213,225,0.85)';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('U1 TLC555  ·  U2 662K', 256, 636);

  // Scattered ENIG vias in electronics zone
  for (const [vx, vy] of [[78, 690], [434, 690], [78, 820], [434, 820]]) {
    drawGoldPad(ctx, vx, vy, 8, 3.5);
  }

  // Bottom 3-pin header gold pads + silkscreen
  const labels = ['VCC', 'GND', 'AOUT'];
  const xs = [132, 256, 380];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 944, 18, 9);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 992);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedSoilTex = tex;
  return tex;
}

/** 9a. KY-037 Sound & Microphone Sensor Crimson-Red FR4 PCB Silkscreen (768x768) */
export function getSoundPcbTexture(): THREE.CanvasTexture {
  if (cachedSoundTex) return cachedSoundTex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#C21F1F');
  grad.addColorStop(1, '#7D1616');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Routed crimson-copper traces under solder mask
  ctx.strokeStyle = 'rgba(254, 178, 178, 0.30)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const traces: Array<Array<[number, number]>> = [
    [[174, 672], [174, 390], [320, 260]],
    [[312, 672], [312, 430], [450, 430]],
    [[456, 672], [456, 360], [570, 360]],
    [[594, 672], [594, 440], [520, 440]],
    [[230, 384], [430, 384]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.84)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Mounting hole ENIG gold pad + vias
  drawGoldPad(ctx, 684, 84, 30, 15);
  for (const [vx, vy] of [[84, 84], [384, 210], [384, 560], [670, 560]]) {
    drawGoldPad(ctx, vx, vy, 9, 4);
  }

  // Circular silkscreen footprint under electret mic capsule
  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(230, 392, 134, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '800 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MIC1', 230, 566);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.fillText('KY-037', 384, 88);
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(254, 226, 226, 0.92)';
  ctx.fillText('LM393 · HIGH-SENS MIC', 384, 130);
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('L1 PWR   L2 DO', 580, 566);

  // Exact KY-037 4-pin legend: AO · GND · VCC · DO
  const labels = ['AO', 'GND', 'VCC', 'DO'];
  const xs = [174, 312, 456, 594];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 678, 24, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 736);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedSoundTex = tex;
  return tex;
}

/** 9b. Woven Black Acoustic Felt Windscreen Micro-Texture for KY-037 Electret Mic Capsule */
export function getMicFeltTexture(): THREE.CanvasTexture {
  if (cachedMicFeltTex) return cachedMicFeltTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rad = ctx.createRadialGradient(128, 128, 16, 128, 128, 128);
  rad.addColorStop(0, '#14181E');
  rad.addColorStop(0.75, '#1D232B');
  rad.addColorStop(1, '#0E1217');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric acoustic condenser slots visible beneath the felt fabric
  ctx.strokeStyle = 'rgba(10, 14, 18, 0.72)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Fine woven acoustic felt micro-pores (deterministic)
  for (let y = 8; y < size; y += 8) {
    for (let x = 8; x < size; x += 8) {
      const bright = (x + y) % 16 === 0;
      ctx.fillStyle = bright ? 'rgba(148, 163, 184, 0.14)' : 'rgba(2, 6, 12, 0.35)';
      ctx.fillRect(x, y, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMicFeltTex = tex;
  return tex;
}

/** 10. TowerPro SG90 Micro Servo 9g Authentic Foil-Bordered Side Decal Texture (768x384) */
export function getServoLabelTexture(): THREE.CanvasTexture {
  if (cachedServoLabelTex) return cachedServoLabelTex;
  const w = 768;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Crisp satin white-silver adhesive label with metallic trim border
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#F8FAFC');
  bg.addColorStop(0.5, '#FFFFFF');
  bg.addColorStop(1, '#E2E8F0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Iconic deep-navy TowerPro top header banner with accent gold stripe
  ctx.fillStyle = '#0A2540';
  ctx.fillRect(20, 20, w - 40, 108);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(20, 128, w - 40, 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 58px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TowerPro™', 384, 92);

  // Main blue SG90 9g model designation
  ctx.fillStyle = '#0E4DA4';
  ctx.font = '900 84px "JetBrains Mono", monospace';
  ctx.fillText('SG90 9g', 384, 232);

  // Subtitle + voltage & compliance markings
  ctx.fillStyle = '#334155';
  ctx.font = '800 30px "JetBrains Mono", monospace';
  ctx.fillText('MICRO SERVO  ·  4.8V–6.0V', 384, 292);

  ctx.fillStyle = '#64748B';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('0–180° PWM', 42, 348);
  ctx.textAlign = 'right';
  ctx.fillText('CE  RoHS', w - 42, 348);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedServoLabelTex = tex;
  return tex;
}

/** 11. Active Piezo Buzzer Matte-Black Top Ring with Laser-Etched Polarity & Spec Markings (512x512) */
export function getBuzzerTopTexture(): THREE.CanvasTexture {
  if (cachedBuzzerTopTex) return cachedBuzzerTopTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rad = ctx.createRadialGradient(256, 240, 52, 256, 256, 256);
  rad.addColorStop(0, '#222831');
  rad.addColorStop(0.72, '#151A21');
  rad.addColorStop(1, '#0D1015');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric machined mold grooves
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  // Dark recess halo around physical 3D acoustic port
  ctx.fillStyle = '#05070A';
  ctx.beginPath();
  ctx.arc(256, 256, 86, 0, Math.PI * 2);
  ctx.fill();

  // Crisp polarity '+' circle emblem on left (-X anode side)
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(118, 256, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 54px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('+', 118, 274);

  // Crisp laser-etched part stamp along top & bottom arcs
  ctx.fillStyle = 'rgba(226,232,240,0.86)';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.fillText('TMB12A05', 256, 108);
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(148,163,184,0.88)';
  ctx.fillText('5V · 2300Hz', 256, 424);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedBuzzerTopTex = tex;
  return tex;
}

/** 12a. 5V Relay Module Emerald FR4 Breakout PCB Silkscreen (768x768 with copper traces, HV air-gap milling & ENIG pads) */
export function getRelayPcbTexture(): THREE.CanvasTexture {
  if (cachedRelayPcbTex) return cachedRelayPcbTex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0E7C4B');
  grad.addColorStop(1, '#074B2C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Routed emerald-copper signal & coil drive traces under solder mask
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.28)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const lowVTraces: Array<Array<[number, number]>> = [
    [[218, 124], [218, 220], [560, 220], [560, 280]],
    [[384, 124], [384, 200], [648, 200], [648, 460]],
    [[550, 124], [550, 270], [620, 310]],
    [[620, 350], [620, 490], [450, 490]],
  ];
  for (const t of lowVTraces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Thick high-current copper traces routing relay contacts to NO / COM / NC screw terminals
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.34)';
  ctx.lineWidth = 20;
  for (const x of [218, 384, 550]) {
    ctx.beginPath();
    ctx.moveTo(x, 470);
    ctx.lineTo(x, 650);
    ctx.stroke();
  }

  // Signature HV air-gap isolation milling slots cut into FR4 between coil & mains contacts!
  ctx.fillStyle = '#090D12';
  ctx.fillRect(92, 520, 96, 18);
  ctx.fillRect(262, 520, 88, 18);
  ctx.fillRect(426, 520, 88, 18);

  // Crisp double white silkscreen border
  ctx.strokeStyle = 'rgba(255,255,255,0.84)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Corner mounting hole ENIG gold pads + scattered stitching vias
  for (const [mx, my] of [[62, 62], [706, 62], [62, 706], [706, 706]]) {
    drawGoldPad(ctx, mx, my, 28, 14);
  }
  for (const [vx, vy] of [[126, 210], [588, 184], [690, 320], [690, 480], [110, 460]]) {
    drawGoldPad(ctx, vx, vy, 9, 4);
  }

  // Pin & SMD component silkscreen legends
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VCC    GND    IN1', 384, 78);
  ctx.fillText('NO     COM     NC', 384, 728);

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(220,252,231,0.92)';
  ctx.fillText('U1 PC817', 636, 232);
  ctx.fillText('D1 1N4148', 636, 390);
  ctx.fillText('PWR', 648, 148);
  ctx.fillText('IN1', 648, 528);

  for (const px of [218, 384, 550]) {
    drawGoldPad(ctx, px, 124, 22, 11);
    drawGoldPad(ctx, px, 650, 24, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedRelayPcbTex = tex;
  return tex;
}

/** 12b. Iconic Sky-Blue Songle SRD-05VDC-SL-C Electromagnetic Relay Top Spec Stamp (768x576) */
export function getRelayCubeTexture(): THREE.CanvasTexture {
  if (cachedRelayCubeTex) return cachedRelayCubeTex;
  const w = 768;
  const h = 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0288D1');
  grad.addColorStop(1, '#0270B2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Songle brand header & safety badges
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SONGLE', 54, 114);

  // Safety cert marks (UL / TUV / CQC)
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.strokeRect(486, 56, 76, 48);
  ctx.strokeRect(576, 56, 76, 48);
  ctx.strokeRect(666, 56, 54, 48);
  ctx.font = '800 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('cUL', 524, 88);
  ctx.fillText('TUV', 614, 88);
  ctx.fillText('CQC', 693, 88);

  // Model & electrical ratings
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 48px "JetBrains Mono", monospace';
  ctx.fillText('SRD-05VDC-SL-C', 384, 198);

  ctx.font = '800 30px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(224,242,254,0.96)';
  ctx.fillText('10A 250VAC   10A 125VAC', 384, 266);
  ctx.fillText('10A 30VDC    10A 28VDC', 384, 314);
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText('COIL: 5VDC · 360mW · SPDT', 384, 368);

  // Clean engineering SPDT coil & changeover armature schematic
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.strokeRect(190, 424, 96, 56);
  ctx.beginPath();
  // Diagonal coil core line
  ctx.moveTo(208, 480);
  ctx.lineTo(268, 424);
  // Coil leads
  ctx.moveTo(140, 452);
  ctx.lineTo(190, 452);
  ctx.moveTo(286, 452);
  ctx.lineTo(324, 452);
  // Dashed magnetic linkage
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(338, 452);
  ctx.lineTo(410, 452);
  ctx.stroke();
  ctx.restore();

  // SPDT COM -> NC / NO switch
  ctx.beginPath();
  ctx.moveTo(416, 452);
  ctx.lineTo(468, 452);
  ctx.lineTo(548, 424); // movable armature toward NC
  ctx.moveTo(558, 424);
  ctx.lineTo(626, 424); // NC lead
  ctx.moveTo(558, 480);
  ctx.lineTo(626, 480); // NO lead
  ctx.stroke();

  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillText('NC', 592, 412);
  ctx.fillText('NO', 592, 514);
  ctx.fillText('COM', 432, 492);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedRelayCubeTex = tex;
  return tex;
}

/** 13a. SSD1306 0.96" I2C OLED Carrier PCB Front Silkscreen (768x768) */
export function getOledPcbTexture(): THREE.CanvasTexture {
  if (cachedOledPcbTex) return cachedOledPcbTex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1347A6');
  grad.addColorStop(1, '#08245C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle routed I2C copper traces under blue solder mask
  ctx.strokeStyle = 'rgba(116, 192, 255, 0.30)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (const [x1, x2] of [[198, 240], [322, 340], [446, 428], [570, 528]]) {
    ctx.beginPath();
    ctx.moveTo(x1, 680);
    ctx.lineTo(x1, 590);
    ctx.lineTo(x2, 540);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // 4 Corner mounting holes with ENIG gold rings
  for (const [mx, my] of [[66, 66], [702, 66], [66, 702], [702, 702]]) {
    drawGoldPad(ctx, mx, my, 32, 16);
  }

  // Bottom 4-pin header gold pads + crisp white legend
  const labels = ['GND', 'VCC', 'SCL', 'SDA'];
  const xs = [198, 322, 446, 570];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 678, 24, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[i], px, 738);
  });

  ctx.fillStyle = 'rgba(219,234,254,0.95)';
  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.fillText('0.96" OLED · SSD1306 · 0x3C', 384, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedOledPcbTex = tex;
  return tex;
}

/** 13b. SSD1306 OLED Rear Carrier PCB Silkscreen (LDO, I2C pull-ups, 0x78/0x7A address jumper) */
export function getOledBackPcbTexture(): THREE.CanvasTexture {
  if (cachedOledBackPcbTex) return cachedOledBackPcbTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0E3A8A');
  grad.addColorStop(1, '#071E4C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  for (const [mx, my] of [[44, 44], [468, 44], [44, 468], [468, 468]]) {
    drawGoldPad(ctx, mx, my, 20, 10);
  }

  // Address select solder jumper pads (0x78 / 0x7A)
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IIC ADDRESS SELECT', 256, 98);
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('0x78 (0x3C)    0x7A (0x3D)', 256, 134);
  for (const px of [186, 256, 326]) {
    ctx.fillStyle = '#D9B650';
    ctx.fillRect(px - 16, 148, 32, 22);
  }

  ctx.fillStyle = 'rgba(219,234,254,0.9)';
  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillText('U1 662K 3.3V LDO', 256, 250);
  ctx.fillText('R3 R4 4.7kΩ I2C PULL-UPS', 256, 316);
  ctx.fillText('VCC: 3.3V–5V · 128×64', 256, 380);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedOledBackPcbTex = tex;
  return tex;
}

/** 13c. Crisp Dual-Zone Yellow/Cyan 128x64 Pixel OLED Screen Canvas Renderer */
export function drawOledScreenCanvas(
  canvas: HTMLCanvasElement,
  line1: string,
  line2: string,
  active: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#03070D';
  ctx.fillRect(0, 0, w, h);

  if (!active) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    return;
  }

  // Iconic top 16px Yellow OLED Status Bar
  ctx.fillStyle = '#FACC15';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText((line1 || 'CIRCUITLAB 3D').slice(0, 16), 20, 44);
  // I2C link indicator + mini battery bars
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 3;
  ctx.strokeRect(w - 78, 16, 52, 28);
  ctx.fillRect(w - 72, 22, 12, 16);
  ctx.fillRect(w - 56, 22, 12, 16);
  ctx.fillRect(w - 40, 22, 10, 16);

  // Thin physical dead-band gap between yellow & cyan OLED pixel matrices
  ctx.fillStyle = '#010306';
  ctx.fillRect(0, 58, w, 12);

  // Main 48px Electric-Cyan OLED Telemetry Zone
  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 40px "JetBrains Mono", monospace';
  ctx.fillText((line2 || 'OLED READY 0x3C').slice(0, 16), 20, 118);

  // Subtle framed oscilloscope grid behind waveform
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 142, w - 40, 96);
  ctx.beginPath();
  ctx.moveTo(20, 190);
  ctx.lineTo(w - 20, 190);
  for (let gx = 100; gx < w - 20; gx += 80) {
    ctx.moveTo(gx, 142);
    ctx.lineTo(gx, 238);
  }
  ctx.stroke();

  // Live crisp cyan sine-wave telemetry trace
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 24; x <= w - 24; x += 6) {
    const t = (x - 24) / (w - 48);
    const y = 190 + Math.sin(t * Math.PI * 4) * 32;
    if (x === 24) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Authentic OLED sub-pixel matrix scanline overlay
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let x = 0; x < w; x += 6) {
    ctx.fillRect(x, 0, 1.5, h);
  }
}

/** 14. WS2812B 8-LED RGB NeoPixel Stick Matte-Black FR4 PCB Silkscreen (1024x256 with daisy-chain traces & DOUT pads) */
export function getNeoPixelPcbTexture(): THREE.CanvasTexture {
  if (cachedNeoPixelPcbTex) return cachedNeoPixelPcbTex;
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1A2029');
  grad.addColorStop(1, '#0F1319');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark-copper 5V / GND bus rails & DIN->DOUT daisy-chain traces
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(48, 70);
  ctx.lineTo(976, 70);
  ctx.moveTo(48, 174);
  ctx.lineTo(976, 174);
  ctx.stroke();

  // Daisy-chain data line arrows between D0 -> D1 -> ... -> D7
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i++) {
    const x1 = 108 + i * 116 + 44;
    const x2 = 108 + (i + 1) * 116 - 44;
    ctx.beginPath();
    ctx.moveTo(x1, 122);
    ctx.lineTo(x2, 122);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // End mounting holes (ENIG gold rings)
  drawGoldPad(ctx, 42, 42, 16, 8);
  drawGoldPad(ctx, 982, 42, 16, 8);

  // 8 LED index numbers & capacitor legends
  ctx.textAlign = 'center';
  for (let i = 0; i < 8; i++) {
    const lx = 108 + i * 116;
    ctx.fillStyle = 'rgba(226,232,240,0.92)';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.fillText(`D${i}`, lx, 46);
    ctx.fillStyle = 'rgba(148,163,184,0.78)';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(`C${i + 1}`, lx, 198);
  }

  ctx.fillStyle = '#7CECF2';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillText('WS2812B · 8× RGB NEOPIXEL · 5V  DIN  GND', 512, 234);

  // 3 Center-bottom input gold pads + 3 right-edge DOUT expansion pads
  for (const px of [436, 512, 588]) {
    drawGoldPad(ctx, px, 200, 14, 7);
  }
  for (const py of [82, 128, 174]) {
    ctx.fillStyle = '#D9B650';
    ctx.fillRect(974, py - 10, 26, 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedNeoPixelPcbTex = tex;
  return tex;
}

/** 15. TCRT5000 IR Obstacle / Line-Follower Royal-Blue FR4 PCB Silkscreen (768x768) */
export function getIrPcbTexture(): THREE.CanvasTexture {
  if (cachedIrPcbTex) return cachedIrPcbTex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#104EC2');
  grad.addColorStop(1, '#082E7A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Routed blue-copper signal & comparator traces under solder mask
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.30)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const traces: Array<Array<[number, number]>> = [
    [[174, 678], [174, 420], [320, 310]],
    [[312, 678], [312, 510], [450, 510]],
    [[456, 678], [456, 380], [560, 380]],
    [[594, 678], [594, 340], [480, 260]],
    [[240, 140], [240, 280], [360, 280]],
    [[528, 140], [528, 280], [420, 280]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.84)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Central M3 mounting hole with ENIG gold collar + stitching vias
  drawGoldPad(ctx, 384, 520, 34, 17);
  for (const [vx, vy] of [[86, 180], [682, 180], [104, 520], [664, 520]]) {
    drawGoldPad(ctx, vx, vy, 9, 4);
  }

  // Front IR Emitter / Photodiode alignment silkscreen marks
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TX 940nm', 238, 92);
  ctx.fillText('RX PHOTO', 530, 92);

  ctx.font = '800 42px "JetBrains Mono", monospace';
  ctx.fillText('TCRT5000', 384, 166);
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(219,234,254,0.92)';
  ctx.fillText('LM393 · IR REFLECTANCE', 384, 208);
  ctx.fillText('PWR       DO', 540, 560);

  // 4-Pin Bottom Header Gold Pads + Silkscreen (VCC · GND · DO · AO)
  const labels = ['VCC', 'GND', 'DO', 'AO'];
  const xs = [174, 312, 456, 594];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 678, 24, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 738);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedIrPcbTex = tex;
  return tex;
}

/** 16. GY-BMP280 Barometric Pressure & Altitude Iconic Royal-Purple FR4 PCB Silkscreen (768x768) */
export function getBmp280PcbTexture(): THREE.CanvasTexture {
  if (cachedBmp280PcbTex) return cachedBmp280PcbTex;
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#5B21B6');
  grad.addColorStop(1, '#32106B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Routed violet-copper I2C & LDO traces under glossy purple solder mask
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.30)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const traces: Array<Array<[number, number]>> = [
    [[174, 678], [174, 520], [270, 420]],
    [[312, 678], [312, 540], [384, 460]],
    [[456, 678], [456, 510], [430, 400]],
    [[594, 678], [594, 490], [460, 380]],
    [[384, 340], [210, 260], [210, 170]],
    [[384, 340], [560, 260], [560, 170]],
  ];
  for (const t of traces) {
    ctx.beginPath();
    t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Two top corner ENIG mounting holes + perimeter stitching vias
  drawGoldPad(ctx, 82, 86, 34, 17);
  drawGoldPad(ctx, 686, 86, 34, 17);
  for (const [vx, vy] of [
    [250, 240], [518, 240], [250, 490], [518, 490],
    [136, 360], [632, 360],
  ]) {
    drawGoldPad(ctx, vx, vy, 9, 4);
  }

  // Crisp silkscreen outline around central Bosch BMP280 LGA-8 metal pressure sensor
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.strokeRect(310, 290, 148, 176);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 46px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GY-BMP280', 384, 92);
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(237,233,254,0.92)';
  ctx.fillText('BOSCH · 300–1100 hPa · 0x76', 384, 138);
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('U1 662K', 180, 236);
  ctx.fillText('4.7k I2C', 588, 236);
  ctx.fillText('PWR', 610, 520);

  // 4-Pin Bottom Header Gold Pads + Silkscreen (VCC · GND · SCL · SDA)
  const labels = ['VCC', 'GND', 'SCL', 'SDA'];
  const xs = [174, 312, 456, 594];
  xs.forEach((px, i) => {
    drawGoldPad(ctx, px, 678, 24, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(labels[i], px, 738);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedBmp280PcbTex = tex;
  return tex;
}
