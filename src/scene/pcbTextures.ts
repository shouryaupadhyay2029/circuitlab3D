import * as THREE from 'three';
import {
  ARDUINO_UNO_PINS,
  UNO_DEPTH_MM,
  UNO_WIDTH_MM,
} from '../components-sdk/boards/arduinoUno';

/**
 * High-resolution (2048 x 1594) procedural PBR texture suite for the Arduino Uno R3:
 *  - Albedo map (authentic Arduino Teal solder mask, 45° copper traces, gold/silver pads, crisp silkscreen)
 *  - Roughness map (glossy copper trace sheen under clearcoat vs satin solder mask vs matte white silkscreen)
 *  - Bump map (subtle raised copper traces & silkscreen relief)
 *  - Underside PCB map (solder joints & back silkscreen)
 *  - ATmega328P-PU laser-etched epoxy IC texture
 *  - Precision anti-static ESD cutting mat texture
 */

// Crisp 1536px texture saves ~44% GPU VRAM while staying razor-sharp at close-up zoom
const TEX_W = 1536;
const TEX_H = Math.round((UNO_DEPTH_MM / UNO_WIDTH_MM) * TEX_W);

const pxX = (mm: number) => (mm / UNO_WIDTH_MM) * TEX_W;
const pxY = (mm: number) => (mm / UNO_DEPTH_MM) * TEX_H;

/** Shared trace paths so albedo, roughness, and bump maps align 100% */
function drawCopperTraces(ctx: CanvasRenderingContext2D, strokeColor: string, lineWidthScale = 1) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 14 digital traces fanning from ATmega328P DIP top row -> top digital headers with authentic 45° mitres
  ctx.lineWidth = 5.5 * lineWidthScale;
  for (let i = 0; i < 14; i++) {
    const icX = pxX(32.0 + i * 2.48);
    const icY = pxY(32.0);
    const dstX = pxX(29.2 + i * 2.54 + (i >= 6 ? 1.52 : 0));
    const dstY = pxY(3.4);
    const midY1 = pxY(26.5 - (i % 5) * 1.15);
    const midY2 = pxY(12.2 - (i % 4) * 1.0);
    const bendX = dstX + (icX - dstX) * 0.28;

    ctx.beginPath();
    ctx.moveTo(icX, icY);
    ctx.lineTo(icX, midY1);
    ctx.lineTo(bendX, midY2);
    ctx.lineTo(dstX, pxY(7.8));
    ctx.lineTo(dstX, dstY);
    ctx.stroke();
  }

  // 6 analog traces from ATmega328P bottom-right -> A0..A5 header
  ctx.lineWidth = 5.5 * lineWidthScale;
  for (let i = 0; i < 6; i++) {
    const icX = pxX(49.5 + i * 2.54);
    const icY = pxY(40.2);
    const dstX = pxX(51.05 + i * 2.54);
    const dstY = pxY(50.2);
    ctx.beginPath();
    ctx.moveTo(icX, icY);
    ctx.lineTo(icX, pxY(43.8 + (i % 2) * 0.9));
    ctx.lineTo(dstX, pxY(46.2));
    ctx.lineTo(dstX, dstY);
    ctx.stroke();
  }

  // USB differential pair + 16U2 -> TX/RX/L routing
  ctx.lineWidth = 4.5 * lineWidthScale;
  const usbPaths: Array<Array<[number, number]>> = [
    [[11.5, 14.2], [16.5, 14.2], [18.5, 16.2], [18.5, 22.0]],
    [[11.5, 16.0], [15.5, 16.0], [17.5, 18.0], [17.5, 22.8]],
    [[21.2, 23.8], [24.8, 21.4], [27.5, 21.4]],
    [[21.2, 25.0], [24.8, 24.0], [27.5, 24.0]],
    [[22.0, 21.5], [24.8, 14.5], [30.2, 14.5], [30.2, 5.2]],
  ];
  for (const pts of usbPaths) {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) ctx.moveTo(pxX(x), pxY(y));
      else ctx.lineTo(pxX(x), pxY(y));
    });
    ctx.stroke();
  }

  // Heavy power distribution rails (DC Jack -> Regulator -> Capacitors -> Power Header)
  ctx.lineWidth = 12 * lineWidthScale;
  ctx.beginPath();
  ctx.moveTo(pxX(11.0), pxY(43.5));
  ctx.lineTo(pxX(16.6), pxY(43.5));
  ctx.lineTo(pxX(16.6), pxY(36.0));
  ctx.moveTo(pxX(16.6), pxY(43.5));
  ctx.lineTo(pxX(24.5), pxY(43.5));
  ctx.lineTo(pxX(28.5), pxY(47.8));
  ctx.lineTo(pxX(45.5), pxY(47.8));
  ctx.stroke();

  ctx.restore();
}

export interface UnoPbrMaps {
  topMap: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  bottomMap: THREE.CanvasTexture;
  chipMap: THREE.CanvasTexture;
}

let cachedUnoPbrMaps: UnoPbrMaps | null = null;
let cachedEsdMatTexture: THREE.CanvasTexture | null = null;

export function createUnoPbrMaps(): UnoPbrMaps {
  if (cachedUnoPbrMaps) return cachedUnoPbrMaps;
  // === 1. TOP ALBEDO ===
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = TEX_W;
  albedoCanvas.height = TEX_H;
  const ctx = albedoCanvas.getContext('2d')!;

  // Rich Deep Signature Arduino Jewel-Teal Soldermask Enamel
  const grad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  grad.addColorStop(0, '#00848F');
  grad.addColorStop(0.5, '#006E78');
  grad.addColorStop(1, '#005A63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Subtle FR4 fiberglass micro-grid (lightweight)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1;
  for (let x = 0; x < TEX_W; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, TEX_H);
    ctx.stroke();
  }
  for (let y = 0; y < TEX_H; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(TEX_W, y);
    ctx.stroke();
  }

  // Ground-plane copper pour relief zones (authentic etched PCB contrast)
  ctx.fillStyle = 'rgba(28, 186, 196, 0.16)';
  ctx.fillRect(pxX(22), pxY(11), pxX(38), pxY(17));
  ctx.fillRect(pxX(10), pxY(28), pxX(18), pxY(14));

  // Crisp brighter copper traces beneath glossy enamel mask
  drawCopperTraces(ctx, '#1DAEB8', 0.92);

  // Gold/ENIG vias scattered realistically across the board
  const vias: Array<[number, number]> = [
    [18.2, 11.4], [21.5, 13.8], [26.4, 17.5], [31.2, 13.5], [37.4, 12.8], [43.5, 14.1],
    [49.6, 13.4], [55.2, 13.8], [61.2, 13.5], [22.8, 27.6], [28.4, 28.4], [34.2, 26.8],
    [42.2, 27.2], [48.6, 26.5], [55.0, 27.1], [60.8, 25.4], [24.2, 38.6], [30.4, 44.5],
    [36.8, 45.2], [44.2, 44.8], [58.4, 45.2], [62.4, 43.0], [13.0, 23.0], [13.0, 32.0],
  ];
  for (const [vx, vy] of vias) {
    ctx.fillStyle = '#D7B764';
    ctx.beginPath();
    ctx.arc(pxX(vx), pxY(vy), 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#062C30';
    ctx.beginPath();
    ctx.arc(pxX(vx), pxY(vy), 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // White silkscreen crisp graphics & technical markings
  ctx.strokeStyle = 'rgba(247, 250, 251, 0.94)';
  ctx.fillStyle = 'rgba(247, 250, 251, 0.96)';
  ctx.lineWidth = 3.5;

  // Component courtyard outlines (like real KiCad / Eagle Uno R3 gerbers)
  ctx.strokeRect(pxX(1.0), pxY(1.0), pxX(64.2), pxY(51.3));
  // DIP-28 courtyard outline
  ctx.strokeRect(pxX(29.2), pxY(31.2), pxX(37.6), pxY(9.8));
  // USB-B silkscreen outline
  ctx.strokeRect(pxX(0.8), pxY(9.0), pxX(12.2), pxY(12.4));
  // DC jack outline
  ctx.strokeRect(pxX(0.8), pxY(39.4), pxX(12.4), pxY(9.6));

  // Dark high-contrast ink strips behind pin silkscreen rows so pin names stay sharp from ISO distance!
  ctx.fillStyle = 'rgba(5, 24, 30, 0.72)';
  ctx.beginPath();
  ctx.roundRect(pxX(17.2), pxY(5.3), pxX(48.6), pxY(4.4), 8);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(pxX(27.0), pxY(43.6), pxX(38.8), pxY(4.5), 8);
  ctx.fill();

  // Header pin silkscreen labels (bold 26px high-contrast white on dark ink strip)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pin of ARDUINO_UNO_PINS) {
    if (!pin.silkscreen) continue;
    const xMm = pin.position[0] / 0.1 + UNO_WIDTH_MM / 2;
    const isTop = pin.headerGroup === 'digital-high' || pin.headerGroup === 'digital-low';

    ctx.save();
    const labelX = pxX(xMm);
    const labelY = isTop ? pxY(7.5) : pxY(45.85);
    ctx.translate(labelX, labelY);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(pin.silkscreen, 0, 0);
    ctx.restore();
  }

  // Section Banners & Brackets
  ctx.font = '700 21px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText('DIGITAL (PWM ~)', pxX(45.2), pxY(11.5));
  ctx.fillText('POWER', pxX(37.2), pxY(41.9));
  ctx.fillText('ANALOG IN', pxX(57.4), pxY(41.9));

  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(pxX(28.4), pxY(10.0));
  ctx.lineTo(pxX(64.4), pxY(10.0));
  ctx.moveTo(pxX(27.5), pxY(43.2));
  ctx.lineTo(pxX(46.8), pxY(43.2));
  ctx.moveTo(pxX(50.3), pxY(43.2));
  ctx.lineTo(pxX(64.6), pxY(43.2));
  ctx.stroke();

  // Fresh Crisp Arduino Uno R3 Branding Lockup
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(pxX(36.2), pxY(16.0), pxX(12.2), pxY(5.7), 12);
  ctx.fill();

  ctx.fillStyle = '#007C84';
  ctx.font = '700 70px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UNO', pxX(42.3), pxY(19.1));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 33px "Space Grotesk", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ARDUINO', pxX(29.8), pxY(14.8));

  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText('REV3 · ATMEGA328P-PU', pxX(36.2), pxY(23.5));

  // Authentic Infinity Badge Circle with - / + inside loops
  const infX = pxX(53.0);
  const infY = pxY(18.8);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.arc(infX, infY, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(infX - 13, infY, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(infX + 13, infY, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText('-', infX - 13, infY + 1);
  ctx.fillText('+', infX + 13, infY + 1);

  // LED Silkscreen Labels
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('L', pxX(23.2), pxY(14.5));
  ctx.fillText('TX', pxX(23.2), pxY(21.4));
  ctx.fillText('RX', pxX(23.2), pxY(24.0));
  ctx.textAlign = 'left';
  ctx.fillText('ON', pxX(59.5), pxY(16.2));

  // Technical designators
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ICSP', pxX(64.6), pxY(22.2));
  ctx.fillText('RESET', pxX(6.4), pxY(9.8));
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fillText('16MHz', pxX(21.5), pxY(19.9));
  ctx.fillText('5V REG', pxX(16.6), pxY(32.8));
  ctx.fillText('500mA', pxX(15.2), pxY(10.2));

  // Pin 1 orientation dot for ATmega328P
  ctx.fillStyle = '#F7FAFA';
  ctx.beginPath();
  ctx.arc(pxX(29.8), pxY(33.4), 9, 0, Math.PI * 2);
  ctx.fill();

  const topMap = new THREE.CanvasTexture(albedoCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = 16;

  // === 2. TOP ROUGHNESS MAP (copper traces glossier, silkscreen matte) ===
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = TEX_W / 2;
  roughCanvas.height = Math.round((UNO_DEPTH_MM / UNO_WIDTH_MM) * (TEX_W / 2));
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#5E5E5E';
  rctx.fillRect(0, 0, roughCanvas.width, roughCanvas.height);
  rctx.save();
  rctx.scale(0.5, 0.5);
  drawCopperTraces(rctx, '#383838', 1.0);
  rctx.restore();
  const topRoughness = new THREE.CanvasTexture(roughCanvas);
  topRoughness.anisotropy = 4;

  // === 3. TOP BUMP MAP (subtle raised copper trace relief) ===
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = TEX_W / 2;
  bumpCanvas.height = Math.round((UNO_DEPTH_MM / UNO_WIDTH_MM) * (TEX_W / 2));
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
  bctx.save();
  bctx.scale(0.5, 0.5);
  drawCopperTraces(bctx, '#B8B8B8', 1.0);
  bctx.restore();
  const topBump = new THREE.CanvasTexture(bumpCanvas);
  topBump.anisotropy = 4;

  // === 4. BOTTOM PCB MAP ===
  const botCanvas = document.createElement('canvas');
  botCanvas.width = 1024;
  botCanvas.height = Math.round((UNO_DEPTH_MM / UNO_WIDTH_MM) * 1024);
  const botCtx = botCanvas.getContext('2d')!;
  botCtx.fillStyle = '#006B72';
  botCtx.fillRect(0, 0, botCanvas.width, botCanvas.height);

  for (const pin of ARDUINO_UNO_PINS) {
    const xMm = pin.position[0] / 0.1 + UNO_WIDTH_MM / 2;
    const zMm = pin.position[2] / 0.1 + UNO_DEPTH_MM / 2;
    const x = (xMm / UNO_WIDTH_MM) * botCanvas.width;
    const y = (zMm / UNO_DEPTH_MM) * botCanvas.height;
    botCtx.fillStyle = '#D9C386';
    botCtx.beginPath();
    botCtx.arc(x, y, 8.5, 0, Math.PI * 2);
    botCtx.fill();
    botCtx.fillStyle = '#142022';
    botCtx.beginPath();
    botCtx.arc(x, y, 3, 0, Math.PI * 2);
    botCtx.fill();
  }

  for (let i = 0; i < 14; i++) {
    const x = ((31.5 + i * 2.54) / UNO_WIDTH_MM) * botCanvas.width;
    for (const yMm of [32.3, 39.9]) {
      const y = (yMm / UNO_DEPTH_MM) * botCanvas.height;
      botCtx.fillStyle = '#CFD6DC';
      botCtx.beginPath();
      botCtx.arc(x, y, 6.5, 0, Math.PI * 2);
      botCtx.fill();
    }
  }

  botCtx.fillStyle = 'rgba(245, 249, 250, 0.85)';
  botCtx.font = '700 32px "Space Grotesk", sans-serif';
  botCtx.textAlign = 'center';
  botCtx.fillText('ARDUINO UNO REV3', botCanvas.width * 0.5, botCanvas.height * 0.36);
  botCtx.font = '500 17px "JetBrains Mono", monospace';
  botCtx.fillText('CIRCUITLAB 3D · COMPONENT 01 DIGITAL TWIN', botCanvas.width * 0.5, botCanvas.height * 0.43);

  const bottomMap = new THREE.CanvasTexture(botCanvas);
  bottomMap.colorSpace = THREE.SRGBColorSpace;
  bottomMap.anisotropy = 8;

  // === 5. ATMEGA328P-PU CHIP TEXTURE ===
  const chipCanvas = document.createElement('canvas');
  chipCanvas.width = 1024;
  chipCanvas.height = 256;
  const cctx = chipCanvas.getContext('2d')!;
  cctx.fillStyle = '#15181B';
  cctx.fillRect(0, 0, 1024, 256);

  // Subtle matte epoxy grain
  for (let i = 0; i < 1600; i++) {
    cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
    cctx.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2);
  }

  cctx.strokeStyle = 'rgba(255,255,255,0.07)';
  cctx.lineWidth = 6;
  cctx.strokeRect(10, 10, 1004, 236);

  // Pin-1 notch & circular ejector dimple
  cctx.fillStyle = '#090A0C';
  cctx.beginPath();
  cctx.arc(0, 128, 38, -Math.PI / 2, Math.PI / 2);
  cctx.fill();

  cctx.fillStyle = '#1F2328';
  cctx.beginPath();
  cctx.arc(78, 192, 20, 0, Math.PI * 2);
  cctx.fill();
  cctx.strokeStyle = 'rgba(255,255,255,0.08)';
  cctx.lineWidth = 2;
  cctx.stroke();

  cctx.fillStyle = 'rgba(238, 244, 250, 0.90)';
  cctx.font = '700 44px "Space Grotesk", sans-serif';
  cctx.fillText('ATMEL', 152, 90);

  cctx.font = '700 54px "JetBrains Mono", monospace';
  cctx.fillStyle = 'rgba(248, 252, 255, 0.96)';
  cctx.fillText('ATMEGA328P-PU', 152, 160);

  cctx.font = '600 28px "JetBrains Mono", monospace';
  cctx.fillStyle = 'rgba(198, 210, 220, 0.74)';
  cctx.fillText('35473D   2648   16MHz-AVR', 152, 212);

  const chipMap = new THREE.CanvasTexture(chipCanvas);
  chipMap.colorSpace = THREE.SRGBColorSpace;
  chipMap.anisotropy = 8;

  cachedUnoPbrMaps = { topMap, topRoughness, topBump, bottomMap, chipMap };
  return cachedUnoPbrMaps;
}

export function createEsdMatTexture(): THREE.CanvasTexture {
  if (cachedEsdMatTexture) return cachedEsdMatTexture;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Fresh architectural slate-graphite ESD workbench surface
  const rad = ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, size * 0.72);
  rad.addColorStop(0, '#262E36');
  rad.addColorStop(1, '#1A2026');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Fine minor grid
  ctx.strokeStyle = 'rgba(225, 240, 248, 0.042)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Major 10mm engineering grid
  ctx.strokeStyle = 'rgba(225, 240, 248, 0.11)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Cyan crosshair registration marks
  ctx.strokeStyle = 'rgba(0, 198, 210, 0.28)';
  ctx.lineWidth = 1.5;
  for (let x = 128; x < size; x += 128) {
    for (let y = 128; y < size; y += 128) {
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + 6, y);
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x, y + 6);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 8;
  cachedEsdMatTexture = tex;
  return tex;
}
