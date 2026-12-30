import { memo, useMemo, useRef, useState } from 'react';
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
import {
  LED_COLOR_SPECS,
  type ActuatorElectricalState,
  type BreadboardPart,
  type LedElectricalState,
  type PlacedDht22,
  type PlacedLdr,
  type PlacedLed,
  type PlacedMpu6050,
  type PlacedMq2,
  type PlacedPir,
  type PlacedPotentiometer,
  type PlacedPushbutton,
  type PlacedResistor,
  type PlacedSoil,
  type PlacedSound,
  type PlacedUltrasonic,
} from '../sim/circuitSolver';
import {
  getDht22BackTexture,
  getDht22FrontTexture,
  getLdrFaceTexture,
  getMicFeltTexture,
  getMpu6050PcbTexture,
  getMq2MeshTexture,
  getMq2PcbTexture,
  getPirPcbTexture,
  getPotTopTexture,
  getSoilProbeTexture,
  getSonarMeshTexture,
  getSoundPcbTexture,
  getUltrasonicBackTexture,
  getUltrasonicFrontTexture,
} from './sensorTextures';
import {
  NeoPixelStrip3D,
  OledSsd13063D,
  PiezoBuzzer3D,
  Relay5v3D,
  ServoSg903D,
  SevenSeg3D,
} from './BreadboardActuators3D';
import { Bmp2803D, IrObstacle3D } from './BreadboardSensorsExtra3D';
import { getSharedLedGlowTexture } from './pcbMicroParts';

const NO_RAYCAST = () => null;
let cachedSoilTipGeo: THREE.ExtrudeGeometry | null = null;

/** Module-cached flush tapered spear-point tip geometry matching SoilMoisture3D's 0.84 x 0.088 PCB blade */
function getSoilTipGeometry(): THREE.ExtrudeGeometry {
  if (cachedSoilTipGeo) return cachedSoilTipGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0);
  shape.lineTo(0.42, 0);
  shape.lineTo(0.11, 0.28);
  shape.lineTo(-0.11, 0.28);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.088,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.044);
  cachedSoilTipGeo = geo;
  return geo;
}

/** EIA 4-band resistor color lookup */
function getResistorBands(ohms: number): [string, string, string, string] {
  const digits = ['#18181B', '#7C3F19', '#DC2626', '#F97316', '#EAB308', '#16A34A', '#2563EB', '#9333EA', '#6B7280', '#F8FAFC'];
  const rounded = Math.max(10, Math.round(ohms));
  const str = String(rounded);
  const d1 = parseInt(str[0], 10);
  const d2 = parseInt(str[1] ?? '0', 10);
  const mult = Math.max(0, str.length - 2);
  return [
    digits[d1] ?? digits[1],
    digits[d2] ?? digits[0],
    digits[mult] ?? digits[0],
    '#D4AF37', // ±5% Gold tolerance band
  ];
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  return getSharedLedGlowTexture();
}

const LED_OFF_TINT: Record<string, string> = {
  red: '#6E1414',
  green: '#0E4F2C',
  amber: '#6E3C08',
  blue: '#0B3E5E',
  white: '#94A3B8',
};

/**
 * 3D 5mm Through-Hole LED driven at 60fps directly by mutable liveExternalLedsRef (zero React re-renders!)
 * Deep tinted epoxy when OFF -> vivid saturated glass + white-hot inner semiconductor die + crisp tight corona when ON.
 */
function Led5mm3D({
  part,
  liveExternalLedsRef,
  glowTex,
  isSelected,
  onSelectPart,
}: {
  part: PlacedLed;
  liveExternalLedsRef: React.MutableRefObject<Record<string, LedElectricalState>>;
  glowTex: THREE.CanvasTexture;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const anode = BREADBOARD_HOLE_MAP.get(part.anodeHoleId);
  const cathode = BREADBOARD_HOLE_MAP.get(part.cathodeHoleId);
  const rimMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const lensMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const domeMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const dieCoreRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const warnRingRef = useRef<THREE.Mesh>(null);

  const spec = LED_COLOR_SPECS[part.color];
  const offColor = useMemo(() => new THREE.Color(LED_OFF_TINT[part.color] ?? '#1E293B'), [part.color]);
  const litColor = useMemo(() => new THREE.Color(spec.hex), [spec.hex]);
  const workColor = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const st = liveExternalLedsRef.current[part.id];
    const b = st ? Math.max(0, Math.min(1, st.brightness)) : 0;
    const over = st ? st.overcurrent : false;
    const isOn = b > 0.03 || over;

    workColor.copy(offColor).lerp(litColor, isOn ? Math.min(1, 0.45 + b * 0.55) : 0);
    const em = over ? 2.8 + Math.sin(state.clock.elapsedTime * 28) * 1.1 : b * 2.2;

    if (rimMatRef.current) {
      rimMatRef.current.color.copy(workColor);
      rimMatRef.current.emissiveIntensity = em * 0.55;
    }
    if (lensMatRef.current) {
      lensMatRef.current.color.copy(workColor);
      lensMatRef.current.emissiveIntensity = em;
    }
    if (domeMatRef.current) {
      domeMatRef.current.color.copy(workColor);
      domeMatRef.current.emissiveIntensity = em * 1.1;
    }
    if (dieCoreRef.current) {
      dieCoreRef.current.visible = isOn;
      const ds = 0.8 + b * 0.45;
      dieCoreRef.current.scale.set(ds, ds, ds);
    }
    if (haloRef.current) {
      haloRef.current.visible = isOn;
      // Tight, razor-sharp pinpoint corona (no muddy cloud smudging the breadboard!)
      const sc = 0.44 + b * 0.32 + (over ? 0.22 : 0);
      haloRef.current.scale.set(sc, sc, 1);
      (haloRef.current.material as THREE.SpriteMaterial).opacity = Math.min(
        0.78,
        b * 0.62 + (over ? 0.25 : 0),
      );
    }
    if (warnRingRef.current) {
      warnRingRef.current.visible = over;
      if (over) {
        const s = 1 + Math.sin(state.clock.elapsedTime * 14) * 0.14;
        warnRingRef.current.scale.set(s, s, 1);
      }
    }
  });

  if (!anode || !cathode) return null;

  const midX = (anode.worldPos[0] + cathode.worldPos[0]) / 2;
  const midZ = (anode.worldPos[2] + cathode.worldPos[2]) / 2;
  const dx = cathode.worldPos[0] - anode.worldPos[0];
  const dz = cathode.worldPos[2] - anode.worldPos[2];
  const angleY = Math.atan2(-dz, dx);
  const span = Math.hypot(dx, dz);

  return (
    <group position={[midX, BB_TOP_Y, midZ]} rotation={[0, angleY, 0]}>
      {/* Two metallic legs entering breadboard sockets */}
      <mesh position={[-span / 2, 0.22, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.022, 0.022, 0.48, 8]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.94} roughness={0.2} />
      </mesh>
      <mesh position={[span / 2, 0.22, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.022, 0.022, 0.48, 8]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.94} roughness={0.2} />
      </mesh>
      {/* Subtle horizontal kink shoulders into LED base */}
      <mesh position={[-span / 4, 0.44, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.02, 0.02, span / 2, 8]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.94} roughness={0.2} />
      </mesh>
      <mesh position={[span / 4, 0.44, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.02, 0.02, span / 2, 8]} />
        <meshStandardMaterial color="#D6DCE3" metalness={0.94} roughness={0.2} />
      </mesh>

      {/* Flanged 5mm LED rim */}
      <mesh position={[0, 0.48, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.265, 0.265, 0.085, 20]} />
        <meshPhysicalMaterial
          ref={rimMatRef}
          color={offColor}
          emissive={spec.hex}
          emissiveIntensity={0}
          transparent
          opacity={0.86}
          roughness={0.14}
          clearcoat={1.0}
          toneMapped={false}
        />
      </mesh>

      {/* Main 5mm Cylindrical Epoxy Body (clickable hitbox! No castShadow so lens stays crystal-clear) */}
      <mesh
        position={[0, 0.72, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <cylinderGeometry args={[0.23, 0.23, 0.44, 20]} />
        <meshPhysicalMaterial
          ref={lensMatRef}
          color={offColor}
          emissive={spec.hex}
          emissiveIntensity={0}
          transparent
          opacity={0.8}
          roughness={0.08}
          clearcoat={1.0}
          clearcoatRoughness={0.06}
          toneMapped={false}
        />
      </mesh>

      {/* Domed 5mm Top Lens */}
      <mesh position={[0, 0.94, 0]} raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.23, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial
          ref={domeMatRef}
          color={offColor}
          emissive={spec.hex}
          emissiveIntensity={0}
          transparent
          opacity={0.82}
          roughness={0.06}
          clearcoat={1.0}
          clearcoatRoughness={0.05}
          toneMapped={false}
        />
      </mesh>

      {/* Internal metallic LED anvil/reflector cup visible inside clear epoxy */}
      <mesh position={[0.04, 0.66, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.065, 0.22, 0.045]} />
        <meshStandardMaterial color="#D8E0E8" metalness={0.94} roughness={0.18} />
      </mesh>

      {/* White-Hot Inner Semiconductor Die Core (lights up razor-sharp inside the lens when ON!) */}
      <mesh ref={dieCoreRef} position={[0, 0.78, 0]} visible={false} raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.105, 12, 10]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>

      {/* Tight Pinpoint Optical Corona Sprite */}
      <sprite ref={haloRef} position={[0, 0.84, 0]} visible={false} raycast={NO_RAYCAST}>
        <spriteMaterial
          map={glowTex}
          color={spec.hex}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* Overcurrent Warning Pulsing Ring */}
      <mesh
        ref={warnRingRef}
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        raycast={NO_RAYCAST}
      >
        <ringGeometry args={[0.32, 0.42, 24]} />
        <meshBasicMaterial color="#FF3B30" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* Selection Ring */}
      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.28, 0.35, 24]} />
          <meshBasicMaterial color="#E85D2A" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * 3D Carbon-Film Axial Resistor with authentic EIA 4-band color rings & 90° bent silver leads
 */
function ResistorAxial3D({
  part,
  isSelected,
  onSelectPart,
}: {
  part: PlacedResistor;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const holeA = BREADBOARD_HOLE_MAP.get(part.holeAId);
  const holeB = BREADBOARD_HOLE_MAP.get(part.holeBId);
  const bands = useMemo(() => getResistorBands(part.ohms), [part.ohms]);

  if (!holeA || !holeB) return null;

  const midX = (holeA.worldPos[0] + holeB.worldPos[0]) / 2;
  const midZ = (holeA.worldPos[2] + holeB.worldPos[2]) / 2;
  const dx = holeB.worldPos[0] - holeA.worldPos[0];
  const dz = holeB.worldPos[2] - holeA.worldPos[2];
  const angleY = Math.atan2(-dz, dx);
  const span = Math.hypot(dx, dz);
  const bodyLen = Math.min(0.62, span * 0.72);
  const elevY = 0.24;

  return (
    <group position={[midX, BB_TOP_Y, midZ]} rotation={[0, angleY, 0]}>
      {/* Vertical silver leads dropping into sockets */}
      <mesh position={[-span / 2, elevY / 2, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.022, 0.022, elevY + 0.08, 8]} />
        <meshStandardMaterial color="#D8DEE4" metalness={0.94} roughness={0.2} />
      </mesh>
      <mesh position={[span / 2, elevY / 2, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.022, 0.022, elevY + 0.08, 8]} />
        <meshStandardMaterial color="#D8DEE4" metalness={0.94} roughness={0.2} />
      </mesh>
      {/* Horizontal axial lead */}
      <mesh position={[0, elevY, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.022, 0.022, span, 8]} />
        <meshStandardMaterial color="#D8DEE4" metalness={0.94} roughness={0.2} />
      </mesh>

      {/* Main Ceramic Carbon-Film Resistor Body (clickable!) */}
      <mesh
        position={[0, elevY, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <cylinderGeometry args={[0.105, 0.105, bodyLen, 16]} />
        <meshStandardMaterial color="#D7BA89" roughness={0.46} metalness={0.04} />
      </mesh>

      {/* Slightly bulged resistor end-caps */}
      {[-bodyLen / 2 + 0.06, bodyLen / 2 - 0.06].map((ex) => (
        <mesh key={ex} position={[ex, elevY, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.122, 0.122, 0.12, 16]} />
          <meshStandardMaterial color="#D7BA89" roughness={0.44} />
        </mesh>
      ))}

      {/* 4 Authentic EIA Color-Code Bands */}
      {[-0.18, -0.06, 0.06, 0.19].map((bx, i) => (
        <mesh
          key={i}
          position={[bx * (bodyLen / 0.62), elevY, 0]}
          rotation={[0, 0, Math.PI / 2]}
          raycast={NO_RAYCAST}
        >
          <cylinderGeometry args={[0.112, 0.112, 0.055, 16]} />
          <meshStandardMaterial
            color={bands[i]}
            metalness={i === 3 ? 0.8 : 0.05}
            roughness={i === 3 ? 0.25 : 0.42}
          />
        </mesh>
      ))}

      {isSelected && (
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.22, 0.29, 20]} />
          <meshBasicMaterial color="#E85D2A" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * 3D 6x6mm 4-Pin Tactile Pushbutton Switch seated across the breadboard center trench.
 * Physically depresses on pointer down/up (momentary) and electrically shorts col <-> col+2!
 */
function Pushbutton3D({
  part,
  isSelected,
  onPressChange,
  onSelectPart,
}: {
  part: PlacedPushbutton;
  isSelected: boolean;
  onPressChange: (id: string, pressed: boolean) => void;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const plungerRef = useRef<THREE.Mesh>(null);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const centerZ = BB_BOARD_POS[2];
  const legOffsetZ = Math.abs(BB_ROW_Z_MM.e) * BB_SCALE; // 0.381

  useFrame((_, delta) => {
    if (!plungerRef.current) return;
    const isDown = part.pressed || part.latched;
    const targetY = isDown ? 0.31 : 0.40;
    if (Math.abs(plungerRef.current.position.y - targetY) > 0.001) {
      plungerRef.current.position.y = THREE.MathUtils.lerp(
        plungerRef.current.position.y,
        targetY,
        Math.min(1, delta * 30),
      );
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, centerZ]}>
      {/* 4 Metallic Legs straddling center trench (e/f, col/col+2) */}
      {[-0.254, 0.254].map((lx) =>
        [-legOffsetZ, legOffsetZ].map((lz) => (
          <mesh key={`${lx}-${lz}`} position={[lx, 0.08, lz]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.06, 0.20, 0.05]} />
            <meshStandardMaterial color="#D6DCE3" metalness={0.92} roughness={0.22} />
          </mesh>
        )),
      )}

      {/* Matte Black Molded Switch Base */}
      <mesh
        position={[0, 0.16, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <boxGeometry args={[0.64, 0.24, 0.64]} />
        <meshStandardMaterial color="#1D2126" roughness={0.48} metalness={0.08} />
      </mesh>

      {/* Brushed Metallic Top Plate */}
      <mesh position={[0, 0.29, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.58, 0.04, 0.58]} />
        <meshStandardMaterial color="#CFD7DF" metalness={0.9} roughness={0.24} />
      </mesh>

      {/* Click-and-Hold Momentary Tactile Plunger Cap */}
      <mesh
        ref={plungerRef}
        position={[0, 0.40, 0]}
        castShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          if (part.pressed) onPressChange(part.id, false);
          document.body.style.cursor = 'auto';
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelectPart(part);
          onPressChange(part.id, true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onPressChange(part.id, false);
        }}
      >
        <cylinderGeometry args={[0.175, 0.185, 0.20, 20]} />
        <meshStandardMaterial
          color={part.pressed || part.latched ? '#FF6B35' : hovered ? '#F06A38' : '#E85D2A'}
          emissive={part.pressed || part.latched ? '#E85D2A' : '#000000'}
          emissiveIntensity={part.pressed || part.latched ? 0.5 : 0}
          roughness={0.32}
        />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.42, 0.49, 24]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * 1. 3D 10kΩ Rotary Potentiometer (Bourns B10K calibrated housing + machined hex locknut + fluted anodized dial knob).
 * Plugs cleanly into 3 consecutive top-strip columns (e{col}=VCC, e{col+1}=WIPER, e{col+2}=GND).
 */
const Potentiometer3D = memo(function Potentiometer3D({
  part,
  isSelected,
  onSelectPart,
}: {
  part: PlacedPotentiometer;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const dialRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const topTex = useMemo(() => getPotTopTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame((_, delta) => {
    if (!dialRef.current) return;
    // Clockwise from +135° (0%) to -135° (100%)
    const targetRot = (0.5 - part.position) * (Math.PI * 1.5);
    if (Math.abs(dialRef.current.rotation.y - targetRot) > 0.002) {
      dialRef.current.rotation.y = THREE.MathUtils.lerp(
        dialRef.current.rotation.y,
        targetRot,
        Math.min(1, delta * 18),
      );
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 3 Tinned Solder Pins with Molded Shoulder Collars entering e{col}, e{col+1}, e{col+2} */}
      {[-0.254, 0, 0.254].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.1, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.056, 0.24, 0.044]} />
            <meshStandardMaterial color="#D8E0E8" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.2, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.1, 0.05, 0.08]} />
            <meshStandardMaterial color="#C8D2DC" metalness={0.86} roughness={0.26} />
          </mesh>
        </group>
      ))}

      {/* Lower Matte Black Phenolic Terminal Base Plate */}
      <mesh position={[0, 0.23, 0.08]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.8, 0.08, 0.72]} />
        <meshStandardMaterial color="#181D24" roughness={0.55} />
      </mesh>

      {/* Royal-Blue Bourns Molded Body (clickable!) */}
      <mesh
        position={[0, 0.4, 0.08]}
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
        <boxGeometry args={[0.82, 0.28, 0.74]} />
        <meshPhysicalMaterial
          color={hovered ? '#2563EB' : '#1A4AC9'}
          roughness={0.34}
          clearcoat={0.35}
        />
      </mesh>

      {/* Calibrated Radial 0–10 Tick Scale & B10K Top Silkscreen */}
      <mesh position={[0, 0.543, 0.08]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.78, 0.7]} />
        <meshPhysicalMaterial map={topTex} roughness={0.32} clearcoat={0.45} />
      </mesh>

      {/* Brushed Steel Flat Washer + Machined 6-Sided Hex Locknut + Threaded Aluminum Collar */}
      <mesh position={[0, 0.558, 0.08]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.27, 0.27, 0.025, 24]} />
        <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.605, 0.08]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.25, 0.25, 0.075, 6]} />
        <meshStandardMaterial color="#CFD8E2" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.67, 0.08]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.175, 0.185, 0.09, 20]} />
        <meshStandardMaterial color="#B8C4D0" metalness={0.9} roughness={0.28} />
      </mesh>

      {/* Tactile Fluted Anodized Black Dial Knob with Machined Chrome Skirt & Milled Orange Pointer */}
      <group ref={dialRef} position={[0, 0.84, 0.08]}>
        {/* Lower machined aluminum bevel skirt */}
        <mesh position={[0, -0.14, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.285, 0.305, 0.055, 24]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
        </mesh>
        {/* Main dark anodized fluted barrel */}
        <mesh
          castShadow
          onClick={(e) => {
            e.stopPropagation();
            onSelectPart(part);
          }}
        >
          <cylinderGeometry args={[0.245, 0.275, 0.28, 24]} />
          <meshStandardMaterial color="#161B22" roughness={0.38} metalness={0.24} />
        </mesh>
        {/* 10 Tactile Vertical Knurling Ribs around knob perimeter */}
        {Array.from({ length: 10 }).map((_, idx) => {
          const ang = (idx / 10) * Math.PI * 2;
          return (
            <mesh
              key={idx}
              position={[Math.sin(ang) * 0.255, 0, Math.cos(ang) * 0.255]}
              rotation={[0, ang, 0]}
              raycast={NO_RAYCAST}
            >
              <boxGeometry args={[0.036, 0.25, 0.032]} />
              <meshStandardMaterial color="#27313D" roughness={0.4} metalness={0.35} />
            </mesh>
          );
        })}
        {/* Brushed aluminum top crown cap */}
        <mesh position={[0, 0.145, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.215, 0.23, 0.025, 24]} />
          <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.26} />
        </mesh>
        {/* High-contrast Teenage-Engineering orange pointer groove (top + front face!) */}
        <mesh position={[0, 0.162, -0.1]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.028, 0.19]} />
          <meshStandardMaterial
            color="#FF6B2B"
            emissive="#FF6B2B"
            emissiveIntensity={0.55}
            roughness={0.24}
          />
        </mesh>
        <mesh position={[0, 0.03, -0.265]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.048, 0.22, 0.024]} />
          <meshStandardMaterial
            color="#FF6B2B"
            emissive="#FF6B2B"
            emissiveIntensity={0.45}
            roughness={0.26}
          />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.08]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.48, 0.56, 24]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 2. 3D GL5528 CdS LDR Photoresistor (Light Sensor).
 * Photorealistic serpentine CdS ceramic wafer + domed clear-epoxy lens meniscus + kinked tinned wire leads.
 */
const LdrSensor3D = memo(function LdrSensor3D({
  part,
  isSelected,
  onSelectPart,
}: {
  part: PlacedLdr;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const holeA = BREADBOARD_HOLE_MAP.get(part.holeAId);
  const holeB = BREADBOARD_HOLE_MAP.get(part.holeBId);
  const faceTex = useMemo(() => getLdrFaceTexture(), []);
  const glowTex = useMemo(() => createSoftHaloTexture(), []);

  if (!holeA || !holeB) return null;

  const midX = (holeA.worldPos[0] + holeB.worldPos[0]) / 2;
  const midZ = (holeA.worldPos[2] + holeB.worldPos[2]) / 2;
  const dx = holeB.worldPos[0] - holeA.worldPos[0];
  const dz = holeB.worldPos[2] - holeA.worldPos[2];
  const angleY = Math.atan2(-dz, dx);
  const span = Math.hypot(dx, dz);

  return (
    <group position={[midX, BB_TOP_Y, midZ]} rotation={[0, angleY, 0]}>
      {/* Two stepped tinned-copper wire leads with authentic strain-relief kinks */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Lower vertical leg entering socket */}
          <mesh position={[(side * span) / 2, 0.18, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.024, 0.024, 0.4, 10]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.18} />
          </mesh>
          {/* Angled shoulder bending inward to ceramic solder pads */}
          <mesh
            position={[side * (span * 0.34), 0.43, 0]}
            rotation={[0, 0, side * 0.65]}
            raycast={NO_RAYCAST}
          >
            <cylinderGeometry args={[0.023, 0.023, 0.24, 10]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.18} />
          </mesh>
          {/* Shiny solder fillet bead under ceramic wafer */}
          <mesh position={[side * 0.14, 0.49, 0]} raycast={NO_RAYCAST}>
            <sphereGeometry args={[0.042, 10, 8]} />
            <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.16} />
          </mesh>
        </group>
      ))}

      {/* Protective White Ceramic Under-Wafer Base Disc */}
      <mesh position={[0, 0.515, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.315, 0.305, 0.055, 28]} />
        <meshStandardMaterial color="#E5DEC9" roughness={0.55} />
      </mesh>

      {/* Main Warm-Ceramic Wafer Rim (clickable!) */}
      <mesh
        position={[0, 0.57, 0]}
        castShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <cylinderGeometry args={[0.33, 0.325, 0.08, 28]} />
        <meshStandardMaterial color="#D6B582" roughness={0.42} />
      </mesh>

      {/* High-DPI Serpentine CdS Photo-Grid Top Face */}
      <mesh position={[0, 0.613, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.31, 28]} />
        <meshStandardMaterial map={faceTex} roughness={0.28} metalness={0.12} />
      </mesh>

      {/* Translucent Domed Clear-Epoxy Optical Meniscus Cap */}
      <mesh position={[0, 0.61, 0]} scale={[1, 0.24, 1]} raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.32, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial
          color="#FFFBF0"
          transparent
          opacity={0.34}
          roughness={0.08}
          clearcoat={1.0}
          clearcoatRoughness={0.05}
        />
      </mesh>

      {/* Ambient Lux Glow Indicator (brighter in sun, off in darkness) */}
      {part.lightLevel > 0.18 && (
        <sprite
          position={[0, 0.82, 0]}
          scale={[0.55 + part.lightLevel * 0.68, 0.55 + part.lightLevel * 0.68, 1]}
          raycast={NO_RAYCAST}
        >
          <spriteMaterial
            map={glowTex}
            color="#FDE047"
            transparent
            opacity={part.lightLevel * 0.52}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      )}

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.34, 0.41, 24]} />
          <meshBasicMaterial color="#EAB308" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 3. 3D HC-SR501 PIR Motion Sensor (High-DPI emerald PCB + Phillips trimpots + H/L jumper + LDO/cap + multi-zone Fresnel dome).
 * Plugs into d{col} (VCC), d{col+1} (OUT), d{col+2} (GND). Click dome in 3D to toggle motion!
 */
const PirSensor3D = memo(function PirSensor3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
  onTogglePirMotion,
}: {
  part: PlacedPir;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onTogglePirMotion?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef<THREE.Mesh>(null);
  const pcbTex = useMemo(() => getPirPcbTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.d * BB_SCALE;

  useFrame((state) => {
    if (ringRef.current && part.motionDetected) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 7) * 0.12;
      ringRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 3 Gold Male Pins entering d{col}=VCC, d{col+1}=OUT, d{col+2}=GND */}
      {[-0.254, 0, 0.254].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      {/* Black 3-pin plastic header skirt */}
      <mesh position={[0, 0.26, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.8, 0.1, 0.18]} />
        <meshStandardMaterial color="#181C22" roughness={0.48} />
      </mesh>

      {/* Emerald Green HC-SR501 FR4 Carrier PCB with Metallic Side Chamfer */}
      <mesh
        position={[0, 0.36, 0.04]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <boxGeometry args={[1.26, 0.11, 1.18]} />
        <meshStandardMaterial color="#0A6E3C" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.42, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.22, 1.14]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.3} clearcoat={0.55} />
      </mesh>

      {/* Twin Classic Orange Sensitivity (SX) & Time-Delay (TX) Trimpots with Recessed Metallic Phillips Cross-Slots */}
      {[-0.43, 0.43].map((tx) => (
        <group key={tx} position={[tx, 0.485, -0.36]}>
          <mesh castShadow raycast={NO_RAYCAST}>
            <boxGeometry args={[0.21, 0.13, 0.21]} />
            <meshStandardMaterial color="#EA580C" roughness={0.36} />
          </mesh>
          <mesh position={[0, 0.068, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.072, 0.072, 0.015, 16]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.078, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.09, 0.008, 0.022]} />
            <meshStandardMaterial color="#1E293B" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.078, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.008, 0.09]} />
            <meshStandardMaterial color="#1E293B" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Classic Yellow H/L Retrigger Jumper Shunt + Black 3.3V LDO Regulator + Mini Electrolytic Cap */}
      <mesh position={[-0.46, 0.48, 0.36]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.16, 0.13, 0.1]} />
        <meshStandardMaterial color="#FACC15" roughness={0.38} />
      </mesh>
      <mesh position={[0.48, 0.45, 0.38]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.12, 0.06, 0.09]} />
        <meshStandardMaterial color="#181C22" roughness={0.45} />
      </mesh>
      <mesh position={[0.48, 0.5, 0.12]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.075, 0.075, 0.16, 14]} />
        <meshStandardMaterial color="#1E293B" roughness={0.36} metalness={0.25} />
      </mesh>
      <mesh position={[0.48, 0.583, 0.12]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.068, 0.068, 0.01, 14]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
      </mesh>

      {/* Stepped White Fresnel Bayonet Mounting Collar */}
      <mesh position={[0, 0.455, 0.06]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.485, 0.505, 0.07, 24]} />
        <meshStandardMaterial color="#E6ECF2" roughness={0.36} />
      </mesh>

      {/* Subtle Internal Silver RE200B Pyroelectric IR Sensor Element visible inside translucent dome */}
      <mesh position={[0, 0.56, 0.06]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.16, 0.17, 0.12, 16]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.625, 0.06]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.14, 0.015, 0.1]} />
        <meshStandardMaterial
          color={benchPowered && part.motionDetected ? '#EF4444' : '#334155'}
          emissive={benchPowered && part.motionDetected ? '#EF4444' : '#000000'}
          emissiveIntensity={benchPowered && part.motionDetected ? 2.2 : 0}
          roughness={0.2}
        />
      </mesh>

      {/* Iconic Multi-Faceted Translucent White Optical Fresnel Dome (Click to Trigger Motion!) */}
      <mesh
        position={[0, 0.47, 0.06]}
        castShadow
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
          onTogglePirMotion?.(part.id);
        }}
      >
        <sphereGeometry args={[0.455, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial
          color={benchPowered && part.motionDetected ? '#FEE2E2' : hovered ? '#FFFFFF' : '#F4F7FA'}
          emissive={benchPowered && part.motionDetected ? '#EF4444' : '#000000'}
          emissiveIntensity={benchPowered && part.motionDetected ? 1.1 : 0}
          roughness={0.22}
          transparent
          opacity={0.9}
          clearcoat={0.55}
          flatShading
        />
      </mesh>

      {/* Active Motion Detection Radar Ring */}
      {benchPowered && part.motionDetected && (
        <mesh
          ref={ringRef}
          position={[0, 0.46, 0.06]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <ringGeometry args={[0.53, 0.62, 28]} />
          <meshBasicMaterial color="#EF4444" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}

      {isSelected && (
        <mesh position={[0, 0.03, 0.06]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.66, 0.74, 28]} />
          <meshBasicMaterial color="#22E57A" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 4. 3D HC-SR04 Ultrasonic Distance Sensor (Dual-sided 1024px PCB with rear MAX232/LM324/STC11 ICs + stepped chrome sonar barrels).
 * Plugs cleanly into 4 consecutive top-strip columns (e{col}=VCC, e{col+1}=TRIG, e{col+2}=ECHO, e{col+3}=GND).
 */
const Ultrasonic3D = memo(function Ultrasonic3D({
  part,
  isSelected,
  onSelectPart,
  onToggleUltrasonicPing,
}: {
  part: PlacedUltrasonic;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onToggleUltrasonicPing?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const waveRef = useRef<THREE.Mesh>(null);
  const frontTex = useMemo(() => getUltrasonicFrontTexture(), []);
  const backTex = useMemo(() => getUltrasonicBackTexture(), []);
  const meshTex = useMemo(() => getSonarMeshTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame(({ clock }) => {
    if (!waveRef.current || !part.pingActive) return;
    const phase = (clock.getElapsedTime() * 2.2) % 1;
    const distScale = 0.4 + Math.min(1, part.distanceCm / 250) * 1.1;
    waveRef.current.position.z = 0.48 + phase * distScale;
    const s = 0.65 + phase * 1.15;
    waveRef.current.scale.set(s, s, 1);
    const mat = waveRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - phase) * 0.75;
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      {/* Black 4-pin header insulator block */}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.06, 0.1, 0.18]} />
        <meshStandardMaterial color="#181C22" roughness={0.48} />
      </mesh>

      {/* Upright Cobalt-Blue HC-SR04 FR4 PCB (clickable!) */}
      <mesh
        position={[0, 0.82, 0]}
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
          onToggleUltrasonicPing?.(part.id);
        }}
      >
        <boxGeometry args={[1.76, 0.96, 0.1]} />
        <meshStandardMaterial color={hovered ? '#1D5FC2' : '#0E4DA4'} roughness={0.36} />
      </mesh>
      {/* Front 1024px silkscreen plate */}
      <mesh position={[0, 0.82, 0.054]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.72, 0.92]} />
        <meshPhysicalMaterial map={frontTex} roughness={0.3} clearcoat={0.5} />
      </mesh>
      {/* Back 1024px silkscreen plate + 3 Physical SOIC ICs (MAX232, LM324, STC11)! */}
      <mesh position={[0, 0.82, -0.054]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.72, 0.92]} />
        <meshPhysicalMaterial map={backTex} roughness={0.32} clearcoat={0.45} />
      </mesh>
      {[-0.44, 0, 0.44].map((icX) => (
        <mesh key={icX} position={[icX, 0.82, -0.085]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.24, 0.3, 0.06]} />
          <meshStandardMaterial color="#181D24" roughness={0.44} metalness={0.14} />
        </mesh>
      ))}

      {/* Metal HC-49S 4.000 MHz Crystal Oscillator with Flange Base */}
      <group position={[0, 1.13, 0.095]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.34, 0.14, 0.03]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0, 0.035]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
          <capsuleGeometry args={[0.055, 0.18, 6, 12]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.96} roughness={0.16} />
        </mesh>
      </group>

      {/* Twin Stepped Brushed-Aluminum Ultrasonic Transducer Barrels (T & R) */}
      {[-0.49, 0.49].map((tx) => (
        <group key={tx} position={[tx, 0.82, 0.25]}>
          {/* Black acoustic rubber isolation gasket seated on PCB */}
          <mesh position={[0, 0, -0.175]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.33, 0.33, 0.05, 28]} />
            <meshStandardMaterial color="#14181E" roughness={0.7} />
          </mesh>
          {/* Main brushed aluminum barrel */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.315, 0.32, 0.35, 28]} />
            <meshStandardMaterial color="#D8E0E8" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* Recessed dark woven steel acoustic mesh (clearly visible in front of barrel face!) */}
          <mesh position={[0, 0, 0.179]} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.262, 28]} />
            <meshStandardMaterial map={meshTex} metalness={0.52} roughness={0.42} />
          </mesh>
          {/* Crisp machined outer chrome front bezel ring framing the acoustic mesh */}
          <mesh position={[0, 0, 0.183]} raycast={NO_RAYCAST}>
            <ringGeometry args={[0.248, 0.315, 28]} />
            <meshStandardMaterial color="#F1F5F9" metalness={0.96} roughness={0.14} />
          </mesh>
        </group>
      ))}

      {/* Active Cyan Sonar Pulse Ring when PING is enabled */}
      {part.pingActive && (
        <mesh ref={waveRef} position={[0, 0.82, 0.56]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.36, 0.44, 28]} />
          <meshBasicMaterial
            color="#38BDF8"
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {isSelected && (
        <mesh position={[0, 0.03, 0.1]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.88, 0.96, 32]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 5. 3D DHT22 (AM2302) Digital Temperature & Humidity Sensor (Sculpted two-tone polymer housing + internal PCB glimpse + dual-sided casing).
 * Plugs cleanly into 4 consecutive top-strip columns (e{col}=VCC, e{col+1}=DATA, e{col+2}=NC, e{col+3}=GND).
 */
const Dht223D = memo(function Dht223D({
  part,
  isSelected,
  onSelectPart,
}: {
  part: PlacedDht22;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const frontTex = useMemo(() => getDht22FrontTexture(), []);
  const backTex = useMemo(() => getDht22BackTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  // Thermal accent color: cool ice-blue (<12°C) -> fresh teal (12..32°C) -> warm coral-red (>32°C)
  const thermalColor =
    part.temperatureC < 12 ? '#38BDF8' : part.temperatureC > 32 ? '#F97316' : '#14B8A6';

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Flat-Blade Tinned Straight Leads entering e{col}..e{col+3} */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.15, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.048, 0.34, 0.038]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.29, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.088, 0.06, 0.052]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
      ))}
      {/* Molded Base Lead Relief Bar */}
      <mesh position={[0, 0.33, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.98, 0.07, 0.34]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.48} />
      </mesh>

      {/* Main White Molded AM2302 Polymer Housing (clickable!) */}
      <mesh
        position={[0, 0.88, 0]}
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
        <boxGeometry args={[1.08, 1.08, 0.44]} />
        <meshPhysicalMaterial
          color={hovered ? '#FFFFFF' : '#F4F7FB'}
          roughness={0.36}
          clearcoat={0.22}
        />
      </mesh>

      {/* Subtle Side Snap-Fit Mold Seam & Vertical Chamfer Ribs */}
      {[-0.545, 0.545].map((sx) => (
        <mesh key={sx} position={[sx, 0.88, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.014, 1.02, 0.04]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.6} />
        </mesh>
      ))}

      {/* Sculpted Top Mounting Ear Tab with Recessed Metallic Bushing Hole */}
      <mesh position={[0, 1.5, -0.08]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.56, 0.22, 0.14]} />
        <meshStandardMaterial color="#EEF2F7" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.5, -0.006]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.085, 0.085, 0.02, 16]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.78} roughness={0.32} />
      </mesh>
      <mesh position={[0, 1.5, -0.002]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.052, 14]} />
        <meshBasicMaterial color="#1E293B" />
      </mesh>

      {/* High-DPI Front Vented Louver Face (with internal green PCB glimpse!) */}
      <mesh position={[0, 0.88, 0.224]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.02, 1.03]} />
        <meshStandardMaterial map={frontTex} roughness={0.42} />
      </mesh>
      {/* Back Molded Technical Spec Face */}
      <mesh position={[0, 0.88, -0.224]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.02, 1.03]} />
        <meshStandardMaterial map={backTex} roughness={0.48} />
      </mesh>

      {/* Crisp Live Thermal Status LED Bar recessed along upper bezel */}
      <mesh position={[0, 1.4, 0.226]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.8, 0.042, 0.02]} />
        <meshStandardMaterial
          color={thermalColor}
          emissive={thermalColor}
          emissiveIntensity={0.9}
          roughness={0.22}
        />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.64, 0.72, 28]} />
          <meshBasicMaterial color="#14B8A6" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 6. 3D MQ-2 Gas & Smoke Sensor Module (High-DPI cobalt PCB + double-weave stainless barrel + glowing internal SnO2 heater + LM393 IC + Bourns 3296W trimpot).
 * Plugs cleanly into 4 consecutive top-strip columns (e{col}=VCC, e{col+1}=GND, e{col+2}=DO, e{col+3}=AO).
 */
const Mq2Gas3D = memo(function Mq2Gas3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedMq2;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pcbTex = useMemo(() => getMq2PcbTexture(), []);
  const meshTex = useMemo(() => getMq2MeshTexture(), []);
  const alarm = part.gasPpm >= part.thresholdPpm;
  const gasNorm = Math.max(0, Math.min(1, part.gasPpm / 1000));

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.06, 0.1, 0.18]} />
        <meshStandardMaterial color="#181C22" roughness={0.48} />
      </mesh>

      {/* Deep-Cobalt MQ-2 Breakout FR4 PCB with High-DPI Silkscreen */}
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
        <boxGeometry args={[1.42, 0.11, 1.12]} />
        <meshStandardMaterial color={hovered ? '#1D4ED8' : '#16358A'} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.42, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.38, 1.08]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.3} clearcoat={0.55} />
      </mesh>

      {/* Black Phenolic 6-Pin Sensor Socket Base + Lower Stainless Crimping Collar */}
      <mesh position={[-0.2, 0.48, 0.04]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.38, 0.4, 0.14, 28]} />
        <meshStandardMaterial color="#181C22" roughness={0.5} />
      </mesh>
      <mesh position={[-0.2, 0.565, 0.04]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.36, 0.37, 0.05, 28]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.94} roughness={0.18} />
      </mesh>

      {/* Iconic Stainless-Steel Double-Weave Explosion-Proof Mesh Cylinder */}
      <mesh
        position={[-0.2, 0.8, 0.04]}
        castShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelectPart(part);
        }}
      >
        <cylinderGeometry args={[0.335, 0.35, 0.44, 28]} />
        <meshStandardMaterial map={meshTex} metalness={0.88} roughness={0.24} />
      </mesh>

      {/* Chamfered Chrome Top Ring + Visible Recessed Alumina Tube & Glowing Nichrome Heater Coil */}
      <mesh position={[-0.2, 1.028, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.23, 0.335, 28]} />
        <meshStandardMaterial color="#F1F5F9" metalness={0.96} roughness={0.14} />
      </mesh>
      <mesh position={[-0.2, 1.01, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <circleGeometry args={[0.235, 24]} />
        <meshStandardMaterial color="#0F172A" roughness={0.7} />
      </mesh>
      {/* Internal Ceramic Alumina Tube + Glowing SnO2 Heating Coil */}
      <mesh position={[-0.2, 0.99, 0.04]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.11, 0.11, 0.08, 16]} />
        <meshStandardMaterial
          color={!benchPowered ? '#475569' : alarm ? '#FCA5A5' : '#FDBA74'}
          emissive={!benchPowered ? '#000000' : alarm ? '#EF4444' : '#F97316'}
          emissiveIntensity={!benchPowered ? 0 : 0.45 + gasNorm * 1.85}
          roughness={0.32}
        />
      </mesh>

      {/* Bourns 3296W Blue Multi-Turn Sensitivity Trimpot with Brass Slotted Adjustment Screw */}
      <group position={[0.42, 0.5, -0.22]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.28, 0.18, 0.28]} />
          <meshStandardMaterial color="#0284C7" roughness={0.34} />
        </mesh>
        <mesh position={[0.07, 0.105, -0.06]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.055, 0.055, 0.045, 16]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
        </mesh>
        <mesh position={[0.07, 0.13, -0.06]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.08, 0.008, 0.016]} />
          <meshStandardMaterial color="#78350F" roughness={0.5} />
        </mesh>
      </group>

      {/* 3D LM393 SOIC-8 Dual Comparator IC + Metallic Gull-Wing Leads */}
      <group position={[0.42, 0.45, 0.08]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.22, 0.065, 0.16]} />
          <meshStandardMaterial color="#181C22" roughness={0.42} metalness={0.14} />
        </mesh>
        {[-0.07, -0.025, 0.025, 0.07].map((lx) => (
          <mesh key={lx} position={[lx, -0.015, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.024, 0.02, 0.21]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
      </group>

      {/* Dual SMD Indicator LEDs (Green PWR + Red Comparator DO Alarm) with White 0603 Ceramic Bases */}
      <group position={[0.35, 0.445, 0.3]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.04, 0.07]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.032, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.07, 0.035, 0.055]} />
          <meshStandardMaterial
            color={benchPowered ? '#22C55E' : '#14532D'}
            emissive="#22C55E"
            emissiveIntensity={benchPowered ? 0.95 : 0.02}
            roughness={0.18}
          />
        </mesh>
      </group>
      <group position={[0.53, 0.445, 0.3]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.04, 0.07]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.032, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.07, 0.035, 0.055]} />
          <meshStandardMaterial
            color={benchPowered && alarm ? '#EF4444' : '#7F1D1D'}
            emissive="#EF4444"
            emissiveIntensity={benchPowered && alarm ? 2.1 : 0.02}
            roughness={0.18}
          />
        </mesh>
      </group>

      {/* Red Hazard Ring on PCB when Gas >= Threshold */}
      {benchPowered && alarm && (
        <mesh position={[-0.2, 0.43, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.42, 0.5, 28]} />
          <meshBasicMaterial color="#EF4444" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.74, 0.82, 28]} />
          <meshBasicMaterial color="#F59E0B" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 7. 3D GY-521 MPU-6050 6-Axis IMU (768px cobalt PCB + QFN-24 MEMS with perimeter solder fillets + SOT-23 3.3V LDO + 0603 SMD passives + aerospace gimbal attitude ring).
 * Plugs into 4 consecutive top-strip columns (e{col}=VCC, e{col+1}=GND, e{col+2}=SCL, e{col+3}=SDA).
 */
const Mpu60503D = memo(function Mpu60503D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedMpu6050;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const horizonRef = useRef<THREE.Group>(null);
  const pcbTex = useMemo(() => getMpu6050PcbTexture(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame((_, delta) => {
    if (!horizonRef.current) return;
    const targetPitch = THREE.MathUtils.degToRad(part.pitchDeg);
    const targetRoll = THREE.MathUtils.degToRad(-part.rollDeg);
    horizonRef.current.rotation.x = THREE.MathUtils.lerp(
      horizonRef.current.rotation.x,
      targetPitch,
      Math.min(1, delta * 14),
    );
    horizonRef.current.rotation.z = THREE.MathUtils.lerp(
      horizonRef.current.rotation.z,
      targetRoll,
      Math.min(1, delta * 14),
    );
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Male Pins entering e{col}..e{col+3} */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.06, 0.1, 0.18]} />
        <meshStandardMaterial color="#181C22" roughness={0.48} />
      </mesh>

      {/* Royal-Blue GY-521 Breakout FR4 PCB */}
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
        <boxGeometry args={[1.32, 0.11, 1.1]} />
        <meshStandardMaterial color={hovered ? '#1D63D4' : '#0E4BA8'} roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.42, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.28, 1.06]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.26} clearcoat={0.58} />
      </mesh>

      {/* Twin Metallic ENIG Gold Corner Mounting Grommets */}
      {[-0.51, 0.51].map((gx) => (
        <mesh key={gx} position={[gx, 0.425, -0.37]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.032, 0.062, 18]} />
          <meshStandardMaterial color="#E6C265" metalness={0.95} roughness={0.18} />
        </mesh>
      ))}

      {/* Center Black QFN-24 MPU-6050 MEMS Chip + Gleaming Metallic Perimeter Solder Pads + Pin-1 Index Dot */}
      <group position={[0, 0.455, 0.04]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.32, 0.075, 0.32]} />
          <meshStandardMaterial color="#161A20" roughness={0.34} metalness={0.22} />
        </mesh>
        {/* Subtle laser-marked die cap */}
        <mesh position={[0, 0.04, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.26, 0.008, 0.26]} />
          <meshStandardMaterial color="#212832" roughness={0.42} metalness={0.18} />
        </mesh>
        <mesh position={[-0.095, 0.046, -0.095]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.022, 12]} />
          <meshBasicMaterial color="#CBD5E1" />
        </mesh>
        {/* 4-sided metallic QFN-24 perimeter solder fillet pads */}
        {[-0.09, -0.03, 0.03, 0.09].map((off) => (
          <group key={off}>
            <mesh position={[off, -0.024, 0.172]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.024, 0.022, 0.036]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
            <mesh position={[off, -0.024, -0.172]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.024, 0.022, 0.036]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
            <mesh position={[0.172, -0.024, off]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.036, 0.022, 0.024]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
            <mesh position={[-0.172, -0.024, off]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.036, 0.022, 0.024]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 5-Lead SOT-23 KB33 3.3V LDO Regulator with Metallic Gull-Wing Leads */}
      <group position={[0.41, 0.448, -0.14]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.15, 0.055, 0.1]} />
          <meshStandardMaterial color="#181C22" roughness={0.42} />
        </mesh>
        {[-0.045, 0, 0.045].map((lx) => (
          <mesh key={lx} position={[lx, -0.015, 0.062]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.018, 0.035]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        {[-0.04, 0.04].map((lx) => (
          <mesh key={lx} position={[lx, -0.015, -0.062]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.018, 0.035]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* 0603 Tan Ceramic Decoupling Capacitors + Twin Black 4.7kΩ I2C Pull-Up SMD Resistors */}
      {[
        { x: -0.28, z: -0.18, color: '#C89B54' },
        { x: -0.28, z: -0.05, color: '#C89B54' },
        { x: 0.25, z: -0.24, color: '#C89B54' },
        { x: 0.41, z: 0.04, color: '#181C22' },
        { x: 0.41, z: 0.14, color: '#181C22' },
      ].map((smd, i) => (
        <group key={i} position={[smd.x, 0.44, smd.z]}>
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[0.09, 0.038, 0.05]} />
            <meshStandardMaterial color={smd.color} roughness={0.42} />
          </mesh>
          <mesh position={[-0.045, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.04, 0.052]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0.045, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.04, 0.052]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Ceramic-Base Green PWR SMD LED */}
      <group position={[0.45, 0.442, 0.26]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.1, 0.034, 0.065]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.028, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.032, 0.05]} />
          <meshStandardMaterial
            color={benchPowered ? '#22C55E' : '#14532D'}
            emissive="#22C55E"
            emissiveIntensity={benchPowered ? 1.2 : 0.02}
            roughness={0.18}
          />
        </mesh>
      </group>

      {/* Aerospace Dual-Axis Tilting Gyroscope Attitude Gimbal hovering above the MEMS IC! */}
      <group ref={horizonRef} position={[0, 0.8, 0.04]}>
        {/* Outer machined cyan azimuth ring */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.26, 0.32, 32]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {/* Subtle translucent attitude horizon glass disc */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.255, 28]} />
          <meshBasicMaterial
            color="#0EA5E9"
            transparent
            opacity={0.16}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Central machined silver gyro sphere */}
        <mesh raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.048, 14, 12]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.16} />
        </mesh>
        {/* Crossed X (orange) & Y (cyan) attitude pointers */}
        <mesh position={[0.145, 0, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.25, 0.022, 0.032]} />
          <meshBasicMaterial color="#F97316" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.145]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.032, 0.022, 0.25]} />
          <meshBasicMaterial color="#7CECF2" toneMapped={false} />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.7, 0.78, 28]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 8. 3D Capacitive Soil Moisture Sensor v1.2 (Sculpted tapered spear blade + physical raised ENIG gold plates + white JST-PH shroud + TLC555 SOIC-8 + 662K LDO + 0603 SMD cluster).
 * Plugs into 3 consecutive top-strip columns (e{col}=VCC, e{col+1}=GND, e{col+2}=AOUT).
 */
const SoilMoisture3D = memo(function SoilMoisture3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedSoil;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const probeTex = useMemo(() => getSoilProbeTexture(), []);
  const tipGeo = useMemo(() => getSoilTipGeometry(), []);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;
  const moistNorm = Math.max(0, Math.min(1, part.moisturePct / 100));
  const moistColor = moistNorm < 0.3 ? '#D97706' : moistNorm > 0.7 ? '#0EA5E9' : '#10B981';

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 3 Gold Header Pins entering e{col}..e{col+2} */}
      {[-0.254, 0, 0.254].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      {/* Classic White JST-PH 3-Pin Connector Shroud Collar */}
      <mesh position={[0, 0.27, 0.02]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.78, 0.16, 0.26]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.26, 0.152]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.62, 0.09, 0.02]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.48} />
      </mesh>

      {/* Main Upright Matte-Black Capacitive Probe FR4 Blade */}
      <mesh
        position={[0, 1.04, 0]}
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
        <boxGeometry args={[0.84, 1.42, 0.088]} />
        <meshStandardMaterial color={hovered ? '#252C37' : '#141920'} roughness={0.4} />
      </mesh>

      {/* Sculpted Flush Tapered Spear-Point Soil-Insertion Tip at Top (exact 0.84 x 0.088 flush extrusion!) */}
      <mesh position={[0, 1.75, 0]} geometry={tipGeo} castShadow raycast={NO_RAYCAST}>
        <meshStandardMaterial color={hovered ? '#252C37' : '#141920'} roughness={0.4} />
      </mesh>

      {/* Front & Back High-DPI Silkscreen Plates */}
      <mesh position={[0, 1.04, 0.047]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.8, 1.38]} />
        <meshPhysicalMaterial map={probeTex} roughness={0.3} clearcoat={0.5} />
      </mesh>
      <mesh position={[0, 1.04, -0.047]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.8, 1.38]} />
        <meshPhysicalMaterial map={probeTex} roughness={0.34} clearcoat={0.45} />
      </mesh>

      {/* Physical Raised Gleaming ENIG Gold Capacitive Foil Strips (Front & Back!) */}
      {[-0.051, 0.051].map((fz) => (
        <group key={fz} position={[0, 1.38, fz]}>
          <mesh position={[-0.22, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.2, 0.62, 0.012]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
          </mesh>
          <mesh position={[0.22, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.2, 0.62, 0.012]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
          </mesh>
          <mesh position={[0, -0.03, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.11, 0.56, 0.012]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* 3D TLC555 SOIC-8 Timer IC with 8 Gleaming Metallic Gull-Wing Legs */}
      <group position={[-0.12, 0.68, 0.075]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.22, 0.24, 0.065]} />
          <meshStandardMaterial color="#181C22" roughness={0.4} metalness={0.16} />
        </mesh>
        {[-0.075, -0.025, 0.025, 0.075].map((ly) => (
          <mesh key={ly} position={[0, ly, -0.012]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.28, 0.022, 0.024]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* 3D SOT-23 662K 3.3V Voltage Regulator + 0603 SMD Caps/Resistors */}
      <group position={[0.22, 0.72, 0.068]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.14, 0.05]} />
          <meshStandardMaterial color="#181C22" roughness={0.44} />
        </mesh>
        <mesh position={[-0.07, 0, -0.008]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.04, 0.022, 0.02]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>
      {[
        { x: 0.22, y: 0.56, color: '#C89B54' },
        { x: 0.22, y: 0.48, color: '#181C22' },
        { x: -0.26, y: 0.52, color: '#C89B54' },
      ].map((smd, i) => (
        <group key={i} position={[smd.x, smd.y, 0.062]}>
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[0.09, 0.048, 0.036]} />
            <meshStandardMaterial color={smd.color} roughness={0.42} />
          </mesh>
          <mesh position={[-0.044, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.02, 0.05, 0.038]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0.044, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.02, 0.05, 0.038]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Live Moisture Saturation LED Strip along Upper Shoulder */}
      <mesh position={[0, 1.72, 0.054]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.62, 0.045, 0.022]} />
        <meshStandardMaterial
          color={benchPowered ? moistColor : '#334155'}
          emissive={benchPowered ? moistColor : '#000000'}
          emissiveIntensity={benchPowered ? 1.0 : 0}
          roughness={0.2}
        />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.54, 0.62, 28]} />
          <meshBasicMaterial color="#0EA5E9" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 9. 3D KY-037 Sound & Microphone Sensor (768px crimson PCB + brushed electret mic with woven felt windscreen + Bourns brass-slot trimpot + 8-pin LM393 + 0603 SMDs).
 * Plugs into 4 consecutive top-strip columns (e{col}=AO, e{col+1}=GND, e{col+2}=VCC, e{col+3}=DO).
 */
const SoundSensor3D = memo(function SoundSensor3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedSound;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const waveRef = useRef<THREE.Mesh>(null);
  const pcbTex = useMemo(() => getSoundPcbTexture(), []);
  const feltTex = useMemo(() => getMicFeltTexture(), []);
  const triggered = part.soundDb >= part.thresholdDb;

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  useFrame(({ clock }) => {
    if (!waveRef.current || !triggered) return;
    const phase = (clock.getElapsedTime() * 3.0) % 1;
    const s = 0.72 + phase * 1.15;
    waveRef.current.scale.set(s, s, 1);
    const mat = waveRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - phase) * 0.85;
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <mesh key={px} position={[px, 0.14, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.052, 0.32, 0.052]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.06, 0.1, 0.18]} />
        <meshStandardMaterial color="#181C22" roughness={0.48} />
      </mesh>

      {/* Crimson-Red KY-037 Breakout FR4 PCB */}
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
        <boxGeometry args={[1.4, 0.11, 1.08]} />
        <meshStandardMaterial color={hovered ? '#DC2626' : '#A91B1B'} roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.42, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.36, 1.04]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.28} clearcoat={0.58} />
      </mesh>

      {/* ENIG Gold Corner Mounting Hole Grommet */}
      <mesh position={[0.53, 0.425, -0.37]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.032, 0.06, 18]} />
        <meshStandardMaterial color="#E6C265" metalness={0.95} roughness={0.18} />
      </mesh>

      {/* Iconic Brushed-Aluminum Electret Condenser Microphone Capsule + Woven Black Acoustic Felt Windscreen */}
      <group position={[-0.28, 0.62, 0.04]}>
        {/* Two tinned silver leads with shiny solder fillets on the PCB */}
        {[-0.08, 0.08].map((lx) => (
          <group key={lx}>
            <mesh position={[lx, -0.14, 0]} raycast={NO_RAYCAST}>
              <cylinderGeometry args={[0.022, 0.022, 0.18, 10]} />
              <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
            </mesh>
            <mesh position={[lx, -0.195, 0]} raycast={NO_RAYCAST}>
              <sphereGeometry args={[0.036, 10, 8]} />
              <meshStandardMaterial color="#E2E8F0" metalness={0.95} roughness={0.15} />
            </mesh>
          </group>
        ))}
        {/* Lower aluminum crimp flange collar */}
        <mesh position={[0, -0.13, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.258, 0.258, 0.04, 28]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.94} roughness={0.2} />
        </mesh>
        {/* Main brushed-aluminum condenser capsule barrel */}
        <mesh castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.252, 0.255, 0.26, 28]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.94} roughness={0.18} />
        </mesh>
        {/* Woven matte-black acoustic felt windscreen diaphragm */}
        <mesh position={[0, 0.133, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.212, 28]} />
          <meshStandardMaterial map={feltTex} roughness={0.92} />
        </mesh>
        {/* Chamfered rolled chrome top bezel rim */}
        <mesh position={[0, 0.137, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.205, 0.254, 28]} />
          <meshStandardMaterial color="#F8FAFC" metalness={0.96} roughness={0.12} />
        </mesh>
        {/* Active Sound Trigger Acoustic Wave Ring */}
        {triggered && (
          <mesh ref={waveRef} position={[0, 0.22, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <ringGeometry args={[0.28, 0.35, 28]} />
            <meshBasicMaterial
              color="#F43F5E"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>

      {/* Bourns 3296W Blue Multi-Turn Sensitivity Trimpot + Machined Slotted Brass Screw */}
      <group position={[0.38, 0.5, -0.19]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.28, 0.18, 0.28]} />
          <meshStandardMaterial color="#0284C7" roughness={0.34} />
        </mesh>
        <mesh position={[0.065, 0.105, -0.06]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.054, 0.054, 0.045, 16]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
        <mesh position={[0.065, 0.13, -0.06]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.078, 0.008, 0.016]} />
          <meshStandardMaterial color="#78350F" roughness={0.5} />
        </mesh>
      </group>

      {/* 3D LM393 SOIC-8 Dual Comparator IC with 8 Gleaming Metallic Gull-Wing Leads */}
      <group position={[0.38, 0.45, 0.1]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.22, 0.065, 0.16]} />
          <meshStandardMaterial color="#181C22" roughness={0.42} metalness={0.14} />
        </mesh>
        {[-0.07, -0.024, 0.024, 0.07].map((lx) => (
          <mesh key={lx} position={[lx, -0.015, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.024, 0.02, 0.215]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* 0603 SMD Resistors & Decoupling Caps around Comparator */}
      {[
        { x: 0.08, z: -0.22, color: '#181C22' },
        { x: 0.08, z: -0.1, color: '#C89B54' },
        { x: 0.08, z: 0.08, color: '#181C22' },
        { x: 0.08, z: 0.22, color: '#181C22' },
      ].map((smd, i) => (
        <group key={i} position={[smd.x, 0.44, smd.z]}>
          <mesh raycast={NO_RAYCAST}>
            <boxGeometry args={[0.09, 0.036, 0.048]} />
            <meshStandardMaterial color={smd.color} roughness={0.42} />
          </mesh>
          <mesh position={[-0.044, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.038, 0.05]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0.044, 0, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.022, 0.038, 0.05]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Dual Ceramic-Base 0603 SMD Indicator LEDs: Green PWR + Glowing Red DO Clap Trigger */}
      <group position={[0.31, 0.442, 0.3]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.105, 0.036, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.03, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.032, 0.052]} />
          <meshStandardMaterial
            color={benchPowered ? '#22C55E' : '#14532D'}
            emissive="#22C55E"
            emissiveIntensity={benchPowered ? 1.0 : 0.02}
            roughness={0.18}
          />
        </mesh>
      </group>
      <group position={[0.48, 0.442, 0.3]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.105, 0.036, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.03, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.032, 0.052]} />
          <meshStandardMaterial
            color={benchPowered && triggered ? '#EF4444' : '#7F1D1D'}
            emissive="#EF4444"
            emissiveIntensity={benchPowered && triggered ? 2.2 : 0.02}
            roughness={0.18}
          />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.72, 0.8, 28]} />
          <meshBasicMaterial color="#F43F5E" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

export function BreadboardParts3D({
  parts,
  benchPowered = true,
  liveExternalLedsRef,
  liveActuatorsRef,
  selectedPartId,
  onSelectPart,
  onButtonPressChange,
  onTogglePirMotion,
  onToggleUltrasonicPing,
  onToggleIrObstacle,
  onTriggerBuzzerTest,
  onToggleRelay,
  onStepSevenSeg,
}: {
  parts: BreadboardPart[];
  benchPowered?: boolean;
  liveExternalLedsRef: React.MutableRefObject<Record<string, LedElectricalState>>;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  selectedPartId: string | null;
  onSelectPart: (part: BreadboardPart) => void;
  onButtonPressChange: (id: string, pressed: boolean) => void;
  onTogglePirMotion?: (id: string) => void;
  onToggleUltrasonicPing?: (id: string) => void;
  onToggleIrObstacle?: (id: string) => void;
  onTriggerBuzzerTest?: (id: string) => void;
  onToggleRelay?: (id: string) => void;
  onStepSevenSeg?: (id: string) => void;
}) {
  const glowTex = useMemo(() => createSoftHaloTexture(), []);

  return (
    <group>
      {parts.map((part) => {
        if (part.kind === 'led') {
          return (
            <Led5mm3D
              key={part.id}
              part={part}
              liveExternalLedsRef={liveExternalLedsRef}
              glowTex={glowTex}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'resistor') {
          return (
            <ResistorAxial3D
              key={part.id}
              part={part}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'potentiometer') {
          return (
            <Potentiometer3D
              key={part.id}
              part={part}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'ldr') {
          return (
            <LdrSensor3D
              key={part.id}
              part={part}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'pir') {
          return (
            <PirSensor3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onTogglePirMotion={onTogglePirMotion}
            />
          );
        }
        if (part.kind === 'ultrasonic') {
          return (
            <Ultrasonic3D
              key={part.id}
              part={part}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onToggleUltrasonicPing={onToggleUltrasonicPing}
            />
          );
        }
        if (part.kind === 'dht22') {
          return (
            <Dht223D
              key={part.id}
              part={part}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'mq2') {
          return (
            <Mq2Gas3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'mpu6050') {
          return (
            <Mpu60503D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'soil') {
          return (
            <SoilMoisture3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'sound') {
          return (
            <SoundSensor3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'ir') {
          return (
            <IrObstacle3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onToggleIrObstacle={onToggleIrObstacle}
            />
          );
        }
        if (part.kind === 'bmp280') {
          return (
            <Bmp2803D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'servo') {
          return (
            <ServoSg903D
              key={part.id}
              part={part}
              liveActuatorsRef={liveActuatorsRef}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'buzzer') {
          return (
            <PiezoBuzzer3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              liveActuatorsRef={liveActuatorsRef}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onTriggerBuzzerTest={onTriggerBuzzerTest}
            />
          );
        }
        if (part.kind === 'relay') {
          return (
            <Relay5v3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              liveActuatorsRef={liveActuatorsRef}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onToggleRelay={onToggleRelay}
            />
          );
        }
        if (part.kind === 'oled') {
          return (
            <OledSsd13063D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              liveActuatorsRef={liveActuatorsRef}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        if (part.kind === 'sevenseg') {
          return (
            <SevenSeg3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              liveActuatorsRef={liveActuatorsRef}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
              onStepSevenSeg={onStepSevenSeg}
            />
          );
        }
        if (part.kind === 'neopixel') {
          return (
            <NeoPixelStrip3D
              key={part.id}
              part={part}
              benchPowered={benchPowered}
              isSelected={selectedPartId === part.id}
              onSelectPart={onSelectPart}
            />
          );
        }
        return (
          <Pushbutton3D
            key={part.id}
            part={part}
            isSelected={selectedPartId === part.id}
            onPressChange={onButtonPressChange}
            onSelectPart={onSelectPart}
          />
        );
      })}
    </group>
  );
}
