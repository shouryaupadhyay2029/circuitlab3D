import { memo, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  ESP32_BOARD_CATALOG,
  type Esp32BoardMeta,
  type Esp32BoardType,
} from '../components-sdk/boards/esp32Family';
import { UNO_SCALE } from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { ComponentPinSpec, CpuSnapshot } from '../components-sdk/types';
import type { LiveLedsState } from './ArduinoUno3D';
import {
  CrystalOscillator3D,
  DetailedHeaderStrip3D,
  DetailedUsbPort3D,
  InstancedSmdPassives,
  MountingHoles3D,
  QfpChip3D,
  Sot223Regulator3D,
  TactileSwitch3D,
  drawFr4GridAndVias,
  getSharedLedGlowTexture,
  type HeaderPinLabelItem,
  type SmdPassiveItem,
} from './pcbMicroParts';

const NO_RAYCAST = () => null;
const espPbrCache = new Map<string, EspPbrMaps>();
const rfShieldCache = new Map<string, THREE.CanvasTexture>();

interface EspPbrMaps {
  topMap: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
}

/** High-DPI 3-Channel Matte-Black PBR PCB Surface (cached globally by board id!) */
function createEsp32PbrMaps(meta: Esp32BoardMeta): EspPbrMaps {
  const cached = espPbrCache.get(meta.id);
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
    ctx.lineWidth = (meta.id === 'esp32-c3-supermini' ? 6.5 : 4.8) * lwScale;

    const hubX = meta.widthMm * 0.56;
    const hubY = meta.depthMm * 0.5;

    for (let i = 0; i < meta.pins.length; i++) {
      const p = meta.pins[i];
      const dx = p.position[0] / UNO_SCALE + meta.widthMm / 2;
      const dz = p.position[2] / UNO_SCALE + meta.depthMm / 2;
      const isTop = dz < hubY;
      const midY = isTop ? dz + 3.4 + (i % 3) * 0.8 : dz - 3.4 - (i % 3) * 0.8;
      const spreadX = hubX + ((i % 7) - 3) * 1.4;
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
  grad.addColorStop(0, '#232933');
  grad.addColorStop(0.5, '#191E26');
  grad.addColorStop(1, '#12161C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Copper trace fan-out beneath matte-black soldermask
  drawTraces(ctx, '#2D3644', 0.9);

  // Authentic ENIG gold vias scattered across board
  const vias: Array<[number, number]> =
    meta.id === 'esp32-c3-supermini'
      ? [
          [7.2, 5.2], [7.2, 12.8], [11.2, 5.0], [11.2, 13.0],
          [16.8, 5.0], [16.8, 13.0], [19.8, 5.5], [19.8, 12.5],
        ]
      : meta.id === 'esp32-cam'
        ? [
            [14.5, 6.2], [18.5, 6.2], [23.0, 6.2], [28.5, 6.2],
            [14.5, 20.8], [18.5, 20.8], [23.0, 20.8], [28.5, 20.8],
            [33.5, 13.5], [37.5, 13.5],
          ]
        : [
            [14.0, 6.5], [18.5, 6.5], [23.5, 6.5], [28.5, 6.5], [33.0, 6.5],
            [14.0, meta.depthMm - 6.5], [18.5, meta.depthMm - 6.5], [23.5, meta.depthMm - 6.5],
            [28.5, meta.depthMm - 6.5], [33.0, meta.depthMm - 6.5],
            [21.0, meta.depthMm * 0.5], [26.5, meta.depthMm * 0.5],
          ];

  drawFr4GridAndVias(ctx, w, h, vias, meta.widthMm, meta.depthMm, '#080B0E');

  // ENIG Gold Annular Solder Pads along every pin socket (gives that unmistakable pro-PCB gleam!)
  for (const pin of meta.pins) {
    const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
    const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
    ctx.fillStyle = '#DFBE68';
    ctx.beginPath();
    ctx.arc(px, pz, 11.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp White Silkscreen Perimeter & Component Designators
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.5)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Dark FR4 Antenna Keepout Zone on right (where 3D gold meander antenna mounts)
  if (
    meta.id === 'esp32-devkit-v1' ||
    meta.id === 'esp32-s3-devkitc' ||
    meta.id === 'esp32-c6-devkitc'
  ) {
    const ax = w * 0.85;
    const ay = h * 0.2;
    const aw = w * 0.125;
    const ah = h * 0.6;
    ctx.fillStyle = '#0C0F14';
    ctx.fillRect(ax, ay, aw, ah);
    ctx.strokeStyle = 'rgba(229, 185, 91, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(ax, ay, aw, ah);
  }

  // Board Silkscreen Typography (cleanly positioned away from 3D chips!)
  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';
  if (meta.id === 'esp32-c3-supermini') {
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(h * 0.055)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#7CECF2';
    ctx.fillText('C3 · RISC-V', w * 0.55, h * 0.29);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `700 ${Math.round(h * 0.044)}px "JetBrains Mono", monospace`;
    ctx.fillText('RST   BOOT', w * 0.34, h * 0.73);
  } else if (meta.id === 'esp32-cam') {
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(h * 0.056)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText('ESP32-CAM', w * 0.045, h * 0.14);
    ctx.font = `700 ${Math.round(h * 0.036)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#7CECF2';
    ctx.fillText('OV2640 · 3.3V · IO4 FLASH', w * 0.045, h * 0.87);
  } else {
    ctx.textAlign = 'left';
    ctx.font = `700 ${Math.round(h * 0.045)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#7CECF2';
    ctx.fillText(`${meta.shortName} · 3.3V`, w * 0.14, h * 0.25);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = `700 ${Math.round(h * 0.036)}px "JetBrains Mono", monospace`;
    ctx.fillText('EN', pxX(10.5) - 10, pxY(10.8));
    ctx.fillText('BOOT', pxX(10.5) - 18, pxY(meta.depthMm - 10.8));
  }

  // Crisp Bold Pin Silkscreen Labels (extra-bold high-contrast white on matte black)
  ctx.fillStyle = '#FFFFFF';
  const fontSize = meta.id === 'esp32-c3-supermini' ? 32 : meta.id === 'esp32-s3-devkitc' ? 25 : 27;
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  for (const pin of meta.pins) {
    const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
    const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
    const isTop = pz < h * 0.5;
    const offset = meta.id === 'esp32-c3-supermini' ? 66 : 52;
    ctx.fillText(pin.silkscreen, px, isTop ? pz + offset : pz - offset);
  }

  const topMap = new THREE.CanvasTexture(albedoCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = 16;

  // === 2. ROUGHNESS MAP ===
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w / 2;
  roughCanvas.height = Math.round(h / 2);
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#6A6A6A';
  rctx.fillRect(0, 0, roughCanvas.width, roughCanvas.height);
  rctx.save();
  rctx.scale(0.5, 0.5);
  drawTraces(rctx, '#303030', 1.0);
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
  drawTraces(bctx, '#B8B8B8', 1.0);
  bctx.restore();
  const topBump = new THREE.CanvasTexture(bumpCanvas);
  topBump.anisotropy = 4;

  const result = { topMap, topRoughness, topBump };
  espPbrCache.set(meta.id, result);
  return result;
}

/** Laser-Etched Metallic RF Shield Texture (cached globally!) */
function createRfShieldTexture(title: string, subtitle: string, fcc: string): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${fcc}`;
  const cached = rfShieldCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#DBE3EB');
  grad.addColorStop(0.5, '#BEC8D2');
  grad.addColorStop(1, '#D2DBE3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine brushed aluminum horizontal grain
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Embossed perimeter seam
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.34)';
  ctx.lineWidth = 7;
  ctx.strokeRect(22, 22, 468, 468);

  // Espressif Radio Emblem
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(256, 136, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 136, 25, -Math.PI * 0.75, Math.PI * 0.25);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(256, 136, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E293B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.fillText(title, 256, 252);
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(subtitle, 256, 314);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748B';
  ctx.fillText(fcc, 256, 378);
  ctx.fillText('2.4 GHz · 3.3V CMOS', 256, 424);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  rfShieldCache.set(key, tex);
  return tex;
}

/** Genuine 3D Raised Gold Copper Meander Wi-Fi Antenna (Memoized!) */
const GoldMeanderAntenna3D = memo(function GoldMeanderAntenna3D({ x, z, width = 0.54, height = 1.18 }: { x: number; z: number; width?: number; height?: number }) {
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#E5BC5E',
        metalness: 0.94,
        roughness: 0.2,
      }),
    [],
  );
  const t = 0.048;
  const h = 0.016;
  return (
    <group position={[x, 0.01, z]}>
      {/* Vertical meander legs */}
      <mesh position={[-width * 0.42, 0, 0]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[t, h, height]} />
      </mesh>
      <mesh position={[-width * 0.14, 0, -height * 0.08]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[t, h, height * 0.78]} />
      </mesh>
      <mesh position={[width * 0.14, 0, -height * 0.08]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[t, h, height * 0.78]} />
      </mesh>
      <mesh position={[width * 0.42, 0, 0]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[t, h, height]} />
      </mesh>
      {/* Horizontal top/bottom bridges */}
      <mesh position={[-width * 0.28, 0, -height * 0.47]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[width * 0.32, h, t]} />
      </mesh>
      <mesh position={[0, 0, height * 0.3]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[width * 0.32, h, t]} />
      </mesh>
      <mesh position={[width * 0.28, 0, -height * 0.47]} material={mat} raycast={NO_RAYCAST}>
        <boxGeometry args={[width * 0.32, h, t]} />
      </mesh>
    </group>
  );
});

/** Instanced sockets now rendered inside DetailedHeaderStrip3D */

/** Ref-driven 60fps Crisp SMD 0603 LED with Ceramic Carrier & Pinpoint Die */
function EspSmdLed({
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
  ledKey: 'on' | 'l' | 'tx' | 'rx';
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
      lensRef.current.emissiveIntensity = val * (scale > 1.3 ? 2.6 : 1.9);
    }
    if (dieCoreRef.current) dieCoreRef.current.visible = isOn;
    if (spriteRef.current) {
      spriteRef.current.visible = val > 0.03;
      const s = (0.2 + val * 0.18) * scale;
      spriteRef.current.scale.set(s, s, 1);
      (spriteRef.current.material as THREE.SpriteMaterial).opacity = Math.min(0.72, val * 0.65);
    }
  });

  return (
    <group position={[x, 0.04, z]}>
      <mesh position={[0, -0.01, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.18 * scale, 0.034 * scale, 0.115 * scale]} />
        <meshStandardMaterial color="#E5E9F0" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.018 * scale, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.115 * scale, 0.046 * scale, 0.092 * scale]} />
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
        <boxGeometry args={[0.046 * scale, 0.008 * scale, 0.036 * scale]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      <sprite ref={spriteRef} position={[0, 0.065 * scale, 0]} visible={false} raycast={NO_RAYCAST}>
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

/** Live 60fps Addressable WS2812B 5050 RGB NeoPixel with Gold Contact Pads */
function EspRgbNeoPixel3D({
  x,
  z,
  powered,
  liveLedsRef,
  glowTex,
}: {
  x: number;
  z: number;
  powered: boolean;
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  glowTex: THREE.CanvasTexture;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const tmpColor = useMemo(() => new THREE.Color('#1E293B'), []);

  useFrame(() => {
    const rgb = liveLedsRef.current.rgb ?? [0, 0, 0];
    const mag = powered ? Math.max(rgb[0], rgb[1], rgb[2]) / 255 : 0;
    if (mag > 0.02) {
      tmpColor.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
    } else {
      tmpColor.set('#2A3038');
    }
    if (matRef.current) {
      matRef.current.color.copy(tmpColor);
      matRef.current.emissive.copy(tmpColor);
      matRef.current.emissiveIntensity = mag * 2.1;
    }
    if (spriteRef.current) {
      spriteRef.current.visible = mag > 0.03;
      const s = 0.24 + mag * 0.22;
      spriteRef.current.scale.set(s, s, 1);
      const sm = spriteRef.current.material as THREE.SpriteMaterial;
      sm.color.copy(tmpColor);
      sm.opacity = mag * 0.66;
    }
  });

  return (
    <group position={[x, 0.04, z]}>
      {/* Silver Corner Solder Pads */}
      {[[-0.16, -0.09], [-0.16, 0.09], [0.16, -0.09], [0.16, 0.09]].map(([px, pz], i) => (
        <mesh key={i} position={[px, -0.02, pz]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.06, 0.035, 0.06]} />
          <meshStandardMaterial color="#D4DCE4" metalness={0.94} roughness={0.2} />
        </mesh>
      ))}
      {/* Ceramic 5050 NeoPixel Housing */}
      <mesh raycast={NO_RAYCAST}>
        <boxGeometry args={[0.29, 0.085, 0.29]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.34} />
      </mesh>
      {/* Glowing RGB Silicone Dome */}
      <mesh position={[0, 0.045, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.105, 0.105, 0.032, 16]} />
        <meshStandardMaterial
          ref={matRef}
          color="#2A3038"
          emissive="#000000"
          emissiveIntensity={0}
          roughness={0.18}
          toneMapped={false}
        />
      </mesh>
      <sprite ref={spriteRef} position={[0, 0.14, 0]} visible={false} raycast={NO_RAYCAST}>
        <spriteMaterial
          map={glowTex}
          color="#FFFFFF"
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

/** Flush Animated USB-C / Micro-USB / FTDI Power Cable */
function EspUsbCable({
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
          color={connected ? '#38BDF8' : '#64748B'}
          emissive={connected ? '#38BDF8' : '#000000'}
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
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#38BDF8]/50 bg-[#121518]/95 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-white shadow-xl">
            {connected ? `${label} CONNECTED · CLICK TO UNPLUG` : `${label} UNPLUGGED · CLICK TO CONNECT`}
          </div>
        </Html>
      )}
    </group>
  );
}

/** Interactive 3D Pin Hitbox & Voltage Beacon for ESP32 Pins (Memoized!) */
const EspPinNode = memo(function EspPinNode({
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
  const isOutputActive = (liveMode === 'OUTPUT' || liveMode === 'DAC') && level > 0.05;
  const isForcedActive = liveForced;
  const isActiveHigh = !isPower && !isGround && (isOutputActive || isForcedActive);

  const beaconColor = isPendingWireStart
    ? '#38BDF8'
    : isSelected
      ? '#E85D2A'
      : liveMode === 'DAC'
        ? '#C084FC'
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
        ? 0.14 + level * 0.22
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
        <boxGeometry args={[0.21, 0.32, 0.22]} />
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
              <cylinderGeometry args={[0.022, 0.022, beaconHeight, 8]} />
              <meshStandardMaterial
                color={beaconColor}
                emissive={beaconColor}
                emissiveIntensity={isSelected || isHovered || isPendingWireStart ? 2.2 : 1.0 + level * 1.8}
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
          position={[0, 0.54, 0]}
          center
          distanceFactor={11}
          wrapperClass="pointer-events-none"
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#38BDF8]/40 bg-[#0C1218]/95 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white shadow-xl">
            {pin.id}
            {pin.inputOnly ? ' (IN-ONLY)' : ''} · {liveVoltage.toFixed(1)}V
          </div>
        </Html>
      )}
    </group>
  );
});

interface Esp32Board3DProps {
  boardType: Esp32BoardType;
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

export function Esp32Board3D({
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
}: Esp32Board3DProps) {
  const meta = ESP32_BOARD_CATALOG[boardType];
  const glowTex = useMemo(() => getSharedLedGlowTexture(), []);
  const pbr = useMemo(() => createEsp32PbrMaps(meta), [meta]);
  const rfTex = useMemo(() => {
    if (boardType === 'esp32-s3-devkitc') {
      return createRfShieldTexture('ESP32-S3', 'WROOM-1 · AI', 'FCC ID: 2AC7Z-S3');
    }
    if (boardType === 'esp32-c6-devkitc') {
      return createRfShieldTexture('ESP32-C6', 'WIFI6 · MATTER', 'FCC ID: 2AC7Z-C6');
    }
    return createRfShieldTexture('ESP-WROOM', 'ESP32-D0WD', 'FCC ID: 2AC7Z-W32');
  }, [boardType]);

  const [resetPressed, setResetPressed] = useState(false);

  const W = meta.widthMm * UNO_SCALE;
  const D = meta.depthMm * UNO_SCALE;
  const T = meta.thicknessMm * UNO_SCALE;
  const xMm = (mm: number) => (mm - meta.widthMm / 2) * UNO_SCALE;
  const zMm = (mm: number) => (mm - meta.depthMm / 2) * UNO_SCALE;

  const headerH = 0.52;

  // Pre-compute stable header label specs once per boardType (ZERO 18Hz texture/array rebuilds!)
  const headerRenderSpecs = useMemo(() => {
    return meta.headerBlocks.map((blk) => {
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
      const labels: HeaderPinLabelItem[] = matchedPins.map((p) => ({
        label: p.silkscreen || p.id,
        category: p.category,
      }));
      return { x: cx, z: targetZ, labels };
    });
  }, [meta]);

  // Authentic corner gold mounting holes
  const mountingHoles = useMemo<Array<[number, number]>>(() => {
    if (boardType === 'esp32-c3-supermini') return [];
    const m = 2.4;
    return [
      [xMm(m), zMm(m)],
      [xMm(meta.widthMm - m), zMm(m)],
      [xMm(m), zMm(meta.depthMm - m)],
      [xMm(meta.widthMm - m), zMm(meta.depthMm - m)],
    ];
  }, [boardType, meta.widthMm, meta.depthMm]);

  // Dense authentic 0603 SMD resistors & MLCC capacitors (3 instanced draw calls total!)
  const smdPassives = useMemo<SmdPassiveItem[]>(() => {
    const pt = (mx: number, mz: number, kind: 'res' | 'cap' = 'res', rotY = 0, scale = 0.85): SmdPassiveItem => ({
      x: xMm(mx),
      z: zMm(mz),
      kind,
      rotY,
      scale,
    });
    if (boardType === 'esp32-c3-supermini') {
      return [
        pt(6.2, 5.4, 'cap', 0, 0.68), pt(6.2, 12.6, 'res', 0, 0.68),
        pt(11.4, 5.6, 'res', Math.PI / 2, 0.68), pt(13.6, 5.6, 'cap', Math.PI / 2, 0.68),
        pt(15.8, 5.6, 'res', Math.PI / 2, 0.68), pt(11.4, 12.4, 'cap', Math.PI / 2, 0.68),
        pt(13.6, 12.4, 'res', Math.PI / 2, 0.68), pt(15.8, 12.4, 'cap', Math.PI / 2, 0.68),
        pt(19.6, 9.0, 'cap', Math.PI / 2, 0.68),
      ];
    }
    if (boardType === 'esp32-cam') {
      return [
        pt(17.5, 7.6, 'cap'), pt(20.0, 7.6, 'res'), pt(22.5, 7.6, 'cap'), pt(25.0, 7.6, 'res'),
        pt(17.5, 19.4, 'res'), pt(20.0, 19.4, 'cap'), pt(22.5, 19.4, 'res'), pt(25.0, 19.4, 'cap'),
        pt(31.5, 8.2, 'res', Math.PI / 2), pt(31.5, 11.2, 'cap', Math.PI / 2),
        pt(31.5, 15.8, 'res', Math.PI / 2), pt(31.5, 18.8, 'cap', Math.PI / 2),
      ];
    }
    // DevKit v1, S3, C6
    const midY = meta.depthMm / 2;
    return [
      pt(13.5, midY - 4.6, 'res'), pt(13.5, midY + 4.6, 'cap'),
      pt(15.5, midY - 2.4, 'cap', Math.PI / 2), pt(15.5, midY + 2.4, 'res', Math.PI / 2),
      pt(20.5, midY - 4.8, 'cap'), pt(22.5, midY - 4.8, 'res'), pt(24.5, midY - 4.8, 'cap'),
      pt(20.5, midY + 4.8, 'res'), pt(22.5, midY + 4.8, 'cap'), pt(24.5, midY + 4.8, 'res'),
      pt(27.0, midY - 4.6, 'res', Math.PI / 2), pt(27.0, midY + 4.6, 'cap', Math.PI / 2),
      pt(29.5, midY - 2.2, 'cap'), pt(29.5, midY + 2.2, 'res'),
    ];
  }, [boardType, meta.widthMm, meta.depthMm]);

  const resetPos: [number, number] =
    boardType === 'esp32-c3-supermini'
      ? [xMm(8.4), zMm(6.6)]
      : boardType === 'esp32-cam'
        ? [xMm(4.2), zMm(13.5)]
        : [xMm(10.2), zMm(6.8)];

  const bootPos: [number, number] | null =
    boardType === 'esp32-cam'
      ? null
      : boardType === 'esp32-c3-supermini'
        ? [xMm(8.4), zMm(11.4)]
        : [xMm(10.2), zMm(meta.depthMm - 6.8)];

  const cableLabel =
    meta.usbKind === 'ftdi-header'
      ? 'FTDI 5V/UART'
      : meta.usbKind === 'micro-usb'
        ? 'MICRO-USB 5V'
        : 'USB-C 5V';

  return (
    <group position={[UNO_BOARD_POS[0], UNO_BOARD_POS[1] + T + 0.01, UNO_BOARD_POS[2]]}>
      {/* Main Matte-Black PCB Substrate */}
      <mesh position={[0, -T / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial color={meta.pcbColor} roughness={0.4} metalness={0.14} />
      </mesh>

      {/* Top 3-Channel Matte-Black Satin Enamel PBR Surface */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W - 0.02, D - 0.02]} />
        <meshPhysicalMaterial
          map={pbr.topMap}
          roughnessMap={pbr.topRoughness}
          bumpMap={pbr.topBump}
          bumpScale={0.02}
          roughness={0.38}
          metalness={0.12}
          clearcoat={0.42}
          clearcoatRoughness={0.28}
        />
      </mesh>

      <MountingHoles3D holes={mountingHoles} radius={0.12} />

      {/* Edgy Tactile Side-Labeled Dual-Side Pin Headers (Memoized — ZERO 18Hz re-renders!) */}
      {headerRenderSpecs.map((spec, i) => (
        <DetailedHeaderStrip3D
          key={i}
          x={spec.x}
          z={spec.z}
          height={headerH}
          width={0.25}
          labels={spec.labels}
        />
      ))}

      <InstancedSmdPassives items={smdPassives} />

      {/* ==================== BOARD-SPECIFIC HIGH-CRAFT ESP32 HARDWARE ==================== */}

      {/* 1. ESP32-WROOM-32 DEVKIT V1 */}
      {boardType === 'esp32-devkit-v1' && (
        <group>
          <DetailedUsbPort3D x={xMm(2.6)} z={zMm(13.95)} kind="micro-usb" />
          {/* Laser-Etched Silabs CP2102N USB-UART Bridge QFN-28 */}
          <QfpChip3D
            x={xMm(18.0)}
            z={zMm(13.95)}
            size={0.54}
            height={0.09}
            pinsPerSide={7}
            brand="SILABS"
            partNo="CP2102N"
            lotCode="UART"
            qfn
          />
          {/* AMS1117-3.3 SOT-223 Regulator with Silver Heatsink Tab */}
          <Sot223Regulator3D x={xMm(25.2)} z={zMm(14.0)} rotationY={Math.PI / 2} />
          {/* Raised Brushed Metallic ESP-WROOM-32 RF Shield with Top Chamfer Rim */}
          <group position={[xMm(38.0), 0, zMm(13.95)]}>
            <mesh position={[0, 0.16, 0]} castShadow>
              <boxGeometry args={[1.68, 0.32, 1.78]} />
              <meshStandardMaterial map={rfTex} metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.025, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[1.76, 0.05, 1.86]} />
              <meshStandardMaterial color="#9BA6B2" metalness={0.92} roughness={0.28} />
            </mesh>
          </group>
          {/* Raised 3D Gleaming Gold PCB Meander Wi-Fi Antenna */}
          <GoldMeanderAntenna3D x={xMm(49.6)} z={zMm(13.95)} />
          {/* Red PWR LED + Electric Blue GPIO2 LED */}
          <EspSmdLed x={xMm(14.8)} z={zMm(8.4)} colorHex="#FF3B30" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} />
          <EspSmdLed x={xMm(14.8)} z={zMm(19.5)} colorHex="#38BDF8" ledKey="l" liveLedsRef={liveLedsRef} glowTex={glowTex} />
        </group>
      )}

      {/* 2. ESP32-S3-DEVKITC-1 (Dual USB-C + CP2102N + AMS1117 + RF Shield + 3D Gold Antenna + Live RGB!) */}
      {boardType === 'esp32-s3-devkitc' && (
        <group>
          {/* Dual Beveled Metallic USB-C Ports */}
          {[8.5, 17.0].map((uz, i) => (
            <group key={i} position={[xMm(3.2), 0.18, zMm(uz)]}>
              <mesh castShadow>
                <boxGeometry args={[0.84, 0.32, 0.78]} />
                <meshStandardMaterial color="#D6DEE6" metalness={0.94} roughness={0.16} />
              </mesh>
              <mesh position={[-0.41, 0, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.04, 0.16, 0.56]} />
                <meshStandardMaterial color="#0A0D10" roughness={0.9} />
              </mesh>
            </group>
          ))}
          {/* Silabs CP2102N USB-UART Bridge + SOT-223 Regulator */}
          <QfpChip3D
            x={xMm(18.0)}
            z={zMm(12.7)}
            size={0.52}
            height={0.09}
            pinsPerSide={7}
            brand="SILABS"
            partNo="CP2102N"
            lotCode="UART"
            qfn
          />
          <Sot223Regulator3D x={xMm(23.8)} z={zMm(17.2)} />
          {/* Raised Brushed Metallic ESP32-S3-WROOM-1 RF Shield */}
          <group position={[xMm(44.2), 0, zMm(12.7)]}>
            <mesh position={[0, 0.16, 0]} castShadow>
              <boxGeometry args={[1.84, 0.32, 1.72]} />
              <meshStandardMaterial map={rfTex} metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.025, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[1.92, 0.05, 1.8]} />
              <meshStandardMaterial color="#9BA6B2" metalness={0.92} roughness={0.28} />
            </mesh>
          </group>
          <GoldMeanderAntenna3D x={xMm(57.2)} z={zMm(12.7)} height={1.12} />
          {/* LIVE 60FPS RGB WS2812B 5050 NEOPIXEL (GPIO48) */}
          <EspRgbNeoPixel3D
            x={xMm(29.2)}
            z={zMm(12.7)}
            powered={usbConnected}
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <EspSmdLed x={xMm(14.5)} z={zMm(8.0)} colorHex="#FF3B30" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} />
        </group>
      )}

      {/* 3. ESP32-C3 SUPERMINI (RISC-V Thumb-Sized + QFN-32 + 40MHz Crystal + Red Ceramic Antenna!) */}
      {boardType === 'esp32-c3-supermini' && (
        <group>
          {/* Sleek Metallic USB-C Port */}
          <mesh position={[xMm(2.6), 0.18, zMm(9.0)]} castShadow>
            <boxGeometry args={[0.74, 0.32, 0.78]} />
            <meshStandardMaterial color="#D6DEE6" metalness={0.94} roughness={0.16} />
          </mesh>
          {/* Laser-Etched ESP32-C3FN4 RISC-V QFN-32 Silicon */}
          <QfpChip3D
            x={xMm(13.8)}
            z={zMm(9.0)}
            size={0.56}
            height={0.1}
            pinsPerSide={8}
            brand="ESPRESSIF"
            partNo="ESP32-C3"
            lotCode="RISC-V"
            qfn
          />
          {/* 40 MHz Micro SMD Crystal */}
          <CrystalOscillator3D x={xMm(17.8)} z={zMm(9.0)} smd />
          {/* Iconic Red Ceramic 2.4 GHz SMD Chip Antenna with Silver Solder Caps */}
          <group position={[xMm(22.2), 0.12, zMm(9.0)]}>
            <mesh castShadow>
              <boxGeometry args={[0.32, 0.22, 0.64]} />
              <meshStandardMaterial color="#C8342B" roughness={0.3} metalness={0.16} />
            </mesh>
            {[-0.34, 0.34].map((ez, i) => (
              <mesh key={i} position={[0, 0, ez]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.34, 0.23, 0.08]} />
                <meshStandardMaterial color="#D6DEE6" metalness={0.94} roughness={0.2} />
              </mesh>
            ))}
          </group>
          {/* Red PWR LED + Active-LOW Blue GPIO8 LED */}
          <EspSmdLed x={xMm(19.0)} z={zMm(6.2)} colorHex="#FF3B30" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} scale={0.82} />
          <EspSmdLed x={xMm(19.0)} z={zMm(11.8)} colorHex="#38BDF8" ledKey="l" liveLedsRef={liveLedsRef} glowTex={glowTex} scale={0.86} />
        </group>
      )}

      {/* 4. ESP32-C6-DEVKITC-1 (Wi-Fi 6 + Matter + Dual USB-C + RF Shield + 3D Gold Antenna + RGB LED!) */}
      {boardType === 'esp32-c6-devkitc' && (
        <group>
          {[8.5, 17.0].map((uz, i) => (
            <group key={i} position={[xMm(3.2), 0.18, zMm(uz)]}>
              <mesh castShadow>
                <boxGeometry args={[0.84, 0.32, 0.78]} />
                <meshStandardMaterial color="#D6DEE6" metalness={0.94} roughness={0.16} />
              </mesh>
              <mesh position={[-0.41, 0, 0]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.04, 0.16, 0.56]} />
                <meshStandardMaterial color="#0A0D10" roughness={0.9} />
              </mesh>
            </group>
          ))}
          <QfpChip3D
            x={xMm(17.5)}
            z={zMm(12.7)}
            size={0.5}
            height={0.09}
            pinsPerSide={7}
            brand="SILABS"
            partNo="CP2102N"
            lotCode="UART"
            qfn
          />
          <Sot223Regulator3D x={xMm(23.2)} z={zMm(17.2)} />
          <group position={[xMm(40.5), 0, zMm(12.7)]}>
            <mesh position={[0, 0.16, 0]} castShadow>
              <boxGeometry args={[1.74, 0.32, 1.72]} />
              <meshStandardMaterial map={rfTex} metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.025, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[1.82, 0.05, 1.8]} />
              <meshStandardMaterial color="#9BA6B2" metalness={0.92} roughness={0.28} />
            </mesh>
          </group>
          <GoldMeanderAntenna3D x={xMm(52.8)} z={zMm(12.7)} height={1.12} />
          <EspRgbNeoPixel3D
            x={xMm(26.5)}
            z={zMm(12.7)}
            powered={usbConnected}
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <EspSmdLed x={xMm(14.5)} z={zMm(8.0)} colorHex="#22E57A" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} />
        </group>
      )}

      {/* 5. ESP32-CAM AI-THINKER (MicroSD Cage + ZIF FPC Latch + OV2640 Lens + U.FL Jack + Flash LED!) */}
      {boardType === 'esp32-cam' && (
        <group>
          {/* Brushed Silver MicroSD Card Cage with Chamfered Card Slot */}
          <group position={[xMm(10.0), 0.13, zMm(13.5)]}>
            <mesh castShadow>
              <boxGeometry args={[1.44, 0.24, 1.48]} />
              <meshStandardMaterial color="#D4DCE4" metalness={0.92} roughness={0.22} />
            </mesh>
            <mesh position={[-0.71, 0.01, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.04, 0.1, 1.15]} />
              <meshStandardMaterial color="#0A0D10" roughness={0.9} />
            </mesh>
          </group>
          {/* Black/Beige ZIF FPC Latch Connector + Copper Flex Ribbon */}
          <mesh position={[xMm(18.2), 0.11, zMm(13.5)]}>
            <boxGeometry args={[0.28, 0.16, 0.88]} />
            <meshStandardMaterial color="#D6C6A8" roughness={0.4} />
          </mesh>
          <mesh position={[xMm(21.2), 0.11, zMm(13.5)]}>
            <boxGeometry args={[0.72, 0.04, 0.64]} />
            <meshStandardMaterial color="#B86B2B" roughness={0.42} metalness={0.38} />
          </mesh>
          {/* OV2640 2MP Optical Camera Assembly (Multi-Step Barrel + Knurled Ring + Sapphire AR Glass) */}
          <group position={[xMm(26.0), 0.22, zMm(13.5)]}>
            <mesh castShadow>
              <boxGeometry args={[0.92, 0.42, 0.92]} />
              <meshStandardMaterial color="#181C22" roughness={0.36} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.3, 0]} castShadow>
              <cylinderGeometry args={[0.38, 0.42, 0.28, 24]} />
              <meshStandardMaterial color="#111418" roughness={0.26} metalness={0.48} />
            </mesh>
            <mesh position={[0, 0.44, 0]}>
              <cylinderGeometry args={[0.34, 0.34, 0.07, 24]} />
              <meshStandardMaterial color="#9BA8B6" metalness={0.92} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.485, 0]}>
              <cylinderGeometry args={[0.26, 0.26, 0.03, 20]} />
              <meshStandardMaterial color="#0A2B42" metalness={0.96} roughness={0.06} />
            </mesh>
          </group>
          {/* Gold U.FL / IPEX External Wi-Fi Antenna Jack */}
          <group position={[xMm(35.8), 0.08, zMm(13.5)]}>
            <mesh raycast={NO_RAYCAST}>
              <boxGeometry args={[0.28, 0.12, 0.28]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.08, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.095, 0.095, 0.07, 14]} />
              <meshStandardMaterial color="#DFBE68" metalness={0.94} roughness={0.2} />
            </mesh>
          </group>
          {/* HIGH-POWER WHITE CAMERA FLASH LED (GPIO4) */}
          <group position={[xMm(34.8), 0.04, zMm(8.6)]}>
            <mesh raycast={NO_RAYCAST}>
              <boxGeometry args={[0.44, 0.1, 0.44]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.28} />
            </mesh>
          </group>
          <EspSmdLed
            x={xMm(34.8)}
            z={zMm(8.6)}
            colorHex="#FFF8E1"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
            scale={1.8}
          />
          <EspSmdLed x={xMm(34.8)} z={zMm(18.4)} colorHex="#FF3B30" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} />
        </group>
      )}

      {/* Active Wi-Fi Radio Glow Pulse */}
      {snapshot.wifiConnected && usbConnected && (
        <mesh position={[xMm(meta.widthMm - 4.2), 0.05, zMm(meta.depthMm / 2)]} raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.06, 10, 10]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#38BDF8"
            emissiveIntensity={2.6}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Detailed Metallic-Bezel Clickable EN / RST Tactile Switch */}
      <TactileSwitch3D
        x={resetPos[0]}
        z={resetPos[1]}
        capColor="#334155"
        scale={boardType === 'esp32-c3-supermini' ? 0.62 : 0.8}
        pressed={resetPressed}
        interactive
        onPressDown={() => {
          setResetPressed(true);
          onHardwareReset();
        }}
        onPressUp={() => setResetPressed(false)}
      />

      {/* Secondary Metallic-Bezel BOOT Tactile Switch */}
      {bootPos && (
        <TactileSwitch3D
          x={bootPos[0]}
          z={bootPos[1]}
          capColor="#334155"
          scale={boardType === 'esp32-c3-supermini' ? 0.62 : 0.8}
        />
      )}

      {/* Flush Animated USB / FTDI Power Cable */}
      <EspUsbCable
        leftEdgeX={-W / 2}
        usbZ={zMm(meta.usbZMm)}
        usbY={0.2}
        label={cableLabel}
        connected={usbConnected}
        onToggle={onToggleUsb}
      />

      {/* Interactive 3D ESP32 Pins & Voltage Beacons (Memoized per pin!) */}
      {meta.pins.map((pin) => {
        const live = snapshot.pins[pin.id];
        return (
          <EspPinNode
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
