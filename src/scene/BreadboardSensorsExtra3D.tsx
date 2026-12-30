import { memo, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  BB_BOARD_POS,
  BB_ROW_Z_MM,
  BB_SCALE,
  BB_TOP_Y,
  bbColToLocalX,
} from '../components-sdk/breadboard';
import type {
  BreadboardPart,
  PlacedBmp280,
  PlacedIr,
} from '../sim/circuitSolver';
import { getBmp280PcbTexture, getIrPcbTexture } from './sensorTextures';

const NO_RAYCAST = () => null;

/** Shared tactile 0603 SMD passive chip with gleaming silver end-caps */
function SmdPassive({
  position,
  rotation = [0, 0, 0],
  size = [0.1, 0.034, 0.05],
  bodyColor = '#171C23',
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number, number];
  bodyColor?: string;
}) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={rotation}>
      <mesh raycast={NO_RAYCAST}>
        <boxGeometry args={[w * 0.62, h, d]} />
        <meshStandardMaterial color={bodyColor} roughness={0.42} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w * 0.39), 0, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[w * 0.22, h * 1.04, d * 1.03]} />
          <meshStandardMaterial color="#D8E0E8" metalness={0.94} roughness={0.18} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 10. 3D TCRT5000 IR Obstacle / Line-Follower Sensor Module
 * Royal-blue FR4 PCB, twin forward-facing 5mm 940nm clear-blue IR emitter + glossy black photodiode receiver,
 * Bourns 3296W blue trimpot with brass screw, LM393 SOIC-8 comparator with 8 gull-wing legs, and PWR + DO SMD LEDs.
 * Plugs into e{col}=VCC, e{col+1}=GND, e{col+2}=DO (active-LOW), e{col+3}=AO.
 */
export const IrObstacle3D = memo(function IrObstacle3D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
  onToggleIrObstacle,
}: {
  part: PlacedIr;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
  onToggleIrObstacle?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pcbTex = useMemo(() => getIrPcbTexture(), []);
  const beamRef = useRef<THREE.Mesh>(null);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;
  const detected = part.reflectancePct >= part.thresholdPct;

  useFrame(({ clock }) => {
    if (!beamRef.current) return;
    const active = benchPowered && detected;
    beamRef.current.visible = active;
    if (!active) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 8);
    const s = 0.85 + pulse * 0.25;
    beamRef.current.scale.set(s, s, 1);
    (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.45 + pulse * 0.45;
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} + Conical Silver Solder Fillets + Black Shroud */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.052, 0.32, 0.052]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.43, 0.46]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.028, 0.052, 0.036, 12]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.08, 0.1, 0.18]} />
        <meshStandardMaterial color="#161B22" roughness={0.46} />
      </mesh>

      {/* Main Royal-Blue TCRT5000 FR4 Breakout PCB */}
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
          onToggleIrObstacle?.(part.id);
        }}
      >
        <boxGeometry args={[1.28, 0.1, 1.32]} />
        <meshStandardMaterial color={hovered ? '#1D5FD4' : '#0E44A8'} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.414, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.24, 1.28]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.28} clearcoat={0.55} />
      </mesh>

      {/* Central Physical M3 Mounting Hole ENIG Brass Collar */}
      <mesh position={[0, 0.418, 0.24]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[0.055, 0.1, 20]} />
        <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} side={THREE.DoubleSide} />
      </mesh>

      {/* Twin Forward-Mounted 5mm Optical IR Diodes (Extending off -Z Leading Edge!) */}
      {/* Left (-0.25): Translucent Smoke-Blue 940nm IR Emitter LED with Visible Reflector Cup */}
      <group position={[-0.25, 0.44, -0.68]}>
        {/* Dual bent tinned leads entering PCB */}
        {[-0.045, 0.045].map((lx) => (
          <mesh key={lx} position={[lx, -0.02, 0.18]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.015, 0.015, 0.22, 8]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        {/* Molded Epoxy Flange Collar */}
        <mesh position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.135, 0.135, 0.045, 20]} />
          <meshPhysicalMaterial color="#93C5FD" roughness={0.14} transparent opacity={0.78} clearcoat={0.9} />
        </mesh>
        {/* Cylindrical Clear-Blue IR Emitter Body + Hemispherical Lens Tip */}
        <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.115, 0.115, 0.24, 20]} />
          <meshPhysicalMaterial
            color="#BAE6FD"
            emissive={benchPowered ? '#A855F7' : '#000000'}
            emissiveIntensity={benchPowered ? 0.55 : 0}
            roughness={0.1}
            transparent
            opacity={0.76}
            clearcoat={1.0}
          />
        </mesh>
        <mesh position={[0, 0, -0.2]} raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.115, 20, 14]} />
          <meshPhysicalMaterial
            color="#BAE6FD"
            emissive={benchPowered ? '#A855F7' : '#000000'}
            emissiveIntensity={benchPowered ? 0.65 : 0}
            roughness={0.08}
            transparent
            opacity={0.76}
            clearcoat={1.0}
          />
        </mesh>
        {/* Visible Internal Metallic Cathode Reflector Flag inside Clear Emitter */}
        <mesh position={[0.02, 0, -0.06]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.045, 0.075, 0.14]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.95} roughness={0.16} />
        </mesh>
      </group>

      {/* Right (+0.25): Glossy Pitch-Black IR Photodiode Receiver LED */}
      <group position={[0.25, 0.44, -0.68]}>
        {[-0.045, 0.045].map((lx) => (
          <mesh key={lx} position={[lx, -0.02, 0.18]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.015, 0.015, 0.22, 8]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.135, 0.135, 0.045, 20]} />
          <meshPhysicalMaterial color="#0F141B" roughness={0.12} clearcoat={0.95} />
        </mesh>
        <mesh position={[0, 0, -0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.115, 0.115, 0.24, 20]} />
          <meshPhysicalMaterial color="#0A0E14" roughness={0.08} clearcoat={1.0} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0, -0.2]} raycast={NO_RAYCAST}>
          <sphereGeometry args={[0.115, 20, 14]} />
          <meshPhysicalMaterial color="#0A0E14" roughness={0.06} clearcoat={1.0} metalness={0.15} />
        </mesh>
      </group>

      {/* Live IR Reflection Detection Halo directly in front of the Twin Optical Diodes */}
      <mesh
        ref={beamRef}
        visible={false}
        position={[0, 0.44, -1.04]}
        raycast={NO_RAYCAST}
      >
        <ringGeometry args={[0.16, 0.24, 24]} />
        <meshBasicMaterial color="#C084FC" transparent opacity={0.8} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* Bourns 3296W Blue Multi-Turn Sensitivity Trimpot with Brass Slotted Screw */}
      <group position={[-0.3, 0.51, -0.04]}>
        <mesh castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.3, 0.2, 0.3]} />
          <meshStandardMaterial color="#0284C7" roughness={0.32} />
        </mesh>
        <mesh position={[0.07, 0.11, -0.07]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.058, 0.058, 0.045, 16]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
        </mesh>
        <mesh position={[0.07, 0.136, -0.07]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.085, 0.008, 0.018]} />
          <meshStandardMaterial color="#78350F" roughness={0.5} />
        </mesh>
      </group>

      {/* LM393 SOIC-8 Dual Comparator IC with 8 Silver Gull-Wing Legs + Pin-1 Dimple */}
      <group position={[0.26, 0.455, -0.04]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.26, 0.075, 0.2]} />
          <meshStandardMaterial color="#161B22" roughness={0.42} />
        </mesh>
        <mesh position={[-0.08, 0.04, -0.055]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.022, 10]} />
          <meshBasicMaterial color="#475569" />
        </mesh>
        {[-0.08, -0.028, 0.028, 0.08].map((lx) => (
          <mesh key={lx} position={[lx, -0.018, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.024, 0.02, 0.26]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
      </group>

      {/* 0603 SMD Resistors & Decoupling Cap with Silver End-Caps */}
      <SmdPassive position={[-0.36, 0.432, 0.24]} size={[0.11, 0.034, 0.052]} bodyColor="#181E27" />
      <SmdPassive position={[-0.2, 0.432, 0.24]} size={[0.11, 0.034, 0.052]} bodyColor="#C89B54" />

      {/* Dual Ceramic 0603 SMD LEDs: Green PWR + Glowing Red Obstacle-Detected DO */}
      <group position={[0.24, 0.438, 0.24]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.034, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.026, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.03, 0.052]} />
          <meshStandardMaterial
            color={benchPowered ? '#22C55E' : '#14532D'}
            emissive="#22C55E"
            emissiveIntensity={benchPowered ? 1.1 : 0.02}
            toneMapped={false}
          />
        </mesh>
      </group>
      <group position={[0.44, 0.438, 0.24]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.034, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.026, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.03, 0.052]} />
          <meshStandardMaterial
            color={benchPowered && detected ? '#22E57A' : '#14532D'}
            emissive="#22E57A"
            emissiveIntensity={benchPowered && detected ? 2.3 : 0.02}
            toneMapped={false}
          />
        </mesh>
      </group>

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.74, 0.82, 28]} />
          <meshBasicMaterial color="#A855F7" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});

/**
 * 11. 3D GY-BMP280 Barometric Pressure & Altitude I2C Sensor Module
 * Iconic royal-purple FR4 breakout PCB, brushed-nickel Bosch LGA-8 metal pressure sensor lid with microscopic barometric vent hole,
 * SOT-23 662K 3.3V LDO, 4.7kΩ I2C pull-up SMD resistors, decoupling caps, and subtle altitude barometer indicator ring!
 * Plugs into e{col}=VCC, e{col+1}=GND, e{col+2}=SCL, e{col+3}=SDA.
 */
export const Bmp2803D = memo(function Bmp2803D({
  part,
  benchPowered = true,
  isSelected,
  onSelectPart,
}: {
  part: PlacedBmp280;
  benchPowered?: boolean;
  isSelected: boolean;
  onSelectPart: (part: BreadboardPart) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pcbTex = useMemo(() => getBmp280PcbTexture(), []);
  const baroRingRef = useRef<THREE.Mesh>(null);

  const centerX = BB_BOARD_POS[0] + bbColToLocalX(part.col + 1.5);
  const pinZ = BB_BOARD_POS[2] + BB_ROW_Z_MM.e * BB_SCALE;

  // Altitude normalized: 1080 hPa (low = 0) -> 850 hPa (high mountain = 1)
  const altNorm = Math.max(0, Math.min(1, (1080 - part.pressureHpa) / 230));
  const altColor = altNorm > 0.65 ? '#F59E0B' : altNorm > 0.35 ? '#A78BFA' : '#38BDF8';

  useFrame(({ clock }) => {
    if (!baroRingRef.current) return;
    baroRingRef.current.visible = benchPowered;
    if (!benchPowered) return;
    const targetY = 0.56 + altNorm * 0.24 + Math.sin(clock.getElapsedTime() * 2.4) * 0.015;
    baroRingRef.current.position.y = THREE.MathUtils.lerp(baroRingRef.current.position.y, targetY, 0.14);
  });

  return (
    <group position={[centerX, BB_TOP_Y, pinZ]}>
      {/* 4 Gold Header Pins entering e{col}..e{col+3} + Conical Silver Solder Fillets + Black Shroud */}
      {[-0.381, -0.127, 0.127, 0.381].map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[0, 0.14, 0]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.052, 0.32, 0.052]} />
            <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.43, 0.44]} raycast={NO_RAYCAST}>
            <cylinderGeometry args={[0.028, 0.052, 0.036, 12]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.95} roughness={0.16} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.25, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[1.08, 0.1, 0.18]} />
        <meshStandardMaterial color="#161B22" roughness={0.46} />
      </mesh>

      {/* Iconic Royal-Purple GY-BMP280 FR4 Carrier PCB */}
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
        <boxGeometry args={[1.24, 0.1, 1.24]} />
        <meshStandardMaterial color={hovered ? '#6D28D9' : '#4C1D95'} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.414, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[1.2, 1.2]} />
        <meshPhysicalMaterial map={pcbTex} roughness={0.26} clearcoat={0.62} />
      </mesh>

      {/* 2 Top-Corner Physical ENIG Gold Mounting Collars */}
      {[-0.47, 0.47].map((mx) => (
        <mesh key={mx} position={[mx, 0.418, -0.44]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.048, 0.088, 18]} />
          <meshStandardMaterial color="#E6C265" metalness={0.94} roughness={0.18} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Authentic Bosch BMP280 LGA-8 Brushed-Nickel Metal Pressure Sensor Lid + Barometric Vent Hole! */}
      <group position={[0, 0.44, 0.02]}>
        {/* Dark ceramic LGA substrate base */}
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.25, 0.025, 0.3]} />
          <meshStandardMaterial color="#181C22" roughness={0.5} />
        </mesh>
        {/* Gleaming brushed-nickel metal MEMS pressure cap */}
        <mesh position={[0, 0.036, 0]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.23, 0.052, 0.275]} />
          <meshStandardMaterial color="#DCE3EA" metalness={0.96} roughness={0.18} />
        </mesh>
        {/* Signature laser-drilled microscopic circular barometric vent bore on top-right corner */}
        <mesh position={[0.058, 0.064, -0.068]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <circleGeometry args={[0.026, 16]} />
          <meshBasicMaterial color="#090D12" />
        </mesh>
        <mesh position={[0.058, 0.063, -0.068]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.026, 0.036, 16]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.9} roughness={0.25} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* U1: SOT-23 662K 3.3V Voltage Regulator with 3 Silver Gull-Wing Leads */}
      <group position={[-0.36, 0.438, -0.1]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.14, 0.052, 0.1]} />
          <meshStandardMaterial color="#161B22" roughness={0.42} />
        </mesh>
        {[-0.04, 0.04].map((lx) => (
          <mesh key={lx} position={[lx, -0.015, 0.065]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.024, 0.016, 0.035]} />
            <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
        <mesh position={[0, -0.015, -0.065]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.026, 0.016, 0.035]} />
          <meshStandardMaterial color="#DCE3EA" metalness={0.94} roughness={0.18} />
        </mesh>
      </group>

      {/* R1/R2 4.7kΩ I2C Pull-Up Resistors + C1/C2 Decoupling Caps (0603 with Silver End-Caps) */}
      <SmdPassive position={[0.36, 0.432, -0.14]} size={[0.11, 0.034, 0.052]} bodyColor="#181E27" />
      <SmdPassive position={[0.36, 0.432, -0.02]} size={[0.11, 0.034, 0.052]} bodyColor="#181E27" />
      <SmdPassive position={[-0.36, 0.432, 0.08]} size={[0.11, 0.034, 0.052]} bodyColor="#C89B54" />
      <SmdPassive position={[0.36, 0.432, 0.1]} size={[0.11, 0.034, 0.052]} bodyColor="#C89B54" />

      {/* Green PWR Ceramic SMD LED (respects benchPowered!) */}
      <group position={[0.36, 0.438, 0.24]}>
        <mesh raycast={NO_RAYCAST}>
          <boxGeometry args={[0.11, 0.034, 0.068]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.026, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.068, 0.03, 0.052]} />
          <meshStandardMaterial
            color={benchPowered ? '#22C55E' : '#14532D'}
            emissive="#22C55E"
            emissiveIntensity={benchPowered ? 1.1 : 0.02}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Subtle Live Floating Barometric Altitude Ring above Vent Lid */}
      <mesh
        ref={baroRingRef}
        position={[0, 0.62, 0.02]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}
      >
        <ringGeometry args={[0.19, 0.23, 28]} />
        <meshBasicMaterial color={altColor} transparent opacity={0.82} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.03, 0.04]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
          <ringGeometry args={[0.72, 0.8, 28]} />
          <meshBasicMaterial color="#A78BFA" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});
