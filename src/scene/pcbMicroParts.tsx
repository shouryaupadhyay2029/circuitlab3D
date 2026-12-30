import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const NO_RAYCAST = () => null;

// ==================== MODULE-LEVEL GPU TEXTURE CACHES (ZERO VRAM LEAKS & INSTANT BOARD SWITCH!) ====================

const chipTexCache = new Map<string, THREE.CanvasTexture>();
const crystalTexCache = new Map<string, THREE.CanvasTexture>();
const headerWallTexCache = new Map<string, THREE.CanvasTexture>();
let sharedLedGlowTex: THREE.CanvasTexture | null = null;

/** Single global razor-sharp pinpoint LED corona texture shared across all boards & breadboard LEDs */
export function getSharedLedGlowTexture(): THREE.CanvasTexture {
  if (sharedLedGlowTex) return sharedLedGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  // Steep optical pinpoint falloff: brilliant hot center, zero muddy outer fog ring
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.1, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.34)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  sharedLedGlowTex = tex;
  return tex;
}

// ==================== LASER-ETCHED IC EPOXY TEXTURE ====================

export function createLaserChipTexture(
  brand: string,
  partNo: string,
  lotCode: string,
): THREE.CanvasTexture {
  const key = `${brand}|${partNo}|${lotCode}`;
  const cached = chipTexCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#15181C';
  ctx.fillRect(0, 0, size, size);

  // Subtle matte molding epoxy grain
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect((i * 73) % size, (i * 197) % size, 2, 2);
  }

  // Molded chamfer inner rim
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Pin-1 circular dimple (bottom-left)
  ctx.fillStyle = '#0A0C0F';
  ctx.beginPath();
  ctx.arc(82, 424, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Secondary ejector pin mark (top-right)
  ctx.fillStyle = '#1C2026';
  ctx.beginPath();
  ctx.arc(432, 82, 16, 0, Math.PI * 2);
  ctx.fill();

  // Crisp laser-etched IC typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(220, 228, 236, 0.72)';
  ctx.font = '700 44px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(brand, size / 2, 178);

  ctx.fillStyle = 'rgba(236, 242, 248, 0.9)';
  ctx.font = '700 48px "JetBrains Mono", monospace';
  ctx.fillText(partNo, size / 2, 256);

  ctx.fillStyle = 'rgba(180, 192, 204, 0.56)';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(lotCode, size / 2, 330);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  chipTexCache.set(key, tex);
  return tex;
}

// ==================== QFP / TQFP / QFN CHIP WITH INSTANCED METALLIC LEADS ====================

export const QfpChip3D = memo(function QfpChip3D({
  x,
  z,
  size,
  height = 0.14,
  pinsPerSide = 8,
  rotationY = 0,
  brand,
  partNo,
  lotCode,
  qfn = false,
}: {
  x: number;
  z: number;
  size: number;
  height?: number;
  pinsPerSide?: number;
  rotationY?: number;
  brand: string;
  partNo: string;
  lotCode: string;
  qfn?: boolean;
}) {
  const chipTex = useMemo(
    () => createLaserChipTexture(brand, partNo, lotCode),
    [brand, partNo, lotCode],
  );
  const pinsRef = useRef<THREE.InstancedMesh>(null);
  const totalPins = pinsPerSide * 4;

  useEffect(() => {
    if (!pinsRef.current) return;
    const dummy = new THREE.Object3D();
    const span = size * 0.78;
    const step = pinsPerSide > 1 ? span / (pinsPerSide - 1) : 0;
    const leadOffset = qfn ? size / 2 + 0.012 : size / 2 + 0.065;
    let idx = 0;

    for (let i = 0; i < pinsPerSide; i++) {
      const p = -span / 2 + i * step;
      // Top (-Z) & Bottom (+Z)
      dummy.position.set(p, 0.028, -leadOffset);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pinsRef.current.setMatrixAt(idx++, dummy.matrix);

      dummy.position.set(p, 0.028, leadOffset);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pinsRef.current.setMatrixAt(idx++, dummy.matrix);

      // Left (-X) & Right (+X)
      dummy.position.set(-leadOffset, 0.028, p);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      pinsRef.current.setMatrixAt(idx++, dummy.matrix);

      dummy.position.set(leadOffset, 0.028, p);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      pinsRef.current.setMatrixAt(idx++, dummy.matrix);
    }
    pinsRef.current.instanceMatrix.needsUpdate = true;
  }, [size, pinsPerSide, qfn]);

  const leadWidth = Math.max(0.022, (size * 0.42) / pinsPerSide);
  const leadLen = qfn ? 0.05 : 0.14;

  return (
    <group position={[x, 0, z]} rotation={[0, rotationY, 0]}>
      {/* Main Molded Epoxy IC Package */}
      <mesh position={[0, height / 2 + 0.01, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[size, height, size]} />
        <meshStandardMaterial color="#171A1F" roughness={0.44} metalness={0.08} />
      </mesh>
      {/* Crisp Laser-Etched Top Face */}
      <mesh position={[0, height + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <planeGeometry args={[size * 0.96, size * 0.96]} />
        <meshStandardMaterial map={chipTex} roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Instanced Metallic Gull-Wing / QFN Solder Leads (1 draw call!) */}
      <instancedMesh ref={pinsRef} args={[undefined, undefined, totalPins]} raycast={NO_RAYCAST}>
        <boxGeometry args={[leadWidth, 0.042, leadLen]} />
        <meshStandardMaterial color="#D6DDE4" metalness={0.94} roughness={0.2} />
      </instancedMesh>
    </group>
  );
});

// ==================== 6-PIN GOLD ICSP HEADER ====================

export const IcspHeader3D = memo(function IcspHeader3D({
  x,
  z,
  rotationY = 0,
}: {
  x: number;
  z: number;
  rotationY?: number;
}) {
  const pinsRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!pinsRef.current) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        dummy.position.set((r - 0.5) * 0.254, 0.36, (c - 1) * 0.254);
        dummy.updateMatrix();
        pinsRef.current.setMatrixAt(idx++, dummy.matrix);
      }
    }
    pinsRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group position={[x, 0, z]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.12, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.54, 0.24, 0.8]} />
        <meshStandardMaterial color="#181B20" roughness={0.5} />
      </mesh>
      <instancedMesh ref={pinsRef} args={[undefined, undefined, 6]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.064, 0.54, 0.064]} />
        <meshStandardMaterial color="#E0BE64" metalness={0.92} roughness={0.22} />
      </instancedMesh>
    </group>
  );
});

// ==================== DETAILED ELECTROLYTIC CAPACITOR ====================

export const ElectrolyticCap3D = memo(function ElectrolyticCap3D({
  x,
  z,
  radius = 0.31,
  height = 0.62,
}: {
  x: number;
  z: number;
  radius?: number;
  height?: number;
}) {
  return (
    <group position={[x, 0, z]}>
      {/* Black Base Pad */}
      <mesh position={[0, 0.035, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[radius * 2.1, 0.07, radius * 2.1]} />
        <meshStandardMaterial color="#14171B" roughness={0.55} />
      </mesh>
      {/* Brushed Aluminum Cylinder Can */}
      <mesh position={[0, height / 2 + 0.05, 0]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[radius, radius, height, 20]} />
        <meshStandardMaterial color="#CBD4DC" metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Dark Cathode Polarity Top Crescent */}
      <mesh
        position={[0, height + 0.054, -radius * 0.32]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[radius * 1.45, radius * 0.68]} />
        <meshStandardMaterial color="#1A1E24" roughness={0.45} />
      </mesh>
      {/* Subtle Top Rim Score Line */}
      <mesh position={[0, height + 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
        <ringGeometry args={[radius * 0.82, radius * 0.96, 20]} />
        <meshStandardMaterial color="#9BA6B2" metalness={0.9} roughness={0.24} />
      </mesh>
    </group>
  );
});

// ==================== METALLIC CRYSTAL OSCILLATOR (HC-49S / SMD) ====================

function createCrystalTopTexture(freqText: string): THREE.CanvasTexture {
  const cached = crystalTexCache.get(freqText);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#E8EEF4');
  grad.addColorStop(0.5, '#CFD8E2');
  grad.addColorStop(1, '#E2E9F0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#334155';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(freqText, 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  crystalTexCache.set(freqText, tex);
  return tex;
}

export const CrystalOscillator3D = memo(function CrystalOscillator3D({
  x,
  z,
  rotationY = 0,
  smd = false,
  freqText = '16.000',
}: {
  x: number;
  z: number;
  rotationY?: number;
  smd?: boolean;
  freqText?: string;
}) {
  const topTex = useMemo(() => createCrystalTopTexture(freqText), [freqText]);
  if (smd) {
    return (
      <group position={[x, 0, z]} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.04, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.34, 0.06, 0.25]} />
          <meshStandardMaterial color="#1D2228" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.088, 0]} castShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[0.29, 0.055, 0.21]} />
          <meshStandardMaterial color="#DCE4EC" metalness={0.78} roughness={0.22} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[x, 0, z]} rotation={[0, rotationY, 0]}>
      {/* Base Flange */}
      <mesh position={[0, 0.032, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.44, 0.064, 1.04]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.82} roughness={0.24} />
      </mesh>
      {/* Rounded Brushed Stainless Stadium Can */}
      <mesh position={[0, 0.16, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.35, 0.26, 0.62]} />
        <meshStandardMaterial color="#E2EAF2" metalness={0.78} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.16, -0.31]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.175, 0.175, 0.26, 16]} />
        <meshStandardMaterial color="#E2EAF2" metalness={0.78} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.16, 0.31]} castShadow raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.175, 0.175, 0.26, 16]} />
        <meshStandardMaterial color="#E2EAF2" metalness={0.78} roughness={0.22} />
      </mesh>
      {/* Laser-Etched Top Cap (always reads bright silver with frequency print!) */}
      <mesh position={[0, 0.294, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.64, 0.29]} />
        <meshStandardMaterial map={topTex} metalness={0.55} roughness={0.28} />
      </mesh>
    </group>
  );
});

// ==================== SOT-223 VOLTAGE REGULATOR (AMS1117 / NCP1117) ====================

export const Sot223Regulator3D = memo(function Sot223Regulator3D({
  x,
  z,
  rotationY = 0,
}: {
  x: number;
  z: number;
  rotationY?: number;
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotationY, 0]}>
      {/* Molded Black Body */}
      <mesh position={[0, 0.09, 0]} castShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[0.64, 0.16, 0.36]} />
        <meshStandardMaterial color="#181B20" roughness={0.4} />
      </mesh>
      {/* Wide Metallic Heatsink Tab */}
      <mesh position={[0, 0.035, -0.25]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.32, 0.055, 0.18]} />
        <meshStandardMaterial color="#D4DCE4" metalness={0.93} roughness={0.2} />
      </mesh>
      {/* 3 Metallic Gull-Wing Leads */}
      {[-0.22, 0, 0.22].map((lx, i) => (
        <mesh key={i} position={[lx, 0.035, 0.24]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.075, 0.055, 0.16]} />
          <meshStandardMaterial color="#D4DCE4" metalness={0.93} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
});

// ==================== INSTANCED 0603 SMD RESISTORS & CAPACITORS (3 DRAW CALLS TOTAL!) ====================

export interface SmdPassiveItem {
  x: number;
  z: number;
  rotY?: number;
  kind?: 'res' | 'cap' | 'diode';
  scale?: number;
}

export const InstancedSmdPassives = memo(function InstancedSmdPassives({
  items,
}: {
  items: SmdPassiveItem[];
}) {
  const resRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const endsRef = useRef<THREE.InstancedMesh>(null);

  const itemsKey = useMemo(
    () => items.map((i) => `${i.x.toFixed(2)},${i.z.toFixed(2)},${i.kind ?? 'r'},${i.rotY ?? 0}`).join(';'),
    [items],
  );
  const resItems = useMemo(() => items.filter((i) => (i.kind ?? 'res') !== 'cap'), [itemsKey]);
  const capItems = useMemo(() => items.filter((i) => i.kind === 'cap'), [itemsKey]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (resRef.current) {
      resItems.forEach((it, idx) => {
        const s = it.scale ?? 1;
        dummy.position.set(it.x, 0.038 * s, it.z);
        dummy.rotation.set(0, it.rotY ?? 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        resRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      resRef.current.instanceMatrix.needsUpdate = true;
    }

    if (capRef.current) {
      capItems.forEach((it, idx) => {
        const s = it.scale ?? 1;
        dummy.position.set(it.x, 0.042 * s, it.z);
        dummy.rotation.set(0, it.rotY ?? 0, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        capRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      capRef.current.instanceMatrix.needsUpdate = true;
    }

    if (endsRef.current) {
      let eIdx = 0;
      items.forEach((it) => {
        const s = it.scale ?? 1;
        const rot = it.rotY ?? 0;
        const cos = Math.cos(rot);
        const sin = Math.sin(rot);
        for (const side of [-0.082 * s, 0.082 * s]) {
          dummy.position.set(it.x + cos * side, 0.038 * s, it.z - sin * side);
          dummy.rotation.set(0, rot, 0);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          endsRef.current!.setMatrixAt(eIdx++, dummy.matrix);
        }
      });
      endsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [itemsKey]);

  return (
    <group>
      {resItems.length > 0 && (
        <instancedMesh ref={resRef} args={[undefined, undefined, resItems.length]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.13, 0.068, 0.095]} />
          <meshStandardMaterial color="#181C22" roughness={0.42} metalness={0.08} />
        </instancedMesh>
      )}
      {capItems.length > 0 && (
        <instancedMesh ref={capRef} args={[undefined, undefined, capItems.length]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.135, 0.075, 0.1]} />
          <meshStandardMaterial color="#B98A4E" roughness={0.34} metalness={0.14} />
        </instancedMesh>
      )}
      {items.length > 0 && (
        <instancedMesh
          ref={endsRef}
          args={[undefined, undefined, items.length * 2]}
          raycast={NO_RAYCAST}
        >
          <boxGeometry args={[0.044, 0.072, 0.102]} />
          <meshStandardMaterial color="#D8DFE6" metalness={0.94} roughness={0.2} />
        </instancedMesh>
      )}
    </group>
  );
});

// ==================== DETAILED TACTILE RESET / BOOT SWITCH ====================

export const TactileSwitch3D = memo(function TactileSwitch3D({
  x,
  z,
  capColor = '#E85D2A',
  scale = 1,
  pressed = false,
  interactive = false,
  onPressDown,
  onPressUp,
}: {
  x: number;
  z: number;
  capColor?: string;
  scale?: number;
  pressed?: boolean;
  interactive?: boolean;
  onPressDown?: () => void;
  onPressUp?: () => void;
}) {
  return (
    <group
      position={[x, 0, z]}
      scale={[scale, scale, scale]}
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }
          : undefined
      }
      onPointerOut={
        interactive
          ? (e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
            }
          : undefined
      }
      onPointerDown={
        interactive
          ? (e) => {
              e.stopPropagation();
              onPressDown?.();
            }
          : undefined
      }
      onPointerUp={interactive ? () => onPressUp?.() : undefined}
      onPointerLeave={interactive ? () => onPressUp?.() : undefined}
    >
      {/* Dark Lower Switch Body */}
      <mesh position={[0, 0.065, 0]} castShadow raycast={interactive ? undefined : NO_RAYCAST}>
        <boxGeometry args={[0.42, 0.13, 0.34]} />
        <meshStandardMaterial color="#1C2026" roughness={0.48} />
      </mesh>
      {/* Brushed Metallic Top Retainer Plate */}
      <mesh position={[0, 0.145, 0]} raycast={interactive ? undefined : NO_RAYCAST}>
        <boxGeometry args={[0.38, 0.036, 0.3]} />
        <meshStandardMaterial color="#D0D8E0" metalness={0.92} roughness={0.22} />
      </mesh>
      {/* 4 Metallic Solder Legs */}
      {[
        [-0.23, -0.11],
        [-0.23, 0.11],
        [0.23, -0.11],
        [0.23, 0.11],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.025, lz]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.08, 0.04, 0.055]} />
          <meshStandardMaterial color="#D4DCE4" metalness={0.92} roughness={0.2} />
        </mesh>
      ))}
      {/* Tactile Circular Plunger Cap */}
      <mesh
        position={[0, pressed ? 0.18 : 0.22, 0]}
        castShadow
        raycast={interactive ? undefined : NO_RAYCAST}
      >
        <cylinderGeometry args={[0.115, 0.125, 0.11, 16]} />
        <meshStandardMaterial color={capColor} roughness={0.34} metalness={0.08} />
      </mesh>
    </group>
  );
});

// ==================== GOLD PLATED MOUNTING HOLES ====================

export const MountingHoles3D = memo(function MountingHoles3D({
  holes,
  radius = 0.16,
}: {
  holes: Array<[number, number]>;
  radius?: number;
}) {
  return (
    <group>
      {holes.map(([hx, hz], i) => (
        <group key={i} position={[hx, 0.005, hz]}>
          {/* ENIG Gold Annular Ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <ringGeometry args={[radius * 0.72, radius * 1.18, 20]} />
            <meshStandardMaterial color="#DFBE68" metalness={0.92} roughness={0.24} />
          </mesh>
          {/* Dark Drilled Through-Hole */}
          <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <circleGeometry args={[radius * 0.72, 20]} />
            <meshStandardMaterial color="#0A1014" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
});

// ==================== SHARED CANVAS PBR SILKSCREEN & VIA HELPERS ====================

export function drawFr4GridAndVias(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vias: Array<[number, number]>,
  widthMm: number,
  depthMm: number,
  drillColor = '#0A1C20',
) {
  // Subtle FR4 fiberglass micro-grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Gold ENIG plated vias
  for (const [vxMm, vyMm] of vias) {
    const vx = (vxMm / widthMm) * w;
    const vy = (vyMm / depthMm) * h;
    ctx.fillStyle = '#DFBE68';
    ctx.beginPath();
    ctx.arc(vx, vy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = drillColor;
    ctx.beginPath();
    ctx.arc(vx, vy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawArduinoInfinityBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r = 28,
) {
  ctx.save();
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = r * 0.18;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = r * 0.14;
  ctx.beginPath();
  ctx.arc(cx - r * 0.37, cy, r * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + r * 0.37, cy, r * 0.32, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `700 ${Math.round(r * 0.48)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('-', cx - r * 0.37, cy + 1);
  ctx.fillText('+', cx + r * 0.37, cy + 1);
  ctx.restore();
}

// ==================== EDGY TACTILE SIDE-LABELED FEMALE PIN HEADER STRIP ====================

export interface HeaderPinLabelItem {
  label: string;
  category: 'digital' | 'pwm' | 'analog' | 'power' | 'ground' | 'control' | 'comms';
}

function getPinAccentColor(cat: HeaderPinLabelItem['category']): string {
  switch (cat) {
    case 'power': return '#F87171';
    case 'ground': return '#94A3B8';
    case 'analog': return '#38BDF8';
    case 'pwm': return '#FBBF24';
    case 'comms': return '#34D399';
    case 'control': return '#C084FC';
    default: return '#E2E8F0';
  }
}

/**
 * High-contrast side-wall texture printed directly on the vertical black header wall
 * (like authentic Italian Arduino Rev3 headers!) with molded segment grooves + color ticks!
 */
function createHeaderSideWallTexture(
  labels: HeaderPinLabelItem[],
  flipOrder: boolean,
  labelsKey: string,
): THREE.CanvasTexture {
  const cacheKey = `${flipOrder ? 'B' : 'F'}|${labelsKey}`;
  const cached = headerWallTexCache.get(cacheKey);
  if (cached) return cached;

  const count = Math.max(1, labels.length);
  const cellW = 72;
  const w = count * cellW;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep machined satin-matte black injection polymer
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#262C34');
  grad.addColorStop(0.14, '#171B21');
  grad.addColorStop(0.86, '#12151A');
  grad.addColorStop(1, '#0C0E12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp top chamfered bevel edge line
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(0, 0, w, 5);

  const ordered = flipOrder ? [...labels].reverse() : labels;

  ordered.forEach((item, idx) => {
    const x0 = idx * cellW;
    const cx = x0 + cellW / 2;

    // Molded vertical segment flute groove between every 2.54mm pin socket!
    if (idx > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(x0 - 2, 8, 4, h - 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(x0 + 2, 8, 2, h - 14);
    }

    // Color-coded top hardware category micro-bar
    ctx.fillStyle = getPinAccentColor(item.category);
    ctx.fillRect(x0 + 12, 11, cellW - 24, 9);

    // Bold, super-legible vertical white silkscreen pin name right on the black header wall!
    ctx.save();
    ctx.translate(cx, h * 0.58);
    ctx.rotate(-Math.PI / 2);
    const text = item.label.slice(0, 5);
    const fs = text.length >= 4 ? 30 : text.length === 3 ? 34 : 38;
    ctx.font = `800 ${fs}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  headerWallTexCache.set(cacheKey, tex);
  return tex;
}

/**
 * Edgy, Tactile, Machined 2.54mm Female Pin Header Strip with:
 * - Side-printed bold white pin labels on BOTH vertical walls (readable from normal ISO view!)
 * - Molded injection-plastic segment grooves between every pin
 * - Chamfered beveled top rim
 * - Instanced dark funneled sockets + gleaming recessed gold/brass internal leaf contacts!
 */
export const DetailedHeaderStrip3D = memo(function DetailedHeaderStrip3D({
  x,
  z,
  height = 0.85,
  width = 0.26,
  pitch = 0.254,
  labels,
  vertical = false,
  dual = false,
}: {
  x: number;
  z: number;
  height?: number;
  width?: number;
  pitch?: number;
  labels: HeaderPinLabelItem[];
  vertical?: boolean;
  dual?: boolean;
}) {
  const count = Math.max(1, labels.length);
  const span = count * pitch + 0.04;
  const labelsKey = labels.map((l) => `${l.label}:${l.category}`).join('|');
  const frontTex = useMemo(() => createHeaderSideWallTexture(labels, false, labelsKey), [labelsKey]);
  const backTex = useMemo(() => createHeaderSideWallTexture(labels, true, labelsKey), [labelsKey]);

  const wellsRef = useRef<THREE.InstancedMesh>(null);
  const brassRef = useRef<THREE.InstancedMesh>(null);
  const rimsRef = useRef<THREE.InstancedMesh>(null);

  const pinCount = dual ? count * 2 : count;

  useEffect(() => {
    const dummy = new THREE.Object3D();
    let idx = 0;
    const rows = dual ? [-0.127, 0.127] : [0];
    for (const rOff of rows) {
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * pitch;
        if (wellsRef.current) {
          dummy.position.set(offset, height / 2 + 0.008, rOff);
          dummy.updateMatrix();
          wellsRef.current.setMatrixAt(idx, dummy.matrix);
        }
        if (brassRef.current) {
          dummy.position.set(offset, height / 2 + 0.005, rOff);
          dummy.updateMatrix();
          brassRef.current.setMatrixAt(idx, dummy.matrix);
        }
        if (rimsRef.current) {
          dummy.position.set(offset, height / 2 + 0.003, rOff);
          dummy.updateMatrix();
          rimsRef.current.setMatrixAt(idx, dummy.matrix);
        }
        idx++;
      }
    }
    if (wellsRef.current) wellsRef.current.instanceMatrix.needsUpdate = true;
    if (brassRef.current) brassRef.current.instanceMatrix.needsUpdate = true;
    if (rimsRef.current) rimsRef.current.instanceMatrix.needsUpdate = true;
  }, [count, pitch, height, dual]);

  const actualWidth = dual ? 0.52 : width;

  return (
    <group
      position={[x, height / 2, z]}
      rotation={[0, vertical ? -Math.PI / 2 : 0, 0]}
    >
      {/* Machined Matte-Black Header Core */}
      <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[span, height, actualWidth]} />
        <meshStandardMaterial color="#171B21" roughness={0.44} metalness={0.14} />
      </mesh>

      {/* Crisp Chamfered Top Bevel Cap */}
      <mesh position={[0, height / 2 - 0.015, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[span - 0.025, 0.036, actualWidth - 0.025]} />
        <meshStandardMaterial color="#272E37" roughness={0.34} metalness={0.18} />
      </mesh>

      {/* Front (+Z) Printed Side-Wall Pin Labels & Molded Flutes */}
      <mesh position={[0, 0, actualWidth / 2 + 0.002]} raycast={NO_RAYCAST}>
        <planeGeometry args={[span - 0.01, height - 0.02]} />
        <meshStandardMaterial map={frontTex} roughness={0.46} metalness={0.08} />
      </mesh>

      {/* Back (-Z) Printed Side-Wall Pin Labels & Molded Flutes */}
      <mesh
        position={[0, 0, -actualWidth / 2 - 0.002]}
        rotation={[0, Math.PI, 0]}
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[span - 0.01, height - 0.02]} />
        <meshStandardMaterial map={backTex} roughness={0.46} metalness={0.08} />
      </mesh>

      {/* Instanced Socket Chamfer Rims (1 draw call) */}
      <instancedMesh ref={rimsRef} args={[undefined, undefined, pinCount]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.165, 0.012, 0.165]} />
        <meshStandardMaterial color="#343D48" roughness={0.3} metalness={0.25} />
      </instancedMesh>

      {/* Instanced Deep Recessed Dark Socket Wells (1 draw call) */}
      <instancedMesh ref={wellsRef} args={[undefined, undefined, pinCount]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.115, 0.015, 0.115]} />
        <meshStandardMaterial color="#050709" roughness={0.92} />
      </instancedMesh>

      {/* Instanced Recessed Brass/Gold Internal Leaf Contact Glints (1 draw call) */}
      <instancedMesh ref={brassRef} args={[undefined, undefined, pinCount]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.042, 0.022, 0.085]} />
        <meshStandardMaterial color="#D9B45A" metalness={0.92} roughness={0.22} />
      </instancedMesh>
    </group>
  );
});

// ==================== SCULPTED INDUSTRIAL DC 2.1MM BARREL JACK ====================

export const SculptedDcJack3D = memo(function SculptedDcJack3D({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.54, z]}>
      <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[1.44, 1.06, 0.9]} />
        <meshStandardMaterial color="#1D2127" roughness={0.36} metalness={0.14} />
      </mesh>
      <mesh position={[-0.72, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.37, 0.37, 0.12, 20]} />
        <meshStandardMaterial color="#252B33" roughness={0.34} metalness={0.14} />
      </mesh>
      <mesh position={[-0.76, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.29, 0.29, 0.08, 18]} />
        <meshStandardMaterial color="#080A0C" roughness={0.9} />
      </mesh>
      <mesh position={[-0.66, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} raycast={NO_RAYCAST}>
        <cylinderGeometry args={[0.095, 0.095, 0.38, 14]} />
        <meshStandardMaterial color="#E2EAF2" metalness={0.94} roughness={0.16} />
      </mesh>
      <mesh position={[0.22, 0.54, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.88, 0.036, 0.72]} />
        <meshStandardMaterial color="#2B323C" roughness={0.34} />
      </mesh>
      <mesh position={[0.74, -0.42, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.14, 0.16, 0.34]} />
        <meshStandardMaterial color="#D8E0E8" metalness={0.92} roughness={0.2} />
      </mesh>
    </group>
  );
});

// ==================== DETAILED STAMPED METALLIC USB PORT ====================

export const DetailedUsbPort3D = memo(function DetailedUsbPort3D({
  x,
  z,
  kind,
}: {
  x: number;
  z: number;
  kind: 'usb-b' | 'usb-c' | 'micro-usb' | 'mini-usb';
}) {
  if (kind === 'usb-b') {
    return (
      <group position={[x, 0.54, z]}>
        <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
          <boxGeometry args={[1.62, 1.08, 1.22]} />
          <meshStandardMaterial color="#E4EBF2" metalness={0.86} roughness={0.2} />
        </mesh>
        <mesh position={[0.15, 0.545, -0.28]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.92, 0.024, 0.1]} />
          <meshStandardMaterial color="#C8D2DC" metalness={0.9} roughness={0.16} />
        </mesh>
        <mesh position={[0.15, 0.545, 0.28]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.92, 0.024, 0.1]} />
          <meshStandardMaterial color="#C8D2DC" metalness={0.9} roughness={0.16} />
        </mesh>
        <mesh position={[-0.81, 0, 0]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.055, 1.15, 1.29]} />
          <meshStandardMaterial color="#EFF4F9" metalness={0.9} roughness={0.16} />
        </mesh>
      </group>
    );
  }
  const dims: [number, number, number] =
    kind === 'usb-c' ? [0.88, 0.34, 0.86] : kind === 'mini-usb' ? [0.92, 0.36, 0.78] : [0.74, 0.32, 0.78];
  return (
    <group position={[x, dims[1] / 2 + 0.02, z]}>
      <mesh castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={dims} />
        <meshStandardMaterial color="#DFE7EF" metalness={0.86} roughness={0.18} />
      </mesh>
      {/* Top Stamped Retention Dimples */}
      <mesh position={[0.05, dims[1] / 2 + 0.006, -dims[2] * 0.22]} raycast={NO_RAYCAST}>
        <boxGeometry args={[dims[0] * 0.45, 0.014, 0.07]} />
        <meshStandardMaterial color="#BAC4CE" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0.05, dims[1] / 2 + 0.006, dims[2] * 0.22]} raycast={NO_RAYCAST}>
        <boxGeometry args={[dims[0] * 0.45, 0.014, 0.07]} />
        <meshStandardMaterial color="#BAC4CE" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Recessed Dark Front Port Opening */}
      <mesh position={[-dims[0] / 2 - 0.004, 0, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[0.03, dims[1] * 0.56, dims[2] * 0.74]} />
        <meshStandardMaterial color="#0A0D10" roughness={0.92} />
      </mesh>
    </group>
  );
});
