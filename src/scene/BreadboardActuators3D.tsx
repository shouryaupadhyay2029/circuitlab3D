import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  BB_BOARD_POS,
  BB_ROW_Z_MM,
  BB_SCALE,
  BB_TOP_Y,
  BREADBOARD_HOLE_MAP,
  bbColToLocalX,
} from '../components-sdk/breadboard';
import type {
  ActuatorElectricalState,
  BreadboardPart,
  PlacedBuzzer,
  PlacedNeoPixel,
  PlacedOled,
  PlacedRelay,
  PlacedServo,
  PlacedSevenSeg,
} from '../sim/circuitSolver';
import {
  drawOledScreenCanvas,
  getBuzzerTopTexture,
  getNeoPixelPcbTexture,
  getOledBackPcbTexture,
  getOledPcbTexture,
  getRelayCubeTexture,
  getRelayPcbTexture,
  getServoLabelTexture,
} from './sensorTextures';

const NO_RAYCAST = () => null;

/** Standard Common-Cathode 7-Segment bitmask: [a, b, c, d, e, f, g] */
const SEVEN_SEG_MAP: Record<number, [number, number, number, number, number, number, number]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
};

// ============================================================================
// MODULE-CACHED PROCEDURAL GEOMETRIES (Zero per-render GPU allocation!)
// ============================================================================

let cachedServoHornGeo: THREE.ExtrudeGeometry | null = null;
function getServoHornGeometry(): THREE.ExtrudeGeometry {
  if (cachedServoHornGeo) return cachedServoHornGeo;
  // Authentic smooth-tapered TowerPro SG90 single-arm nylon horn (hub R=0.145 -> tip R=0.068 at X=+0.72)
  const shape = new THREE.Shape();
  const rHub = 0.145;
  const rTip = 0.068;
  const tipX = 0.72;
  shape.absarc(0, 0, rHub, Math.PI * 0.45, Math.PI * 1.55, false);
  shape.absarc(tipX, 0, rTip, -Math.PI * 0.45, Math.PI * 0.45, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.062,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 18,
  });
  // Lay flat in XZ plane, centered vertically
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.031, 0);
  cachedServoHornGeo = geo;
  return geo;
}

let cachedSegHGeo: THREE.ExtrudeGeometry | null = null;
function getSevenSegHBarGeometry(): THREE.ExtrudeGeometry {
  if (cachedSegHGeo) return cachedSegHGeo;
  // Authentic 6-point pointed mitered hexagonal horizontal light-pipe segment
  const shape = new THREE.Shape();
  const hl = 0.195; // half-length to tip
  const hw = 0.044; // half-thickness
  const cut = 0.044; // 45-degree miter chamfer
  shape.moveTo(-hl, 0);
  shape.lineTo(-hl + cut, hw);
  shape.lineTo(hl - cut, hw);
  shape.lineTo(hl, 0);
  shape.lineTo(hl - cut, -hw);
  shape.lineTo(-hl + cut, -hw);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  cachedSegHGeo = geo;
  return geo;
}

let cachedSegVGeo: THREE.ExtrudeGeometry | null = null;
function getSevenSegVBarGeometry(): THREE.ExtrudeGeometry {
  if (cachedSegVGeo) return cachedSegVGeo;
  // Authentic 6-point pointed mitered hexagonal vertical light-pipe segment
  const shape = new THREE.Shape();
  const hl = 0.175;
  const hw = 0.044;
  const cut = 0.044;
  shape.moveTo(0, hl);
  shape.lineTo(hw, hl - cut);
  shape.lineTo(hw, -hl + cut);
  shape.lineTo(0, -hl);
  shape.lineTo(-hw, -hl + cut);
  shape.lineTo(-hw, hl - cut);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  cachedSegVGeo = geo;
  return geo;
}

/** Shared tactile SMD 0603/0805 resistor or capacitor with silver metallic end-caps */
function SmdChip({
  position,
  rotation = [0, 0, 0],
  size = [0.1, 0.036, 0.052],
  bodyColor = '#171C23',
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number, number];
  bodyColor?: string;
}) {
  const [w, h, d] = size;
  const capW = w * 0.22;
  return (
    <group position={position} rotation={rotation}>
      <mesh raycast={NO_RAYCAST}>
        <boxGeometry args={[w * 0.62, h, d]} />
        <meshStandardMaterial color={bodyColor} roughness={0.42} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w * 0.39), 0, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[capW, h * 1.04, d * 1.03]} />
          <meshStandardMaterial color="#D8E0E8" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 1. 3D TowerPro SG90 Micro Servo Motor (3-piece translucent cobalt gearbox, visible internal steel motor & meshed gear train,
 *    slotted mounting ears, strain-relief cable grommet, and genuine extruded tapered white nylon servo horn).
 * Plugs into e{col} (SIG orange), e{col+1} (VCC red), e{col+2} (GND brown).
 */
export const ServoSg903D = memo(function ServoSg903D({
  part,
  liveActuatorsRef,
  isSelected,
  onSelectPart,
}: {
  part: PlacedServo;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const hornRef = useRef<THREE.Group>(null);
  const labelTex = useMemo(() => getServoLabelTexture(), []);
  const hornGeo = useMemo(() => getServoHornGeometry(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame((_, delta) => {
    if (!hornRef.current) return;
    const liveAngle = liveActuatorsRef.current[part.id]?.angleDeg ?? part.angleDeg;
    // Map 0..180° -> +90° to -90° around Y axis
    const targetRot = THREE.MathUtils.degToRad(90 - liveAngle);
    if (Math.abs(hornRef.current.rotation.y - targetRot) > 0.002) {
      hornRef.current.rotation.y = THREE.MathUtils.lerp(
        hornRef.current.rotation.y,
        targetRot,
        Math.min(1, delta * 14),
      );
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 3 Gold Header Pins with Color-Coded Orange/Red/Brown Servo Ribbon Leads + DuPont Shroud */}
      {[
        { x: -0.254, color: '#F97316' }, // SIG
        { x: 0, color: '#DC2626' },      // VCC
        { x: 0.254, color: '#78350F' },  // GND
      ].map((pin) => (
        <group key={pin.x} position={[pin.x, 0, 0]}>
          <mesh position={[0, 0.12, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.052, 0.28, 0.052]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.34, 0.09]} rotation={[0.42, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.036, 0.036, 0.3, 10]} />
            <meshStandardMaterial color={pin.color} roughness={0.46} />
          </mesh>
        </group>
      ))}
      {/* Black 3-Pin DuPont Header Shroud + Rubber Cable Strain Relief Boot */}
      <mesh position={[0, 0.21, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.82, 0.13, 0.19]} />
        <meshStandardMaterial color="#161B22" roughness={0.44} />
      </mesh>
      <mesh position={[0, 0.42, 0.18]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.38, 0.11, 0.18]} />
        <meshStandardMaterial color="#0F141A" roughness={0.62} />
      </mesh>

      {/* Internal Hardware Visible Through Translucent Cobalt Body: Stainless DC Motor Can + Green Control PCB */}
      <mesh position={[0.26, 0.72, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.22, 0.22, 0.62, 18]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.28} />
      </mesh>
      <mesh position={[-0.24, 0.68, 0.14]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.42, 0.44, 0.34]} />
        <meshStandardMaterial color="#15803D" roughness={0.5} />
      </mesh>
      {/* 4 Long Vertical Corner Stainless Clamping Screw Rods visible inside translucent housing */}
      {[
        [-0.56, -0.25],
        [0.56, -0.25],
        [-0.56, 0.25],
        [0.56, 0.25],
      ].map(([sx, sz], i) => (
        <mesh key={i} position={[sx, 0.74, 0.14 + sz]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.022, 0.022, 0.96, 8]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.22} />
        </mesh>
      ))}

      {/* Lower Base Cap + Mold Parting Seam */}
      <mesh position={[0, 0.33, 0.14]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.3, 0.14, 0.68]} />
        <meshPhysicalMaterial
          color="#174BB8"
          roughness={0.22}
          transparent
          opacity={0.86}
          clearcoat={0.75}
        />
      </mesh>

      {/* Main Iconic Translucent Cobalt-Blue SG90 Center Motor Housing (zero-transmission single-pass glazing!) */}
      <mesh
        position={[0, 0.75, 0.14]}
        castShadow
        receiveShadow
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
          onSelectPart(part);
        }}
      >
        <boxGeometry args={[1.28, 0.72, 0.66]} />
        <meshPhysicalMaterial
          color={hovered ? '#2563EB' : '#1D5FD4'}
          roughness={0.18}
          transparent
          opacity={0.78}
          clearcoat={0.85}
        />
      </mesh>

      {/* Upper Molded Gearbox Collar & Parting Seam */}
      <mesh position={[0, 1.15, 0.14]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.3, 0.12, 0.68]} />
        <meshPhysicalMaterial
          color="#1A56C8"
          roughness={0.2}
          transparent
          opacity={0.82}
          clearcoat={0.82}
        />
      </mesh>

      {/* Precision Side Mounting Flange Ears with Screw Slot Recesses & Underside Gussets */}
      {[-0.78, 0.78].map((ex) => (
        <group key={ex} position={[ex, 0.96, 0.14]}>
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[0.28, 0.095, 0.62]} />
            <meshPhysicalMaterial color="#1D5FD4" roughness={0.22} transparent opacity={0.88} clearcoat={0.75} />
          </mesh>
          {/* Open circular screw mounting bore + reinforcement rib */}
          <mesh position={[ex > 0 ? 0.04 : -0.04, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <ringGeometry args={[0.052, 0.095, 16]} />
            <meshStandardMaterial color="#0F3A8E" roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[ex > 0 ? 0.04 : -0.04, 0.049, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.052, 14]} />
            <meshBasicMaterial color="#071633" />
          </mesh>
          <mesh position={[ex > 0 ? -0.1 : 0.1, -0.08, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.08, 0.1, 0.16]} />
            <meshPhysicalMaterial color="#174BB8" roughness={0.25} clearcoat={0.6} />
          </mesh>
        </group>
      ))}

      {/* Crisp TowerPro SG90 Front & Rear Foil Side Decals */}
      <mesh position={[0, 0.68, 0.474]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.12, 0.56]} />
        <meshStandardMaterial map={labelTex} roughness={0.32} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.68, -0.194]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.12, 0.56]} />
        <meshStandardMaterial map={labelTex} roughness={0.32} metalness={0.08} />
      </mesh>

      {/* Translucent Stepped Upper Gearbox Dome revealing 3 Intermeshing Internal Nylon/Brass Gears */}
      <mesh position={[-0.26, 1.26, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.32, 0.33, 0.15, 24]} />
        <meshPhysicalMaterial color="#2563EB" roughness={0.16} transparent opacity={0.68} clearcoat={0.9} />
      </mesh>
      <mesh position={[0.14, 1.24, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.19, 0.2, 0.11, 18]} />
        <meshPhysicalMaterial color="#2563EB" roughness={0.16} transparent opacity={0.68} clearcoat={0.9} />
      </mesh>
      {/* Internal 3-stage gear train */}
      <mesh position={[-0.26, 1.25, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.25, 0.25, 0.08, 16]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.38} />
      </mesh>
      <mesh position={[0.12, 1.23, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.13, 0.13, 0.07, 14]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.38} />
      </mesh>
      <mesh position={[0.34, 1.22, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.07, 0.07, 0.06, 12]} />
        <meshStandardMaterial color="#D9B650" metalness={0.9} roughness={0.22} />
      </mesh>
      {/* Toothed white splined output shaft neck */}
      <mesh position={[-0.26, 1.35, 0.14]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.12, 0.12, 0.09, 18]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.32} />
      </mesh>

      {/* Rotating Genuine Extruded Tapered White Nylon Servo Horn + Cross-Slotted Phillips Screw */}
      <group ref={hornRef} position={[-0.26, 1.41, 0.14]}>
        {/* Raised splined center boss */}
        <mesh position={[0, -0.01, 0]} castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.145, 0.155, 0.12, 22]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
        </mesh>
        {/* Smoothly tapered beveled single-arm servo horn */}
        <mesh geometry={hornGeo} position={[0, 0.03, 0]} castShadow raycast={NO_RAYCAST}>
          <meshStandardMaterial color="#F8FAFC" roughness={0.28} />
        </mesh>
        {/* 5 Precision Linkage Holes along Tapered Horn Arm */}
        {[0.24, 0.36, 0.48, 0.6, 0.71].map((hx) => (
          <mesh key={hx} position={[hx, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.022, 12]} />
            <meshBasicMaterial color="#334155" />
          </mesh>
        ))}
        {/* Machined Center Phillips Steel Screw (+ cross groove!) */}
        <mesh position={[0, 0.078, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.068, 0.068, 0.026, 18]} />
          <meshStandardMaterial color="#D8E0E8" metalness={0.95} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.093, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.082, 0.008, 0.018]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.093, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.018, 0.008, 0.082]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.14]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.72, 0.8, 28]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 2. 3D Active Piezo Buzzer (TMB12A05 matte-black beveled resonator, 3 molded standoff feet, physically recessed acoustic cavity
 *    revealing gleaming brushed brass diaphragm, and dual staggered golden acoustic wave rings).
 * Plugs into polarized bottom-strip leads (holePosId +, holeNegId −). Click in 3D to test beep!
 */
export const PiezoBuzzer3D = memo(function PiezoBuzzer3D({
  part,
  benchPowered = true,
  liveActuatorsRef,
  isSelected,
  onSelectPart,
}: {
  part: PlacedBuzzer;
  benchPowered?: boolean;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onTriggerBuzzerTest?: (id: string) => void;
}) {
  const holePos = BREADBOARD_HOLE_MAP.get(part.holePosId);
  const holeNeg = BREADBOARD_HOLE_MAP.get(part.holeNegId);
  const topTex = useMemo(() => getBuzzerTopTexture(), []);
  const waveRef1 = useRef<THREE.Mesh>(null);
  const waveRef2 = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame(({ clock }) => {
    const isActive =
      benchPowered && Boolean(liveActuatorsRef.current[part.id]?.active || part.manualTest);
    const t = clock.getElapsedTime() * 3.6;
    const refs = [waveRef1.current, waveRef2.current];
    for (let i = 0; i < 2; i++) {
      const mesh = refs[i];
      if (!mesh) continue;
      mesh.visible = isActive;
      if (!isActive) continue;
      const phase = (t + i * 0.5) % 1;
      mesh.position.y = 0.64 + phase * 0.48;
      const s = 0.55 + phase * 1.45;
      mesh.scale.set(s, s, 1);
      (mesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.88;
    }
  });

  if (!holePos || !holeNeg) return null;

  const midX = (holePos.worldPos[0] + holeNeg.worldPos[0]) / 2;
  const midZ = (holePos.worldPos[2] + holeNeg.worldPos[2]) / 2;
  const dx = holeNeg.worldPos[0] - holePos.worldPos[0];
  const dz = holeNeg.worldPos[2] - holePos.worldPos[2];
  const angleY = Math.atan2(-dz, dx);
  const span = Math.hypot(dx, dz);

  return (
    <group position={[midX, BB_TOP_Y, midZ]} rotation={[0, angleY, 0]}>
      {/* Two Machined Tinned Pins dropping into breadboard + Red '+' Anode Polarity Collar */}
      <mesh position={[-span / 2, 0.14, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.026, 0.026, 0.34, 10]} />
        <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
      </mesh>
      <mesh position={[-span / 2, 0.18, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.04, 0.04, 0.06, 12]} />
        <meshStandardMaterial color="#DC2626" roughness={0.42} />
      </mesh>
      <mesh position={[span / 2, 0.14, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.026, 0.026, 0.34, 10]} />
        <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
      </mesh>

      {/* 3 Molded Standoff Feet + Recessed Epoxy Potting Base Ring */}
      {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((a, idx) => (
        <mesh key={idx} position={[Math.cos(a) * 0.28, 0.19, Math.sin(a) * 0.28]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.045, 0.052, 0.06, 10]} />
          <meshStandardMaterial color="#10141A" roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 0.23, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.37, 0.355, 0.05, 28]} />
        <meshStandardMaterial color="#0D1117" roughness={0.52} />
      </mesh>

      {/* Matte-Black Cylindrical Piezo Housing with Chamfered Upper Bezel Lip */}
      <mesh
        position={[0, 0.43, 0]}
        castShadow
        receiveShadow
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
          onSelectPart(part);
        }}
      >
        <cylinderGeometry args={[0.385, 0.385, 0.38, 32]} />
        <meshPhysicalMaterial
          color={hovered ? '#27303C' : '#161B22'}
          roughness={0.38}
          metalness={0.12}
          clearcoat={0.28}
        />
      </mesh>
      {/* Chamfered top crown ring */}
      <mesh position={[0, 0.635, 0]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.362, 0.385, 0.036, 32]} />
        <meshPhysicalMaterial color="#1B212A" roughness={0.34} clearcoat={0.35} />
      </mesh>

      {/* Laser-Etched Top Face Ring Texture */}
      <mesh position={[0, 0.655, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.356, 32]} />
        <meshStandardMaterial map={topTex} roughness={0.42} />
      </mesh>

      {/* Physically Sculpted Recessed Acoustic Sound Port + Gleaming Brushed Brass Piezo Diaphragm */}
      <mesh position={[0, 0.658, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <torusGeometry args={[0.108, 0.016, 12, 24]} />
        <meshStandardMaterial color="#0A0E14" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.657, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.102, 24]} />
        <meshBasicMaterial color="#05070B" />
      </mesh>
      {/* Recessed metallic brass resonator disc catching studio specular light */}
      <mesh position={[0, 0.659, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.074, 24]} />
        <meshStandardMaterial color="#E0B84F" metalness={0.95} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.661, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.022, 14]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.18} />
      </mesh>

      {/* Dual Staggered Radiating Golden Acoustic Sound Wave Rings */}
      <mesh ref={waveRef1} visible={false} position={[0, 0.68, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.24, 0.3, 30]} />
        <meshBasicMaterial color="#F59E0B" transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={waveRef2} visible={false} position={[0, 0.68, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.24, 0.29, 30]} />
        <meshBasicMaterial color="#FDE047" transparent opacity={0.75} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.42, 0.5, 24]} />
          <meshBasicMaterial color="#F59E0B" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 3. 3D 5V SRD-05VDC-SL-C Relay Module (Songle sky-blue relay cube, PC817 DIP-4 optocoupler with silver legs,
 *    1N4148 glass flyback diode with cathode band, S8050 transistor, SMD resistors, dual ceramic LEDs,
 *    and a deeply sculpted 3-way KF301 screw terminal block with recessed wire cages & cross-slotted screws).
 * Straddles center trench: Top (e{col}=VCC, e{col+1}=GND, e{col+2}=IN), Bottom (f{col}=NO, f{col+1}=COM, f{col+2}=NC).
 */
export const Relay5v3D = memo(function Relay5v3D({
  part,
  benchPowered = true,
  liveActuatorsRef,
  isSelected,
  onSelectPart,
}: {
  part: PlacedRelay;
  benchPowered?: boolean;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onToggleRelay?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pwrLedRef = useRef<THREE.MeshStandardMaterial>(null);
  const activeLedRef = useRef<THREE.MeshStandardMaterial>(null);
  const pcbTex = useMemo(() => getRelayPcbTexture(), []);
  const cubeTex = useMemo(() => getRelayCubeTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const centerZ = BB_BOARD_POS[2];
  const legZ = Math.abs(BB_ROW_Z_MM.e) * BB_SCALE;

  useFrame(() => {
    const st = liveActuatorsRef.current[part.id];
    const powered = benchPowered && Boolean(st?.powered);
    const energized = benchPowered && Boolean(st?.energized || part.manualEnergized);
    if (pwrLedRef.current) {
      pwrLedRef.current.emissiveIntensity = powered ? 1.35 : 0.02;
      pwrLedRef.current.color.set(powered ? '#22C55E' : '#14532D');
    }
    if (activeLedRef.current) {
      activeLedRef.current.emissiveIntensity = energized ? 2.4 : 0.04;
      activeLedRef.current.color.set(energized ? '#EF4444' : '#7F1D1D');
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, centerZ]}>
      {/* 6 Gold Pins straddling trench + Conical Silver Solder Fillets + Input DuPont Shroud */}
      {[-0.254, 0, 0.254].map((px) =>
        [-legZ, legZ].map((pz) => (
          <group key={`${px}-${pz}`} position={[px, 0, pz]}>
            <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.052, 0.32, 0.052]} />
              <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.39, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.036, 0.062, 0.04, 12]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
          </group>
        )),
      )}
      {/* 3-Pin Input Header Black Plastic Shroud on Top (-Z) Edge */}
      <mesh position={[0, 0.24, -legZ]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.8, 0.1, 0.18]} />
        <meshStandardMaterial color="#161B22" roughness={0.46} />
      </mesh>

      {/* Emerald FR4 Relay Breakout Carrier PCB with HV Air-Gap Milling */}
      <mesh
        position={[0, 0.32, 0]}
        castShadow
        receiveShadow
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
          onSelectPart(part);
        }}
      >
        <boxGeometry args={[1.42, 0.1, 1.58]} />
        <meshStandardMaterial color={hovered ? '#0F8A52' : '#0B6B3F'} roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.374, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.38, 1.54]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.28} clearcoat={0.58} />
      </mesh>

      {/* Iconic Sky-Blue Songle SRD-05VDC-SL-C Electromagnetic Relay Cube (with base skirt & beveled cap) */}
      <group position={[-0.1, 0.37, -0.08]}>
        {/* Lower stepped sealing lip */}
        <mesh position={[0, 0.035, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.96, 0.07, 0.78]} />
          <meshPhysicalMaterial color="#026EA8" roughness={0.32} clearcoat={0.45} />
        </mesh>
        {/* Main glossy Songle blue body */}
        <mesh
          position={[0, 0.35, 0]}
          castShadow
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelectPart(part);
          }}
        >
          <boxGeometry args={[0.92, 0.58, 0.74]} />
          <meshPhysicalMaterial color="#0284C7" roughness={0.22} clearcoat={0.68} />
        </mesh>
        {/* Slightly chamfered upper cap trim */}
        <mesh position={[0, 0.655, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.88, 0.03, 0.7]} />
          <meshPhysicalMaterial color="#0392DC" roughness={0.2} clearcoat={0.75} />
        </mesh>
        {/* Crisp 768x576 Songle Spec & SPDT Schematic Stamp */}
        <mesh position={[0, 0.673, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <planeGeometry args={[0.86, 0.68]} />
          <meshStandardMaterial map={cubeTex} roughness={0.3} />
        </mesh>
      </group>

      {/* Detailed Control Electronics Column along Right Side (+X) */}
      {/* U1: PC817 4-Pin Optocoupler IC with 4 Silver Gull-Wing Leads & Pin-1 Dimple */}
      <group position={[0.49, 0.42, -0.26]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.17, 0.085, 0.22]} />
          <meshStandardMaterial color="#14181F" roughness={0.42} />
        </mesh>
        <mesh position={[-0.045, 0.045, -0.06]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.02, 10]} />
          <meshBasicMaterial color="#475569" />
        </mesh>
        {[-0.06, 0.06].map((lz) =>
          [-0.1, 0.1].map((lx) => (
            <mesh key={`${lx}-${lz}`} position={[lx, -0.02, lz]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.05, 0.022, 0.034]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
            </mesh>
          )),
        )}
      </group>

      {/* D1: 1N4148 Orange Glass Flyback Diode with Black Cathode Band & Silver Wire Leads */}
      <group position={[0.49, 0.42, 0.02]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.042, 0.042, 0.15, 14]} />
          <meshPhysicalMaterial color="#EA580C" roughness={0.18} clearcoat={0.9} />
        </mesh>
        {/* Black cathode polarity band */}
        <mesh position={[0, 0, -0.046]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.044, 0.044, 0.024, 14]} />
          <meshStandardMaterial color="#0F141A" roughness={0.4} />
        </mesh>
        {[-0.095, 0.095].map((dz) => (
          <mesh key={dz} position={[0, -0.02, dz]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.012, 0.012, 0.05, 8]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* Q1: S8050 SOT-23 Driver Transistor + R1/R2 0805 SMD Resistors */}
      <group position={[0.49, 0.395, -0.48]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.085, 0.04, 0.11]} />
          <meshStandardMaterial color="#14181F" roughness={0.44} />
        </mesh>
        {[-0.032, 0.032].map((lz) => (
          <mesh key={lz} position={[-0.055, -0.01, lz]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.03, 0.016, 0.024]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        <mesh position={[0.055, -0.01, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.03, 0.016, 0.024]} />
          <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
        </mesh>
      </group>
      <SmdChip position={[0.49, 0.392, 0.18]} size={[0.11, 0.036, 0.055]} bodyColor="#181E27" />

      {/* Dual Sculpted Ceramic SMD LEDs (Green PWR + Live Red Energized IN1) with Silver End-Caps */}
      <group position={[0.49, 0.398, -0.62]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.12, 0.032, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.026, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.072, 0.028, 0.056]} />
          <meshStandardMaterial
            ref={pwrLedRef}
            color="#14532D"
            emissive="#22C55E"
            emissiveIntensity={0.02}
            toneMapped={false}
          />
        </mesh>
      </group>
      <group position={[0.49, 0.398, 0.32]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.12, 0.032, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.026, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.072, 0.028, 0.056]} />
          <meshStandardMaterial
            ref={activeLedRef}
            color="#7F1D1D"
            emissive="#EF4444"
            emissiveIntensity={0.06}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Deeply Sculpted 3-Way KF301 Green Screw Terminal Block (NO · COM · NC) */}
      <group position={[0, 0.56, 0.5]}>
        {/* Main molded emerald-green block */}
        <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[1.12, 0.38, 0.36]} />
          <meshPhysicalMaterial color="#15A048" roughness={0.34} clearcoat={0.28} />
        </mesh>
        {/* Inter-cell molded partition ribs */}
        {[-0.185, 0.185].map((rx) => (
          <mesh key={rx} position={[rx, 0.02, 0.01]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.39, 0.37]} />
            <meshStandardMaterial color="#0F7B36" roughness={0.45} />
          </mesh>
        ))}

        {/* 3 Recessed Screw Wells (Top) + 3 Recessed Metallic Clamping Cages (Front +Z) */}
        {[-0.36, 0, 0.36].map((sx) => (
          <group key={sx} position={[sx, 0, 0]}>
            {/* Top recessed circular dark well */}
            <mesh position={[0, 0.193, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <circleGeometry args={[0.115, 20]} />
              <meshBasicMaterial color="#0A2E17" />
            </mesh>
            {/* Chrome Phillips/Slotted Terminal Screw Head */}
            <mesh position={[0, 0.196, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.095, 0.095, 0.028, 18]} />
              <meshStandardMaterial color="#D8E0E8" metalness={0.95} roughness={0.16} />
            </mesh>
            {/* Crossed '+' Phillips + Slotted drive grooves */}
            <mesh position={[0, 0.212, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.145, 0.008, 0.024]} />
              <meshStandardMaterial color="#334155" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.212, 0]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.024, 0.008, 0.105]} />
              <meshStandardMaterial color="#334155" roughness={0.5} />
            </mesh>

            {/* Front (+Z) Recessed Wire-Entry Tunnel + Gleaming Metallic Clamping Cage */}
            <mesh position={[0, -0.02, 0.183]} raycast={NO_RAYCAST}>
              <planeGeometry args={[0.22, 0.22]} />
              <meshBasicMaterial color="#071B0E" />
            </mesh>
            {/* Internal metallic silver-brass elevator clamp visible inside wire tunnel */}
            <mesh position={[0, -0.03, 0.172]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.17, 0.14, 0.03]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.22} />
            </mesh>
            <mesh position={[0, -0.04, 0.188]} raycast={NO_RAYCAST}>
              <planeGeometry args={[0.12, 0.085]} />
              <meshBasicMaterial color="#040C07" />
            </mesh>
          </group>
        ))}
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.84, 0.92, 32]} />
          <meshBasicMaterial color="#0284C7" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 4. 3D SSD1306 0.96" I2C OLED Display (Dual-sided Cobalt PCB with rear LDO/pull-ups, conical silver solder fillets,
 *    multi-layer beveled obsidian glass + polarizer, etched copper Kapton FPC flex ribbon + COG IC, and crisp 128x64 pixel canvas).
 * Plugs into e{col}=GND, e{col+1}=VCC, e{col+2}=SCL, e{col+3}=SDA.
 */
export const OledSsd13063D = memo(function OledSsd13063D({
  part,
  benchPowered = true,
  liveActuatorsRef,
  isSelected,
  onSelectPart,
}: {
  part: PlacedOled;
  benchPowered?: boolean;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pcbTex = useMemo(() => getOledPcbTexture(), []);
  const backPcbTex = useMemo(() => getOledBackPcbTexture(), []);
  const screenCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    return c;
  }, []);
  const screenTex = useMemo(() => {
    const t = new THREE.CanvasTexture(screenCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [screenCanvas]);

  const lastActiveRef = useRef<boolean | null>(null);

  useEffect(() => {
    const isActive =
      benchPowered && Boolean(liveActuatorsRef.current[part.id]?.active || part.previewOn);
    lastActiveRef.current = isActive;
    drawOledScreenCanvas(screenCanvas, part.line1, part.line2, isActive);
    screenTex.needsUpdate = true;
  }, [screenCanvas, screenTex, part.id, part.line1, part.line2, part.previewOn, benchPowered, liveActuatorsRef]);

  useFrame(() => {
    const isActive =
      benchPowered && Boolean(liveActuatorsRef.current[part.id]?.active || part.previewOn);
    if (isActive !== lastActiveRef.current) {
      lastActiveRef.current = isActive;
      drawOledScreenCanvas(screenCanvas, part.line1, part.line2, isActive);
      screenTex.needsUpdate = true;
    }
  });

  // Cleanly release GPU CanvasTexture VRAM if OLED is removed from bench
  useEffect(() => {
    return () => {
      screenTex.dispose();
    };
  }, [screenTex]);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} + Black Header Shroud */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.08, 0.1, 0.18]} />
        <meshStandardMaterial color="#161B22" roughness={0.46} />
      </mesh>

      {/* Upright Slightly Tilted 0.96" OLED Carrier PCB */}
      <group position={[0, 1.0, 0.04]} rotation={[-0.22, 0, 0]}>
        <mesh
          castShadow
          receiveShadow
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
            onSelectPart(part);
          }}
        >
          <boxGeometry args={[1.56, 1.44, 0.1]} />
          <meshStandardMaterial color={hovered ? '#1D4ED8' : '#103D8C'} roughness={0.34} />
        </mesh>
        {/* Front & Rear High-DPI Silkscreen Planes */}
        <mesh position={[0, 0, 0.054]} raycast={NO_RAYCAST}>
          <planeGeometry args={[1.52, 1.4]} />
          <meshPhysicalMaterial map={pcbTex} roughness={0.28} clearcoat={0.55} />
        </mesh>
        <mesh position={[0, 0, -0.054]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
          <planeGeometry args={[1.52, 1.4]} />
          <meshPhysicalMaterial map={backPcbTex} roughness={0.3} clearcoat={0.45} />
        </mesh>

        {/* 4 Metallic Conical Silver Solder Fillets along Bottom Header Row */}
        {[-0.381, -0.127, 0.127, 0.381].map((px) => (
          <mesh key={px} position={[px, -0.54, 0.068]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.028, 0.055, 0.042, 12]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.96} roughness={0.14} />
          </mesh>
        ))}

        {/* 4 Physical Corner ENIG Brass Ring Collars */}
        {[
          [-0.64, 0.58],
          [0.64, 0.58],
          [-0.64, -0.58],
          [0.64, -0.58],
        ].map(([mx, my], idx) => (
          <mesh key={idx} position={[mx, my, 0.056]} raycast={NO_RAYCAST}>
            <ringGeometry args={[0.045, 0.082, 18]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} side={THREE.DoubleSide} />
          </mesh>
        ))}

        {/* Rear SMD Components (662K 3.3V LDO, 4.7kΩ I2C Pull-Ups & Decoupling Caps) */}
        <mesh position={[-0.2, 0.02, -0.082]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.16, 0.11, 0.052]} />
          <meshStandardMaterial color="#14181F" roughness={0.42} />
        </mesh>
        <SmdChip position={[0.22, 0.12, -0.072]} rotation={[Math.PI / 2, 0, 0]} size={[0.12, 0.036, 0.058]} bodyColor="#181E27" />
        <SmdChip position={[0.22, -0.02, -0.072]} rotation={[Math.PI / 2, 0, 0]} size={[0.12, 0.036, 0.058]} bodyColor="#181E27" />
        <SmdChip position={[-0.2, -0.18, -0.072]} rotation={[Math.PI / 2, 0, 0]} size={[0.12, 0.036, 0.058]} bodyColor="#C89B54" />
        <SmdChip position={[0.22, -0.18, -0.072]} rotation={[Math.PI / 2, 0, 0]} size={[0.12, 0.036, 0.058]} bodyColor="#C89B54" />
        {/* 0x78 / 0x3C Address Selector Resistor Bead */}
        <SmdChip position={[-0.12, 0.3, -0.072]} rotation={[Math.PI / 2, 0, 0]} size={[0.14, 0.038, 0.062]} bodyColor="#1A2028" />

        {/* Multi-Layer Beveled OLED Glass Substrate + Dark Polarizer Frame */}
        <mesh position={[0, 0.05, 0.072]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[1.44, 0.98, 0.036]} />
          <meshPhysicalMaterial color="#121822" roughness={0.14} clearcoat={0.85} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.06, 0.098]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[1.38, 0.9, 0.034]} />
          <meshPhysicalMaterial color="#05080D" roughness={0.05} clearcoat={1.0} metalness={0.22} />
        </mesh>

        {/* Precision-Etched Copper-Amber Kapton FPC Flex Ribbon + Gold Trace Stripes + Black COG Driver Strip */}
        <mesh position={[0, -0.45, 0.078]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.7, 0.17, 0.024]} />
          <meshStandardMaterial color="#B45309" metalness={0.68} roughness={0.28} />
        </mesh>
        {[-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24].map((fx) => (
          <mesh key={fx} position={[fx, -0.45, 0.093]} raycast={NO_RAYCAST}>
            <planeGeometry args={[0.022, 0.15]} />
            <meshStandardMaterial color="#F59E0B" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
        {/* Chip-on-Glass (COG) SSD1306 Silicon Driver Bar tucked below active pixels */}
        <mesh position={[0, -0.33, 0.118]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.88, 0.06, 0.012]} />
          <meshStandardMaterial color="#0E131A" metalness={0.55} roughness={0.22} />
        </mesh>

        {/* Glowing Dual-Zone Yellow/Cyan 128x64 Pixel OLED Screen */}
        <mesh position={[0, 0.08, 0.119]} raycast={NO_RAYCAST}>
          <planeGeometry args={[1.3, 0.68]} />
          <meshBasicMaterial map={screenTex} toneMapped={false} />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.82, 0.9, 32]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 5. 3D Common-Cathode 7-Segment LED Display (Authentic two-tone 5611AS light-grey epoxy side body + matte obsidian front mask +
 *    7 genuine 6-sided pointed mitered hexagonal light-pipe segments with -6.5° italic slant + HDR crimson glow + circular DP).
 * Plugs into e{col}=B0, e{col+1}=B1, e{col+2}=B2, e{col+3}=GND. Click in 3D to step digit 0..9!
 */
export const SevenSeg3D = memo(function SevenSeg3D({
  part,
  benchPowered = true,
  liveActuatorsRef,
  isSelected,
  onSelectPart,
  onStepSevenSeg,
}: {
  part: PlacedSevenSeg;
  benchPowered?: boolean;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onStepSevenSeg?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const segHGeo = useMemo(() => getSevenSegHBarGeometry(), []);
  const segVGeo = useMemo(() => getSevenSegVBarGeometry(), []);
  const segMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const lastDigitRef = useRef<number>(-99);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame(() => {
    const rawDigit = liveActuatorsRef.current[part.id]?.digit ?? part.digit;
    const d = benchPowered ? Math.abs(Math.round(rawDigit)) % 10 : -1;
    if (d === lastDigitRef.current) return;
    lastDigitRef.current = d;
    const mask = d >= 0 ? (SEVEN_SEG_MAP[d] ?? SEVEN_SEG_MAP[0]) : [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 7; i++) {
      const mat = segMatsRef.current[i];
      if (!mat) continue;
      const on = mask[i] === 1;
      mat.color.set(on ? '#FF4522' : '#2D343D');
      mat.emissive.set(on ? '#FF2A0A' : '#181414');
      mat.emissiveIntensity = on ? 2.45 : 0.04;
    }
  });

  const initialDigit = Math.abs(Math.round(liveActuatorsRef.current[part.id]?.digit ?? part.digit)) % 10;
  const segs = SEVEN_SEG_MAP[initialDigit] ?? SEVEN_SEG_MAP[0];

  // Mathematically exact -6.5° italic mitered 7-segment layout (zero bar overlap!)
  const ITALIC_SLANT = 0.11;
  const segDefs: Array<{
    pos: [number, number, number];
    isVert: boolean;
    on: boolean;
  }> = [
    { pos: [0.41 * ITALIC_SLANT - 0.03, 0.41, 0.186], isVert: false, on: segs[0] === 1 }, // a (top)
    { pos: [0.215 + 0.205 * ITALIC_SLANT - 0.03, 0.205, 0.186], isVert: true, on: segs[1] === 1 }, // b (top-right)
    { pos: [0.215 - 0.205 * ITALIC_SLANT - 0.03, -0.205, 0.186], isVert: true, on: segs[2] === 1 }, // c (bot-right)
    { pos: [-0.41 * ITALIC_SLANT - 0.03, -0.41, 0.186], isVert: false, on: segs[3] === 1 }, // d (bottom)
    { pos: [-0.215 - 0.205 * ITALIC_SLANT - 0.03, -0.205, 0.186], isVert: true, on: segs[4] === 1 }, // e (bot-left)
    { pos: [-0.215 + 0.205 * ITALIC_SLANT - 0.03, 0.205, 0.186], isVert: true, on: segs[5] === 1 }, // f (top-left)
    { pos: [-0.03, 0, 0.186], isVert: false, on: segs[6] === 1 }, // g (middle)
  ];

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Tinned DIP Leads entering e{col}..e{col+3} with Tapered Shoulder Flanges */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.044, 0.32, 0.032]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
          </mesh>
          <mesh position={[0, 0.27, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.075, 0.055, 0.045]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Classic Two-Tone 5611AS 7-Segment Housing (Light-Grey Epoxy Side Shell + Matte Obsidian Front Face) */}
      <group position={[0, 0.94, 0.02]} rotation={[-0.18, 0, 0]}>
        {/* Outer satin light-grey molded epoxy housing (iconic 5611AS industrial detail!) */}
        <mesh
          castShadow
          receiveShadow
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
            onSelectPart(part);
            onStepSevenSeg?.(part.id);
          }}
        >
          <boxGeometry args={[1.04, 1.34, 0.35]} />
          <meshStandardMaterial color={hovered ? '#E2E8F0' : '#CBD5E1'} roughness={0.46} />
        </mesh>

        {/* Matte Obsidian-Black Front Faceplate Mask with Crisp Outer Bevel */}
        <mesh position={[0, 0, 0.165]} raycast={NO_RAYCAST}>
          <boxGeometry args={[1.0, 1.3, 0.036]} />
          <meshPhysicalMaterial color="#11151B" roughness={0.22} clearcoat={0.65} />
        </mesh>

        {/* Recessed Smoked Dark-Acrylic Diffuser Window */}
        <mesh position={[0, 0, 0.185]} raycast={NO_RAYCAST}>
          <planeGeometry args={[0.92, 1.22]} />
          <meshPhysicalMaterial color="#090C11" roughness={0.12} clearcoat={0.92} />
        </mesh>

        {/* 7 Sculpted 6-Point Mitered Hexagonal Italic LED Light-Pipe Segments */}
        {segDefs.map((s, idx) => (
          <mesh
            key={idx}
            geometry={s.isVert ? segVGeo : segHGeo}
            position={s.pos}
            rotation={[0, 0, s.isVert ? -0.109 : 0]}
            raycast={NO_RAYCAST}
          >
            <meshStandardMaterial
              ref={(el) => {
                segMatsRef.current[idx] = el;
              }}
              color={s.on ? '#FF4522' : '#2D343D'}
              emissive={s.on ? '#FF2A0A' : '#181414'}
              emissiveIntensity={s.on ? 2.45 : 0.04}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
        ))}

        {/* Recessed Circular Decimal Point (DP) with Bevel Ring */}
        <mesh position={[0.31, -0.41, 0.195]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.046, 0.052, 0.028, 18]} />
          <meshStandardMaterial
            color={benchPowered && part.dp ? '#FF4522' : '#2D343D'}
            emissive={benchPowered && part.dp ? '#FF2A0A' : '#181414'}
            emissiveIntensity={benchPowered && part.dp ? 2.45 : 0.04}
            roughness={0.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.02]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.64, 0.72, 28]} />
          <meshBasicMaterial color="#FF4522" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 6. 3D WS2812B 8-LED RGB NeoPixel Stick (Matte-black rigid PCB with daisy-chain copper traces, 8 authentic sculpted 5050 SMD
 *    packages with 4 metallic gull-wing pads, silver parabolic reflector cup, embedded black controller IC dot, Pin-1 notch,
 *    8x 0603 metallic-capped decoupling caps, and a 330Ω DIN resistor — 60fps zero-GC RGB animation!).
 * Plugs into g{col}=5V, g{col+1}=DIN, g{col+2}=GND (bottom strip).
 */
export const NeoPixelStrip3D = memo(function NeoPixelStrip3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedNeoPixel;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pcbTex = useMemo(() => getNeoPixelPcbTexture(), []);
  const ledMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.g * BB_SCALE;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    for (let i = 0; i < 8; i++) {
      const mat = ledMatsRef.current[i];
      if (!mat) continue;
      if (!benchPowered || part.mode === 'off') {
        mat.color.set('#334155');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      } else if (part.mode === 'rainbow') {
        const hue = (i / 8 + t * 0.28) % 1;
        tempColor.setHSL(hue, 0.95, 0.56);
        mat.color.copy(tempColor);
        mat.emissive.copy(tempColor);
        mat.emissiveIntensity = 1.9 * part.brightness;
      } else if (part.mode === 'chase') {
        const activeIdx = Math.floor(t * 7) % 8;
        const dist = Math.min(Math.abs(i - activeIdx), 8 - Math.abs(i - activeIdx));
        const glow = dist === 0 ? 1.0 : dist === 1 ? 0.35 : 0.04;
        tempColor.set(part.colorHex);
        mat.color.copy(tempColor);
        mat.emissive.copy(tempColor);
        mat.emissiveIntensity = glow * 2.15 * part.brightness;
      } else {
        tempColor.set(part.colorHex);
        mat.color.copy(tempColor);
        mat.emissive.copy(tempColor);
        mat.emissiveIntensity = 1.8 * part.brightness;
      }
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 3 Center Gold Header Pins + Silver Solder Fillets + Black DuPont Shroud */}
      {[-0.254, 0, 0.254].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.052, 0.32, 0.052]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.425, 0.14]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.025, 0.048, 0.032, 12]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.82, 0.1, 0.18]} />
        <meshStandardMaterial color="#161B22" roughness={0.46} />
      </mesh>

      {/* Sleek Matte-Black 8-LED WS2812B Rigid Stick PCB */}
      <mesh
        position={[0, 0.36, 0.04]}
        castShadow
        receiveShadow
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
          onSelectPart(part);
        }}
      >
        <boxGeometry args={[2.5, 0.1, 0.64]} />
        <meshStandardMaterial color={hovered ? '#232B36' : '#131820'} roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.414, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[2.46, 0.6]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.28} clearcoat={0.55} />
      </mesh>

      {/* R1: 330Ω DIN Data-Line Protection 0603 SMD Resistor near Left Input */}
      <SmdChip position={[-1.13, 0.43, 0.16]} size={[0.095, 0.034, 0.048]} bodyColor="#181E27" />

      {/* 8 Authentic Sculpted 5050 SMD WS2812B Ceramic LED Packages + 0603 Metallic-Capped Decoupling Caps */}
      {Array.from({ length: 8 }).map((_, idx) => {
        const lx = -0.98 + idx * 0.28;
        return (
          <group key={idx} position={[lx, 0.448, 0.01]}>
            {/* 4 Protruding Silver Metallic Solder Pads (2 left, 2 right) */}
            {[-0.105, 0.105].map((sx) =>
              [-0.056, 0.056].map((sz) => (
                <mesh key={`${sx}-${sz}`} position={[sx, -0.022, sz]} raycast={NO_RAYCAST}>
                  <boxGeometry args={[0.045, 0.022, 0.042]} />
                  <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
                </mesh>
              )),
            )}

            {/* White Molded 5050 PPA Ceramic Package */}
            <mesh raycast={NO_RAYCAST}>
              <boxGeometry args={[0.195, 0.068, 0.195]} />
              <meshPhysicalMaterial color="#F8FAFC" roughness={0.26} clearcoat={0.4} />
            </mesh>

            {/* Signature Pin-1 Corner Chamfer Index Marker */}
            <mesh position={[0.072, 0.036, 0.072]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} raycast={NO_RAYCAST}>
              <planeGeometry args={[0.042, 0.026]} />
              <meshBasicMaterial color="#94A3B8" />
            </mesh>

            {/* Metallic Silver Parabolic Reflector Cup Ring */}
            <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <ringGeometry args={[0.068, 0.084, 20]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.94} roughness={0.18} side={THREE.DoubleSide} />
            </mesh>

            {/* Glowing Recessed RGB Diffuser Lens Well */}
            <mesh position={[0, 0.038, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <circleGeometry args={[0.068, 18]} />
              <meshStandardMaterial
                ref={(el) => {
                  ledMatsRef.current[idx] = el;
                }}
                color="#38BDF8"
                emissive="#38BDF8"
                emissiveIntensity={1.6}
                roughness={0.14}
                toneMapped={false}
              />
            </mesh>

            {/* Tiny Embedded Black WS2812B Silicon Controller IC Die visible inside lens edge */}
            <mesh position={[-0.032, 0.041, -0.022]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.024, 0.005, 0.024]} />
              <meshStandardMaterial color="#0F141A" roughness={0.35} />
            </mesh>

            {/* 0603 Tan Ceramic Decoupling Capacitor with Silver Metallic End-Caps */}
            <SmdChip position={[0, -0.018, 0.165]} size={[0.082, 0.032, 0.044]} bodyColor="#C89B54" />
          </group>
        );
      })}

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[1.18, 1.26, 36]} />
          <meshBasicMaterial color="#A855F7" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});
