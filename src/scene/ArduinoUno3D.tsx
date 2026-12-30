import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  ARDUINO_UNO_PINS,
  HEADER_BLOCKS,
  UNO_DEPTH_MM,
  UNO_SCALE,
  UNO_THICKNESS_MM,
  UNO_WIDTH_MM,
  mmToX,
  mmToZ,
} from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { ComponentPinSpec, CpuSnapshot } from '../components-sdk/types';
import { createUnoPbrMaps } from './pcbTextures';
import {
  CrystalOscillator3D,
  DetailedHeaderStrip3D,
  ElectrolyticCap3D,
  InstancedSmdPassives,
  QfpChip3D,
  Sot223Regulator3D,
  getSharedLedGlowTexture,
  type HeaderPinLabelItem,
  type SmdPassiveItem,
} from './pcbMicroParts';

export interface LiveLedsState {
  on: number;
  l: number;
  tx: number;
  rx: number;
  /** Optional live 60fps RGB NeoPixel color [0..255, 0..255, 0..255] for ESP32-S3 / C6 */
  rgb?: [number, number, number];
}

interface ArduinoUno3DProps {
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

const PCB_THICKNESS = UNO_THICKNESS_MM * UNO_SCALE; // 0.16
const NO_RAYCAST = () => null;

function createUnoOutlineShape(): THREE.Shape {
  const x = (mm: number) => mmToX(mm);
  const y = (mmFromTop: number) => -mmToZ(mmFromTop);

  const shape = new THREE.Shape();
  shape.moveTo(x(0), y(0));
  shape.lineTo(x(66.04), y(0));
  shape.lineTo(x(66.04), y(2.54));
  shape.lineTo(x(68.58), y(5.08));
  shape.lineTo(x(68.58), y(38.1));
  shape.lineTo(x(66.04), y(40.64));
  shape.lineTo(x(66.04), y(53.34));
  shape.lineTo(x(0), y(53.34));
  shape.closePath();

  const holes: Array<[number, number]> = [
    [13.97, 2.54],
    [15.24, 50.8],
    [66.04 - 1.5, 15.24],
    [66.04 - 1.5, 43.18],
  ];
  for (const [hx, hy] of holes) {
    const hole = new THREE.Path();
    hole.absarc(x(hx), y(hy), 1.55 * UNO_SCALE, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

const UNO_EXTRA_SMD_PASSIVES: SmdPassiveItem[] = [
  { x: mmToX(14.0), z: mmToZ(21.5), kind: 'res' },
  { x: mmToX(14.0), z: mmToZ(24.0), kind: 'cap' },
  { x: mmToX(14.0), z: mmToZ(26.5), kind: 'res' },
  { x: mmToX(23.5), z: mmToZ(27.0), kind: 'cap', rotY: Math.PI / 2 },
  { x: mmToX(26.5), z: mmToZ(27.0), kind: 'res', rotY: Math.PI / 2 },
  { x: mmToX(30.5), z: mmToZ(28.5), kind: 'cap' },
  { x: mmToX(30.5), z: mmToZ(30.8), kind: 'res' },
  { x: mmToX(40.5), z: mmToZ(29.8), kind: 'cap', rotY: Math.PI / 2 },
  { x: mmToX(44.0), z: mmToZ(29.8), kind: 'res', rotY: Math.PI / 2 },
  { x: mmToX(50.5), z: mmToZ(29.8), kind: 'cap', rotY: Math.PI / 2 },
  { x: mmToX(58.5), z: mmToZ(29.8), kind: 'cap' },
  { x: mmToX(61.5), z: mmToZ(21.5), kind: 'res', rotY: Math.PI / 2 },
  { x: mmToX(28.5), z: mmToZ(35.0), kind: 'cap' },
  { x: mmToX(28.5), z: mmToZ(38.0), kind: 'res' },
];

const UNO_HEADER_GROUPS: Array<{
  key: 'digital-high' | 'digital-low' | 'power' | 'analog';
  block: { count: number; startXMm: number; zMm: number };
  labels: HeaderPinLabelItem[];
}> = (
  [
    { key: 'digital-high' as const, block: HEADER_BLOCKS.digitalHigh },
    { key: 'digital-low' as const, block: HEADER_BLOCKS.digitalLow },
    { key: 'power' as const, block: HEADER_BLOCKS.power },
    { key: 'analog' as const, block: HEADER_BLOCKS.analog },
  ]
).map(({ key, block }) => ({
  key,
  block,
  labels: ARDUINO_UNO_PINS.filter((p) => p.headerGroup === key)
    .sort((a, b) => a.position[0] - b.position[0])
    .map((p) => ({ label: p.silkscreen || p.id, category: p.category })),
}));

let cachedUnoPcbGeo: THREE.ExtrudeGeometry | null = null;
let cachedUnoCapGeo: THREE.ShapeGeometry | null = null;

function buildUnoPcbGeometry(): THREE.ExtrudeGeometry {
  if (cachedUnoPcbGeo) return cachedUnoPcbGeo;
  const shape = createUnoOutlineShape();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: PCB_THICKNESS,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -PCB_THICKNESS, 0);
  geo.computeVertexNormals();
  cachedUnoPcbGeo = geo;
  return geo;
}

function buildUnoSilkscreenCapGeometry(): THREE.ShapeGeometry {
  if (cachedUnoCapGeo) return cachedUnoCapGeo;
  const shape = createUnoOutlineShape();
  const geo = new THREE.ShapeGeometry(shape, 16);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const halfW = (UNO_WIDTH_MM * UNO_SCALE) / 2;
  const halfD = (UNO_DEPTH_MM * UNO_SCALE) / 2;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sy = pos.getY(i);
    uvs[i * 2] = (sx + halfW) / (UNO_WIDTH_MM * UNO_SCALE);
    uvs[i * 2 + 1] = (sy + halfD) / (UNO_DEPTH_MM * UNO_SCALE);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  cachedUnoCapGeo = geo;
  return geo;
}

/**
 * Instanced hardware micro-details: renders all 28 DIP legs, 32 header sockets,
 * 12 gold ICSP pins, and 12 SMD passives in just 5 GPU draw calls instead of ~140!
 */
const InstancedBoardHardware = memo(function InstancedBoardHardware() {
  const dipLegsRef = useRef<THREE.InstancedMesh>(null);
  const socketsRef = useRef<THREE.InstancedMesh>(null);
  const icspPinsRef = useRef<THREE.InstancedMesh>(null);
  const smdBodiesRef = useRef<THREE.InstancedMesh>(null);
  const smdCapsRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    // 1. 28 ATmega328P metallic DIP legs
    if (dipLegsRef.current) {
      const cx = mmToX(48.0);
      const cz = mmToZ(36.1);
      let idx = 0;
      for (let i = 0; i < 14; i++) {
        const lx = cx + (i - 6.5) * 0.254;
        for (const zOff of [-0.39, 0.39]) {
          dummy.position.set(lx, 0.22, cz + zOff);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dipLegsRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
      dipLegsRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. All 32 recessed dark female header sockets
    if (socketsRef.current) {
      ARDUINO_UNO_PINS.forEach((pin, idx) => {
        dummy.position.set(pin.position[0], 0.858, pin.position[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        socketsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      socketsRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. 12 Gold ICSP pins (two 2x3 headers)
    if (icspPinsRef.current) {
      const pitch = 0.254;
      let idx = 0;
      const headers = [
        { x: mmToX(64.6), z: mmToZ(28.5), rot: false },
        { x: mmToX(16.5), z: mmToZ(7.4), rot: true },
      ];
      for (const h of headers) {
        for (const cx of [-0.5, 0.5]) {
          for (const cz of [-1, 0, 1]) {
            const ox = h.rot ? cz * pitch : cx * pitch;
            const oz = h.rot ? cx * pitch : cz * pitch;
            dummy.position.set(h.x + ox, 0.44, h.z + oz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            icspPinsRef.current.setMatrixAt(idx++, dummy.matrix);
          }
        }
      }
      icspPinsRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. 12 SMD Passives (bodies + silver end-caps)
    const smds: Array<[number, number, boolean]> = [
      [27.8, 14.5, false], [27.8, 17.5, false], [27.8, 21.4, false], [27.8, 24.0, false],
      [14.2, 26.8, true], [14.2, 29.5, true], [30.5, 29.0, false], [56.5, 21.8, false],
      [56.5, 24.2, false], [29.8, 35.8, true], [29.8, 38.2, true], [57.6, 13.4, false],
    ];
    if (smdBodiesRef.current && smdCapsRef.current) {
      let capIdx = 0;
      smds.forEach(([rx, rz, rot], i) => {
        const x = mmToX(rx);
        const z = mmToZ(rz);
        dummy.position.set(x, 0.036, z);
        dummy.rotation.set(0, rot ? Math.PI / 2 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        smdBodiesRef.current!.setMatrixAt(i, dummy.matrix);

        for (const off of [-0.072, 0.072]) {
          dummy.position.set(x + (rot ? 0 : off), 0.036, z + (rot ? off : 0));
          dummy.rotation.set(0, rot ? Math.PI / 2 : 0, 0);
          dummy.updateMatrix();
          smdCapsRef.current!.setMatrixAt(capIdx++, dummy.matrix);
        }
      });
      smdBodiesRef.current.instanceMatrix.needsUpdate = true;
      smdCapsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  return (
    <group>
      <instancedMesh ref={dipLegsRef} args={[undefined, undefined, 28]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.068, 0.39, 0.062]} />
        <meshStandardMaterial color="#E0E6EC" metalness={0.92} roughness={0.22} />
      </instancedMesh>

      <instancedMesh ref={socketsRef} args={[undefined, undefined, 32]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.108, 0.018, 0.108]} />
        <meshStandardMaterial color="#060708" roughness={0.92} />
      </instancedMesh>

      <instancedMesh ref={icspPinsRef} args={[undefined, undefined, 12]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.062, 0.68, 0.062]} />
        <meshStandardMaterial color="#E8C25E" metalness={0.94} roughness={0.18} />
      </instancedMesh>

      <instancedMesh ref={smdBodiesRef} args={[undefined, undefined, 12]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.11, 0.062, 0.092]} />
        <meshStandardMaterial color="#23282E" roughness={0.45} />
      </instancedMesh>

      <instancedMesh ref={smdCapsRef} args={[undefined, undefined, 24]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.044, 0.065, 0.095]} />
        <meshStandardMaterial color="#D4DCE3" metalness={0.9} roughness={0.22} />
      </instancedMesh>
    </group>
  );
});

/** Animated 3D USB Type-B Plug & Curved Braided Cable */
function UsbCableAssembly({
  connected,
  onToggle,
}: {
  connected: boolean;
  onToggle: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const cableGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.85, 0.0, 0),
      new THREE.Vector3(-3.1, -0.08, -0.15),
      new THREE.Vector3(-4.8, -0.34, -0.65),
      new THREE.Vector3(-7.2, -0.45, -1.6),
      new THREE.Vector3(-11.0, -0.46, -2.5),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.145, 10, false);
  }, []);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const targetX = connected ? mmToX(-0.9) : mmToX(-14.0);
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
      position={[mmToX(-0.9), 0.54, mmToZ(15.2)]}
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
      <mesh position={[0.42, 0, 0]}>
        <boxGeometry args={[0.72, 0.78, 0.88]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[-0.45, 0, 0]} castShadow>
        <boxGeometry args={[1.25, 0.98, 1.12]} />
        <meshStandardMaterial color={hovered ? '#2D343D' : '#1E2228'} roughness={0.44} metalness={0.08} />
      </mesh>
      <mesh position={[-1.12, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.26, 0.30, 0.14, 14]} />
        <meshStandardMaterial
          color={connected ? '#00B2BC' : '#64748B'}
          emissive={connected ? '#00B2BC' : '#000000'}
          emissiveIntensity={connected ? 0.55 : 0}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[-1.50, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.19, 0.24, 0.62, 12]} />
        <meshStandardMaterial color="#1A1E24" roughness={0.55} />
      </mesh>
      <mesh geometry={cableGeo} castShadow>
        <meshStandardMaterial color="#1A1E24" roughness={0.76} metalness={0.04} />
      </mesh>

      {hovered && (
        <Html
          position={[-0.45, 0.85, 0]}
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

function FemaleHeaderStrip({
  count,
  startXMm,
  zMm,
  labels,
}: {
  count: number;
  startXMm: number;
  zMm: number;
  labels: HeaderPinLabelItem[];
}) {
  const centerX = mmToX(startXMm + ((count - 1) * 2.54) / 2);
  const centerZ = mmToZ(zMm);
  return (
    <DetailedHeaderStrip3D
      x={centerX}
      z={centerZ}
      height={0.85}
      width={0.26}
      labels={labels}
    />
  );
}

/**
 * Zero-load 60fps Live SMD 0603 LED driven directly by mutable ref in useFrame!
 * Crisp white ceramic carrier + silver solder pads + sharp saturated lens + white-hot pinpoint die (zero hazy smog).
 */
function RefDrivenSmdLed({
  xMm,
  zMm,
  colorHex,
  ledKey,
  liveLedsRef,
  glowTex,
}: {
  xMm: number;
  zMm: number;
  colorHex: string;
  ledKey: 'on' | 'l' | 'tx' | 'rx';
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  glowTex: THREE.CanvasTexture;
}) {
  const lensMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dieCoreRef = useRef<THREE.Mesh>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const litColor = useMemo(() => new THREE.Color(colorHex), [colorHex]);
  const offColor = useMemo(() => new THREE.Color(colorHex).multiplyScalar(0.18), [colorHex]);

  useFrame(() => {
    const val = Math.max(0, Math.min(1, liveLedsRef.current[ledKey]));
    const isOn = val > 0.04;
    if (lensMatRef.current) {
      lensMatRef.current.color.copy(isOn ? litColor : offColor);
      lensMatRef.current.emissiveIntensity = val * 1.9;
    }
    if (dieCoreRef.current) {
      dieCoreRef.current.visible = isOn;
    }
    if (spriteRef.current) {
      spriteRef.current.visible = val > 0.03;
      const s = 0.22 + val * 0.18;
      spriteRef.current.scale.set(s, s, 1);
      (spriteRef.current.material as THREE.SpriteMaterial).opacity = val * 0.65;
    }
  });

  return (
    <group position={[mmToX(xMm), 0.035, mmToZ(zMm)]}>
      {/* Crisp 0603 White Ceramic Package + Twin Silver Solder End-Caps */}
      <mesh position={[0, 0.012, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.19, 0.032, 0.115]} />
        <meshStandardMaterial color="#E5E9F0" roughness={0.34} />
      </mesh>
      {[-0.088, 0.088].map((sx) => (
        <mesh key={sx} position={[sx, 0.016, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.032, 0.038, 0.118]} />
          <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      {/* Crisp Tinted Epoxy SMD Lens */}
      <mesh position={[0, 0.044, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.118, 0.046, 0.092]} />
        <meshStandardMaterial
          ref={lensMatRef}
          color={offColor}
          emissive={colorHex}
          emissiveIntensity={0}
          roughness={0.14}
          toneMapped={false}
        />
      </mesh>
      {/* Razor-Sharp White-Hot Semiconductor Die Pinpoint (visible only when lit!) */}
      <mesh ref={dieCoreRef} position={[0, 0.069, 0]} visible={false} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.048, 0.008, 0.038]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      {/* Tight Pinpoint Optical Corona (zero hazy PCB smudge) */}
      <sprite ref={spriteRef} position={[0, 0.085, 0]} visible={false} raycast={NO_RAYCAST}>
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

/** Interactive 3D Pin Hitbox, Wire Endpoint Ring & Live Floating Voltage Beacon (Memoized!) */
const InteractivePinNode = memo(function InteractivePinNode({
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

  const beaconHeight = isPendingWireStart || isSelected || isHovered
    ? 0.40
    : isActiveHigh
      ? 0.14 + level * 0.26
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
        <boxGeometry args={[0.21, 0.36, 0.23]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {wireMode && !showRing && (
        <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.058, 0.082, 14]} />
          <meshBasicMaterial color="#94A3B8" transparent opacity={0.48} side={THREE.DoubleSide} />
        </mesh>
      )}

      {showRing && (
        <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.082, 0.138, 20]} />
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

      {showProbes && (isActiveHigh || isSelected || isHovered || isPendingWireStart) && !wireMode && (
        <group position={[0, beaconHeight / 2 + 0.02, 0]}>
          <mesh raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.026, 0.026, beaconHeight, 10]} />
            <meshStandardMaterial
              color={beaconColor}
              emissive={beaconColor}
              emissiveIntensity={isSelected || isHovered || isPendingWireStart ? 2.2 : 0.9 + level * 2.0}
              roughness={0.22}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, beaconHeight / 2, 0]} raycast={NO_RAYCAST}>
            <sphereGeometry args={[0.046, 10, 10]} />
            <meshStandardMaterial
              color={beaconColor}
              emissive={beaconColor}
              emissiveIntensity={2.5}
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

export function ArduinoUno3D({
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
}: ArduinoUno3DProps) {
  const [resetPressed, setResetPressed] = useState(false);
  const [resetHovered, setResetHovered] = useState(false);
  const resetPlungerRef = useRef<THREE.Mesh>(null);

  const pcbGeo = useMemo(() => buildUnoPcbGeometry(), []);
  const capGeo = useMemo(() => buildUnoSilkscreenCapGeometry(), []);
  const pbr = useMemo(() => createUnoPbrMaps(), []);
  const glowTex = useMemo(() => getSharedLedGlowTexture(), []);

  useFrame((_, delta) => {
    if (resetPlungerRef.current) {
      const targetY = resetPressed ? 0.20 : 0.29;
      if (Math.abs(resetPlungerRef.current.position.y - targetY) > 0.001) {
        resetPlungerRef.current.position.y = THREE.MathUtils.lerp(
          resetPlungerRef.current.position.y,
          targetY,
          Math.min(1, delta * 26),
        );
      }
    }
  });

  const handleResetClick = () => {
    setResetPressed(true);
    onHardwareReset();
    window.setTimeout(() => setResetPressed(false), 180);
  };

  const mountingHoles: Array<[number, number]> = [
    [13.97, 2.54],
    [15.24, 50.8],
    [66.04 - 1.5, 15.24],
    [66.04 - 1.5, 43.18],
  ];

  return (
    <group position={[UNO_BOARD_POS[0], UNO_BOARD_POS[1] + PCB_THICKNESS + 0.01, UNO_BOARD_POS[2]]}>
      {/* ==================== 1. GLOSSY ENAMEL CHAMFERED TEAL PCB ==================== */}
      <mesh geometry={pcbGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#006D77" roughness={0.34} metalness={0.1} />
      </mesh>

      <mesh geometry={capGeo} position={[0, 0.013, 0]} receiveShadow>
        <meshPhysicalMaterial
          map={pbr.topMap}
          roughnessMap={pbr.topRoughness}
          bumpMap={pbr.topBump}
          bumpScale={0.022}
          roughness={0.36}
          metalness={0.1}
          clearcoat={0.75}
          clearcoatRoughness={0.16}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      <mesh geometry={capGeo} position={[0, -PCB_THICKNESS - 0.013, 0]}>
        <meshStandardMaterial map={pbr.bottomMap} roughness={0.38} metalness={0.08} side={THREE.BackSide} />
      </mesh>

      {/* Gleaming ENIG Gold Mounting Hole Rings */}
      {mountingHoles.map(([hx, hz], idx) => (
        <mesh
          key={idx}
          position={[mmToX(hx), 0.02, mmToZ(hz)]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <ringGeometry args={[0.158, 0.255, 24]} />
          <meshStandardMaterial color="#E6C36A" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}

      {/* ==================== 2. DETAILED METALLIC USB TYPE-B PORT + ANIMATED USB CABLE ==================== */}
      <group position={[mmToX(4.8), 0.54, mmToZ(15.2)]}>
        {/* Brushed Stainless Steel Main Housing */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.62, 1.08, 1.22]} />
          <meshStandardMaterial color="#E4EBF2" metalness={0.92} roughness={0.18} />
        </mesh>
        {/* Embossed Metallic Top Stamping Ribs & Rear Rim */}
        <mesh position={[0.15, 0.545, -0.28]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.92, 0.022, 0.1]} />
          <meshStandardMaterial color="#CFD8E2" metalness={0.95} roughness={0.14} />
        </mesh>
        <mesh position={[0.15, 0.545, 0.28]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.92, 0.022, 0.1]} />
          <meshStandardMaterial color="#CFD8E2" metalness={0.95} roughness={0.14} />
        </mesh>
        {/* Chamfered Front Bezel Collar */}
        <mesh position={[-0.81, 0, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.055, 1.15, 1.29]} />
          <meshStandardMaterial color="#EFF4F9" metalness={0.94} roughness={0.14} />
        </mesh>
        <mesh position={[-0.78, 0.02, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.14, 0.84, 0.94]} />
          <meshStandardMaterial color="#0A0C0E" roughness={0.9} />
        </mesh>
        <mesh position={[-0.74, 0.02, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.18, 0.30, 0.46]} />
          <meshStandardMaterial color="#E5E7EB" roughness={0.4} />
        </mesh>
      </group>

      <UsbCableAssembly connected={usbConnected} onToggle={onToggleUsb} />

      {/* ==================== 3. SCULPTED DC 2.1MM BARREL POWER JACK ==================== */}
      <group position={[mmToX(5.2), 0.54, mmToZ(44.2)]}>
        {/* Main Satin-Matte Molded Body */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.44, 1.06, 0.90]} />
          <meshStandardMaterial color="#1D2127" roughness={0.36} metalness={0.12} />
        </mesh>
        {/* Front Molded Cylindrical Barrel Boss */}
        <mesh position={[-0.72, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.37, 0.37, 0.12, 20]} />
          <meshStandardMaterial color="#252B33" roughness={0.34} metalness={0.14} />
        </mesh>
        {/* Recessed Dark Barrel Cavity */}
        <mesh position={[-0.76, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.29, 0.29, 0.08, 18]} />
          <meshStandardMaterial color="#080A0C" roughness={0.9} />
        </mesh>
        {/* Gleaming Silver Center Positive Pin */}
        <mesh position={[-0.66, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.095, 0.095, 0.38, 14]} />
          <meshStandardMaterial color="#E2EAF2" metalness={0.95} roughness={0.16} />
        </mesh>
        {/* Top Molded Step Accent & Rear Silver Solder Tab */}
        <mesh position={[0.22, 0.54, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.88, 0.035, 0.72]} />
          <meshStandardMaterial color="#272D35" roughness={0.38} />
        </mesh>
        <mesh position={[0.74, -0.42, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.14, 0.16, 0.34]} />
          <meshStandardMaterial color="#D8E0E8" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>

      {/* ==================== 4. ATMEGA328P-PU (DIP-28 IC + BEVELED SOCKET + NOTCH) ==================== */}
      <group position={[mmToX(48.0), 0, mmToZ(36.1)]}>
        {/* DIP-28 Slotted Socket Base */}
        <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.66, 0.32, 0.94]} />
          <meshStandardMaterial color="#14181D" roughness={0.5} metalness={0.08} />
        </mesh>
        {/* Main Molded Epoxy IC Package */}
        <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.52, 0.28, 0.72]} />
          <meshStandardMaterial color="#1D2228" roughness={0.38} metalness={0.1} />
        </mesh>
        {/* Crisp Laser-Etched Top Face */}
        <mesh position={[0, 0.525, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <planeGeometry args={[3.44, 0.66]} />
          <meshStandardMaterial map={pbr.chipMap} roughness={0.4} metalness={0.08} />
        </mesh>
        {/* Subtle Silver-Tinned Socket Shoulder Lip */}
        <mesh position={[0, 0.315, -0.42]} raycast={NO_RAYCAST}>
          <boxGeometry args={[3.46, 0.025, 0.05]} />
          <meshStandardMaterial color="#9AA6B2" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.315, 0.42]} raycast={NO_RAYCAST}>
          <boxGeometry args={[3.46, 0.025, 0.05]} />
          <meshStandardMaterial color="#9AA6B2" metalness={0.85} roughness={0.28} />
        </mesh>
      </group>

      {/* ==================== 5. LASER-ETCHED 16U2, CRYSTAL, REGULATOR, OP-AMP, CAPS & POLYSE ==================== */}
      {/* Rotated Laser-Etched ATmega16U2 QFN-32 with 32 Metallic Solder Leads */}
      <QfpChip3D
        x={mmToX(19.2)}
        z={mmToZ(24.0)}
        size={0.54}
        height={0.1}
        pinsPerSide={8}
        rotationY={Math.PI / 4}
        brand="ATMEL"
        partNo="16U2"
        lotCode="USB"
        qfn
      />

      {/* Mirror-Bright Brushed Stainless HC-49S 16 MHz Crystal */}
      <CrystalOscillator3D x={mmToX(21.5)} z={mmToZ(17.8)} rotationY={Math.PI / 2} />

      {/* 16 MHz Ceramic Resonator (ATmega328P) with 3 Silver Solder Pads */}
      <group position={[mmToX(35.8), 0.065, mmToZ(29.8)]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.32, 0.11, 0.16]} />
          <meshStandardMaterial color="#D9B664" metalness={0.72} roughness={0.24} />
        </mesh>
        {[-0.12, 0, 0.12].map((ox, i) => (
          <mesh key={i} position={[ox, -0.025, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.05, 0.08, 0.18]} />
            <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* Gleaming Brushed-Gold 500mA USB Polyfuse with Silver End Caps */}
      <group position={[mmToX(15.2), 0.075, mmToZ(12.2)]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.42, 0.13, 0.34]} />
          <meshStandardMaterial color="#E2B94B" metalness={0.88} roughness={0.2} />
        </mesh>
        {[-0.22, 0.22].map((ox, i) => (
          <mesh key={i} position={[ox, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.08, 0.135, 0.35]} />
            <meshStandardMaterial color="#E0E8F0" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* Authentic SOT-223 NCP1117 5V Voltage Regulator with Wide Silver Heatsink Tab + 3 Leads */}
      <Sot223Regulator3D x={mmToX(16.6)} z={mmToZ(35.5)} />

      {/* M7 Input Protection Schottky Diode with Metallic End Tabs & Silver Cathode Band */}
      <group position={[mmToX(13.8), 0.085, mmToZ(44.2)]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.38, 0.15, 0.24]} />
          <meshStandardMaterial color="#1A1E24" roughness={0.38} />
        </mesh>
        <mesh position={[0.11, 0.078, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <planeGeometry args={[0.07, 0.23]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.6} roughness={0.3} />
        </mesh>
        {[-0.21, 0.21].map((ox, i) => (
          <mesh key={i} position={[ox, -0.02, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.08, 0.1, 0.16]} />
            <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* Twin High-Craft Brushed Aluminum 47µF Electrolytic Capacitors */}
      <ElectrolyticCap3D x={mmToX(18.8)} z={mmToZ(43.2)} radius={0.26} height={0.54} />
      <ElectrolyticCap3D x={mmToX(24.4)} z={mmToZ(43.2)} radius={0.26} height={0.54} />

      {/* SOIC-8 LM358 Auto-Power Op-Amp with 8 Metallic Gull-Wing Leads */}
      <group position={[mmToX(25.2), 0, mmToZ(31.2)]}>
        <mesh position={[0, 0.08, 0]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.48, 0.13, 0.36]} />
          <meshStandardMaterial color="#1A1E24" roughness={0.4} />
        </mesh>
        {[-0.16, -0.055, 0.055, 0.16].map((lx, i) => (
          <group key={i}>
            <mesh position={[lx, 0.03, -0.22]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.045, 0.04, 0.12]} />
              <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
            </mesh>
            <mesh position={[lx, 0.03, 0.22]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.045, 0.04, 0.12]} />
              <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
            </mesh>
          </group>
        ))}
      </group>

      {/* SOT-23-5 LP2985 3.3V Precision LDO Regulator with 5 Metallic Leads */}
      <group position={[mmToX(25.2), 0, mmToZ(36.2)]}>
        <mesh position={[0, 0.065, 0]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.28, 0.1, 0.18]} />
          <meshStandardMaterial color="#1A1E24" roughness={0.4} />
        </mesh>
        {[-0.09, 0, 0.09].map((lx, i) => (
          <mesh key={i} position={[lx, 0.025, 0.13]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.04, 0.035, 0.09]} />
            <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        {[-0.09, 0.09].map((lx, i) => (
          <mesh key={i} position={[lx, 0.025, -0.13]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.04, 0.035, 0.09]} />
            <meshStandardMaterial color="#DCE4EC" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* Additional Dense 0603 SMD Passives & Decoupling Caps (3 instanced draw calls, zero 18Hz re-uploads!) */}
      <InstancedSmdPassives items={UNO_EXTRA_SMD_PASSIVES} />

      {/* ICSP Plastic Shroud Bases */}
      <mesh position={[mmToX(64.6), 0.12, mmToZ(28.5)]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.55, 0.24, 0.80]} />
        <meshStandardMaterial color="#181B1F" roughness={0.55} />
      </mesh>
      <mesh position={[mmToX(16.5), 0.12, mmToZ(7.4)]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.80, 0.24, 0.55]} />
        <meshStandardMaterial color="#181B1F" roughness={0.55} />
      </mesh>

      {/* Single-Batch GPU Instanced Pins, DIP Legs, Sockets & SMD Passives */}
      <InstancedBoardHardware />

      {/* ==================== 6. FRESH CLICKABLE TACTILE RESET BUTTON ==================== */}
      <group
        position={[mmToX(6.4), 0, mmToZ(5.6)]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setResetHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setResetHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          handleResetClick();
        }}
      >
        <mesh position={[0, 0.12, 0]} castShadow>
          <boxGeometry args={[0.56, 0.22, 0.42]} />
          <meshStandardMaterial color="#DFE6EC" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.21, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.42, 0.06, 0.30]} />
          <meshStandardMaterial color="#F2F0EB" roughness={0.38} />
        </mesh>
        <mesh ref={resetPlungerRef} position={[0, 0.29, 0]} castShadow>
          <cylinderGeometry args={[0.135, 0.145, 0.16, 16]} />
          <meshStandardMaterial
            color={resetHovered || resetPressed ? '#FF6B35' : '#E85D2A'}
            emissive={resetHovered ? '#E85D2A' : '#000000'}
            emissiveIntensity={resetHovered ? 0.35 : 0}
            roughness={0.3}
          />
        </mesh>
        {resetHovered && (
          <Html
            position={[0, 0.65, 0]}
            center
            distanceFactor={11}
            wrapperClass="pointer-events-none"
            style={{ pointerEvents: 'none' }}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded border border-[#E85D2A]/50 bg-[#121518]/95 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-white shadow-xl">
              RESET SWITCH · CLICK TO REBOOT MCU
            </div>
          </Html>
        )}
      </group>

      {/* ==================== 7. ZERO-LOAD 60FPS REF-DRIVEN SMD LEDS ==================== */}
      <RefDrivenSmdLed xMm={57.6} zMm={16.2} colorHex="#22E57A" ledKey="on" liveLedsRef={liveLedsRef} glowTex={glowTex} />
      <RefDrivenSmdLed xMm={25.0} zMm={14.5} colorHex="#FF9B1A" ledKey="l" liveLedsRef={liveLedsRef} glowTex={glowTex} />
      <RefDrivenSmdLed xMm={25.0} zMm={21.4} colorHex="#FF9B1A" ledKey="tx" liveLedsRef={liveLedsRef} glowTex={glowTex} />
      <RefDrivenSmdLed xMm={25.0} zMm={24.0} colorHex="#FF9B1A" ledKey="rx" liveLedsRef={liveLedsRef} glowTex={glowTex} />

      {/* ==================== 8. EDGY TACTILE SIDE-LABELED FEMALE PIN HEADERS ==================== */}
      {UNO_HEADER_GROUPS.map(({ key, block, labels }) => (
        <FemaleHeaderStrip key={key} {...block} labels={labels} />
      ))}

      {ARDUINO_UNO_PINS.map((pin) => {
        const live = snapshot.pins[pin.id];
        return (
          <InteractivePinNode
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
