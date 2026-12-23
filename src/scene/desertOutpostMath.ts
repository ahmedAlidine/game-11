import { fallujahHeightAt, getFallujahSpawn } from './fallujahMapMath';

export type GameMapId = 'map2';

export interface MapMetadata {
  id: GameMapId;
  nameAr: string;
  nameEn: string;
  shortLabelAr: string;
  descriptionAr: string;
  spawn: { x: number; z: number; yaw: number };
}

export const GAME_MAPS: Record<GameMapId, MapMetadata> = {
  map2: {
    id: 'map2',
    nameAr: 'الفلوجة - Squad (5×5 كم)',
    nameEn: 'Fallujah - Squad Edition (5x5 km)',
    shortLabelAr: 'الفلوجة',
    descriptionAr: '5×5 كم: طريق ميشيغان، جامع الرشيد، برج المياه، عمارات شاهقة، فلل كبيرة، 6 حدائق وأكثر من 1000 تفصيل',
    spawn: getFallujahSpawn(),
  },
};

// Exact 1000m x 1000m Basra rural battlefield dimensions (X, Z: -500..+500)
export const DESERT_OUTPOST_SIZE = 1000;
export const DESERT_OUTPOST_HALF = DESERT_OUTPOST_SIZE * 0.5;
export const DESERT_PLAYABLE_LIMIT = 485;

// Hydrology: winding 35m main river around X=150 + 3 intersecting 8m irrigation canals
export const DESERT_WATER_SURFACE_Y = -0.55;
export const DESERT_RIVER_WIDTH = 35;
export const DESERT_CANAL_WIDTH = 8;
export const DESERT_CANAL_DEPTH_M = -1.8;
export const DESERT_CANAL_BERM_HEIGHT_M = 0.6;
export const DESERT_BRIDGE_DECK_Y = 0.95;

// Atmospheric fog & mobile view-distance constants
export const DESERT_FOG_COLOR = '#C9B99F';
export const DESERT_FOG_DENSITY = 0.0022;
export const DESERT_CAMERA_FAR = 550;
export const DESERT_FOG_NEAR = 140;
export const DESERT_FOG_FAR = 520;

// Road, wall & CQB architectural constants
export const DESERT_ROAD_OFFSET_Y = 0.05;
export const DESERT_MAIN_ROAD_WIDTH = 5;
export const DESERT_SIDEWALK_HEIGHT = 0.15;
export const DESERT_SIDEWALK_WIDTH = 1.2;
export const DESERT_WALL_HEIGHT = 2.2;
export const DESERT_WALL_THICKNESS = 0.4;
export const DESERT_SANDBAG_HEIGHT = 1.1;
export const DESERT_FLOOR_HEIGHT = 3.8;
export const DESERT_BUILDING_WALL_T = 0.3;
export const DESERT_PARAPET_HEIGHT = 0.9;
export const DESERT_DOOR_WIDTH = 1.2;
export const DESERT_DOOR_HEIGHT = 2.2;
export const DESERT_WINDOW_WIDTH = 1.4;
export const DESERT_WINDOW_HEIGHT = 1.2;
export const DESERT_WINDOW_SILL_Y = 1.0;
export const DESERT_STAIR_WIDTH = 1.1;
export const DESERT_COLLISION_RANGE_M = 15.0;
export const DESERT_AUTO_STEP_MAX_M = 0.45;

// Quadcopter attack drone constants (preserved untouched)
export const QUAD_DRONE_RADIUS_M = 0.35;
export const QUAD_DRONE_LAUNCH_HEIGHT_M = 1.5;
export const QUAD_DRONE_MAX_RANGE_M = 280;
export const QUAD_DRONE_BATTERY_SEC = 90;
export const QUAD_DRONE_BLAST_RADIUS_M = 12;
export const QUAD_DRONE_FULL_DAMAGE_RADIUS_M = 4;
export const QUAD_DRONE_MAX_DAMAGE = 100;
export const SECONDARY_COOKOFF_DELAY_SEC = 0.8;
export const DRONE_RETURN_DELAY_SEC = 0.5;
export const SPEED_OF_SOUND_MS = 343;

export interface Aabb3 {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface WalkableSlab {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  slopeAxis?: 'none' | 'x' | 'z';
}

export interface DesertBridgeSpec {
  id: number;
  kind: 'river' | 'canal';
  axis: 'x' | 'z';
  cx: number;
  cz: number;
  spanLength: number;
  deckWidth: number;
  rampLength: number;
  deckY: number;
}

export interface DesertCanalSpec {
  id: string;
  axis: 'x' | 'z';
  /** Fixed coordinate center along the perpendicular axis (Z for E-W canals, X for N-S canal). */
  coord: number;
  start: number;
  end: number;
  width: number;
}

export interface DesertTruckState {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  cookOffPending: boolean;
  cookOffTimer: number;
  smokeActive: boolean;
}

export interface DesertSpawnPoint {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;
}

/**
 * 3 intersecting irrigation canals (8m wide, -1.8m deep, +0.6m raised defensive berms on both banks).
 */
export const DESERT_CANALS: ReadonlyArray<DesertCanalSpec> = [
  // Canal A: Northern E-W canal linking west orchards across the main river
  { id: 'canal_north', axis: 'x', coord: -135, start: -390, end: 460, width: DESERT_CANAL_WIDTH },
  // Canal B: Southern E-W canal linking southern palm groves across the main river
  { id: 'canal_south', axis: 'x', coord: 120, start: -390, end: 460, width: DESERT_CANAL_WIDTH },
  // Canal C: Western N-S intersecting feeder canal crossing Canals A & B
  { id: 'canal_west_ns', axis: 'z', coord: -85, start: -330, end: 330, width: DESERT_CANAL_WIDTH },
];

/**
 * Safe squad & enemy spawn points aligned to checkpoints and rural compounds.
 */
export const DESERT_SPAWN_POINTS: ReadonlyArray<DesertSpawnPoint> = [
  { id: 'central_road', label: 'Mid Checkpoint', x: -38, z: -8, yaw: -Math.PI * 0.5 },
  { id: 'west_compound', label: 'West Compound', x: -165, z: -8, yaw: -Math.PI * 0.5 },
  { id: 'east_bank', label: 'East River Bank', x: 235, z: -8, yaw: Math.PI * 0.5 },
  { id: 'north_orchard', label: 'North Orchard', x: 25, z: -205, yaw: Math.PI },
  { id: 'south_orchard', label: 'South Orchard', x: 25, z: 185, yaw: 0 },
];

/**
 * Center X of the 35m-wide gently winding main river flowing North-South around X = 150.
 */
export function desertRiverCenterX(z: number): number {
  return 150 + Math.sin(z * 0.0085) * 18 + Math.cos(z * 0.0042) * 9;
}

/**
 * Center Z of the primary northern irrigation canal (kept for compatibility).
 */
export function desertCanalCenterZ(_x: number): number {
  return -135;
}

/**
 * Legacy alias mapped to the main river centerline.
 */
export function desertWadiCenterX(z: number): number {
  return desertRiverCenterX(z);
}

/**
 * Exact 5 bridges: 1 main river bridge (40m x 10m) + 4 canal bridges (12m x 6m).
 */
export const DESERT_BRIDGES: DesertBridgeSpec[] = [
  // Main River Bridge (40m length x 10m width) along the primary E-W dirt road (Z = -8)
  {
    id: 1,
    kind: 'river',
    axis: 'x',
    cx: desertRiverCenterX(-8),
    cz: -8,
    spanLength: 40,
    deckWidth: 10,
    rampLength: 10,
    deckY: DESERT_BRIDGE_DECK_Y,
  },
  // Canal Bridge 1: North canal western orchard crossing
  {
    id: 2,
    kind: 'canal',
    axis: 'z',
    cx: -210,
    cz: -135,
    spanLength: 12,
    deckWidth: 6,
    rampLength: 7,
    deckY: DESERT_BRIDGE_DECK_Y - 0.15,
  },
  // Canal Bridge 2: North canal central crossing
  {
    id: 3,
    kind: 'canal',
    axis: 'z',
    cx: 25,
    cz: -135,
    spanLength: 12,
    deckWidth: 6,
    rampLength: 7,
    deckY: DESERT_BRIDGE_DECK_Y - 0.15,
  },
  // Canal Bridge 3: South canal western orchard crossing
  {
    id: 4,
    kind: 'canal',
    axis: 'z',
    cx: -210,
    cz: 120,
    spanLength: 12,
    deckWidth: 6,
    rampLength: 7,
    deckY: DESERT_BRIDGE_DECK_Y - 0.15,
  },
  // Canal Bridge 4: Western N-S feeder canal crossing along the main E-W road (Z = -8)
  {
    id: 5,
    kind: 'canal',
    axis: 'x',
    cx: -85,
    cz: -8,
    spanLength: 12,
    deckWidth: 6,
    rampLength: 7,
    deckY: DESERT_BRIDGE_DECK_Y - 0.15,
  },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance from the nearest point on a bridge deck footprint.
 * Used to flatten raised berms cleanly under bridge ramps.
 */
function bridgeBermClearFactor(x: number, z: number): number {
  let factor = 1;
  for (let i = 0; i < DESERT_BRIDGES.length; i++) {
    const b = DESERT_BRIDGES[i];
    const halfX = (b.axis === 'x' ? b.spanLength + b.rampLength * 2 : b.deckWidth) * 0.5 + 3;
    const halfZ = (b.axis === 'z' ? b.spanLength + b.rampLength * 2 : b.deckWidth) * 0.5 + 3;
    const dx = Math.max(0, Math.abs(x - b.cx) - halfX + 2);
    const dz = Math.max(0, Math.abs(z - b.cz) - halfZ + 2);
    const d = Math.hypot(dx, dz);
    if (d < 6) {
      factor = Math.min(factor, smoothstep(0.5, 5.5, d));
    }
  }
  return factor;
}

/**
 * Returns true if (x, z) lies inside the main river or any of the 3 irrigation canals.
 */
export function isInDesertWater(x: number, z: number): boolean {
  const rx = desertRiverCenterX(z);
  if (Math.abs(x - rx) < DESERT_RIVER_WIDTH * 0.5 + 1.5) return true;
  for (let i = 0; i < DESERT_CANALS.length; i++) {
    const c = DESERT_CANALS[i];
    if (c.axis === 'x') {
      if (x >= c.start && x <= c.end && Math.abs(z - c.coord) < c.width * 0.5 + 0.8) {
        return true;
      }
    } else {
      if (z >= c.start && z <= c.end && Math.abs(x - c.coord) < c.width * 0.5 + 0.8) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns distance to nearest river or canal water edge (0 if inside water).
 * Used for dense riverbank reed/cattail placement (Y <= 0.3m).
 */
export function distanceToDesertWaterEdge(x: number, z: number): number {
  const rx = desertRiverCenterX(z);
  let best = Math.max(0, Math.abs(x - rx) - DESERT_RIVER_WIDTH * 0.5);
  for (let i = 0; i < DESERT_CANALS.length; i++) {
    const c = DESERT_CANALS[i];
    if (c.axis === 'x') {
      if (x >= c.start - 2 && x <= c.end + 2) {
        best = Math.min(best, Math.max(0, Math.abs(z - c.coord) - c.width * 0.5));
      }
    } else {
      if (z >= c.start - 2 && z <= c.end + 2) {
        best = Math.min(best, Math.max(0, Math.abs(x - c.coord) - c.width * 0.5));
      }
    }
  }
  return best;
}

/**
 * Deterministic heightfield for the 1000m x 1000m Basra Rural Agricultural map:
 * - Mostly flat alluvial farmland (y = 0) so mud houses, compounds & checkpoints sit flush.
 * - Winding 35m main river around X = 150 (bed at -2.6m).
 * - 3 intersecting 8m irrigation canals (bed at -1.8m) with +0.6m raised defensive berms on both banks.
 * - Low subtle alluvial berms along the far perimeter (|X| or |Z| > 430).
 */
export function desertOutpostHeightAt(x: number, z: number): number {
  return fallujahHeightAt(x, z);
}

export function legacyDesertOutpostHeightAt(x: number, z: number): number {
  // 1. Main winding river (35m wide around X = 150)
  const riverX = desertRiverCenterX(z);
  const distToRiver = Math.abs(x - riverX);
  const riverHalf = DESERT_RIVER_WIDTH * 0.5;
  let waterCut = 0;
  let bermHeight = 0;

  if (distToRiver < riverHalf + 8) {
    const riverT = 1 - smoothstep(riverHalf - 3.5, riverHalf + 3.5, distToRiver);
    waterCut = Math.min(waterCut, -2.6 * riverT);
    // Slight raised natural river levee (+0.5m) outside banks
    const levee =
      smoothstep(riverHalf + 1.0, riverHalf + 3.5, distToRiver) *
      (1 - smoothstep(riverHalf + 4.5, riverHalf + 8.0, distToRiver));
    bermHeight = Math.max(bermHeight, levee * 0.5);
  }

  // 2. Three intersecting 8m irrigation canals (-1.8m depth, +0.6m raised berms on both sides)
  for (let i = 0; i < DESERT_CANALS.length; i++) {
    const c = DESERT_CANALS[i];
    let alongDist = 0;
    let perpDist = 0;
    if (c.axis === 'x') {
      alongDist = x < c.start ? c.start - x : x > c.end ? x - c.end : 0;
      perpDist = Math.abs(z - c.coord);
    } else {
      alongDist = z < c.start ? c.start - z : z > c.end ? z - c.end : 0;
      perpDist = Math.abs(x - c.coord);
    }
    if (alongDist > 6 || perpDist > c.width * 0.5 + 7) continue;

    const endFade = 1 - smoothstep(0, 6, alongDist);
    const halfW = c.width * 0.5;
    const cutT = 1 - smoothstep(halfW - 1.4, halfW + 1.4, perpDist);
    waterCut = Math.min(waterCut, DESERT_CANAL_DEPTH_M * cutT * endFade);

    // +0.6m defensive earthen berm framing each bank
    const bankBerm =
      smoothstep(halfW + 0.4, halfW + 2.2, perpDist) *
      (1 - smoothstep(halfW + 3.2, halfW + 6.5, perpDist));
    bermHeight = Math.max(bermHeight, bankBerm * DESERT_CANAL_BERM_HEIGHT_M * endFade);
  }

  // Open water channel always takes priority over berms
  if (waterCut < -0.05) {
    return waterCut;
  }

  // Smoothly lower berms beneath bridge ramps so soldiers & vehicles cross cleanly
  const bermClear = bridgeBermClearFactor(x, z);
  const rawBerm = bermHeight * bermClear;

  // Completely flat farmland perimeter (no mountains or ridges) so Map 2 blends seamlessly into the 14km horizon
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const micro = (Math.sin(x * 0.018) * Math.cos(z * 0.016)) * 0.06 * smoothstep(20, 90, edgeDist);

  return Math.max(0, rawBerm + Math.max(0, micro));
}

/**
 * Spatial hash grid for O(1) lightweight nearby collider lookups on mobile.
 */
export interface SpatialColliderGrid {
  cellSize: number;
  buckets: Map<string, Aabb3[]>;
  query: (x: number, z: number, range: number) => Aabb3[];
}

export function buildSpatialColliderGrid(
  colliders: ReadonlyArray<Aabb3>,
  cellSize = 24
): SpatialColliderGrid {
  const buckets = new Map<string, Aabb3[]>();
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const minCx = Math.floor(b.minX / cellSize);
    const maxCx = Math.floor(b.maxX / cellSize);
    const minCz = Math.floor(b.minZ / cellSize);
    const maxCz = Math.floor(b.maxZ / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        let arr = buckets.get(key);
        if (!arr) {
          arr = [];
          buckets.set(key, arr);
        }
        arr.push(b);
      }
    }
  }

  return {
    cellSize,
    buckets,
    query: (x: number, z: number, range: number): Aabb3[] => {
      const seen = new Set<Aabb3>();
      const out: Aabb3[] = [];
      const minCx = Math.floor((x - range) / cellSize);
      const maxCx = Math.floor((x + range) / cellSize);
      const minCz = Math.floor((z - range) / cellSize);
      const maxCz = Math.floor((z + range) / cellSize);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const arr = buckets.get(`${cx},${cz}`);
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const b = arr[i];
            if (!seen.has(b)) {
              seen.add(b);
              out.push(b);
            }
          }
        }
      }
      return out;
    },
  };
}

/**
 * Computes spherical blast damage (100 full damage within 4m, linear falloff to 0 at 12m).
 */
export function computeBlastDamage(
  distanceMeters: number,
  maxDamage = QUAD_DRONE_MAX_DAMAGE,
  innerRadius = QUAD_DRONE_FULL_DAMAGE_RADIUS_M,
  outerRadius = QUAD_DRONE_BLAST_RADIUS_M
): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return 0;
  if (distanceMeters <= innerRadius) return maxDamage;
  if (distanceMeters >= outerRadius) return 0;
  const t = (distanceMeters - innerRadius) / Math.max(0.0001, outerRadius - innerRadius);
  return Math.round(maxDamage * (1 - t));
}

/**
 * Computes FPV radio signal percent (100% near operator, 0% at max range).
 */
export function computeDroneSignalPct(
  distanceMeters: number,
  maxRangeMeters = QUAD_DRONE_MAX_RANGE_M
): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 100;
  if (distanceMeters >= maxRangeMeters) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - distanceMeters / maxRangeMeters) * 100)));
}

/**
 * Returns 0..1 visual static interference intensity when signal falls below 25%.
 */
export function computeSignalStaticLevel(signalPct: number): number {
  if (signalPct >= 25) return 0;
  return Math.max(0, Math.min(1, (25 - signalPct) / 25));
}

/**
 * Speed-of-sound acoustic delay in seconds (distance / 343 m/s).
 */
export function computeSoundDelaySec(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 0;
  return Math.min(1.6, distanceMeters / SPEED_OF_SOUND_MS);
}

/**
 * Smooth explosion audio attenuation factor based on distance from the soldier.
 */
export function computeExplosionAudioGain(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 1;
  const refDist = 14;
  return Math.max(0.04, Math.min(1, refDist / (refDist + distanceMeters * 0.42)));
}

/**
 * Tests if a sphere intersects an AABB.
 */
export function sphereIntersectsAabb(
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  box: Aabb3
): boolean {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestY = Math.max(box.minY, Math.min(cy, box.maxY));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const dz = cz - closestZ;
  return dx * dx + dy * dy + dz * dz < radius * radius;
}

function soldierOverlapsAabb(
  x: number,
  footY: number,
  z: number,
  radius: number,
  soldierHeight: number,
  box: Aabb3,
  autoStepMax: number
): boolean {
  if (box.maxY <= footY + autoStepMax) return false;
  if (box.minY >= footY + soldierHeight) return false;
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

/**
 * Smooth X/Z separated wall sliding against nearby AABBs (within filterRange, e.g. 15m).
 */
export function resolveSoldierWallSlide(
  prevX: number,
  prevZ: number,
  desiredX: number,
  desiredZ: number,
  footY: number,
  radius: number,
  soldierHeight: number,
  colliders: ReadonlyArray<Aabb3>,
  filterRange = DESERT_COLLISION_RANGE_M,
  autoStepMax = DESERT_AUTO_STEP_MAX_M
): { x: number; z: number } {
  const nearby: Aabb3[] = [];
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const halfSpan = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.5 + filterRange;
    if (Math.abs(prevX - cx) > halfSpan || Math.abs(prevZ - cz) > halfSpan) continue;
    nearby.push(b);
  }

  let outX = desiredX;
  let outZ = prevZ;

  for (let i = 0; i < nearby.length; i++) {
    if (soldierOverlapsAabb(outX, footY, outZ, radius, soldierHeight, nearby[i], autoStepMax)) {
      outX = prevX;
      break;
    }
  }

  outZ = desiredZ;
  for (let i = 0; i < nearby.length; i++) {
    if (soldierOverlapsAabb(outX, footY, outZ, radius, soldierHeight, nearby[i], autoStepMax)) {
      outZ = prevZ;
      break;
    }
  }

  for (let i = 0; i < nearby.length; i++) {
    const b = nearby[i];
    if (b.maxY <= footY + autoStepMax || b.minY >= footY + soldierHeight) continue;
    const closestX = Math.max(b.minX, Math.min(outX, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(outZ, b.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = radius - d;
      outX += (dx / d) * push;
      outZ += (dz / d) * push;
    }
  }

  return { x: outX, z: outZ };
}

/**
 * Downward surface sampling across terrain, sidewalks, bridge decks/ramps, floors, and roofs.
 */
export function sampleDesertWalkableY(
  x: number,
  z: number,
  footY: number,
  slabs: ReadonlyArray<WalkableSlab>,
  autoStepMax = DESERT_AUTO_STEP_MAX_M,
  baseHeightFn: (px: number, pz: number) => number = desertOutpostHeightAt
): number {
  let bestY = baseHeightFn(x, z);
  const maxReachY = footY + autoStepMax + 0.08;

  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    let sy = s.yStart;
    if (s.slopeAxis === 'z') {
      const len = Math.max(0.0001, s.maxZ - s.minZ);
      const t = Math.max(0, Math.min(1, (z - s.minZ) / len));
      sy = s.yStart + (s.yEnd - s.yStart) * t;
    } else if (s.slopeAxis === 'x') {
      const len = Math.max(0.0001, s.maxX - s.minX);
      const t = Math.max(0, Math.min(1, (x - s.minX) / len));
      sy = s.yStart + (s.yEnd - s.yStart) * t;
    }
    if (sy <= maxReachY && sy > bestY) {
      bestY = sy;
    }
  }
  return bestY;
}
