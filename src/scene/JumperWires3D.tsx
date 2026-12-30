import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getBoardPins, type ArduinoBoardType } from '../components-sdk/boards/arduinoFamily';
import { UNO_SCALE, UNO_THICKNESS_MM } from '../components-sdk/boards/arduinoUno';
import { BREADBOARD_HOLE_MAP, UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { CpuSnapshot } from '../components-sdk/types';
import type { UniversalWire } from '../sim/circuitSolver';

export const WIRE_PALETTE = [
  '#E85D2A', // Safety orange
  '#22C55E', // Signal green
  '#38BDF8', // Telemetry blue
  '#FACC15', // Probe yellow
  '#475569', // Ground charcoal
  '#EC4899', // Magenta
];

const UNO_BASE_Y = UNO_THICKNESS_MM * UNO_SCALE + 0.01;
const NO_RAYCAST = () => null;

/** Resolves any Arduino pin ID (on whichever Arduino board is active) or Breadboard hole ID to exact world coordinates */
export function resolveEndpointWorldPos(
  endpointId: string,
  activeBoard: ArduinoBoardType = 'arduino-uno-r3',
): THREE.Vector3 | null {
  if (endpointId.startsWith('BB:')) {
    const hole = BREADBOARD_HOLE_MAP.get(endpointId);
    if (!hole) return null;
    return new THREE.Vector3(hole.worldPos[0], hole.worldPos[1], hole.worldPos[2]);
  }
  const pin = getBoardPins(activeBoard).find((p) => p.id === endpointId);
  if (!pin) return null;
  return new THREE.Vector3(
    UNO_BOARD_POS[0] + pin.position[0],
    UNO_BOARD_POS[1] + UNO_BASE_Y + pin.position[1],
    UNO_BOARD_POS[2] + pin.position[2],
  );
}

/** Smooth natural 3D Dupont wire cubic Bézier curve with automatic anti-clipping height stagger */
function buildWireCurve(
  startSocket: THREE.Vector3,
  endSocket: THREE.Vector3,
  staggerIndex: number,
): THREE.CubicBezierCurve3 {
  const plugTopOffset = 0.48;
  const p0 = new THREE.Vector3(startSocket.x, startSocket.y + plugTopOffset, startSocket.z);
  const p3 = new THREE.Vector3(endSocket.x, endSocket.y + plugTopOffset, endSocket.z);

  const dist = p0.distanceTo(p3);
  const stagger = (staggerIndex % 5) * 0.12;
  const archHeight = Math.min(2.7, Math.max(0.42, 0.36 + dist * 0.24 + stagger));

  const p1 = new THREE.Vector3(
    THREE.MathUtils.lerp(p0.x, p3.x, 0.16),
    p0.y + archHeight,
    THREE.MathUtils.lerp(p0.z, p3.z, 0.16),
  );
  const p2 = new THREE.Vector3(
    THREE.MathUtils.lerp(p0.x, p3.x, 0.84),
    p3.y + archHeight,
    THREE.MathUtils.lerp(p0.z, p3.z, 0.84),
  );

  return new THREE.CubicBezierCurve3(p0, p1, p2, p3);
}

function DupontPlug({
  position,
  color,
  opacity = 1,
}: {
  position: [number, number, number];
  color: string;
  opacity?: number;
}) {
  const transparent = opacity < 1;
  return (
    <group position={position}>
      <mesh position={[0, 0.04, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.048, 0.14, 0.048]} />
        <meshStandardMaterial
          color="#D8DEE4"
          metalness={0.94}
          roughness={0.2}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, 0.26, 0]} castShadow={!transparent} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.165, 0.40, 0.165]} />
        <meshStandardMaterial
          color="#171A1E"
          roughness={0.48}
          metalness={0.08}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      <mesh position={[0, 0.48, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.055, 0.066, 0.085, 12]} />
        <meshStandardMaterial
          color={color}
          roughness={0.38}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
}

const SingleDupontWire = memo(function SingleDupontWire({
  wire,
  index,
  activeBoard,
  snapshot,
  isHovered,
  onHoverWire,
  onRemove,
}: {
  wire: UniversalWire;
  index: number;
  activeBoard: ArduinoBoardType;
  snapshot: CpuSnapshot;
  isHovered: boolean;
  onHoverWire: (wire: UniversalWire | null) => void;
  onRemove: (id: string) => void;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const { tubeGeo, hitGeo, startPos, endPos } = useMemo(() => {
    const s = resolveEndpointWorldPos(wire.fromId, activeBoard);
    const e = resolveEndpointWorldPos(wire.toId, activeBoard);
    if (!s || !e) {
      return {
        tubeGeo: null,
        hitGeo: null,
        startPos: [0, 0, 0] as [number, number, number],
        endPos: [0, 0, 0] as [number, number, number],
      };
    }
    const curve = buildWireCurve(s, e, index);
    return {
      tubeGeo: new THREE.TubeGeometry(curve, 40, 0.042, 12, false),
      hitGeo: new THREE.TubeGeometry(curve, 20, 0.09, 8, false),
      startPos: [s.x, s.y, s.z] as [number, number, number],
      endPos: [e.x, e.y, e.z] as [number, number, number],
    };
  }, [wire.fromId, wire.toId, index, activeBoard]);

  // Cleanly dispose GPU wire geometries when removed or rerouted
  useEffect(() => {
    return () => {
      tubeGeo?.dispose();
      hitGeo?.dispose();
    };
  }, [tubeGeo, hitGeo]);

  const liveA = snapshot.pins[wire.fromId]?.level ?? 0;
  const liveB = snapshot.pins[wire.toId]?.level ?? 0;
  const energized = Math.max(liveA, liveB);

  const targetColor = useMemo(
    () => new THREE.Color(isHovered ? '#FF5252' : wire.color),
    [isHovered, wire.color],
  );
  const baseColor = useMemo(() => new THREE.Color(wire.color), [wire.color]);

  useFrame((_, delta) => {
    if (!matRef.current) return;
    const targetEmissive = isHovered ? 0.55 : energized * 0.2;
    const targetEmissiveColor = isHovered ? targetColor : baseColor;
    // Early-exit when already converged to avoid idle per-wire math every frame
    if (
      Math.abs(matRef.current.emissiveIntensity - targetEmissive) < 0.002 &&
      Math.abs(matRef.current.color.r - targetColor.r) < 0.003 &&
      Math.abs(matRef.current.color.g - targetColor.g) < 0.003 &&
      Math.abs(matRef.current.color.b - targetColor.b) < 0.003
    ) {
      return;
    }
    const t = Math.min(1, delta * 14);
    matRef.current.color.lerp(targetColor, t);
    matRef.current.emissive.lerp(targetEmissiveColor, t);
    matRef.current.emissiveIntensity = THREE.MathUtils.lerp(
      matRef.current.emissiveIntensity,
      targetEmissive,
      t,
    );
  });

  if (!tubeGeo || !hitGeo) return null;

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow raycast={NO_RAYCAST}>
        <meshStandardMaterial
          ref={matRef}
          color={wire.color}
          emissive={wire.color}
          emissiveIntensity={0}
          roughness={0.36}
          metalness={0.05}
        />
      </mesh>

      <mesh
        geometry={hitGeo}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverWire(wire);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverWire(null);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onHoverWire(null);
          onRemove(wire.id);
        }}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <DupontPlug position={startPos} color={wire.color} />
      <DupontPlug position={endPos} color={wire.color} />
    </group>
  );
});

/** Live 60fps magnetic rubber-band wire preview across BOTH Arduino Uno & Breadboard */
function LiveRubberBandWire({
  fromId,
  activeBoard,
  hoveredEndpointId,
  cursorWorldRef,
  color,
}: {
  fromId: string;
  activeBoard: ArduinoBoardType;
  hoveredEndpointId: string | null;
  cursorWorldRef: React.MutableRefObject<THREE.Vector3>;
  color: string;
}) {
  const startVec = useMemo(
    () => resolveEndpointWorldPos(fromId, activeBoard),
    [fromId, activeBoard],
  );
  const hoveredVec = useMemo(
    () =>
      hoveredEndpointId && hoveredEndpointId !== fromId
        ? resolveEndpointWorldPos(hoveredEndpointId, activeBoard)
        : null,
    [hoveredEndpointId, fromId, activeBoard],
  );

  const meshRef = useRef<THREE.Mesh | null>(null);
  const tipGroupRef = useRef<THREE.Group | null>(null);
  const smoothEndRef = useRef<THREE.Vector3>(
    startVec ? startVec.clone().add(new THREE.Vector3(0, 0.4, 0)) : new THREE.Vector3(),
  );
  const targetVec = useRef(new THREE.Vector3());
  const lastBuiltEndRef = useRef(new THREE.Vector3(999, 999, 999));

  useFrame((_, delta) => {
    if (!startVec || !meshRef.current) return;

    if (hoveredVec) {
      targetVec.current.copy(hoveredVec);
    } else {
      targetVec.current.set(
        cursorWorldRef.current.x,
        Math.max(0.86, cursorWorldRef.current.y),
        cursorWorldRef.current.z,
      );
    }

    const lerpSpeed = hoveredVec ? 24 : 18;
    smoothEndRef.current.lerp(targetVec.current, Math.min(1, delta * lerpSpeed));

    if (tipGroupRef.current) {
      tipGroupRef.current.position.copy(smoothEndRef.current);
    }

    if (smoothEndRef.current.distanceToSquared(lastBuiltEndRef.current) < 0.00004) {
      return;
    }
    lastBuiltEndRef.current.copy(smoothEndRef.current);

    const curve = buildWireCurve(startVec, smoothEndRef.current, 2);
    const nextGeo = new THREE.TubeGeometry(curve, 32, 0.042, 10, false);
    const oldGeo = meshRef.current.geometry;
    meshRef.current.geometry = nextGeo;
    oldGeo.dispose();
  });

  useEffect(() => {
    return () => {
      meshRef.current?.geometry?.dispose();
    };
  }, []);

  if (!startVec) return null;

  return (
    <group>
      <DupontPlug position={[startVec.x, startVec.y, startVec.z]} color={color} />
      <mesh ref={meshRef} raycast={NO_RAYCAST}>
        <bufferGeometry />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hoveredVec ? 0.45 : 0.25}
          transparent
          opacity={hoveredVec ? 0.96 : 0.78}
          roughness={0.35}
        />
      </mesh>
      <group ref={tipGroupRef}>
        <DupontPlug position={[0, 0, 0]} color={color} opacity={hoveredVec ? 0.98 : 0.72} />
      </group>
    </group>
  );
}

export const JumperWires3D = memo(function JumperWires3D({
  wires,
  activeBoard,
  snapshot,
  pendingWireId,
  hoveredEndpointId,
  wireColor,
  hoveredWireId,
  cursorWorldRef,
  onHoverWire,
  onRemoveWire,
}: {
  wires: UniversalWire[];
  activeBoard: ArduinoBoardType;
  snapshot: CpuSnapshot;
  pendingWireId: string | null;
  hoveredEndpointId: string | null;
  wireColor: string;
  hoveredWireId: string | null;
  cursorWorldRef: React.MutableRefObject<THREE.Vector3>;
  onHoverWire: (wire: UniversalWire | null) => void;
  onRemoveWire: (id: string) => void;
}) {
  return (
    <group>
      {wires.map((w, idx) => (
        <SingleDupontWire
          key={w.id}
          wire={w}
          index={idx}
          activeBoard={activeBoard}
          snapshot={snapshot}
          isHovered={hoveredWireId === w.id}
          onHoverWire={onHoverWire}
          onRemove={onRemoveWire}
        />
      ))}

      {pendingWireId && (
        <LiveRubberBandWire
          fromId={pendingWireId}
          activeBoard={activeBoard}
          hoveredEndpointId={hoveredEndpointId}
          cursorWorldRef={cursorWorldRef}
          color={wireColor}
        />
      )}
    </group>
  );
});
