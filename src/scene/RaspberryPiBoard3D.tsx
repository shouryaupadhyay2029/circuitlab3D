import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  RASPBERRY_PI_BOARD_CATALOG,
  type RaspberryPiBoardMeta,
  type RaspberryPiBoardType,
} from '../components-sdk/boards/raspberryPiFamily';
import { UNO_SCALE } from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { ComponentPinSpec, CpuSnapshot } from '../components-sdk/types';
import type { LiveLedsState } from './ArduinoUno3D';
import {
  DetailedHeaderStrip3D,
  DetailedUsbPort3D,
  InstancedSmdPassives,
  MountingHoles3D,
  QfpChip3D,
  TactileSwitch3D,
  drawFr4GridAndVias,
  getSharedLedGlowTexture,
  type HeaderPinLabelItem,
  type SmdPassiveItem,
} from './pcbMicroParts';

const NO_RAYCAST = () => null;
const piPbrCache = new Map<string, PiPbrMaps>();
const piMetalTexCache = new Map<string, THREE.CanvasTexture>();

interface PiPbrMaps {
  topMap: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
}

/** High-DPI 3-Channel Emerald Raspberry Pi PBR PCB Surface (cached globally per board!) */
function createRaspberryPiPbrMaps(meta: RaspberryPiBoardMeta): PiPbrMaps {
  const cached = piPbrCache.get(meta.id);
  if (cached) return cached;

  const w = 1536;
  const h = Math.round((meta.depthMm / meta.widthMm) * w);
  const pxX = (mm: number) => (mm / meta.widthMm) * w;
  const pxY = (mm: number) => (mm / meta.depthMm) * h;

  const drawTraces = (ctx: CanvasRenderingContext2D, color: string, lwScale = 1) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (meta.id === 'raspberry-pi-pico' ? 4.8 : 3.8) * lwScale;

    const hubX = meta.id === 'raspberry-pi-pico' ? meta.widthMm * 0.44 : meta.widthMm * 0.45;
    const hubY = meta.id === 'raspberry-pi-pico' ? meta.depthMm * 0.5 : meta.depthMm * 0.54;

    for (let i = 0; i < meta.pins.length; i++) {
      const p = meta.pins[i];
      const dx = p.position[0] / UNO_SCALE + meta.widthMm / 2;
      const dz = p.position[2] / UNO_SCALE + meta.depthMm / 2;
      const isTop = dz < hubY;
      const midY = isTop ? dz + 3.6 + (i % 4) * 0.9 : dz - 3.6 - (i % 4) * 0.9;
      const spreadX = hubX + ((i % 9) - 4) * 1.5;
      ctx.beginPath();
      ctx.moveTo(pxX(spreadX), pxY(hubY));
      ctx.lineTo(pxX(dx), pxY(midY));
      ctx.lineTo(pxX(dx), pxY(dz));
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
  if (meta.id === 'raspberry-pi-pico') {
    grad.addColorStop(0, '#0D864B');
    grad.addColorStop(0.5, '#096E3D');
    grad.addColorStop(1, '#075830');
  } else {
    grad.addColorStop(0, '#0C7D46');
    grad.addColorStop(0.5, '#09693A');
    grad.addColorStop(1, '#06532D');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Etched copper traces visible beneath emerald soldermask
  drawTraces(ctx, '#169C5B', 0.95);

  // Authentic ENIG gold vias
  const vias: Array<[number, number]> =
    meta.id === 'raspberry-pi-pico'
      ? [
          [11, 5.5], [15, 5.5], [20, 5.5], [27, 5.5], [33, 5.5], [39, 5.5],
          [11, 15.5], [15, 15.5], [20, 15.5], [27, 15.5], [33, 15.5], [39, 15.5],
        ]
      : meta.id === 'raspberry-pi-zero-2w'
        ? [
            [12, 11], [18, 11], [24, 11], [41, 11], [48, 11], [54, 11],
            [14, 22], [22, 22], [44, 22], [52, 22],
          ]
        : [
            [12, 13], [18, 13], [26, 13], [36, 13], [48, 13], [58, 13],
            [14, 24], [22, 24], [48, 24], [58, 24],
            [14, 42], [26, 42], [44, 42], [56, 42],
          ];

  drawFr4GridAndVias(ctx, w, h, vias, meta.widthMm, meta.depthMm, '#042A17');

  // ENIG Gold annular pads around every GPIO pin
  for (const pin of meta.pins) {
    const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
    const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
    ctx.fillStyle = '#E2C06B';
    ctx.beginPath();
    ctx.arc(px, pz, meta.id === 'raspberry-pi-pico' ? 11 : 8.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp White Silkscreen Perimeter
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.56)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Raspberry Pi Silkscreen Branding (placed cleanly in open PCB zones)
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  if (meta.id === 'raspberry-pi-pico') {
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(h * 0.075)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText('Raspberry Pi Pico W', pxX(11.5), pxY(6.1));
    ctx.font = `700 ${Math.round(h * 0.048)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#D2F7E2';
    ctx.fillText('RP2040 · 133MHz · 3.3V · MICROPYTHON', pxX(11.5), pxY(15.2));
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(h * 0.044)}px "JetBrains Mono", monospace`;
    ctx.fillText('BOOTSEL', pxX(11.8), pxY(13.2));
  } else if (meta.id === 'raspberry-pi-zero-2w') {
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(h * 0.052)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText('Raspberry Pi Zero 2 W', pxX(39.0), pxY(11.6));
    ctx.font = `700 ${Math.round(h * 0.034)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#C9F5DC';
    ctx.fillText('RP3A0 · 3.3V GPIO', pxX(39.0), pxY(14.6));
  } else {
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(h * 0.04)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText(
      meta.id === 'raspberry-pi-5' ? 'Raspberry Pi 5  Model B' : 'Raspberry Pi 4  Model B',
      pxX(7.5),
      pxY(14.4),
    );
    ctx.font = `700 ${Math.round(h * 0.025)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#C9F5DC';
    ctx.fillText(
      meta.id === 'raspberry-pi-5'
        ? 'BCM2712 · RP1 I/O · 40-PIN 3.3V GPIO (NO ADC)'
        : 'BCM2711 · QUAD A72 · 40-PIN 3.3V GPIO (NO ADC)',
      pxX(7.5),
      pxY(17.2),
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(h * 0.022)}px "JetBrains Mono", monospace`;
    ctx.fillText('J8 · 40-PIN GPIO', pxX(58.5), pxY(4.0));
  }

  // Crisp Pin Silkscreen Labels on Pico (inward from headers) & SBCs (below inner odd row)
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  if (meta.id === 'raspberry-pi-pico') {
    ctx.font = '800 22px "JetBrains Mono", monospace';
    for (const pin of meta.pins) {
      const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
      const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
      const isTop = pz < h * 0.5;
      ctx.fillText(pin.silkscreen, px, isTop ? pz + 44 : pz - 44);
    }
  } else {
    // Label inner odd row cleanly below the 40-pin header so board top is ultra-informative
    ctx.font = '800 18px "JetBrains Mono", monospace';
    for (const pin of meta.pins) {
      if (pin.headerGroup !== 'digital-low') continue;
      const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
      const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
      ctx.fillText(pin.silkscreen, px, pz + 32);
    }
  }

  const topMap = new THREE.CanvasTexture(albedoCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = 16;

  // === 2. ROUGHNESS MAP ===
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w / 2;
  roughCanvas.height = Math.round(h / 2);
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#565656';
  rctx.fillRect(0, 0, roughCanvas.width, roughCanvas.height);
  rctx.save();
  rctx.scale(0.5, 0.5);
  drawTraces(rctx, '#282828', 1.0);
  rctx.restore();
  const topRoughness = new THREE.CanvasTexture(roughCanvas);
  topRoughness.anisotropy = 4;

  // === 3. BUMP MAP ===
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w / 2;
  bumpCanvas.height = Math.round(h / 2);
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
  bctx.save();
  bctx.scale(0.5, 0.5);
  drawTraces(bctx, '#C2C2C2', 1.0);
  bctx.restore();
  const topBump = new THREE.CanvasTexture(bumpCanvas);
  topBump.anisotropy = 4;

  const result = { topMap, topRoughness, topBump };
  piPbrCache.set(meta.id, result);
  return result;
}

/** Laser-Etched Brushed Aluminum Heatspreader / RF Shield Texture (cached globally!) */
function createBrushedMetalChipTexture(
  title: string,
  subtitle: string,
  code: string,
  withBerry = false,
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${code}|${withBerry}`;
  const cached = piMetalTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#E2E8F0');
  grad.addColorStop(0.5, '#C4CDD6');
  grad.addColorStop(1, '#D5DDE6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine brushed metal grain
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Beveled edge frame
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.32)';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, 472, 472);

  if (withBerry) {
    // Minimal crisp geometric raspberry emblem
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(256, 138, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(236, 102, 16, 0, Math.PI * 2);
    ctx.arc(276, 102, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#1E293B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 50px "JetBrains Mono", monospace';
  ctx.fillText(title, 256, withBerry ? 255 : 210);
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(subtitle, 256, withBerry ? 320 : 285);
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.fillText(code, 256, withBerry ? 386 : 365);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  piMetalTexCache.set(key, tex);
  return tex;
}

/** Metallic Brushed Aluminum SoC Heatspreader / Shield (Memoized!) */
const BrushedSoC3D = memo(function BrushedSoC3D({
  position,
  size,
  title,
  subtitle,
  code,
  withBerry = false,
}: {
  position: [number, number, number];
  size: [number, number, number];
  title: string;
  subtitle: string;
  code: string;
  withBerry?: boolean;
}) {
  const tex = useMemo(
    () => createBrushedMetalChipTexture(title, subtitle, code, withBerry),
    [title, subtitle, code, withBerry],
  );
  const [w, h, d] = size;
  return (
    <group position={position}>
      {/* Dark green substrate interposer base */}
      <mesh position={[0, h * 0.16, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[w * 1.08, h * 0.32, d * 1.08]} />
        <meshStandardMaterial color="#163524" roughness={0.62} />
      </mesh>
      {/* Brushed aluminum heatspreader cap */}
      <mesh position={[0, h * 0.58, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[w, h * 0.68, d]} />
        <meshStandardMaterial color="#D6DEE6" metalness={0.86} roughness={0.22} />
      </mesh>
      {/* Laser-etched top plate */}
      <mesh
        position={[0, h * 0.93, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[w * 0.94, d * 0.94]} />
        <meshStandardMaterial map={tex} metalness={0.78} roughness={0.26} />
      </mesh>
    </group>
  );
});

/** Stacked Metallic I/O Port Cage (USB 3.0 Blue, USB 2.0 Black, RJ45 Ethernet, Micro/Mini HDMI) */
const PortCage3D = memo(function PortCage3D({
  position,
  size,
  kind,
}: {
  position: [number, number, number];
  size: [number, number, number];
  kind: 'usb3' | 'usb2' | 'ethernet' | 'micro-hdmi' | 'mini-hdmi' | 'audio';
}) {
  const [w, h, d] = size;

  if (kind === 'audio') {
    return (
      <group position={position}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#181C20" roughness={0.42} metalness={0.14} />
        </mesh>
        <mesh
          position={[0, 0, d * 0.56]}
          rotation={[Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
          <meshStandardMaterial color="#101316" roughness={0.35} />
        </mesh>
        <mesh
          position={[0, 0, d * 0.63]}
          rotation={[Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <cylinderGeometry args={[0.08, 0.08, 0.03, 14]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.22} />
        </mesh>
      </group>
    );
  }

  const tongueColor =
    kind === 'usb3' ? '#1D6EE8' : kind === 'usb2' ? '#1E242B' : '#0D1116';

  return (
    <group position={position}>
      {/* Stainless steel outer EMI shell */}
      <mesh castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#D6DFE8" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Front recessed port cavity */}
      {kind === 'micro-hdmi' || kind === 'mini-hdmi' ? (
        <mesh position={[0, -0.02, d * 0.48]} raycast={NO_RAYCAST}>
          <boxGeometry args={[w * 0.78, h * 0.56, 0.06]} />
          <meshStandardMaterial color="#0A0D10" roughness={0.9} />
        </mesh>
      ) : (
        <>
          <mesh position={[w * 0.48, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.06, h * 0.78, d * 0.8]} />
            <meshStandardMaterial color="#0C1014" roughness={0.85} />
          </mesh>
          {(kind === 'usb3' || kind === 'usb2') && (
            <>
              <mesh position={[w * 0.46, h * 0.2, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.1, 0.06, d * 0.66]} />
                <meshStandardMaterial color={tongueColor} roughness={0.35} />
              </mesh>
              <mesh position={[w * 0.46, -h * 0.2, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.1, 0.06, d * 0.66]} />
                <meshStandardMaterial color={tongueColor} roughness={0.35} />
              </mesh>
            </>
          )}
          {kind === 'ethernet' && (
            <>
              {/* Ethernet status LEDs (amber + green) */}
              <mesh position={[w * 0.49, h * 0.34, -d * 0.28]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.05, 0.07, 0.09]} />
                <meshStandardMaterial
                  color="#22E57A"
                  emissive="#22E57A"
                  emissiveIntensity={1.6}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[w * 0.49, h * 0.34, d * 0.28]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.05, 0.07, 0.09]} />
                <meshStandardMaterial
                  color="#F59E0B"
                  emissive="#F59E0B"
                  emissiveIntensity={1.4}
                  toneMapped={false}
                />
              </mesh>
            </>
          )}
        </>
      )}
    </group>
  );
});

/** MIPI CSI/DSI or PCIe FFC Ribbon Latch Connector (Memoized!) */
const RibbonConnector3D = memo(function RibbonConnector3D({
  position,
  length,
  rotationY = 0,
}: {
  position: [number, number, number];
  length: number;
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.24, 0.28, length]} />
        <meshStandardMaterial color="#E6E4DC" roughness={0.44} />
      </mesh>
      <mesh position={[0, 0.16, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.16, 0.08, length * 0.92]} />
        <meshStandardMaterial color="#1D2228" roughness={0.38} />
      </mesh>
    </group>
  );
});

/** Gold Castellated Half-Moon Edge Pads for Raspberry Pi Pico (Instanced!) */
const PicoCastellatedPads3D = memo(function PicoCastellatedPads3D({
  widthMm,
  depthMm,
  pcbT,
}: {
  widthMm: number;
  depthMm: number;
  pcbT: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 40;

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let row = 0; row < 2; row++) {
      const z = (row === 0 ? 0.25 : depthMm - 0.25) - depthMm / 2;
      for (let i = 0; i < 20; i++) {
        const x = 1.4 + i * 2.54 - widthMm / 2;
        dummy.position.set(x * UNO_SCALE, -pcbT * 0.5, z * UNO_SCALE);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [widthMm, depthMm, pcbT]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} raycast={NO_RAYCAST}>
      <cylinderGeometry args={[0.055, 0.055, pcbT * 1.04, 10]} />
      <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
    </instancedMesh>
  );
});

/** Ref-driven 60fps Crisp SMD LED on Raspberry Pi */
function PiSmdLed({
  x,
  z,
  colorHex,
  ledKey,
  liveLedsRef,
  glowTex,
  scale = 1,
}: {
  x: number;
  z: number;
  colorHex: string;
  ledKey: 'on' | 'l';
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  glowTex: THREE.CanvasTexture;
  scale?: number;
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
      const s = (0.2 + val * 0.16) * scale;
      spriteRef.current.scale.set(s, s, 1);
      (spriteRef.current.material as THREE.SpriteMaterial).opacity = Math.min(0.68, val * 0.62);
    }
  });

  return (
    <group position={[x, 0.04, z]}>
      <mesh position={[0, -0.01, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.17 * scale, 0.034 * scale, 0.11 * scale]} />
        <meshStandardMaterial color="#E5E9F0" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.018 * scale, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.11 * scale, 0.046 * scale, 0.09 * scale]} />
        <meshStandardMaterial
          ref={lensRef}
          color={offColor}
          emissive={colorHex}
          emissiveIntensity={0}
          roughness={0.14}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={dieCoreRef} position={[0, 0.044 * scale, 0]} visible={false} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.044 * scale, 0.008 * scale, 0.034 * scale]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      <sprite ref={spriteRef} position={[0, 0.062 * scale, 0]} visible={false} raycast={NO_RAYCAST}>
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

/** Flush Animated Power/Data USB Cable (properly disposes TubeGeometry on unmount!) */
function PiUsbCable({
  leftEdgeX,
  usbZ,
  usbY,
  label,
  connected,
  onToggle,
}: {
  leftEdgeX: number;
  usbZ: number;
  usbY: number;
  label: string;
  connected: boolean;
  onToggle: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const cableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.92, 0, 0),
      new THREE.Vector3(-2.3, -0.05, -0.1),
      new THREE.Vector3(-4.4, -0.25, -0.52),
      new THREE.Vector3(-7.0, -0.35, -1.4),
      new THREE.Vector3(-10.5, -0.36, -2.2),
    ]);
    return new THREE.TubeGeometry(curve, 22, 0.105, 10, false);
  }, []);

  useEffect(() => {
    return () => cableGeo.dispose();
  }, [cableGeo]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const targetX = connected ? leftEdgeX - 0.08 : leftEdgeX - 1.3;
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
      position={[leftEdgeX - 0.08, usbY, usbZ]}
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
      <mesh position={[0.24, 0, 0]}>
        <boxGeometry args={[0.48, 0.28, 0.54]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[-0.38, 0, 0]} castShadow>
        <boxGeometry args={[0.98, 0.46, 0.68]} />
        <meshStandardMaterial
          color={hovered ? '#2D343D' : '#1E2228'}
          roughness={0.44}
          metalness={0.08}
        />
      </mesh>
      <mesh position={[-0.92, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.16, 0.19, 0.12, 12]} />
        <meshStandardMaterial
          color={connected ? '#22E57A' : '#64748B'}
          emissive={connected ? '#22E57A' : '#000000'}
          emissiveIntensity={connected ? 0.55 : 0}
        />
      </mesh>
      <mesh geometry={cableGeo} castShadow>
        <meshStandardMaterial color="#1A1E24" roughness={0.76} />
      </mesh>

      {hovered && (
        <Html
          position={[-0.38, 0.68, 0]}
          center
          distanceFactor={11}
          wrapperClass="pointer-events-none"
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#22E57A]/50 bg-[#121518]/95 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-white shadow-xl">
            {connected ? `${label} CONNECTED · CLICK TO UNPLUG` : `${label} UNPLUGGED · CLICK TO CONNECT`}
          </div>
        </Html>
      )}
    </group>
  );
}

/** Interactive 3D Pin Hitbox & Voltage Beacon for Raspberry Pi GPIO Pins (Memoized!) */
const PiPinNode = memo(function PiPinNode({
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
  const isPower = pin.category === 'power';
  const isGround = pin.category === 'ground';
  const isOutputActive = liveMode === 'OUTPUT' && liveLevel > 0.05;
  const isActiveHigh = !isPower && !isGround && (isOutputActive || liveForced);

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
      ? 0.36
      : isActiveHigh
        ? 0.14 + liveLevel * 0.22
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
        <boxGeometry args={[0.2, 0.32, 0.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {wireMode && !showRing && (
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.052, 0.078, 12]} />
          <meshBasicMaterial color="#94A3B8" transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}

      {showRing && (
        <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.078, 0.13, 18]} />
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
              <cylinderGeometry args={[0.022, 0.022, beaconHeight, 8]} />
              <meshStandardMaterial
                color={beaconColor}
                emissive={beaconColor}
                emissiveIntensity={
                  isSelected || isHovered || isPendingWireStart ? 2.2 : 1.0 + liveLevel * 1.8
                }
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, beaconHeight / 2, 0]} raycast={NO_RAYCAST}>
              <sphereGeometry args={[0.042, 8, 8]} />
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
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#22E57A]/45 bg-[#0C1510]/95 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white shadow-xl">
            {pin.id} · {liveVoltage.toFixed(1)}V
          </div>
        </Html>
      )}
    </group>
  );
});

interface RaspberryPiBoard3DProps {
  boardType: RaspberryPiBoardType;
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

export function RaspberryPiBoard3D({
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
}: RaspberryPiBoard3DProps) {
  const meta = RASPBERRY_PI_BOARD_CATALOG[boardType];
  const glowTex = useMemo(() => getSharedLedGlowTexture(), []);
  const pbr = useMemo(() => createRaspberryPiPbrMaps(meta), [meta]);

  const [btnPressed, setBtnPressed] = useState(false);

  const W = meta.widthMm * UNO_SCALE;
  const D = meta.depthMm * UNO_SCALE;
  const T = meta.thicknessMm * UNO_SCALE;
  const xMm = (mm: number) => (mm - meta.widthMm / 2) * UNO_SCALE;
  const zMm = (mm: number) => (mm - meta.depthMm / 2) * UNO_SCALE;

  const isPico = boardType === 'raspberry-pi-pico';
  const isPi5 = boardType === 'raspberry-pi-5';
  const isPi4 = boardType === 'raspberry-pi-4b';
  const isZero = boardType === 'raspberry-pi-zero-2w';

  const headerH = isPico ? 0.52 : 0.6;
  const headerW = isPico ? 0.29 : 0.25;

  // Pre-compute stable header label specs once per boardType (ZERO 18Hz rebuilds!)
  const headerRenderSpecs = useMemo(() => {
    return meta.headerBlocks.map((blk) => {
      const cx = (blk.startXMm + ((blk.count - 1) * 2.54) / 2 - meta.widthMm / 2) * UNO_SCALE;
      const startXLocal = (blk.startXMm - meta.widthMm / 2) * UNO_SCALE;
      const endXLocal = (blk.startXMm + (blk.count - 1) * 2.54 - meta.widthMm / 2) * UNO_SCALE;
      const targetZ = (blk.zMm - meta.depthMm / 2) * UNO_SCALE;
      const matchedPins = meta.pins
        .filter(
          (p) =>
            Math.abs(p.position[2] - targetZ) < 0.08 &&
            p.position[0] >= startXLocal - 0.08 &&
            p.position[0] <= endXLocal + 0.08,
        )
        .sort((a, b) => a.position[0] - b.position[0]);
      const labels: HeaderPinLabelItem[] = matchedPins.map((p) => ({
        label: p.silkscreen,
        category: p.category,
      }));
      return {
        cx,
        cz: targetZ,
        count: blk.count,
        labels,
        labelsKey: `${meta.id}:${blk.startXMm}:${blk.zMm}:${blk.count}`,
      };
    });
  }, [meta]);

  // Pre-compute mounting holes & instanced SMD passives once per boardType
  const mountingHoles = useMemo<Array<[number, number]>>(() => {
    if (isPico) {
      return [
        [xMm(2.0), zMm(4.8)],
        [xMm(2.0), zMm(16.2)],
        [xMm(49.0), zMm(4.8)],
        [xMm(49.0), zMm(16.2)],
      ];
    }
    if (isZero) {
      return [
        [xMm(3.5), zMm(3.5)],
        [xMm(61.5), zMm(3.5)],
        [xMm(3.5), zMm(26.5)],
        [xMm(61.5), zMm(26.5)],
      ];
    }
    return [
      [xMm(3.5), zMm(3.5)],
      [xMm(61.5), zMm(3.5)],
      [xMm(3.5), zMm(52.5)],
      [xMm(61.5), zMm(52.5)],
    ];
  }, [isPico, isZero, meta.widthMm, meta.depthMm]);

  const smdPassives = useMemo<SmdPassiveItem[]>(() => {
    if (isPico) {
      return [
        { x: xMm(10.0), z: zMm(7.2), kind: 'cap', rot: 0 },
        { x: xMm(10.0), z: zMm(13.8), kind: 'res', rot: 0 },
        { x: xMm(18.0), z: zMm(6.8), kind: 'cap', rot: Math.PI / 2 },
        { x: xMm(18.0), z: zMm(14.2), kind: 'cap', rot: Math.PI / 2 },
        { x: xMm(29.0), z: zMm(7.0), kind: 'res', rot: 0 },
        { x: xMm(29.0), z: zMm(14.0), kind: 'cap', rot: 0 },
        { x: xMm(32.0), z: zMm(10.5), kind: 'res', rot: Math.PI / 2 },
      ];
    }
    if (isZero) {
      return [
        { x: xMm(17.5), z: zMm(12.5), kind: 'cap', rot: 0 },
        { x: xMm(17.5), z: zMm(15.5), kind: 'cap', rot: 0 },
        { x: xMm(17.5), z: zMm(18.5), kind: 'res', rot: 0 },
        { x: xMm(42.5), z: zMm(12.5), kind: 'cap', rot: Math.PI / 2 },
        { x: xMm(45.5), z: zMm(12.5), kind: 'res', rot: Math.PI / 2 },
        { x: xMm(48.5), z: zMm(19.5), kind: 'cap', rot: 0 },
        { x: xMm(52.0), z: zMm(19.5), kind: 'res', rot: 0 },
      ];
    }
    return [
      { x: xMm(14.0), z: zMm(18.0), kind: 'cap', rot: 0 },
      { x: xMm(14.0), z: zMm(21.5), kind: 'cap', rot: 0 },
      { x: xMm(14.0), z: zMm(25.0), kind: 'res', rot: 0 },
      { x: xMm(24.0), z: zMm(44.0), kind: 'cap', rot: Math.PI / 2 },
      { x: xMm(27.0), z: zMm(44.0), kind: 'res', rot: Math.PI / 2 },
      { x: xMm(30.0), z: zMm(44.0), kind: 'cap', rot: Math.PI / 2 },
      { x: xMm(46.0), z: zMm(18.0), kind: 'cap', rot: 0 },
      { x: xMm(46.0), z: zMm(21.5), kind: 'res', rot: 0 },
      { x: xMm(53.0), z: zMm(43.0), kind: 'cap', rot: 0 },
      { x: xMm(56.0), z: zMm(43.0), kind: 'res', rot: 0 },
      { x: xMm(59.0), z: zMm(43.0), kind: 'cap', rot: 0 },
    ];
  }, [isPico, isZero, meta.widthMm, meta.depthMm]);

  const triggerReset = () => {
    setBtnPressed(true);
    onHardwareReset();
    window.setTimeout(() => setBtnPressed(false), 180);
  };

  return (
    <group position={UNO_BOARD_POS}>
      {/* ==================== GLOSSY EMERALD PBR PCB BODY ==================== */}
      <mesh position={[0, -T / 2, 0]} castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial color="#074B2A" roughness={0.5} metalness={0.08} />
      </mesh>
      <mesh
        position={[0, 0.004, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[W, D]} />
        <meshPhysicalMaterial
          map={pbr.topMap}
          roughnessMap={pbr.topRoughness}
          bumpMap={pbr.topBump}
          bumpScale={0.015}
          roughness={0.34}
          metalness={0.14}
          clearcoat={0.58}
          clearcoatRoughness={0.22}
        />
      </mesh>

      {/* Gold Plated Mounting Holes */}
      <MountingHoles3D
        holes={mountingHoles}
        radius={isPico ? 0.105 : 0.14}
      />

      {/* Instanced 0603 SMD Decoupling Caps & Resistors */}
      <InstancedSmdPassives items={smdPassives} />

      {/* ==================== HIGH-DETAIL SIDE-LABELED FLUTED GPIO HEADERS ==================== */}
      {headerRenderSpecs.map((spec) => (
        <DetailedHeaderStrip3D
          key={spec.labelsKey}
          x={spec.cx}
          z={spec.cz}
          height={headerH}
          width={headerW}
          labels={spec.labels}
        />
      ))}

      {/* ==================== 1. RASPBERRY PI PICO / PICO W (RP2040) ==================== */}
      {isPico && (
        <>
          <PicoCastellatedPads3D widthMm={meta.widthMm} depthMm={meta.depthMm} pcbT={T} />
          <DetailedUsbPort3D kind="micro-usb" x={xMm(2.6)} z={zMm(10.5)} />
          {/* Clickable White BOOTSEL Tactile Button */}
          <TactileSwitch3D
            x={xMm(13.2)}
            z={zMm(10.5)}
            capColor="#F8FAFC"
            pressed={btnPressed}
            interactive
            onPressDown={triggerReset}
            scale={0.84}
          />
          {/* RP2040 Dual Cortex-M0+ QFN-56 Chip */}
          <QfpChip3D
            x={xMm(23.5)}
            z={zMm(10.5)}
            size={0.76}
            height={0.12}
            pinsPerSide={10}
            brand="RP2-B2"
            partNo="RP2040 · 133MHz"
            lotCode="2428 · ARM M0+"
            rotationY={0}
          />
          {/* CYW43439 Wireless RF Shield (Pico W) */}
          <BrushedSoC3D
            position={[xMm(38.0), 0, zMm(10.5)]}
            size={[0.92, 0.2, 0.92]}
            title="CYW43"
            subtitle="WI-FI + BLE"
            code="PICO W"
          />
          {/* Gold Inverted-F Triangle PCB Wi-Fi Antenna */}
          <mesh position={[xMm(46.2), 0.014, zMm(10.5)]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.38, 0.018, 0.72]} />
            <meshStandardMaterial color="#E5BE5C" metalness={0.94} roughness={0.2} />
          </mesh>
          {/* Onboard Green LED (GP25 / Pin("LED")) */}
          <PiSmdLed
            x={xMm(7.5)}
            z={zMm(6.5)}
            colorHex="#22E57A"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
            scale={1.1}
          />
          {/* Flush Animated Micro-USB Cable */}
          <PiUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(10.5)}
            usbY={0.14}
            label="MICRO-USB 5V"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== 2. RASPBERRY PI 5 (BCM2712 + RP1) ==================== */}
      {isPi5 && (
        <>
          {/* BCM2712 Brushed Aluminum SoC Heatspreader */}
          <BrushedSoC3D
            position={[xMm(32.5), 0, zMm(28.5)]}
            size={[1.62, 0.28, 1.62]}
            title="BCM2712"
            subtitle="QUAD A76 · 2.4G"
            code="RASPBERRY PI 5"
            withBerry
          />
          {/* LPDDR4X 8GB RAM Package */}
          <QfpChip3D
            x={xMm(48.0)}
            z={zMm(23.5)}
            size={0.92}
            height={0.14}
            qfn
            brand="LPDDR4X"
            partNo="8GB · 4267MT/s"
            lotCode="MICRON"
          />
          {/* RP1 Dedicated Southbridge I/O Controller */}
          <QfpChip3D
            x={xMm(60.5)}
            z={zMm(34.5)}
            size={1.08}
            height={0.15}
            pinsPerSide={12}
            brand="RP1"
            partNo="RASPBERRY PI"
            lotCode="I/O · PCIE"
          />
          {/* Dual-Band Wi-Fi / BLE Shield */}
          <BrushedSoC3D
            position={[xMm(13.5), 0, zMm(33.0)]}
            size={[1.04, 0.24, 1.24]}
            title="WIFI 5"
            subtitle="CYW43455"
            code="2.4 / 5 GHz"
          />
          {/* Right-Edge Port Stack (Pi 5 Order: USB 3.0 TOP, USB 2.0 MID, RJ45 BOTTOM!) */}
          <PortCage3D position={[xMm(77.5), 0.72, zMm(15.5)]} size={[1.56, 1.44, 1.32]} kind="usb3" />
          <PortCage3D position={[xMm(77.5), 0.72, zMm(31.0)]} size={[1.56, 1.44, 1.32]} kind="usb2" />
          <PortCage3D position={[xMm(76.8), 0.68, zMm(46.5)]} size={[1.82, 1.36, 1.56]} kind="ethernet" />
          {/* Bottom Edge: USB-C Power + Dual Micro-HDMI */}
          <DetailedUsbPort3D kind="usb-c" x={xMm(11.2)} z={zMm(53.5)} />
          <PortCage3D position={[xMm(26.0), 0.18, zMm(53.5)]} size={[0.72, 0.34, 0.62]} kind="micro-hdmi" />
          <PortCage3D position={[xMm(39.5), 0.18, zMm(53.5)]} size={[0.72, 0.34, 0.62]} kind="micro-hdmi" />
          {/* PCIe 2.0 FFC (left edge) + Dual MIPI CSI/DSI connectors */}
          <RibbonConnector3D position={[xMm(4.2), 0.14, zMm(23.5)]} length={1.2} />
          <RibbonConnector3D position={[xMm(48.5), 0.14, zMm(42.0)]} length={1.15} />
          <RibbonConnector3D position={[xMm(52.5), 0.14, zMm(42.0)]} length={1.15} />
          {/* Clickable Power / Reset Button */}
          <TactileSwitch3D
            x={xMm(4.2)}
            z={zMm(42.0)}
            capColor="#1E293B"
            pressed={btnPressed}
            interactive
            onPressDown={triggerReset}
            scale={0.9}
          />
          {/* PWR (Red) + ACT (Green) Status LEDs */}
          <PiSmdLed
            x={xMm(5.5)}
            z={zMm(47.2)}
            colorHex="#EF4444"
            ledKey="on"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <PiSmdLed
            x={xMm(5.5)}
            z={zMm(49.5)}
            colorHex="#22E57A"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          {/* Flush Animated USB-C Power Cable */}
          <PiUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(48.0)}
            usbY={0.18}
            label="USB-C 5V/5A"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== 3. RASPBERRY PI 4 MODEL B (BCM2711) ==================== */}
      {isPi4 && (
        <>
          {/* BCM2711 Brushed Aluminum SoC Heatspreader */}
          <BrushedSoC3D
            position={[xMm(29.5), 0, zMm(28.5)]}
            size={[1.56, 0.26, 1.56]}
            title="BCM2711"
            subtitle="QUAD A72 · 1.8G"
            code="RASPBERRY PI 4B"
            withBerry
          />
          {/* LPDDR4 4GB RAM Package */}
          <QfpChip3D
            x={xMm(45.5)}
            z={zMm(28.5)}
            size={0.98}
            height={0.14}
            qfn
            brand="LPDDR4"
            partNo="4GB · SDRAM"
            lotCode="SAMSUNG"
          />
          {/* VL805 PCIe USB 3.0 Controller */}
          <QfpChip3D
            x={xMm(59.0)}
            z={zMm(34.5)}
            size={0.78}
            height={0.12}
            pinsPerSide={10}
            brand="VL805"
            partNo="USB 3.0"
            lotCode="VIA LABS"
          />
          {/* Dual-Band Wi-Fi Shield */}
          <BrushedSoC3D
            position={[xMm(12.5), 0, zMm(20.5)]}
            size={[1.0, 0.24, 1.2]}
            title="WIFI 5"
            subtitle="CYW43455"
            code="2.4 / 5 GHz"
          />
          {/* Right-Edge Port Stack (Authentic Pi 4B Order: RJ45 TOP, USB 3.0 MID, USB 2.0 BOTTOM!) */}
          <PortCage3D position={[xMm(76.8), 0.68, zMm(14.5)]} size={[1.82, 1.36, 1.56]} kind="ethernet" />
          <PortCage3D position={[xMm(77.5), 0.72, zMm(30.5)]} size={[1.56, 1.44, 1.32]} kind="usb3" />
          <PortCage3D position={[xMm(77.5), 0.72, zMm(46.0)]} size={[1.56, 1.44, 1.32]} kind="usb2" />
          {/* Bottom Edge: USB-C + Dual Micro-HDMI + Classic 3.5mm Audio Jack */}
          <DetailedUsbPort3D kind="usb-c" x={xMm(11.2)} z={zMm(53.5)} />
          <PortCage3D position={[xMm(26.0), 0.18, zMm(53.5)]} size={[0.72, 0.34, 0.62]} kind="micro-hdmi" />
          <PortCage3D position={[xMm(39.5), 0.18, zMm(53.5)]} size={[0.72, 0.34, 0.62]} kind="micro-hdmi" />
          <PortCage3D position={[xMm(54.0), 0.26, zMm(52.2)]} size={[0.62, 0.52, 0.96]} kind="audio" />
          {/* MIPI DSI (left) + MIPI CSI (bottom-right) */}
          <RibbonConnector3D position={[xMm(4.2), 0.14, zMm(34.5)]} length={1.55} />
          <RibbonConnector3D position={[xMm(46.5), 0.14, zMm(47.0)]} length={1.35} />
          {/* PWR (Red) + ACT (Green) Status LEDs */}
          <PiSmdLed
            x={xMm(5.5)}
            z={zMm(47.2)}
            colorHex="#EF4444"
            ledKey="on"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <PiSmdLed
            x={xMm(5.5)}
            z={zMm(49.5)}
            colorHex="#22E57A"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          {/* Flush Animated USB-C Power Cable */}
          <PiUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(48.0)}
            usbY={0.18}
            label="USB-C 5V/3A"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== 4. RASPBERRY PI ZERO 2 W (RP3A0 SLIM) ==================== */}
      {isZero && (
        <>
          {/* MicroSD Card Stainless Cage on Left Edge */}
          <mesh position={[xMm(6.5), 0.1, zMm(16.5)]} castShadow raycast={NO_RAYCAST}>
            <boxGeometry args={[1.15, 0.18, 1.32]} />
            <meshStandardMaterial color="#D4DDE6" metalness={0.88} roughness={0.24} />
          </mesh>
          {/* Central RP3A0-AU Quad Cortex-A53 System-in-Package */}
          <QfpChip3D
            x={xMm(31.5)}
            z={zMm(17.2)}
            size={1.26}
            height={0.16}
            qfn
            brand="RP3A0-AU"
            partNo="QUAD A53 · 512M"
            lotCode="ZERO 2 W"
          />
          {/* Silver RF Shield + Gold PCB Wi-Fi Antenna */}
          <BrushedSoC3D
            position={[xMm(16.5), 0, zMm(17.5)]}
            size={[0.68, 0.18, 0.72]}
            title="WIFI"
            subtitle="2.4G"
            code="BLE"
          />
          <mesh position={[xMm(23.5), 0.014, zMm(17.5)]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.26, 0.016, 0.64]} />
            <meshStandardMaterial color="#E5BE5C" metalness={0.94} roughness={0.2} />
          </mesh>
          {/* Bottom Edge: Mini-HDMI + Dual Micro-USB (Data + Power) */}
          <PortCage3D position={[xMm(12.5), 0.16, zMm(27.8)]} size={[1.1, 0.3, 0.65]} kind="mini-hdmi" />
          <DetailedUsbPort3D kind="micro-usb" x={xMm(41.5)} z={zMm(27.8)} />
          <DetailedUsbPort3D kind="micro-usb" x={xMm(54.0)} z={zMm(27.8)} />
          {/* Right-Edge CSI Camera Ribbon Latch */}
          <RibbonConnector3D position={[xMm(62.8), 0.14, zMm(15.5)]} length={1.38} />
          {/* Bright Green ACT LED */}
          <PiSmdLed
            x={xMm(57.8)}
            z={zMm(23.2)}
            colorHex="#22E57A"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
            scale={1.08}
          />
          {/* Flush Animated Micro-USB Power Cable */}
          <PiUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(24.0)}
            usbY={0.14}
            label="MICRO-USB PWR"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== INTERACTIVE 3D GPIO PIN NODES (MEMOIZED!) ==================== */}
      {meta.pins.map((pin) => {
        const live = snapshot.pins[pin.id];
        return (
          <PiPinNode
            key={pin.id}
            pin={pin}
            liveMode={live?.mode}
            liveLevel={live?.level ?? 0}
            liveVoltage={live?.voltage ?? 0}
            livePwm={Boolean(live?.isPwmActive)}
            liveForced={Boolean(live?.forcedInput)}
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
