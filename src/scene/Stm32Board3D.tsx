import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  STM32_BOARD_CATALOG,
  type Stm32BoardMeta,
  type Stm32BoardType,
} from '../components-sdk/boards/stm32Family';
import { UNO_SCALE } from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { ComponentPinSpec, CpuSnapshot } from '../components-sdk/types';
import type { LiveLedsState } from './ArduinoUno3D';
import {
  CrystalOscillator3D,
  DetailedHeaderStrip3D,
  DetailedUsbPort3D,
  InstancedSmdPassives,
  QfpChip3D,
  Sot223Regulator3D,
  TactileSwitch3D,
  drawFr4GridAndVias,
  getSharedLedGlowTexture,
  type HeaderPinLabelItem,
  type SmdPassiveItem,
} from './pcbMicroParts';

const NO_RAYCAST = () => null;
const stmPbrCache = new Map<string, StmPbrMaps>();

interface StmPbrMaps {
  topMap: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
}

/** High-DPI 3-Channel PBR PCB Surface for Blue Pill (Cobalt) & Black Pill (Matte Black + ENIG Gold) */
function createStm32PbrMaps(meta: Stm32BoardMeta): StmPbrMaps {
  const cached = stmPbrCache.get(meta.id);
  if (cached) return cached;

  const isBlue = meta.id === 'stm32-blue-pill';
  const w = 1536;
  const h = Math.round((meta.depthMm / meta.widthMm) * w);
  const pxX = (mm: number) => (mm / meta.widthMm) * w;
  const pxY = (mm: number) => (mm / meta.depthMm) * h;

  const drawTraces = (ctx: CanvasRenderingContext2D, color: string, lwScale = 1) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.6 * lwScale;

    const hubX = meta.widthMm * 0.48;
    const hubY = meta.depthMm * 0.5;
    for (let i = 0; i < meta.pins.length; i++) {
      const p = meta.pins[i];
      const dx = p.position[0] / UNO_SCALE + meta.widthMm / 2;
      const dz = p.position[2] / UNO_SCALE + meta.depthMm / 2;
      const isTop = dz < hubY;
      const midY = isTop ? dz + 3.4 + (i % 3) * 0.7 : dz - 3.4 - (i % 3) * 0.7;
      const spreadX = hubX + ((i % 7) - 3) * 1.3;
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
  if (isBlue) {
    grad.addColorStop(0, '#145CC2');
    grad.addColorStop(0.5, '#0D47A1');
    grad.addColorStop(1, '#09347A');
  } else {
    grad.addColorStop(0, '#222832');
    grad.addColorStop(0.5, '#171C24');
    grad.addColorStop(1, '#10141A');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle etched copper traces
  drawTraces(ctx, isBlue ? '#1D6EE0' : '#2C3544', 0.92);

  // Authentic ENIG gold vias
  const vias: Array<[number, number]> = [
    [10, 6.2], [15, 6.2], [20, 6.2], [33, 6.2], [39, 6.2], [44, 6.2],
    [10, meta.depthMm - 6.2], [15, meta.depthMm - 6.2], [20, meta.depthMm - 6.2],
    [33, meta.depthMm - 6.2], [39, meta.depthMm - 6.2], [44, meta.depthMm - 6.2],
  ];
  drawFr4GridAndVias(ctx, w, h, vias, meta.widthMm, meta.depthMm, isBlue ? '#061D47' : '#080B0F');

  // Annular Solder Pads (ENIG Gold on Black Pill, Bright HASL Silver on Blue Pill!)
  for (const pin of meta.pins) {
    const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
    const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
    ctx.fillStyle = isBlue ? '#DCE3EC' : '#E4C067';
    ctx.beginPath();
    ctx.arc(px, pz, 10.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp White Silkscreen Perimeter
  ctx.strokeStyle = isBlue ? 'rgba(255,255,255,0.62)' : 'rgba(228,192,103,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Silkscreen Typography
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (isBlue) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(h * 0.068)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText('STM32F103C8T6', pxX(11.0), pxY(6.0));
    ctx.fillStyle = '#C8E6FF';
    ctx.font = `700 ${Math.round(h * 0.044)}px "JetBrains Mono", monospace`;
    ctx.fillText('BLUE PILL · 72MHz · 3.3V / 5V-FT', pxX(11.0), pxY(16.8));
    ctx.fillStyle = '#FFE066';
    ctx.font = `800 ${Math.round(h * 0.04)}px "JetBrains Mono", monospace`;
    ctx.fillText('BOOT0', pxX(35.0), pxY(6.4));
    ctx.fillText('BOOT1', pxX(35.0), pxY(16.4));
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(h * 0.036)}px "JetBrains Mono", monospace`;
    ctx.fillText('SWD', pxX(47.2), pxY(6.2));
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `800 ${Math.round(h * 0.068)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText('STM32F411CEU6', pxX(11.0), pxY(5.6));
    ctx.fillStyle = '#E4C067';
    ctx.font = `700 ${Math.round(h * 0.044)}px "JetBrains Mono", monospace`;
    ctx.fillText('BLACK PILL · 100MHz M4F · USB-C', pxX(11.0), pxY(15.4));
    ctx.fillStyle = '#7CECF2';
    ctx.font = `800 ${Math.round(h * 0.038)}px "JetBrains Mono", monospace`;
    ctx.fillText('KEY(PA0)  BOOT0  NRST', pxX(32.5), pxY(6.1));
  }

  // Crisp Bold Pin Silkscreen Labels inward from both 20-pin headers
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  for (const pin of meta.pins) {
    const px = pxX(pin.position[0] / UNO_SCALE + meta.widthMm / 2);
    const pz = pxY(pin.position[2] / UNO_SCALE + meta.depthMm / 2);
    const isTop = pz < h * 0.5;
    ctx.fillText(pin.silkscreen, px, isTop ? pz + 44 : pz - 44);
  }

  const topMap = new THREE.CanvasTexture(albedoCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = 16;

  // === 2. ROUGHNESS MAP ===
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w / 2;
  roughCanvas.height = Math.round(h / 2);
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = isBlue ? '#545454' : '#686868';
  rctx.fillRect(0, 0, roughCanvas.width, roughCanvas.height);
  rctx.save();
  rctx.scale(0.5, 0.5);
  drawTraces(rctx, '#2A2A2A', 1.0);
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
  stmPbrCache.set(meta.id, result);
  return result;
}

/** Iconic Blue Pill Yellow BOOT0 / BOOT1 Jumper Shunt Block (2x3 gold pins + 2 bright yellow shunts!) */
const BootJumpers3D = memo(function BootJumpers3D({
  x,
  z,
  boot0High,
  onToggleBoot0,
}: {
  x: number;
  z: number;
  boot0High: boolean;
  onToggleBoot0: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <group
      position={[x, 0, z]}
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
        onToggleBoot0();
      }}
    >
      {/* Black header base */}
      <mesh position={[0, 0.055, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.72, 0.11, 0.54]} />
        <meshStandardMaterial color="#161A20" roughness={0.48} />
      </mesh>
      {/* 2x3 Gold Male Pin Array */}
      {[-0.22, 0, 0.22].map((px, ci) =>
        [-0.13, 0.13].map((pz, ri) => (
          <mesh key={`${ci}-${ri}`} position={[px, 0.19, pz]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.048, 0.26, 0.048]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
          </mesh>
        )),
      )}
      {/* Bright Yellow Tactile BOOT0 Shunt Cap (slides between 0 = Flash & 1 = UART Bootloader!) */}
      <mesh position={[boot0High ? 0.11 : -0.11, 0.23, -0.13]} castShadow>
        <boxGeometry args={[0.38, 0.24, 0.18]} />
        <meshStandardMaterial
          color={hovered ? '#FDE047' : '#FACC15'}
          roughness={0.32}
          metalness={0.05}
        />
      </mesh>
      {/* Bright Yellow Tactile BOOT1 Shunt Cap (anchored at 0) */}
      <mesh position={[-0.11, 0.23, 0.13]} castShadow>
        <boxGeometry args={[0.38, 0.24, 0.18]} />
        <meshStandardMaterial color="#EAB308" roughness={0.34} metalness={0.05} />
      </mesh>

      {hovered && (
        <Html
          position={[0, 0.62, 0]}
          center
          distanceFactor={11}
          wrapperClass="pointer-events-none"
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#FACC15]/60 bg-[#101620]/95 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#FDE047] shadow-xl">
            BOOT0={boot0High ? '1 (SYSTEM UART ROM)' : '0 (FLASH BOOT)'} · CLICK TO TOGGLE
          </div>
        </Html>
      )}
    </group>
  );
});

/** Iconic 4-Pin Right-Angle Gold SWD Debug Header (3V3 · SWDIO · SWCLK · GND) at Right Edge */
const SwdHeader4Pin3D = memo(function SwdHeader4Pin3D({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.11, z]}>
      {/* Black angled housing */}
      <mesh position={[-0.08, 0, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.24, 0.22, 1.04]} />
        <meshStandardMaterial color="#151920" roughness={0.46} />
      </mesh>
      {/* 4 horizontal gold ST-Link SWD debug pins */}
      {[-0.38, -0.13, 0.13, 0.38].map((pz, i) => (
        <mesh key={i} position={[0.22, 0.02, pz]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.48, 0.048, 0.048]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
});

/** Cylindrical Metallic 32.768 kHz LSE RTC Watch Crystal */
const RtcCrystal3D = memo(function RtcCrystal3D({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.085, z]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.075, 0.075, 0.44, 14]} />
        <meshStandardMaterial color="#DCE4EC" metalness={0.92} roughness={0.18} />
      </mesh>
    </group>
  );
});

/** Ref-driven 60fps Crisp SMD LED on STM32 Pill */
function StmSmdLed({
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
      lensRef.current.emissiveIntensity = val * 1.95;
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

/** Flush Animated USB Cable with clean geometry disposal */
function StmUsbCable({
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
          color={connected ? '#60A5FA' : '#64748B'}
          emissive={connected ? '#60A5FA' : '#000000'}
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
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#60A5FA]/50 bg-[#121518]/95 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-white shadow-xl">
            {connected ? `${label} CONNECTED · CLICK TO UNPLUG` : `${label} UNPLUGGED · CLICK TO CONNECT`}
          </div>
        </Html>
      )}
    </group>
  );
}

/** Interactive 3D Pin Hitbox & Voltage Beacon for STM32 Pins (Memoized!) */
const StmPinNode = memo(function StmPinNode({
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
          <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#60A5FA]/50 bg-[#0C121D]/95 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white shadow-xl">
            {pin.id}
            {pin.fiveVoltTolerant ? ' (5V-FT)' : pin.maxCurrentMa ? ` (${pin.maxCurrentMa}mA)` : ''} ·{' '}
            {liveVoltage.toFixed(1)}V
          </div>
        </Html>
      )}
    </group>
  );
});

interface Stm32Board3DProps {
  boardType: Stm32BoardType;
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
  onUserKeyChange?: (pressed: boolean) => void;
}

export function Stm32Board3D({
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
  onUserKeyChange,
}: Stm32Board3DProps) {
  const meta = STM32_BOARD_CATALOG[boardType];
  const glowTex = useMemo(() => getSharedLedGlowTexture(), []);
  const pbr = useMemo(() => createStm32PbrMaps(meta), [meta]);

  const [resetPressed, setResetPressed] = useState(false);
  const [keyPressed, setKeyPressed] = useState(false);
  const [boot0High, setBoot0High] = useState(false);

  const isBlue = boardType === 'stm32-blue-pill';
  const W = meta.widthMm * UNO_SCALE;
  const D = meta.depthMm * UNO_SCALE;
  const T = meta.thicknessMm * UNO_SCALE;
  const xMm = (mm: number) => (mm - meta.widthMm / 2) * UNO_SCALE;
  const zMm = (mm: number) => (mm - meta.depthMm / 2) * UNO_SCALE;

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
        labels,
        labelsKey: `${meta.id}:${blk.startXMm}:${blk.zMm}:${blk.count}`,
      };
    });
  }, [meta]);

  // Pre-compute instanced 0603 SMD passives
  const smdPassives = useMemo<SmdPassiveItem[]>(() => {
    return [
      { x: xMm(10.5), z: zMm(7.5), kind: 'cap', rot: 0 },
      { x: xMm(10.5), z: zMm(meta.depthMm - 7.5), kind: 'res', rot: 0 },
      { x: xMm(17.5), z: zMm(7.0), kind: 'cap', rot: Math.PI / 2 },
      { x: xMm(17.5), z: zMm(meta.depthMm - 7.0), kind: 'cap', rot: Math.PI / 2 },
      { x: xMm(32.0), z: zMm(7.2), kind: 'res', rot: 0 },
      { x: xMm(32.0), z: zMm(meta.depthMm - 7.2), kind: 'cap', rot: 0 },
      { x: xMm(45.5), z: zMm(7.5), kind: 'res', rot: Math.PI / 2 },
      { x: xMm(45.5), z: zMm(meta.depthMm - 7.5), kind: 'cap', rot: Math.PI / 2 },
    ];
  }, [meta.widthMm, meta.depthMm]);

  const triggerReset = () => {
    setResetPressed(true);
    onHardwareReset();
    window.setTimeout(() => setResetPressed(false), 180);
  };

  return (
    <group position={UNO_BOARD_POS}>
      {/* ==================== GLOSSY COBALT / MATTE-BLACK PBR PCB ==================== */}
      <mesh position={[0, -T / 2, 0]} castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[W, T, D]} />
        <meshStandardMaterial
          color={isBlue ? '#082E6B' : '#0E1218'}
          roughness={0.48}
          metalness={0.1}
        />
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
          roughness={isBlue ? 0.32 : 0.4}
          metalness={0.14}
          clearcoat={isBlue ? 0.62 : 0.42}
          clearcoatRoughness={0.22}
        />
      </mesh>

      {/* Instanced 0603 SMD Decoupling Caps & Pull-Up Resistors */}
      <InstancedSmdPassives items={smdPassives} />

      {/* Twin 20-Pin Side-Labeled Fluted Headers */}
      {headerRenderSpecs.map((spec) => (
        <DetailedHeaderStrip3D
          key={spec.labelsKey}
          x={spec.cx}
          z={spec.cz}
          height={0.52}
          width={0.29}
          labels={spec.labels}
        />
      ))}

      {/* Iconic Right-End 4-Pin Gold SWD Debug Header (3V3 · SWDIO · SWCLK · GND) */}
      <SwdHeader4Pin3D x={xMm(meta.widthMm - 0.8)} z={zMm(meta.depthMm / 2)} />

      {/* ==================== 1. STM32F103C8T6 "BLUE PILL" ==================== */}
      {isBlue && (
        <>
          <DetailedUsbPort3D kind="micro-usb" x={xMm(2.4)} z={zMm(meta.usbZMm)} />
          {/* 3.3V LDO Regulator + 8 MHz Main Crystal + 32.768 kHz RTC Crystal */}
          <Sot223Regulator3D x={xMm(8.5)} z={zMm(meta.depthMm - 7.8)} />
          <CrystalOscillator3D
            x={xMm(14.0)}
            z={zMm(meta.depthMm / 2)}
            freqText="8.000MHz"
            rotationY={Math.PI / 2}
          />
          <RtcCrystal3D x={xMm(18.5)} z={zMm(7.4)} />
          {/* 45°-Rotated TQFP-48 STM32F103C8T6 (Arm Cortex-M3 @ 72 MHz) */}
          <QfpChip3D
            x={xMm(25.2)}
            z={zMm(meta.depthMm / 2)}
            size={0.82}
            height={0.13}
            pinsPerSide={12}
            rotationY={Math.PI / 4}
            brand="ST · ARM"
            partNo="STM32F103"
            lotCode="C8T6 · 72MHz"
          />
          {/* Iconic Yellow BOOT0 & BOOT1 Jumper Block (Clickable!) */}
          <BootJumpers3D
            x={xMm(38.5)}
            z={zMm(meta.depthMm / 2)}
            boot0High={boot0High}
            onToggleBoot0={() => setBoot0High((v) => !v)}
          />
          {/* Clickable RESET Tactile Button */}
          <TactileSwitch3D
            x={xMm(45.5)}
            z={zMm(meta.depthMm / 2)}
            capColor="#F8FAFC"
            pressed={resetPressed}
            interactive
            onPressDown={triggerReset}
            scale={0.78}
          />
          {/* PWR (Red) + Active-LOW PC13 (Green) SMD LEDs */}
          <StmSmdLed
            x={xMm(8.2)}
            z={zMm(7.5)}
            colorHex="#EF4444"
            ledKey="on"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <StmSmdLed
            x={xMm(11.4)}
            z={zMm(7.5)}
            colorHex="#22E57A"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
            scale={1.12}
          />
          {/* Flush Animated Micro-USB Cable */}
          <StmUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(meta.usbZMm)}
            usbY={0.14}
            label="MICRO-USB 5V"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== 2. STM32F411CEU6 "BLACK PILL" (USB-C + CORTEX-M4F) ==================== */}
      {!isBlue && (
        <>
          <DetailedUsbPort3D kind="usb-c" x={xMm(3.0)} z={zMm(meta.usbZMm)} />
          {/* 25 MHz High-Speed Crystal + 32.768 kHz RTC Crystal */}
          <CrystalOscillator3D
            x={xMm(13.5)}
            z={zMm(meta.depthMm / 2)}
            freqText="25.00MHz"
            smd
            rotationY={Math.PI / 2}
          />
          <RtcCrystal3D x={xMm(18.0)} z={zMm(6.8)} />
          {/* 45°-Rotated UFQFPN-48 STM32F411CEU6 (100 MHz Cortex-M4F) */}
          <QfpChip3D
            x={xMm(25.2)}
            z={zMm(meta.depthMm / 2)}
            size={0.86}
            height={0.12}
            qfn
            rotationY={Math.PI / 4}
            brand="ST · M4F"
            partNo="STM32F411"
            lotCode="CEU6 · 100MHz"
          />
          {/* Clickable KEY (PA0) User Button + BOOT0 + NRST Tactile Switches */}
          <TactileSwitch3D
            x={xMm(35.2)}
            z={zMm(meta.depthMm / 2)}
            capColor="#38BDF8"
            pressed={keyPressed}
            interactive
            onPressDown={() => {
              setKeyPressed(true);
              onUserKeyChange?.(true);
            }}
            onPressUp={() => {
              setKeyPressed(false);
              onUserKeyChange?.(false);
            }}
            scale={0.76}
          />
          <TactileSwitch3D
            x={xMm(40.2)}
            z={zMm(meta.depthMm / 2)}
            capColor="#FACC15"
            pressed={boot0High}
            interactive
            onPressDown={() => setBoot0High((v) => !v)}
            scale={0.72}
          />
          <TactileSwitch3D
            x={xMm(45.0)}
            z={zMm(meta.depthMm / 2)}
            capColor="#F8FAFC"
            pressed={resetPressed}
            interactive
            onPressDown={triggerReset}
            scale={0.76}
          />
          {/* PWR (Red) + Active-LOW PC13 (Electric Blue) SMD LEDs */}
          <StmSmdLed
            x={xMm(8.8)}
            z={zMm(6.6)}
            colorHex="#EF4444"
            ledKey="on"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
          />
          <StmSmdLed
            x={xMm(8.8)}
            z={zMm(meta.depthMm - 6.6)}
            colorHex="#38BDF8"
            ledKey="l"
            liveLedsRef={liveLedsRef}
            glowTex={glowTex}
            scale={1.14}
          />
          {/* Flush Animated USB-C Cable */}
          <StmUsbCable
            leftEdgeX={-W / 2}
            usbZ={zMm(meta.usbZMm)}
            usbY={0.16}
            label="USB-C 5V"
            connected={usbConnected}
            onToggle={onToggleUsb}
          />
        </>
      )}

      {/* ==================== INTERACTIVE 3D PA/PB/PC PIN NODES (MEMOIZED!) ==================== */}
      {meta.pins.map((pin) => {
        const live = snapshot.pins[pin.id];
        return (
          <StmPinNode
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
