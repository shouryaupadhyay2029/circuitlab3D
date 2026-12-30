import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  getBoardMeta,
  type ArduinoBoardMeta,
  type ArduinoOnlyBoardType,
} from '../components-sdk/boards/arduinoFamily';
import { UNO_SCALE } from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { ComponentPinSpec, CpuSnapshot } from '../components-sdk/types';
import type { LiveLedsState } from './ArduinoUno3D';
import {
  CrystalOscillator3D,
  DetailedHeaderStrip3D,
  DetailedUsbPort3D,
  ElectrolyticCap3D,
  IcspHeader3D,
  InstancedSmdPassives,
  MountingHoles3D,
  QfpChip3D,
  SculptedDcJack3D,
  Sot223Regulator3D,
  TactileSwitch3D,
  drawArduinoInfinityBadge,
  drawFr4GridAndVias,
  getSharedLedGlowTexture,
  type HeaderPinLabelItem,
  type SmdPassiveItem,
} from './pcbMicroParts';

const NO_RAYCAST = () => null;
const variantPbrCache = new Map<string, VariantPbrMaps>();
let cachedMiniRfTex: THREE.CanvasTexture | null = null;

interface VariantPbrMaps {
  topMap: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
}

/** High-DPI 3-channel PBR texture suite (cached globally by board id!) */
function createVariantPbrMaps(meta: ArduinoBoardMeta): VariantPbrMaps {
  const cached = variantPbrCache.get(meta.id);
  if (cached) return cached;
  const w = 1536;
  const h = Math.round((meta.depthMm / meta.widthMm) * w);
  const pxX = (mm: number) => (mm / meta.widthMm) * w;
  const pxY = (mm: number) => (mm / meta.depthMm) * h;

  const drawTraces = (
    ctx: CanvasRenderingContext2D,
    color: string,
    lwScale = 1,
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const mcuX =
      meta.id === 'arduino-nano'
        ? 21.5
        : meta.id === 'arduino-mega-2560'
          ? 54.0
          : meta.id === 'arduino-leonardo'
            ? 44.5
            : 21.5;
    const mcuY =
      meta.id === 'arduino-nano'
        ? 9.0
        : meta.id === 'arduino-mega-2560'
          ? 27.5
          : meta.id === 'arduino-leonardo'
            ? 31.0
            : 34.5;

    ctx.lineWidth = (meta.id === 'arduino-nano' ? 6.2 : 4.8) * lwScale;
    for (let idx = 0; idx < meta.pins.length; idx++) {
      const pin = meta.pins[idx];
      const dstX = pin.position[0] / UNO_SCALE + meta.widthMm / 2;
      const dstY = pin.position[2] / UNO_SCALE + meta.depthMm / 2;
      const isTop = dstY < meta.depthMm * 0.5;
      const spreadX = mcuX + ((idx % 9) - 4) * (meta.id === 'arduino-nano' ? 0.85 : 1.45);
      const midY = isTop ? dstY + (meta.id === 'arduino-nano' ? 3.2 : 7.5 + (idx % 4) * 1.4) : dstY - (meta.id === 'arduino-nano' ? 3.2 : 7.5 + (idx % 4) * 1.4);

      ctx.beginPath();
      ctx.moveTo(pxX(spreadX), pxY(mcuY));
      ctx.lineTo(pxX(spreadX), pxY(midY));
      ctx.lineTo(pxX(dstX), pxY(isTop ? dstY + 2.4 : dstY - 2.4));
      ctx.lineTo(pxX(dstX), pxY(dstY));
      ctx.stroke();
    }

    // Power distribution rail
    ctx.lineWidth = 10 * lwScale;
    if (meta.id !== 'arduino-nano') {
      ctx.beginPath();
      ctx.moveTo(pxX(10.0), pxY(44.0));
      ctx.lineTo(pxX(17.0), pxY(44.0));
      ctx.lineTo(pxX(17.0), pxY(35.0));
      ctx.moveTo(pxX(17.0), pxY(44.0));
      ctx.lineTo(pxX(28.0), pxY(44.0));
      ctx.lineTo(pxX(32.0), pxY(48.5));
      ctx.lineTo(pxX(46.0), pxY(48.5));
      ctx.stroke();
    }
    ctx.restore();
  };

  // === 1. ALBEDO ===
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (meta.id === 'arduino-nano') {
    grad.addColorStop(0, '#0D6FB3');
    grad.addColorStop(0.5, '#095A94');
    grad.addColorStop(1, '#064675');
  } else {
    grad.addColorStop(0, '#00959E');
    grad.addColorStop(0.5, '#00818A');
    grad.addColorStop(1, '#006E76');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Copper pour subtle relief patches
  ctx.fillStyle = meta.id === 'arduino-nano' ? 'rgba(56, 189, 248, 0.11)' : 'rgba(32, 195, 204, 0.14)';
  ctx.fillRect(pxX(meta.widthMm * 0.2), pxY(meta.depthMm * 0.2), pxX(meta.widthMm * 0.58), pxY(meta.depthMm * 0.6));

  drawTraces(ctx, meta.id === 'arduino-nano' ? '#1E8BD4' : '#18AAB3', 0.85);

  // Authentic gold ENIG vias per board
  const vias: Array<[number, number]> =
    meta.id === 'arduino-nano'
      ? [
          [10.2, 5.2], [10.2, 12.8], [14.5, 4.6], [14.5, 13.4], [18.2, 4.5], [18.2, 13.5],
          [25.6, 4.6], [25.6, 13.4], [33.4, 5.0], [33.4, 13.0], [37.0, 5.4], [37.0, 12.6],
        ]
      : meta.id === 'arduino-mega-2560'
        ? [
            [18.0, 11.2], [24.0, 12.8], [30.0, 12.5], [38.0, 13.0], [45.0, 12.5], [52.0, 13.2],
            [62.0, 12.8], [72.0, 12.5], [82.0, 13.0], [88.0, 14.5], [34.0, 26.5], [41.5, 27.0],
            [66.0, 27.2], [79.0, 26.8], [86.0, 28.0], [26.0, 36.0], [35.0, 41.0], [44.0, 42.5],
            [56.0, 42.5], [68.0, 42.5], [79.0, 42.0], [87.0, 41.0],
          ]
        : [
            [17.5, 11.5], [22.0, 13.8], [28.0, 13.2], [35.0, 12.8], [43.0, 13.0], [50.0, 13.2],
            [58.0, 13.0], [26.0, 26.8], [33.0, 27.5], [56.0, 27.0], [60.5, 25.5], [25.0, 39.0],
            [33.0, 43.2], [43.0, 43.5], [52.0, 43.2], [59.5, 43.0], [13.2, 24.0], [13.2, 32.0],
          ];

  drawFr4GridAndVias(ctx, w, h, vias, meta.widthMm, meta.depthMm, '#07272C');

  // Crisp White Silkscreen Perimeter & Component Courtyards
  ctx.strokeStyle = 'rgba(247, 250, 251, 0.92)';
  ctx.fillStyle = 'rgba(247, 250, 251, 0.96)';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(pxX(0.9), pxY(0.9), pxX(meta.widthMm - 1.8), pxY(meta.depthMm - 1.8));

  if (meta.id !== 'arduino-nano') {
    // USB & DC Jack silkscreen courtyards
    ctx.strokeRect(pxX(0.8), pxY(9.2), pxX(11.0), pxY(12.2));
    ctx.strokeRect(pxX(0.8), pxY(39.2), pxX(12.2), pxY(9.6));
  }

  // Board-specific Studio Silkscreen Lockups (Zero Overlap with 3D Chips!)
  if (meta.id === 'arduino-nano') {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 32px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NANO', pxX(35.8), pxY(9.0));
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('V3.0 · 328P', pxX(11.6), pxY(9.0));
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('ICSP', pxX(41.2), pxY(14.8));
    ctx.fillText('RST', pxX(29.5), pxY(13.2));
  } else if (meta.id === 'arduino-mega-2560') {
    // Crisp White Title Badge cleanly right of ATmega2560
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pxX(66.5), pxY(15.2), pxX(18.5), pxY(6.2), 12);
    ctx.fill();
    ctx.fillStyle = '#007C84';
    ctx.font = '700 48px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEGA', pxX(75.75), pxY(18.4));

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ARDUINO', pxX(28.5), pxY(16.0));
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('2560 REV3 · 54 GPIO', pxX(28.5), pxY(20.5));
    drawArduinoInfinityBadge(ctx, pxX(35.5), pxY(29.2), 26);

    // Section Brackets
    ctx.font = '700 17px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('PWM (D13–D2)', pxX(43.5), pxY(10.8));
    ctx.fillText('COMMUNICATION', pxX(74.0), pxY(10.8));
    ctx.fillText('POWER', pxX(37.2), pxY(42.2));
    ctx.fillText('ANALOG IN (A0–A15)', pxX(68.5), pxY(42.2));
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('ICSP', pxX(63.2), pxY(33.2));
    ctx.fillText('16MHz', pxX(36.0), pxY(36.2));
  } else if (meta.id === 'arduino-leonardo') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pxX(28.8), pxY(15.2), pxX(21.2), pxY(5.6), 12);
    ctx.fill();
    ctx.fillStyle = '#007C84';
    ctx.font = '700 44px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LEONARDO', pxX(39.4), pxY(18.1));

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 26px "Space Grotesk", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ARDUINO', pxX(29.0), pxY(12.6));
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('ATMEGA32U4 · NATIVE USB HID', pxX(28.8), pxY(23.0));
    drawArduinoInfinityBadge(ctx, pxX(55.5), pxY(18.2), 26);

    ctx.font = '700 18px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('DIGITAL (PWM ~)', pxX(45.2), pxY(10.6));
    ctx.fillText('POWER', pxX(37.2), pxY(42.4));
    ctx.fillText('ANALOG IN', pxX(57.4), pxY(42.4));
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('ICSP', pxX(63.2), pxY(22.5));
  } else if (meta.id === 'arduino-uno-r4-wifi') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pxX(30.2), pxY(11.4), pxX(19.5), pxY(5.0), 10);
    ctx.fill();
    ctx.fillStyle = '#007C84';
    ctx.font = '700 38px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UNO R4', pxX(39.95), pxY(14.0));

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('WiFi · RA4M1', pxX(51.2), pxY(13.9));
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('QWIIC', pxX(64.2), pxY(16.8));
    ctx.fillText('POWER', pxX(37.2), pxY(42.5));
    ctx.fillText('ANALOG / DAC', pxX(57.4), pxY(42.5));
  }

  // Dark high-contrast ink strips behind pin silkscreen rows so pin labels read sharply without zooming!
  ctx.fillStyle = meta.id === 'arduino-nano' ? 'rgba(4, 24, 48, 0.72)' : 'rgba(5, 24, 30, 0.72)';
  if (meta.id === 'arduino-nano') {
    ctx.fillRect(pxX(3.5), pxY(2.8), pxX(38.5), pxY(2.8));
    ctx.fillRect(pxX(3.5), pxY(12.4), pxX(38.5), pxY(2.8));
  } else {
    ctx.beginPath();
    ctx.roundRect(pxX(17.2), pxY(5.0), pxX(meta.widthMm - 23.0), pxY(4.4), 8);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(pxX(26.5), pxY(43.8), pxX(meta.widthMm - 33.0), pxY(4.5), 8);
    ctx.fill();
  }

  // Rotated Crisp Pin Silkscreen Labels (bold high-contrast white on dark ink rail!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pin of meta.pins) {
    const xMm = pin.position[0] / UNO_SCALE + meta.widthMm / 2;
    const zMm = pin.position[2] / UNO_SCALE + meta.depthMm / 2;
    if (xMm > meta.widthMm - 6.5 && meta.id === 'arduino-mega-2560') continue;
    const isTop = zMm < meta.depthMm * 0.5;
    ctx.save();
    const labelY = isTop
      ? pxY(zMm + (meta.id === 'arduino-nano' ? 2.8 : 4.4))
      : pxY(zMm - (meta.id === 'arduino-nano' ? 2.8 : 4.4));
    ctx.translate(pxX(xMm), labelY);
    if (meta.id !== 'arduino-nano') ctx.rotate(-Math.PI / 2);
    ctx.font = `800 ${meta.id === 'arduino-nano' ? 26 : 24}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(pin.silkscreen, 0, 0);
    ctx.restore();
  }

  const topMap = new THREE.CanvasTexture(albedoCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = 16;

  // === 2. ROUGHNESS MAP (glossy copper traces vs satin mask) ===
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w / 2;
  roughCanvas.height = Math.round(h / 2);
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#5C5C5C';
  rctx.fillRect(0, 0, roughCanvas.width, roughCanvas.height);
  rctx.save();
  rctx.scale(0.5, 0.5);
  drawTraces(rctx, '#323232', 1.0);
  rctx.restore();
  const topRoughness = new THREE.CanvasTexture(roughCanvas);
  topRoughness.anisotropy = 4;

  // === 3. BUMP MAP (subtle physical copper trace height relief) ===
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w / 2;
  bumpCanvas.height = Math.round(h / 2);
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
  bctx.save();
  bctx.scale(0.5, 0.5);
  drawTraces(bctx, '#B8B8B8', 1.0);
  bctx.restore();
  const topBump = new THREE.CanvasTexture(bumpCanvas);
  topBump.anisotropy = 4;

  const result = { topMap, topRoughness, topBump };
  variantPbrCache.set(meta.id, result);
  return result;
}

/** Embossed Metallic ESP32-S3-MINI Shield Texture for Uno R4 WiFi (cached globally) */
function createMiniRfShieldTexture(): THREE.CanvasTexture {
  if (cachedMiniRfTex) return cachedMiniRfTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#DCE4EC');
  grad.addColorStop(0.5, '#C0CAD4');
  grad.addColorStop(1, '#D4DCE4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(30,41,59,0.32)';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.fillStyle = '#1E293B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.fillText('ESP32-S3', 256, 200);
  ctx.font = '700 36px "JetBrains Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText('MINI-1 · WiFi', 256, 286);
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText('BLE 5.0', 256, 360);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedMiniRfTex = tex;
  return tex;
}

/** Live 60fps animated 12×8 glowing red LED Dot Matrix for Arduino Uno R4 WiFi */
function UnoR4LedMatrix3D({
  x,
  z,
  powered,
  running,
}: {
  x: number;
  z: number;
  powered: boolean;
  running: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorOn = useMemo(() => new THREE.Color('#FF4B3E'), []);
  const colorDim = useMemo(() => new THREE.Color('#2B1416'), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    if (!meshRef.current) return;
    let idx = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 12; c++) {
        dummy.position.set(x + (c - 5.5) * 0.19, 0.055, z + (r - 3.5) * 0.185);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(idx++, dummy.matrix);
      }
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [x, z, dummy]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();
    const beat = running ? 0.55 + 0.45 * Math.sin(t * 4.2) : 0.85;
    let idx = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 12; c++) {
        const isHeart =
          (r === 1 && (c === 3 || c === 4 || c === 7 || c === 8)) ||
          (r === 2 && c >= 2 && c <= 9) ||
          (r === 3 && c >= 2 && c <= 9) ||
          (r === 4 && c >= 3 && c <= 8) ||
          (r === 5 && c >= 4 && c <= 7) ||
          (r === 6 && (c === 5 || c === 6));
        const wave = running && Math.abs(c - ((t * 5) % 14) + 1) < 1.0 && (r === 0 || r === 7);
        const lit = powered && (isHeart || wave);
        if (lit) {
          tmpColor.copy(colorDim).lerp(colorOn, isHeart ? beat : 0.7);
        } else {
          tmpColor.copy(colorDim);
        }
        meshRef.current.setColorAt(idx++, tmpColor);
      }
    }
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Matrix dark beveled mask bezel */}
      <mesh position={[x, 0.02, z]} raycast={NO_RAYCAST}>
        <boxGeometry args={[2.52, 0.036, 1.72]} />
        <meshStandardMaterial color="#121820" roughness={0.42} metalness={0.18} />
      </mesh>
      <instancedMesh ref={meshRef} args={[undefined, undefined, 96]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.105, 0.045, 0.095]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Instanced sockets now rendered inside DetailedHeaderStrip3D */

/** Ref-driven 60fps Crisp SMD 0603 LED with metallic solder pads & pinpoint die */
function VariantSmdLed({
  x,
  z,
  colorHex,
  ledKey,
  liveLedsRef,
  glowTex,
}: {
  x: number;
  z: number;
  colorHex: string;
  ledKey: 'on' | 'l' | 'tx' | 'rx';
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  glowTex: THREE.CanvasTexture;
}) {
  const lensRef = useRef<THREE.MeshStandardMaterial>(null);
  const dieCoreRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const litColor = useMemo(() => new THREE.Color(colorHex), [colorHex]);
  const offColor = useMemo(() => new THREE.Color(colorHex).multiplyScalar(0.18), [colorHex]);

  useFrame(() => {
    const val = Math.max(0, Math.min(1, liveLedsRef.current[ledKey]));
    const isOn = val > 0.04;
    if (lensRef.current) {
      lensRef.current.color.copy(isOn ? litColor : offColor);
      lensRef.current.emissiveIntensity = val * 1.9;
    }
    if (dieCoreRef.current) dieCoreRef.current.visible = isOn;
    if (spriteRef.current) {
      spriteRef.current.visible = val > 0.03;
      const s = 0.2 + val * 0.16;
      spriteRef.current.scale.set(s, s, 1);
      (spriteRef.current.material as THREE.SpriteMaterial).opacity = val * 0.62;
    }
  });

  return (
    <group position={[x, 0.04, z]}>
      <mesh position={[0, -0.012, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.19, 0.034, 0.115]} />
        <meshStandardMaterial color="#E5E9F0" roughness={0.35} />
      </mesh>
      {[-0.088, 0.088].map((sx) => (
        <mesh key={sx} position={[sx, -0.008, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.03, 0.038, 0.118]} />
          <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.018, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.118, 0.046, 0.092]} />
        <meshStandardMaterial
          ref={lensRef}
          color={offColor}
          emissive={colorHex}
          emissiveIntensity={0}
          roughness={0.14}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={dieCoreRef} position={[0, 0.044, 0]} visible={false} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.046, 0.008, 0.036]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      <sprite ref={spriteRef} position={[0, 0.06, 0]} visible={false} raycast={NO_RAYCAST}>
        <spriteMaterial
          map={glowTex}
          color={colorHex}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
}

/** Animated USB Power Cable aligned flush to any Arduino variant's left USB edge */
function VariantUsbCable({
  leftEdgeX,
  usbZ,
  usbY,
  slim,
  connected,
  onToggle,
}: {
  leftEdgeX: number;
  usbZ: number;
  usbY: number;
  slim: boolean;
  connected: boolean;
  onToggle: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const cableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.96, 0, 0),
      new THREE.Vector3(-2.35, -0.05, -0.1),
      new THREE.Vector3(-4.4, -0.26, -0.52),
      new THREE.Vector3(-7.0, -0.36, -1.4),
      new THREE.Vector3(-10.5, -0.37, -2.2),
    ]);
    return new THREE.TubeGeometry(curve, 22, slim ? 0.11 : 0.14, 10, false);
  }, [slim]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const targetX = connected ? leftEdgeX - 0.1 : leftEdgeX - 1.35;
    if (Math.abs(groupRef.current.position.x - targetX) > 0.002) {
      groupRef.current.position.x = THREE.MathUtils.lerp(
        groupRef.current.position.x,
        targetX,
        Math.min(1, delta * 10),
      );
    }
  });

  return (
    <group
      ref={groupRef}
      position={[leftEdgeX - 0.1, usbY, usbZ]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <mesh position={[0.28, 0, 0]}>
        <boxGeometry args={[0.55, slim ? 0.3 : 0.72, slim ? 0.54 : 0.84]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[-0.4, 0, 0]} castShadow>
        <boxGeometry args={[1.05, slim ? 0.5 : 0.92, slim ? 0.7 : 1.06]} />
        <meshStandardMaterial
          color={hovered ? '#2D343D' : '#1E2228'}
          roughness={0.44}
          metalness={0.08}
        />
      </mesh>
      <mesh position={[-0.96, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[slim ? 0.17 : 0.24, slim ? 0.2 : 0.28, 0.12, 12]} />
        <meshStandardMaterial
          color={connected ? '#00B2BC' : '#64748B'}
          emissive={connected ? '#00B2BC' : '#000000'}
          emissiveIntensity={connected ? 0.55 : 0}
        />
      </mesh>
      <mesh geometry={cableGeo} castShadow>
        <meshStandardMaterial color="#1A1E24" roughness={0.76} />
      </mesh>

      {hovered && (
        <Html
          position={[-0.4, 0.72, 0]}
          center
          distanceFactor={11}
          wrapperClass="pointer-events-none"
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#00A5B0]/50 bg-[#121518]/95 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-white shadow-xl">
            {connected ? 'USB 5V CONNECTED · CLICK TO UNPLUG' : 'USB UNPLUGGED · CLICK TO CONNECT'}
          </div>
        </Html>
      )}
    </group>
  );
}

/** Interactive 3D Pin Hitbox & Live Voltage Beacon shared by all variants (Memoized!) */
const VariantPinNode = memo(function VariantPinNode({
  pin,
  liveMode,
  liveLevel,
  liveVoltage,
  livePwm,
  liveForced,
  wireMode,
  isPendingWireStart,
  isSelected,
  isHovered,
  showProbes,
  onClick,
  onHover,
}: {
  pin: ComponentPinSpec;
  liveMode: string | undefined;
  liveLevel: number;
  liveVoltage: number;
  livePwm: boolean;
  liveForced: boolean;
  wireMode: boolean;
  isPendingWireStart: boolean;
  isSelected: boolean;
  isHovered: boolean;
  showProbes: boolean;
  onClick: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const level = liveLevel;
  const isPower = pin.category === 'power';
  const isGround = pin.category === 'ground';
  const isOutputActive = liveMode === 'OUTPUT' && level > 0.05;
  const isForcedActive = liveForced;
  const isActiveHigh = !isPower && !isGround && (isOutputActive || isForcedActive);

  const beaconColor = isPendingWireStart
    ? '#38BDF8'
    : isSelected
      ? '#E85D2A'
      : livePwm
        ? '#FF9B1A'
        : isActiveHigh
          ? '#22E57A'
          : isPower
            ? '#F05A4F'
            : '#64748B';

  const beaconHeight =
    isPendingWireStart || isSelected || isHovered
      ? 0.38
      : isActiveHigh
        ? 0.14 + level * 0.24
        : 0.08;

  const showRing = isHovered || isSelected || isPendingWireStart;

  return (
    <group position={pin.position}>
      <mesh
        position={[0, 0.14, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(pin.id);
          document.body.style.cursor = wireMode ? 'crosshair' : 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHover(null);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick(pin.id);
        }}
      >
        <boxGeometry args={[0.21, 0.34, 0.22]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {wireMode && !showRing && (
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.055, 0.08, 12]} />
          <meshBasicMaterial color="#94A3B8" transparent opacity={0.48} side={THREE.DoubleSide} />
        </mesh>
      )}

      {showRing && (
        <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.08, 0.135, 18]} />
          <meshBasicMaterial
            color={
              isPendingWireStart
                ? '#38BDF8'
                : wireMode && isHovered
                  ? '#22E57A'
                  : isSelected
                    ? '#E85D2A'
                    : '#FFFFFF'
            }
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {showProbes &&
        (isActiveHigh || isSelected || isHovered || isPendingWireStart) &&
        !wireMode && (
          <group position={[0, beaconHeight / 2 + 0.02, 0]}>
            <mesh raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.024, 0.024, beaconHeight, 8]} />
              <meshStandardMaterial
                color={beaconColor}
                emissive={beaconColor}
                emissiveIntensity={isSelected || isHovered || isPendingWireStart ? 2.2 : 1.0 + level * 1.8}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, beaconHeight / 2, 0]} raycast={NO_RAYCAST}>
              <sphereGeometry args={[0.044, 8, 8]} />
              <meshStandardMaterial
                color={beaconColor}
                emissive={beaconColor}
                emissiveIntensity={2.4}
                toneMapped={false}
              />
            </mesh>
          </group>
        )}

      {isHovered && (
        <Html
          position={[0, 0.56, 0]}
          center
          distanceFactor={11}
          wrapperClass="pointer-events-none"
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-white/25 bg-[#0E1318]/95 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white shadow-xl">
            {pin.id} · {liveVoltage.toFixed(1)}V
          </div>
        </Html>
      )}
    </group>
  );
});

interface ArduinoVariant3DProps {
  boardType: Exclude<ArduinoOnlyBoardType, 'arduino-uno-r3'>;
  snapshot: CpuSnapshot;
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  usbConnected: boolean;
  wireMode: boolean;
  pendingWirePinId: string | null;
  selectedPinId: string | null;
  hoveredPinId: string | null;
  showPinProbes: boolean;
  onPinClick: (pinId: string) => void;
  onHoverPin: (pinId: string | null) => void;
  onHardwareReset: () => void;
  onToggleUsb: () => void;
}

export function ArduinoVariant3D({
  boardType,
  snapshot,
  liveLedsRef,
  usbConnected,
  wireMode,
  pendingWirePinId,
  selectedPinId,
  hoveredPinId,
  showPinProbes,
  onPinClick,
  onHoverPin,
  onHardwareReset,
  onToggleUsb,
}: ArduinoVariant3DProps) {
  const meta = getBoardMeta(boardType) as ArduinoBoardMeta;
  const glowTex = useMemo(() => getSharedLedGlowTexture(), []);
  const pbr = useMemo(() => createVariantPbrMaps(meta), [meta]);
  const miniRfTex = useMemo(() => createMiniRfShieldTexture(), []);
  const [resetPressed, setResetPressed] = useState(false);

  const W = meta.widthMm * UNO_SCALE;
  const D = meta.depthMm * UNO_SCALE;
  const T = meta.thicknessMm * UNO_SCALE;
  const xMm = (mm: number) => (mm - meta.widthMm / 2) * UNO_SCALE;
  const zMm = (mm: number) => (mm - meta.depthMm / 2) * UNO_SCALE;

  const isNano = boardType === 'arduino-nano';
  const headerH = isNano ? 0.52 : 0.85;

  // Pre-compute stable header label descriptors once per boardType (ZERO 18Hz texture or array rebuilds!)
  const headerRenderSpecs = useMemo(() => {
    return meta.headerBlocks.map((blk) => {
      if (blk.vertical) {
        const cz = (blk.zMm + ((blk.count - 1) * 2.54) / 2 - meta.depthMm / 2) * UNO_SCALE;
        const labels: HeaderPinLabelItem[] = Array.from({ length: blk.count }, (_, idx) => ({
          label: `D${22 + idx * 2}`,
          category: 'digital',
        }));
        return {
          x: (blk.startXMm - meta.widthMm / 2) * UNO_SCALE,
          z: cz,
          vertical: true,
          dual: Boolean(blk.dual),
          labels,
        };
      }
      const cx = (blk.startXMm + ((blk.count - 1) * 2.54) / 2 - meta.widthMm / 2) * UNO_SCALE;
      const startXLocal = (blk.startXMm - meta.widthMm / 2) * UNO_SCALE;
      const endXLocal = (blk.startXMm + (blk.count - 1) * 2.54 - meta.widthMm / 2) * UNO_SCALE;
      const targetZ = (blk.zMm - meta.depthMm / 2) * UNO_SCALE;
      const matchedPins = meta.pins
        .filter(
          (p) =>
            Math.abs(p.position[2] - targetZ) < 0.12 &&
            p.position[0] >= startXLocal - 0.14 &&
            p.position[0] <= endXLocal + 0.14,
        )
        .sort((a, b) => a.position[0] - b.position[0]);
      const labels: HeaderPinLabelItem[] =
        matchedPins.length === blk.count
          ? matchedPins.map((p) => ({ label: p.silkscreen || p.id, category: p.category }))
          : Array.from({ length: blk.count }, (_, idx) => ({
              label: matchedPins[idx]?.silkscreen ?? `${idx}`,
              category: matchedPins[idx]?.category ?? 'digital',
            }));
      return { x: cx, z: targetZ, vertical: false, dual: false, labels };
    });
  }, [meta]);

  // Authentic mounting hole coordinates per board
  const mountingHoles = useMemo<Array<[number, number]>>(() => {
    if (boardType === 'arduino-nano') {
      return [
        [xMm(1.9), zMm(1.9)],
        [xMm(43.1), zMm(1.9)],
        [xMm(1.9), zMm(16.1)],
        [xMm(43.1), zMm(16.1)],
      ];
    }
    if (boardType === 'arduino-mega-2560') {
      return [
        [xMm(14.0), zMm(2.6)],
        [xMm(15.2), zMm(50.7)],
        [xMm(66.0), zMm(15.2)],
        [xMm(66.0), zMm(43.2)],
        [xMm(96.5), zMm(2.6)],
        [xMm(90.5), zMm(50.7)],
      ];
    }
    return [
      [xMm(14.0), zMm(2.6)],
      [xMm(15.2), zMm(50.7)],
      [xMm(65.0), zMm(15.2)],
      [xMm(65.0), zMm(43.2)],
    ];
  }, [boardType, meta.widthMm, meta.depthMm]);

  // Dense authentic 0603 SMD resistors & MLCC capacitors (rendered in just 3 instanced draw calls!)
  const smdPassives = useMemo<SmdPassiveItem[]>(() => {
    const pt = (mx: number, mz: number, kind: 'res' | 'cap' = 'res', rotY = 0, scale = 1): SmdPassiveItem => ({
      x: xMm(mx),
      z: zMm(mz),
      kind,
      rotY,
      scale,
    });
    if (boardType === 'arduino-nano') {
      return [
        pt(11.0, 5.8, 'res', 0, 0.78),
        pt(11.0, 7.3, 'cap', 0, 0.78),
        pt(11.0, 10.7, 'res', 0, 0.78),
        pt(11.0, 12.2, 'cap', 0, 0.78),
        pt(15.0, 5.2, 'res', Math.PI / 2, 0.78),
        pt(15.0, 12.8, 'res', Math.PI / 2, 0.78),
        pt(26.2, 5.4, 'cap', 0, 0.78),
        pt(26.2, 12.6, 'cap', 0, 0.78),
        pt(33.2, 6.2, 'res', Math.PI / 2, 0.78),
        pt(33.2, 11.8, 'cap', Math.PI / 2, 0.78),
        pt(35.8, 5.4, 'res', 0, 0.78),
        pt(35.8, 12.6, 'res', 0, 0.78),
      ];
    }
    if (boardType === 'arduino-mega-2560') {
      return [
        pt(16.0, 21.0, 'res'), pt(16.0, 23.2, 'cap'), pt(16.0, 25.4, 'res'),
        pt(26.0, 14.5, 'res', Math.PI / 2), pt(28.2, 14.5, 'res', Math.PI / 2),
        pt(27.5, 22.0, 'cap'), pt(27.5, 24.4, 'res'), pt(27.5, 26.8, 'cap'),
        pt(30.5, 34.0, 'cap'), pt(30.5, 36.4, 'res'),
        pt(43.5, 19.5, 'cap', Math.PI / 2), pt(46.0, 19.5, 'res', Math.PI / 2),
        pt(48.5, 19.5, 'cap', Math.PI / 2), pt(51.0, 19.5, 'res', Math.PI / 2),
        pt(44.5, 36.5, 'cap'), pt(47.2, 36.5, 'res'), pt(50.0, 36.5, 'cap'),
        pt(58.5, 36.5, 'res'), pt(61.0, 36.5, 'cap'),
        pt(65.0, 22.0, 'res', Math.PI / 2), pt(67.5, 22.0, 'cap', Math.PI / 2),
        pt(76.0, 33.5, 'res'), pt(79.0, 33.5, 'cap'), pt(82.0, 33.5, 'res'),
        pt(85.0, 23.0, 'cap', Math.PI / 2), pt(85.0, 26.0, 'res', Math.PI / 2),
      ];
    }
    if (boardType === 'arduino-leonardo') {
      return [
        pt(14.5, 14.5, 'res'), pt(14.5, 17.0, 'cap'), pt(14.5, 19.5, 'res'),
        pt(16.5, 25.5, 'cap'), pt(16.5, 28.0, 'res'),
        pt(25.5, 24.0, 'res', Math.PI / 2), pt(28.0, 24.0, 'cap', Math.PI / 2),
        pt(31.0, 34.0, 'cap'), pt(31.0, 36.5, 'res'),
        pt(38.0, 23.0, 'res'), pt(41.0, 23.0, 'cap'), pt(44.0, 23.0, 'res'),
        pt(54.0, 28.5, 'cap', Math.PI / 2), pt(56.5, 28.5, 'res', Math.PI / 2),
        pt(54.0, 34.5, 'res'), pt(56.8, 34.5, 'cap'),
        pt(48.0, 40.5, 'res', Math.PI / 2), pt(51.0, 40.5, 'cap', Math.PI / 2),
      ];
    }
    // Uno R4 WiFi
    return [
      pt(12.5, 24.5, 'cap'), pt(12.5, 27.0, 'res'), pt(12.5, 29.5, 'cap'),
      pt(12.5, 34.0, 'res'), pt(12.5, 36.5, 'cap'),
      pt(28.2, 23.0, 'res', Math.PI / 2), pt(28.2, 26.0, 'cap', Math.PI / 2),
      pt(28.2, 29.0, 'res', Math.PI / 2), pt(28.2, 32.0, 'cap', Math.PI / 2),
      pt(30.5, 38.0, 'cap'), pt(33.5, 38.0, 'res'), pt(36.5, 38.0, 'cap'),
      pt(40.0, 38.0, 'res'), pt(44.0, 38.0, 'cap'), pt(48.0, 38.0, 'res'),
      pt(53.0, 38.0, 'cap'), pt(56.0, 38.0, 'res'),
      pt(60.5, 16.0, 'res', Math.PI / 2), pt(60.5, 31.0, 'cap', Math.PI / 2),
    ];
  }, [boardType, meta.widthMm, meta.depthMm]);

  const resetPos: [number, number] = isNano
    ? [xMm(29.5), zMm(9.0)]
    : boardType === 'arduino-mega-2560'
      ? [xMm(73.5), zMm(27.5)]
      : [xMm(7.8), zMm(6.4)];

  const ledPositions = isNano
    ? {
        on: [xMm(15.2), zMm(6.4)],
        l: [xMm(15.2), zMm(11.6)],
        tx: [xMm(12.8), zMm(6.4)],
        rx: [xMm(12.8), zMm(11.6)],
      }
    : boardType === 'arduino-uno-r4-wifi'
      ? {
          on: [xMm(57.2), zMm(14.5)],
          l: [xMm(27.2), zMm(14.5)],
          tx: [xMm(27.2), zMm(17.2)],
          rx: [xMm(27.2), zMm(19.8)],
        }
      : {
          on: [xMm(58.2), zMm(16.0)],
          l: [xMm(24.5), zMm(14.2)],
          tx: [xMm(24.5), zMm(20.0)],
          rx: [xMm(24.5), zMm(23.0)],
        };

  return (
    <group position={[UNO_BOARD_POS[0], UNO_BOARD_POS[1] + T + 0.01, UNO_BOARD_POS[2]]}>
      {/* Main PCB Substrate */}
      <mesh position={[0, -T / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial color={meta.pcbColor} roughness={0.34} metalness={0.08} />
      </mesh>

      {/* Top 3-Channel Glossy Enamel PBR Surface (Albedo + Copper Roughness + Raised Copper Bump + Clearcoat!) */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W - 0.02, D - 0.02]} />
        <meshPhysicalMaterial
          map={pbr.topMap}
          roughnessMap={pbr.topRoughness}
          bumpMap={pbr.topBump}
          bumpScale={0.022}
          roughness={0.34}
          metalness={0.1}
          clearcoat={0.72}
          clearcoatRoughness={0.18}
        />
      </mesh>

      {/* Plated Gold Mounting Holes */}
      <MountingHoles3D holes={mountingHoles} radius={isNano ? 0.1 : 0.16} />

      {/* Edgy Tactile Side-Labeled Female Pin Headers (Memoized — ZERO 18Hz re-renders!) */}
      {headerRenderSpecs.map((spec, i) => (
        <DetailedHeaderStrip3D
          key={i}
          x={spec.x}
          z={spec.z}
          height={headerH}
          labels={spec.labels}
          vertical={spec.vertical}
          dual={spec.dual}
        />
      ))}

      <InstancedSmdPassives items={smdPassives} />

      {/* ==================== BOARD-SPECIFIC HIGH-CRAFT SILICON & DISCRETE HARDWARE ==================== */}

      {/* 1. ARDUINO NANO: Mini-USB + Rotated Laser-Etched TQFP-32 + 6-Pin Gold ICSP + 16 MHz SMD Crystal */}
      {boardType === 'arduino-nano' && (
        <group>
          <DetailedUsbPort3D x={xMm(2.6)} z={zMm(9.0)} kind="mini-usb" />
          {/* 45° Rotated ATmega328P-AU TQFP-32 with 32 Metallic Gull-Wing Leads */}
          <QfpChip3D
            x={xMm(21.5)}
            z={zMm(9.0)}
            size={0.72}
            height={0.12}
            pinsPerSide={8}
            rotationY={Math.PI / 4}
            brand="ATMEL"
            partNo="328P-AU"
            lotCode="2440 16MHz"
          />
          {/* SMD 16 MHz Ceramic/Metallic Crystal */}
          <CrystalOscillator3D x={xMm(16.8)} z={zMm(9.0)} smd />
          {/* 6-Pin Gold ICSP Header on Right Edge */}
          <IcspHeader3D x={xMm(40.8)} z={zMm(9.0)} />
        </group>
      )}

      {/* 2. ARDUINO MEGA 2560: USB-B + DC Barrel + TQFP-100 + 16U2 + Dual ICSP + Crystal + SOT-223 + Caps */}
      {boardType === 'arduino-mega-2560' && (
        <group>
          <DetailedUsbPort3D x={xMm(5.8)} z={zMm(15.2)} kind="usb-b" />
          {/* Gold 500mA Polyfuse with Silver End-Caps */}
          <group position={[xMm(15.6), 0.08, zMm(13.5)]}>
            <mesh castShadow raycast={NO_RAYCAST}>
              <boxGeometry args={[0.46, 0.14, 0.36]} />
              <meshStandardMaterial color="#E2B94B" metalness={0.86} roughness={0.2} />
            </mesh>
            {[-0.24, 0.24].map((ox, i) => (
              <mesh key={i} position={[ox, 0, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.08, 0.145, 0.37]} />
                <meshStandardMaterial color="#E0E8F0" metalness={0.92} roughness={0.18} />
              </mesh>
            ))}
          </group>
          <SculptedDcJack3D x={xMm(5.5)} z={zMm(44.2)} />
          {/* SOT-223 5V Voltage Regulator */}
          <Sot223Regulator3D x={xMm(16.8)} z={zMm(34.5)} />
          {/* Twin Detailed Electrolytic Capacitors with Polarity Band */}
          <ElectrolyticCap3D x={xMm(23.5)} z={zMm(42.0)} />
          <ElectrolyticCap3D x={xMm(30.5)} z={zMm(42.0)} />
          {/* ATmega16U2 USB Bridge QFN-32 with Metallic Leads */}
          <QfpChip3D
            x={xMm(21.5)}
            z={zMm(16.5)}
            size={0.62}
            height={0.11}
            pinsPerSide={8}
            rotationY={Math.PI / 4}
            brand="ATMEL"
            partNo="16U2"
            lotCode="USB-UART"
            qfn
          />
          {/* Hero Square TQFP-100 ATmega2560 MCU with 64 Metallic Gull-Wing Leads */}
          <QfpChip3D
            x={xMm(53.5)}
            z={zMm(27.5)}
            size={1.48}
            height={0.16}
            pinsPerSide={16}
            brand="ATMEL"
            partNo="ATMEGA2560"
            lotCode="16AU  2448"
          />
          {/* Silver 16 MHz HC-49S Crystal */}
          <CrystalOscillator3D x={xMm(36.0)} z={zMm(29.0)} />
          {/* Dual 6-Pin Gold ICSP Headers (16U2 + ATmega2560) */}
          <IcspHeader3D x={xMm(16.5)} z={zMm(8.2)} />
          <IcspHeader3D x={xMm(63.2)} z={zMm(27.5)} />
        </group>
      )}

      {/* 3. ARDUINO LEONARDO: Micro-USB + DC Barrel + Rotated TQFP-44 32U4 + Crystal + SOT-223 + ICSP + Caps */}
      {boardType === 'arduino-leonardo' && (
        <group>
          <DetailedUsbPort3D x={xMm(2.6)} z={zMm(15.2)} kind="micro-usb" />
          {/* Gold 500mA Polyfuse with Silver End-Caps */}
          <group position={[xMm(11.8), 0.08, zMm(14.5)]}>
            <mesh castShadow raycast={NO_RAYCAST}>
              <boxGeometry args={[0.44, 0.13, 0.34]} />
              <meshStandardMaterial color="#E2B94B" metalness={0.86} roughness={0.2} />
            </mesh>
            {[-0.23, 0.23].map((ox, i) => (
              <mesh key={i} position={[ox, 0, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.08, 0.135, 0.35]} />
                <meshStandardMaterial color="#E0E8F0" metalness={0.92} roughness={0.18} />
              </mesh>
            ))}
          </group>
          <SculptedDcJack3D x={xMm(5.5)} z={zMm(44.2)} />
          {/* SOT-223 5V Voltage Regulator */}
          <Sot223Regulator3D x={xMm(16.8)} z={zMm(34.5)} />
          {/* Twin Detailed Electrolytic Capacitors */}
          <ElectrolyticCap3D x={xMm(23.5)} z={zMm(42.2)} />
          <ElectrolyticCap3D x={xMm(30.5)} z={zMm(42.2)} />
          {/* 16 MHz Metallic HC-49S Crystal */}
          <CrystalOscillator3D x={xMm(21.5)} z={zMm(24.5)} />
          {/* 45° Rotated ATmega32U4 TQFP-44 with 44 Metallic Gull-Wing Leads */}
          <QfpChip3D
            x={xMm(44.5)}
            z={zMm(31.5)}
            size={1.06}
            height={0.14}
            pinsPerSide={11}
            rotationY={Math.PI / 4}
            brand="ATMEL"
            partNo="ATMEGA32U4"
            lotCode="AU  USB-HID"
          />
          {/* 6-Pin Gold ICSP Header on Right */}
          <IcspHeader3D x={xMm(63.2)} z={zMm(28.5)} />
        </group>
      )}

      {/* 4. ARDUINO UNO R4 WIFI: USB-C + ESP32-S3 Shield + Renesas RA4M1 LQFP + Buck Inductor + Qwiic + 12×8 LED MATRIX */}
      {boardType === 'arduino-uno-r4-wifi' && (
        <group>
          <DetailedUsbPort3D x={xMm(3.2)} z={zMm(15.2)} kind="usb-c" />
          <SculptedDcJack3D x={xMm(5.5)} z={zMm(44.2)} />
          {/* 24V Buck Converter Shielded Power Inductor (4R7) */}
          <mesh position={[xMm(16.8), 0.16, zMm(42.8)]} castShadow>
            <boxGeometry args={[0.62, 0.28, 0.62]} />
            <meshStandardMaterial color="#252B33" roughness={0.42} metalness={0.28} />
          </mesh>
          {/* Laser-Etched Metallic ESP32-S3-MINI RF Shield */}
          <mesh position={[xMm(19.0), 0.17, zMm(16.5)]} castShadow>
            <boxGeometry args={[1.42, 0.3, 1.28]} />
            <meshStandardMaterial map={miniRfTex} metalness={0.86} roughness={0.24} />
          </mesh>
          {/* Renesas RA4M1 64-Pin LQFP with 48 Metallic Gull-Wing Leads */}
          <QfpChip3D
            x={xMm(21.0)}
            z={zMm(32.5)}
            size={1.06}
            height={0.13}
            pinsPerSide={12}
            brand="RENESAS"
            partNo="R7FA4M1"
            lotCode="48MHz  M4"
          />
          {/* White Qwiic 3.3V I2C JST-SH Connector with Internal Gold Pins */}
          <group position={[xMm(64.2), 0.21, zMm(23.0)]}>
            <mesh castShadow>
              <boxGeometry args={[0.62, 0.38, 0.76]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.34} />
            </mesh>
            <mesh position={[0.28, 0, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.08, 0.2, 0.54]} />
              <meshStandardMaterial color="#0D1218" roughness={0.85} />
            </mesh>
          </group>
          {/* 6-Pin Gold ICSP / SPI Header */}
          <IcspHeader3D x={xMm(63.4)} z={zMm(33.5)} />
          {/* LIVE ANIMATED 12×8 3D LED DOT MATRIX */}
          <UnoR4LedMatrix3D
            x={xMm(46.0)}
            z={zMm(26.8)}
            powered={usbConnected}
            running={snapshot.running}
          />
        </group>
      )}

      {/* Detailed Tactile 3D Hardware Reset Switch (Coral-Orange Signature Arduino Cap!) */}
      <TactileSwitch3D
        x={resetPos[0]}
        z={resetPos[1]}
        capColor="#E85D2A"
        scale={isNano ? 0.78 : 1.0}
        pressed={resetPressed}
        interactive
        onPressDown={() => {
          setResetPressed(true);
          onHardwareReset();
        }}
        onPressUp={() => setResetPressed(false)}
      />

      {/* Live 60fps Ref-Driven SMD LEDs (ON, L, TX, RX) */}
      <VariantSmdLed
        x={ledPositions.on[0]}
        z={ledPositions.on[1]}
        colorHex="#22E57A"
        ledKey="on"
        liveLedsRef={liveLedsRef}
        glowTex={glowTex}
      />
      <VariantSmdLed
        x={ledPositions.l[0]}
        z={ledPositions.l[1]}
        colorHex="#FF9B1A"
        ledKey="l"
        liveLedsRef={liveLedsRef}
        glowTex={glowTex}
      />
      <VariantSmdLed
        x={ledPositions.tx[0]}
        z={ledPositions.tx[1]}
        colorHex="#FF9B1A"
        ledKey="tx"
        liveLedsRef={liveLedsRef}
        glowTex={glowTex}
      />
      <VariantSmdLed
        x={ledPositions.rx[0]}
        z={ledPositions.rx[1]}
        colorHex="#FF9B1A"
        ledKey="rx"
        liveLedsRef={liveLedsRef}
        glowTex={glowTex}
      />

      {/* Flush Animated USB Power Cable */}
      <VariantUsbCable
        leftEdgeX={-W / 2}
        usbZ={zMm(meta.usbZMm)}
        usbY={meta.usbKind === 'usb-b' ? 0.56 : 0.21}
        slim={meta.usbKind !== 'usb-b'}
        connected={usbConnected}
        onToggle={onToggleUsb}
      />

      {/* Interactive 3D Pin Hitboxes & Voltage Beacons (Memoized per pin!) */}
      {meta.pins.map((pin) => {
        const live = snapshot.pins[pin.id];
        return (
          <VariantPinNode
            key={pin.id}
            pin={pin}
            liveMode={live?.mode}
            liveLevel={live?.level ?? 0}
            liveVoltage={live?.voltage ?? 0}
            livePwm={Boolean(live?.isPwmActive)}
            liveForced={live?.forcedInput === true}
            wireMode={wireMode}
            isPendingWireStart={pendingWirePinId === pin.id}
            isSelected={selectedPinId === pin.id}
            isHovered={hoveredPinId === pin.id}
            showProbes={showPinProbes}
            onClick={onPinClick}
            onHover={onHoverPin}
          />
        );
      })}
    </group>
  );
}
