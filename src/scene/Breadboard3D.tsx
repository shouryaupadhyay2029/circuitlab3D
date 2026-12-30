import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  BB_BOARD_POS,
  BB_DEPTH_MM,
  BB_HEIGHT_MM,
  BB_ROW_Z_MM,
  BB_SCALE,
  BB_TOP_Y,
  BB_WIDTH_MM,
  BREADBOARD_HOLES,
  BREADBOARD_HOLE_MAP,
  bbColToLocalX,
  findNearestBreadboardHole,
  type BreadboardRowKey,
} from '../components-sdk/breadboard';

const NO_RAYCAST = () => null;

let cachedBreadboardTopTex: THREE.CanvasTexture | null = null;

/** Procedural 1536px top-surface breadboard label texture (+ / - rails, 1..30, a..j) */
function createBreadboardTopTexture(): THREE.CanvasTexture {
  if (cachedBreadboardTopTex) return cachedBreadboardTopTex;
  const w = 1536;
  const h = Math.round((BB_DEPTH_MM / BB_WIDTH_MM) * w);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const pxX = (localXWorld: number) => ((localXWorld / (BB_WIDTH_MM * BB_SCALE)) + 0.5) * w;
  const pxY = (localZMm: number) => ((localZMm / BB_DEPTH_MM) + 0.5) * h;

  // Warm matte ABS off-white breadboard chassis
  ctx.fillStyle = '#F2F0EB';
  ctx.fillRect(0, 0, w, h);

  // Subtle molded perimeter groove
  ctx.strokeStyle = 'rgba(20, 24, 28, 0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Top & Bottom Red (+) and Blue (-) power rail lines
  const drawRailStripe = (zMm: number, color: string, sign: '+' | '−') => {
    const y = pxY(zMm);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pxX(bbColToLocalX(1.2)), y);
    ctx.lineTo(pxX(bbColToLocalX(29.8)), y);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sign, pxX(bbColToLocalX(0.2)), y);
    ctx.fillText(sign, pxX(bbColToLocalX(30.8)), y);
  };

  drawRailStripe(-25.6, '#2563EB', '−');
  drawRailStripe(-18.8, '#DC2626', '+');
  drawRailStripe(18.8, '#DC2626', '+');
  drawRailStripe(25.6, '#2563EB', '−');

  // Subtle rail separator grooves
  ctx.strokeStyle = 'rgba(20, 24, 28, 0.10)';
  ctx.lineWidth = 2;
  for (const sepMm of [-17.2, 17.2]) {
    ctx.beginPath();
    ctx.moveTo(16, pxY(sepMm));
    ctx.lineTo(w - 16, pxY(sepMm));
    ctx.stroke();
  }

  // Center DIP channel trench shading
  const trenchTop = pxY(-2.0);
  const trenchBot = pxY(2.0);
  const tGrad = ctx.createLinearGradient(0, trenchTop, 0, trenchBot);
  tGrad.addColorStop(0, '#DCD9D0');
  tGrad.addColorStop(0.5, '#E7E4DC');
  tGrad.addColorStop(1, '#DCD9D0');
  ctx.fillStyle = tGrad;
  ctx.fillRect(18, trenchTop, w - 36, trenchBot - trenchTop);

  // Column numbers 1..30 (every 5th bolded, plus 1)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let col = 1; col <= 30; col++) {
    if (col === 1 || col % 5 === 0) {
      const x = pxX(bbColToLocalX(col));
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillStyle = '#4B5563';
      ctx.fillText(String(col), x, pxY(-16.1));
      ctx.fillText(String(col), x, pxY(16.1));
    }
  }

  // Row letters a..e and f..j on left & right margins
  const rows: BreadboardRowKey[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#5B6470';
  for (const r of rows) {
    const y = pxY(BB_ROW_Z_MM[r]);
    ctx.fillText(r.toUpperCase(), pxX(bbColToLocalX(-0.15)), y);
    ctx.fillText(r.toUpperCase(), pxX(bbColToLocalX(31.15)), y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedBreadboardTopTex = tex;
  return tex;
}

interface Breadboard3DProps {
  wireMode: boolean;
  placeMode:
    | 'none'
    | 'led'
    | 'resistor'
    | 'button'
    | 'potentiometer'
    | 'ldr'
    | 'pir'
    | 'ultrasonic'
    | 'dht22'
    | 'mq2'
    | 'mpu6050'
    | 'soil'
    | 'sound'
    | 'ir'
    | 'bmp280'
    | 'servo'
    | 'buzzer'
    | 'relay'
    | 'oled'
    | 'sevenseg'
    | 'neopixel';
  hoveredEndpointId: string | null;
  pendingWireId: string | null;
  onHoverHole: (holeId: string | null) => void;
  onClickHole: (holeId: string) => void;
}

export const Breadboard3D = memo(function Breadboard3D({
  wireMode,
  placeMode,
  hoveredEndpointId,
  pendingWireId,
  onHoverHole,
  onClickHole,
}: Breadboard3DProps) {
  const holesMeshRef = useRef<THREE.InstancedMesh>(null);
  const lastHoveredIdRef = useRef<string | null>(null);
  const topTex = useMemo(() => createBreadboardTopTexture(), []);

  const width = BB_WIDTH_MM * BB_SCALE;
  const depth = BB_DEPTH_MM * BB_SCALE;
  const height = BB_HEIGHT_MM * BB_SCALE;

  // Populate ALL 400 tie-point sockets in 1 single GPU InstancedMesh!
  useEffect(() => {
    if (!holesMeshRef.current) return;
    const dummy = new THREE.Object3D();
    BREADBOARD_HOLES.forEach((hole, idx) => {
      dummy.position.set(hole.localPos[0], BB_TOP_Y - 0.004, hole.localPos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      holesMeshRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    holesMeshRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  // Compute electrically connected bus highlight dots when hovering any breadboard hole!
  const hoveredHole = hoveredEndpointId?.startsWith('BB:')
    ? BREADBOARD_HOLE_MAP.get(hoveredEndpointId) ?? null
    : null;
  const pendingHole = pendingWireId?.startsWith('BB:')
    ? BREADBOARD_HOLE_MAP.get(pendingWireId) ?? null
    : null;

  const connectedBusHoles = useMemo(() => {
    if (!hoveredHole) return [];
    return BREADBOARD_HOLES.filter((h) => h.netId === hoveredHole.netId);
  }, [hoveredHole]);

  // Single lightweight highlight bar spanning the entire hovered electrically connected bus (5-hole strip or full rail)
  const hoveredBusBar = useMemo(() => {
    if (!hoveredHole || connectedBusHoles.length < 2) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const h of connectedBusHoles) {
      if (h.localPos[0] < minX) minX = h.localPos[0];
      if (h.localPos[0] > maxX) maxX = h.localPos[0];
      if (h.localPos[2] < minZ) minZ = h.localPos[2];
      if (h.localPos[2] > maxZ) maxZ = h.localPos[2];
    }
    const isRail = hoveredHole.row.startsWith('top') || hoveredHole.row.startsWith('bot');
    const pad = isRail ? 0.14 : 0.11;
    const isPlus = hoveredHole.row.endsWith('+');
    const isMinus = hoveredHole.row.endsWith('-');
    return {
      cx: (minX + maxX) / 2,
      cz: (minZ + maxZ) / 2,
      w: Math.max(0.2, maxX - minX + pad * 2),
      d: Math.max(0.2, maxZ - minZ + pad * 2),
      color: isPlus ? '#EF4444' : isMinus ? '#3B82F6' : '#22E57A',
    };
  }, [hoveredHole, connectedBusHoles]);

  const interactive = wireMode || placeMode !== 'none';

  return (
    <group position={BB_BOARD_POS}>
      {/* Main Matte Off-White ABS Breadboard Body */}
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow raycast={NO_RAYCAST}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#EAE7DF" roughness={0.58} metalness={0.02} />
      </mesh>

      {/* Recessed Center DIP Channel Trim */}
      <mesh position={[0, height - 0.015, 0]} raycast={NO_RAYCAST}>
        <boxGeometry args={[width - 0.16, 0.04, 0.34]} />
        <meshStandardMaterial color="#D5D2C8" roughness={0.65} />
      </mesh>

      {/* Crisp Printed Top Face */}
      <mesh
        position={[0, height + 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[width - 0.04, depth - 0.04]} />
        <meshStandardMaterial map={topTex} roughness={0.54} metalness={0.02} />
      </mesh>

      {/* Side Interlocking Dovetail Tabs (authentic MB-102 look) */}
      {[-2.4, 2.4].map((xOff) => (
        <mesh key={xOff} position={[xOff, height / 2, depth / 2 + 0.04]} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.42, height - 0.12, 0.08]} />
          <meshStandardMaterial color="#E5E2D9" roughness={0.58} />
        </mesh>
      ))}

      {/* Single-Batch GPU Instanced 400 Tie-Point Sockets (1 Draw Call!) */}
      <instancedMesh
        ref={holesMeshRef}
        args={[undefined, undefined, BREADBOARD_HOLES.length]}
        raycast={NO_RAYCAST}
      >
        <boxGeometry args={[0.095, 0.014, 0.095]} />
        <meshStandardMaterial color="#181B1F" roughness={0.85} />
      </instancedMesh>

      {/* Single Invisible O(1) Mathematical Snap Plane (ZERO 400-mesh raycast overhead, ZERO flicker!) */}
      <mesh
        position={[0, BB_TOP_Y + 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e) => {
          e.stopPropagation();
          const nearest = findNearestBreadboardHole(e.point.x, e.point.z, 0.2);
          const nextId = nearest ? nearest.id : null;
          if (nextId !== lastHoveredIdRef.current) {
            lastHoveredIdRef.current = nextId;
            onHoverHole(nextId);
            document.body.style.cursor = nearest
              ? interactive
                ? 'crosshair'
                : 'pointer'
              : 'auto';
          }
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          if (lastHoveredIdRef.current !== null) {
            lastHoveredIdRef.current = null;
            onHoverHole(null);
          }
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          const nearest = findNearestBreadboardHole(e.point.x, e.point.z, 0.22);
          if (nearest) onClickHole(nearest.id);
        }}
      >
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Single-mesh crisp luminous strip bar highlighting the exact connected column or power rail */}
      {hoveredBusBar && (
        <mesh
          position={[hoveredBusBar.cx, BB_TOP_Y + 0.011, hoveredBusBar.cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <planeGeometry args={[hoveredBusBar.w, hoveredBusBar.d]} />
          <meshBasicMaterial
            color={hoveredBusBar.color}
            transparent
            opacity={0.26}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Highlight all electrically connected holes in the hovered bus strip! */}
      {connectedBusHoles.map((h) => {
        const isPrimary = hoveredHole?.id === h.id;
        return (
          <mesh
            key={h.id}
            position={[h.localPos[0], BB_TOP_Y + 0.018, h.localPos[2]]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NO_RAYCAST}
          >
            <ringGeometry args={[isPrimary ? 0.068 : 0.048, isPrimary ? 0.12 : 0.082, 16]} />
            <meshBasicMaterial
              color={
                isPrimary
                  ? placeMode !== 'none'
                    ? '#E85D2A'
                    : '#22E57A'
                  : hoveredBusBar?.color ?? '#38BDF8'
              }
              transparent
              opacity={isPrimary ? 0.98 : 0.62}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        );
      })}

      {/* Pending wire start ring if starting on breadboard */}
      {pendingHole && (
        <mesh
          position={[pendingHole.localPos[0], BB_TOP_Y + 0.024, pendingHole.localPos[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NO_RAYCAST}
        >
          <ringGeometry args={[0.075, 0.13, 20]} />
          <meshBasicMaterial color="#38BDF8" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
});
