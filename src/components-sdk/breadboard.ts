/**
 * Half-Size 400-Tie-Point Solderless Breadboard (83.0 mm x 55.0 mm)
 * 1 Three.js world unit = 10 mm.
 * Positioned parallel to the Arduino Uno R3 on the ESD workbench mat.
 */

export const UNO_BOARD_POS: [number, number, number] = [-0.2, 0, -2.95];
export const BB_BOARD_POS: [number, number, number] = [0.0, 0, 3.05];

export const BB_WIDTH_MM = 83.0;
export const BB_DEPTH_MM = 55.0;
export const BB_HEIGHT_MM = 8.5; // 0.85 world units (matches Uno female header height!)
export const BB_SCALE = 0.1;
export const BB_PITCH = 0.254; // 2.54mm standard 0.1" pitch

export type BreadboardRowKey =
  | 'top+'
  | 'top-'
  | 'a'
  | 'b'
  | 'c'
  | 'd'
  | 'e'
  | 'f'
  | 'g'
  | 'h'
  | 'i'
  | 'j'
  | 'bot+'
  | 'bot-';

export interface BreadboardHole {
  id: string; // e.g., "BB:a12", "BB:top+5"
  netId: string; // Electrical bus ID: "NET_BB:TOP_PLUS", "NET_BB:T_12", "NET_BB:B_12"
  row: BreadboardRowKey;
  col: number; // 1..30 for terminal strips, 1..25 for power rails
  /** Local position relative to breadboard center (Y = top surface) */
  localPos: [number, number, number];
  /** World-space position on the ESD mat */
  worldPos: [number, number, number];
  label: string;
}

// Row Z offsets in mm from breadboard center (-27.5 to +27.5)
export const BB_ROW_Z_MM: Record<BreadboardRowKey, number> = {
  'top-': -23.5,
  'top+': -20.96,
  a: -13.97,
  b: -11.43,
  c: -8.89,
  d: -6.35,
  e: -3.81,
  f: 3.81,
  g: 6.35,
  h: 8.89,
  i: 11.43,
  j: 13.97,
  'bot+': 20.96,
  'bot-': 23.5,
};

export const BB_TOP_Y = BB_HEIGHT_MM * BB_SCALE + 0.01; // 0.86 world units

/** Column X in mm relative to breadboard center (30 columns, 1..30) */
export function bbColToLocalX(col: number): number {
  return ((col - 15.5) * 2.54) * BB_SCALE;
}

/** Power rail hole index (1..25, grouped in 5 blocks of 5 with 1-pitch gaps) */
const RAIL_COLS: number[] = [];
for (let g = 0; g < 5; g++) {
  for (let k = 0; k < 5; k++) {
    // 5 groups of 5 holes centered across the 30-column span
    RAIL_COLS.push(2 + g * 6 + k);
  }
}

export function getBreadboardNetId(row: BreadboardRowKey, col: number): string {
  if (row === 'top+') return 'NET_BB:TOP_PLUS';
  if (row === 'top-') return 'NET_BB:TOP_MINUS';
  if (row === 'bot+') return 'NET_BB:BOT_PLUS';
  if (row === 'bot-') return 'NET_BB:BOT_MINUS';
  if (row === 'a' || row === 'b' || row === 'c' || row === 'd' || row === 'e') {
    return `NET_BB:T_${col}`;
  }
  return `NET_BB:B_${col}`;
}

export function buildBreadboardHoles(): BreadboardHole[] {
  const holes: BreadboardHole[] = [];

  // Power rails (4 rails x 25 holes = 100 holes)
  const railRows: BreadboardRowKey[] = ['top-', 'top+', 'bot+', 'bot-'];
  for (const row of railRows) {
    const lz = BB_ROW_Z_MM[row] * BB_SCALE;
    RAIL_COLS.forEach((gridCol, idx) => {
      const col = idx + 1;
      const lx = bbColToLocalX(gridCol);
      const id = `BB:${row}:${col}`;
      holes.push({
        id,
        netId: getBreadboardNetId(row, col),
        row,
        col,
        localPos: [lx, BB_TOP_Y, lz],
        worldPos: [BB_BOARD_POS[0] + lx, BB_TOP_Y, BB_BOARD_POS[2] + lz],
        label: `Rail ${row.toUpperCase()} #${col}`,
      });
    });
  }

  // Main terminal strips (10 rows a..j x 30 cols = 300 holes)
  const mainRows: BreadboardRowKey[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  for (const row of mainRows) {
    const lz = BB_ROW_Z_MM[row] * BB_SCALE;
    for (let col = 1; col <= 30; col++) {
      const lx = bbColToLocalX(col);
      const id = `BB:${row}${col}`;
      holes.push({
        id,
        netId: getBreadboardNetId(row, col),
        row,
        col,
        localPos: [lx, BB_TOP_Y, lz],
        worldPos: [BB_BOARD_POS[0] + lx, BB_TOP_Y, BB_BOARD_POS[2] + lz],
        label: `Row ${row.toUpperCase()}${col}`,
      });
    }
  }

  return holes;
}

export const BREADBOARD_HOLES: BreadboardHole[] = buildBreadboardHoles();
export const BREADBOARD_HOLE_MAP = new Map<string, BreadboardHole>(
  BREADBOARD_HOLES.map((h) => [h.id, h]),
);

/** O(1) nearest breadboard hole lookup from a world-space point (zero per-hole raycasting!) */
export function findNearestBreadboardHole(worldX: number, worldZ: number, maxDist = 0.22): BreadboardHole | null {
  let best: BreadboardHole | null = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < BREADBOARD_HOLES.length; i++) {
    const h = BREADBOARD_HOLES[i];
    const dx = h.worldPos[0] - worldX;
    const dz = h.worldPos[2] - worldZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = h;
    }
  }
  return best;
}
