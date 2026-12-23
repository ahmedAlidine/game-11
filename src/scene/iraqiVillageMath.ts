/**
 * Pure deterministic math & spatial engine for Map 2: Iraqi Rural Village (1000m x 1000m).
 *
 * Implements:
 * - Sinusoidal winding main dirt roads (8m) & alleys (4.5m):
 *     X(t) = A * sin(w1 * t) + B * cos(w2 * t),  Z(t) = t
 * - Parallel winding ring & branch canals with automatic bridge crossings
 * - 500 unique single-story procedural Iraqi rural houses (L, U, rectangular + parapet,
 *   courtyard walls, iron gates, rooftop rooms "بيتونة", corrugated tin sheds "چينكو")
 * - 1,200 date palms placed in outer groves, along canal banks & inside select courtyards
 * - Ultra-fast O(1) spatial hash grid covering all house walls, courtyard walls & palm trunks
 *
 * Zero Three.js imports so it runs directly inside Node.js unit tests.
 */

export const VILLAGE_SIZE = 1000;
export const VILLAGE_HALF = VILLAGE_SIZE * 0.5;
export const VILLAGE_PLAYABLE_LIMIT = 485;

export const VILLAGE_HOUSE_COUNT = 500;
export const VILLAGE_PALM_COUNT = 1800;
export const VILLAGE_TREE_COUNT = 950;
export const VILLAGE_SHRUB_COUNT = 1200;

export const VILLAGE_MAIN_ROAD_WIDTH = 8.0;
export const VILLAGE_ALLEY_WIDTH = 4.5;
export const VILLAGE_ROAD_CLEARANCE_M = 3.0;
export const VILLAGE_WALL_HEIGHT = 2.2;
export const VILLAGE_PARAPET_HEIGHT = 0.7;
export const VILLAGE_WATER_Y = -0.45;
export const VILLAGE_CANAL_BED_Y = -2.1;
export const VILLAGE_BRIDGE_DECK_Y = 0.55;

export const VILLAGE_WALL_COLORS = [
  '#D4B895', // طيني فاتح (Light clay)
  '#C8A984', // رملي دافئ (Warm sand)
  '#B5ADA3', // إسمنتي باهت (Faded cement)
  '#C29B70', // طابوقي ترابي (Earthen brick)
] as const;

export const VILLAGE_ROOF_COLOR = '#A89882';
export const VILLAGE_TIN_COLOR = '#7D868C';
export const VILLAGE_DOOR_COLOR = '#4A321F';
export const VILLAGE_WINDOW_COLOR = '#2B3A42';
export const VILLAGE_GROUND_COLOR = '#C4A47C';
export const VILLAGE_ROAD_COLOR = '#A98963';
export const VILLAGE_GRASS_COLOR = '#4E6E3A';
export const VILLAGE_WATER_COLOR = '#2E5A44';
export const VILLAGE_PALM_TRUNK_COLOR = '#5C4033';
export const VILLAGE_PALM_FROND_COLORS = ['#3B5E2B', '#2A471D'] as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface VillageRoadSpec {
  id: string;
  kind: 'main' | 'alley';
  width: number;
  points: Vec2[];
  samples: Array<{ x: number; z: number; tx: number; tz: number }>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface VillageCanalSpec {
  id: string;
  kind: 'river' | 'ring' | 'branch';
  width: number;
  closed: boolean;
  points: Vec2[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface VillageBridgeSpec {
  id: number;
  kind: 'concrete' | 'wood';
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  deckY: number;
  rampLength: number;
}

export interface VillagePlotSpec {
  cx: number;
  cz: number;
  w: number;
  d: number;
  yaw: number;
  shade: number; // 0..1 slight green variation
}

export type VillageHouseArchetype =
  | 'courtyard_L'
  | 'courtyard_U'
  | 'rect_roofroom'
  | 'rect_tin_shed'
  | 'rect_compound';

export interface VillageHouseBox {
  /** Local center relative to house origin before yaw rotation */
  lx: number;
  lz: number;
  w: number;
  d: number;
  baseY: number;
  h: number;
  kind: 'wall' | 'roof' | 'parapet' | 'tin' | 'door' | 'window' | 'courtyard_wall' | 'gate';
  solid: boolean;
  colorIndex?: number;
}

export interface VillageHouseSpec {
  id: number;
  x: number;
  z: number;
  yaw: number;
  width: number; // 8..16m
  depth: number; // 8..15m
  height: number; // 3.2..4.5m
  parapetHeight: number; // 0.7m
  archetype: VillageHouseArchetype;
  wallColorHex: string;
  wallColorIndex: number;
  hasCourtyard: boolean;
  hasTinShed: boolean;
  hasRoofRoom: boolean;
  /** World-space bounding circle radius for fast non-overlap checks */
  boundRadius: number;
  /** World-space solid wall OBBs derived from archetype */
  colliders: VillageObbCollider[];
  /** Optional local courtyard interior anchor for placing a palm inside the حوش */
  courtyardPalmLocal?: Vec2;
}

export interface VillagePalmSpec {
  id: number;
  x: number;
  y: number;
  z: number;
  height: number; // 6..13m
  trunkRadius: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  frondColorIndex: 0 | 1;
  inCourtyard: boolean;
}

export interface VillageTreeSpec {
  id: number;
  species: 'realisticTree' | 'tree1' | 'tree2';
  x: number;
  y: number;
  z: number;
  height: number; // 4.5..8.5m
  trunkRadius: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  tintIndex: number;
}

export interface VillageShrubSpec {
  id: number;
  species: 'fern1' | 'fern2';
  x: number;
  y: number;
  z: number;
  height: number; // 0.95..2.15m
  yaw: number;
  leanX: number;
  leanZ: number;
  tintIndex: number;
}

export interface VillageObbCollider {
  id: number;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  minY: number;
  maxY: number;
  cos: number; // cos(-yaw) for world -> local
  sin: number; // sin(-yaw) for world -> local
}

export interface VillagePalmCollider {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface VillageWalkableSlab {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  slopeAxis?: 'none' | 'x' | 'z';
}

export interface VillageRayHit {
  t: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface VillageSpatialGrid {
  cellSize: number;
  obbs: VillageObbCollider[];
  palms: VillagePalmCollider[];
  queryObbs: (x: number, z: number, range: number) => VillageObbCollider[];
  queryPalms: (x: number, z: number, range: number) => VillagePalmCollider[];
  queryAabbs: (x: number, z: number, range: number) => Array<{
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  }>;
  slideCircle: (
    x: number,
    z: number,
    footY: number,
    radius: number,
    entityHeight?: number
  ) => { x: number; z: number; collided: boolean };
  raycastSegment: (
    p0x: number,
    p0y: number,
    p0z: number,
    p1x: number,
    p1y: number,
    p1z: number
  ) => VillageRayHit | null;
}

export interface IraqiVillageLayout {
  roads: VillageRoadSpec[];
  canals: VillageCanalSpec[];
  bridges: VillageBridgeSpec[];
  plots: VillagePlotSpec[];
  houses: VillageHouseSpec[];
  palms: VillagePalmSpec[];
  trees: VillageTreeSpec[];
  shrubs: VillageShrubSpec[];
  walkableSlabs: VillageWalkableSlab[];
  spatialGrid: VillageSpatialGrid;
  spawn: { x: number; z: number; yaw: number };
}

export function createVillageRng(seedInit = 20260717): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Core sinusoidal curve requested by the user:
 *   X(t) = A * sin(w1 * t) + B * cos(w2 * t),  Z(t) = t
 * Optionally offset and rotated by `angle` radians in the XZ plane.
 */
export function evalSinusoidalCurve(
  t: number,
  a: number,
  w1: number,
  b: number,
  w2: number,
  offsetX = 0,
  offsetZ = 0,
  angle = 0,
  phase = 0
): Vec2 {
  const lx = a * Math.sin(w1 * t + phase) + b * Math.cos(w2 * t + phase * 0.7);
  const lz = t;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: offsetX + lx * c - lz * s,
    z: offsetZ + lx * s + lz * c,
  };
}

function buildPolylineBounds(pts: Vec2[], pad: number) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

function buildRoadSpec(
  id: string,
  kind: 'main' | 'alley',
  width: number,
  points: Vec2[]
): VillageRoadSpec {
  const samples: Array<{ x: number; z: number; tx: number; tz: number }> = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    samples.push({ x: points[i].x, z: points[i].z, tx: dx / len, tz: dz / len });
  }
  const b = buildPolylineBounds(points, width + 6);
  return { id, kind, width, points, samples, ...b };
}

function makeSinusoidalRoad(
  id: string,
  kind: 'main' | 'alley',
  width: number,
  tMin: number,
  tMax: number,
  step: number,
  a: number,
  w1: number,
  b: number,
  w2: number,
  offsetX: number,
  offsetZ: number,
  angle: number,
  phase = 0
): VillageRoadSpec {
  const pts: Vec2[] = [];
  for (let t = tMin; t <= tMax + 0.001; t += step) {
    const tc = Math.min(t, tMax);
    pts.push(evalSinusoidalCurve(tc, a, w1, b, w2, offsetX, offsetZ, angle, phase));
  }
  return buildRoadSpec(id, kind, width, pts);
}

function makeRingRoad(
  id: string,
  kind: 'main' | 'alley',
  width: number,
  baseRadius: number,
  amp1: number,
  freq1: number,
  amp2: number,
  freq2: number,
  phase = 0
): VillageRoadSpec {
  const pts: Vec2[] = [];
  const segs = 96;
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const r = baseRadius + amp1 * Math.sin(freq1 * th + phase) + amp2 * Math.cos(freq2 * th);
    pts.push({ x: Math.cos(th) * r, z: Math.sin(th) * r });
  }
  return buildRoadSpec(id, kind, width, pts);
}

function buildCanalSpec(
  id: string,
  kind: 'river' | 'ring' | 'branch',
  width: number,
  closed: boolean,
  points: Vec2[]
): VillageCanalSpec {
  const b = buildPolylineBounds(points, width + 10);
  return { id, kind, width, closed, points, ...b };
}

/**
 * Generates the exact road & canal network inspired by the reference aerial photo:
 * - Central village ringed by a sinuous canal (radius ~260m) + broad river channel on the NE/E edge
 * - Branching sinusoidal canals cutting lightly into the village quarters
 * - 3 wide (8m) main dirt roads traversing the center & crossing the canals on bridges
 * - Curved ring & branching secondary alleys (4.5m) creating organic neighborhoods
 */
function generateNetwork(): {
  roads: VillageRoadSpec[];
  canals: VillageCanalSpec[];
  bridges: VillageBridgeSpec[];
  spawn: { x: number; z: number; yaw: number };
} {
  // --- Canals (Sinusoidal Ring + Broad River + Branch Canals) ---
  const ringPts: Vec2[] = [];
  const ringSegs = 72;
  for (let i = 0; i <= ringSegs; i++) {
    const th = (i / ringSegs) * Math.PI * 2;
    const r =
      300 +
      16 * Math.sin(3 * th + 0.45) +
      10 * Math.cos(2 * th - 0.3) +
      5 * Math.sin(5 * th);
    ringPts.push({ x: Math.cos(th) * r, z: Math.sin(th) * r });
  }
  const ringCanal = buildCanalSpec('canal_ring', 'ring', 13.5, true, ringPts);

  // Broad river flowing from NE (+490, -490) curving past the village ring (+340, -180)
  const riverPts: Vec2[] = [];
  for (let t = -495; t <= 495; t += 16) {
    const p = evalSinusoidalCurve(t, 28, 0.0068, 16, 0.011, 392, 0, 0.24, 0.6);
    if (Math.abs(p.x) <= 502 && Math.abs(p.z) <= 502) {
      riverPts.push(p);
    }
  }
  const mainRiver = buildCanalSpec('river_east', 'river', 28.0, false, riverPts);

  // Northern branch canal penetrating toward the central plaza (like the photo's upper inlet!)
  const branchNorthPts: Vec2[] = [];
  for (let t = -490; t <= -36; t += 10) {
    branchNorthPts.push(evalSinusoidalCurve(t, 12, 0.018, 7, 0.031, -24, 0, 0.14, 0.4));
  }
  const branchNorth = buildCanalSpec('canal_branch_n', 'branch', 9.0, false, branchNorthPts);

  // Western branch canal slicing across the outer grove into the ring canal
  const branchWestPts: Vec2[] = [];
  for (let t = -495; t <= -155; t += 10) {
    branchWestPts.push(evalSinusoidalCurve(t, 11, 0.016, 6, 0.029, 0, -52, Math.PI * 0.5 + 0.12, 1.1));
  }
  const branchWest = buildCanalSpec('canal_branch_w', 'branch', 8.5, false, branchWestPts);

  // Southern feeder ditch running SE out of the ring canal
  const branchSouthPts: Vec2[] = [];
  for (let t = 250; t <= 495; t += 10) {
    branchSouthPts.push(evalSinusoidalCurve(t, 10, 0.02, 5, 0.034, 82, 0, -0.35, 0.8));
  }
  const branchSouth = buildCanalSpec('canal_branch_s', 'branch', 8.5, false, branchSouthPts);

  // Rivers and canals disabled — continuous flat dry terrain with no water channels or bridges
  void ringCanal;
  void mainRiver;
  void branchNorth;
  void branchWest;
  void branchSouth;
  const canals: VillageCanalSpec[] = [];

  // --- Main Winding Dirt Roads (8m wide) using X(t) = A*sin(w1*t) + B*cos(w2*t) ---
  const mainRoad1 = makeSinusoidalRoad(
    'main_ns',
    'main',
    VILLAGE_MAIN_ROAD_WIDTH,
    -485,
    485,
    12,
    13,
    0.0085,
    8,
    0.014,
    0,
    0,
    0.08,
    0.2
  );
  const mainRoad2 = makeSinusoidalRoad(
    'main_ew',
    'main',
    VILLAGE_MAIN_ROAD_WIDTH,
    -485,
    485,
    12,
    12,
    0.0082,
    7,
    0.015,
    0,
    0,
    Math.PI * 0.5 - 0.1,
    1.1
  );
  const mainRoad3 = makeSinusoidalRoad(
    'main_diag',
    'main',
    VILLAGE_MAIN_ROAD_WIDTH,
    -470,
    470,
    12,
    11,
    0.009,
    6,
    0.016,
    -8,
    6,
    Math.PI * 0.25 + 0.12,
    2.0
  );
  const mainRoad4 = makeSinusoidalRoad(
    'main_diag2',
    'main',
    VILLAGE_MAIN_ROAD_WIDTH,
    -470,
    470,
    12,
    10,
    0.0095,
    6,
    0.017,
    10,
    -4,
    -Math.PI * 0.25 - 0.08,
    0.5
  );

  // --- Secondary Winding Alleys (4.5m wide): organic concentric village rings + cross alleys ---
  const alleyRingInner = makeRingRoad('alley_ring_1', 'alley', VILLAGE_ALLEY_WIDTH, 82, 6, 3, 4, 2, 0.3);
  const alleyRingMid = makeRingRoad('alley_ring_2', 'alley', VILLAGE_ALLEY_WIDTH, 146, 9, 3, 6, 2, 1.2);
  const alleyRingOuter = makeRingRoad('alley_ring_3', 'alley', VILLAGE_ALLEY_WIDTH, 210, 11, 3, 7, 2, 0.7);
  const alleyRingRim = makeRingRoad('alley_ring_4', 'alley', VILLAGE_ALLEY_WIDTH, 268, 13, 3, 8, 2, 0.45);

  const alleyCross1 = makeSinusoidalRoad(
    'alley_n1',
    'alley',
    VILLAGE_ALLEY_WIDTH,
    -235,
    235,
    10,
    8,
    0.014,
    4,
    0.025,
    0,
    -102,
    Math.PI * 0.5 + 0.05,
    0.4
  );
  const alleyCross2 = makeSinusoidalRoad(
    'alley_s1',
    'alley',
    VILLAGE_ALLEY_WIDTH,
    -235,
    235,
    10,
    8,
    0.014,
    4,
    0.024,
    0,
    102,
    Math.PI * 0.5 - 0.06,
    1.7
  );
  const alleyCross3 = makeSinusoidalRoad(
    'alley_w1',
    'alley',
    VILLAGE_ALLEY_WIDTH,
    -235,
    235,
    10,
    7,
    0.015,
    4,
    0.026,
    -106,
    0,
    0.05,
    2.1
  );
  const alleyCross4 = makeSinusoidalRoad(
    'alley_e1',
    'alley',
    VILLAGE_ALLEY_WIDTH,
    -235,
    235,
    10,
    7,
    0.015,
    4,
    0.026,
    106,
    0,
    -0.06,
    0.9
  );

  const roads = [
    mainRoad1,
    mainRoad2,
    mainRoad3,
    mainRoad4,
    alleyRingInner,
    alleyRingMid,
    alleyRingOuter,
    alleyRingRim,
    alleyCross1,
    alleyCross2,
    alleyCross3,
    alleyCross4,
  ];

  // --- Detect EVERY Road x Canal intersection and spawn wooden/concrete bridges ---
  const bridges: VillageBridgeSpec[] = [];
  let bridgeId = 1;

  for (let rIdx = 0; rIdx < roads.length; rIdx++) {
    const road = roads[rIdx];
    for (let cIdx = 0; cIdx < canals.length; cIdx++) {
      const canal = canals[cIdx];
      // Skip ring alleys outside main canal
      if (road.maxX < canal.minX || road.minX > canal.maxX || road.maxZ < canal.minZ || road.minZ > canal.maxZ) {
        continue;
      }
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        for (let j = 0; j < canal.points.length - 1; j++) {
          const c = canal.points[j];
          const d = canal.points[j + 1];
          const hit = intersectSegments2D(a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z);
          if (!hit) continue;
          if (Math.abs(hit.x) > 468 || Math.abs(hit.z) > 468) continue;

          // Deduplicate nearby bridge crossings (< 20m)
          let tooClose = false;
          for (let k = 0; k < bridges.length; k++) {
            if (Math.hypot(bridges[k].x - hit.x, bridges[k].z - hit.z) < 20) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;

          const rdx = b.x - a.x;
          const rdz = b.z - a.z;
          const yaw = Math.atan2(rdx, rdz); // local +Z runs along the road
          const spanLen = canal.width + 8.5;
          bridges.push({
            id: bridgeId++,
            kind: road.kind === 'main' || canal.kind === 'river' ? 'concrete' : 'wood',
            x: hit.x,
            z: hit.z,
            yaw,
            length: spanLen,
            width: road.kind === 'main' ? road.width + 1.2 : road.width + 1.0,
            deckY: VILLAGE_BRIDGE_DECK_Y,
            rampLength: 6.5,
          });
        }
      }
    }
  }

  // Safe spawn directly on main_ew near village center, clear of houses & canal
  const sp = mainRoad2.samples[Math.floor(mainRoad2.samples.length * 0.5)];
  const spawn = {
    x: sp.x - 16,
    z: sp.z + 2,
    yaw: Math.atan2(-sp.tx, -sp.tz),
  };

  return { roads, canals, bridges, spawn };
}

function intersectSegments2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): Vec2 | null {
  const rx = bx - ax;
  const rz = bz - az;
  const sx = dx - cx;
  const sz = dz - cz;
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = cx - ax;
  const qpz = cz - az;
  const t = (qpx * sz - qpz * sx) / denom;
  const u = (qpx * rz - qpz * rx) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: ax + rx * t, z: az + rz * t };
  }
  return null;
}

function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; t: number; cx: number; cz: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0, cx: ax, cz: az };
  }
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t, cx, cz };
}

function distanceToPolyline(
  x: number,
  z: number,
  pts: Vec2[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  earlyPad = Infinity
): { dist: number; tx: number; tz: number } {
  if (
    earlyPad < Infinity &&
    (x < minX - earlyPad || x > maxX + earlyPad || z < minZ - earlyPad || z > maxZ + earlyPad)
  ) {
    return { dist: Infinity, tx: 1, tz: 0 };
  }
  let best = Infinity;
  let btx = 1;
  let btz = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const res = distToSegment2D(x, z, a.x, a.z, b.x, b.z);
    if (res.dist < best) {
      best = res.dist;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      btx = (b.x - a.x) / len;
      btz = (b.z - a.z) / len;
    }
  }
  return { dist: best, tx: btx, tz: btz };
}

// Singleton generated network so terrain heightfield queries are instant & match rendered meshes 1:1
let _cachedNetwork: ReturnType<typeof generateNetwork> | null = null;
export function getVillageNetwork() {
  if (!_cachedNetwork) {
    _cachedNetwork = generateNetwork();
  }
  return _cachedNetwork;
}

export function getVillageSpawn() {
  return getVillageNetwork().spawn;
}

/**
 * Signed distance to the nearest canal/river edge (<= 0 inside water).
 */
export function distanceToVillageWaterEdge(x: number, z: number): number {
  const { canals } = getVillageNetwork();
  let best = Infinity;
  for (let i = 0; i < canals.length; i++) {
    const c = canals[i];
    const halfW = c.width * 0.5;
    if (x < c.minX - 60 || x > c.maxX + 60 || z < c.minZ - 60 || z > c.maxZ + 60) {
      continue;
    }
    const d = distanceToPolyline(x, z, c.points, c.minX, c.maxX, c.minZ, c.maxZ).dist;
    const edge = d - halfW;
    if (edge < best) best = edge;
  }
  return best;
}

export function isInVillageWater(x: number, z: number, pad = 0): boolean {
  return distanceToVillageWaterEdge(x, z) <= pad;
}

function bridgeClearFactor(x: number, z: number): number {
  const { bridges } = getVillageNetwork();
  let f = 1;
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const dx = x - b.x;
    const dz = z - b.z;
    const r = Math.max(b.length, b.width) * 0.55 + b.rampLength;
    if (dx * dx + dz * dz > r * r) continue;
    const d = Math.hypot(dx, dz);
    f = Math.min(f, smoothstep(b.width * 0.6, r, d));
  }
  return f;
}

/**
 * Deterministic terrain heightfield for the 1000m x 1000m Iraqi village:
 * - Village interior flat at y = 0 for flush house courtyards & smooth combat
 * - Sinuous canals & east river carved down to -2.1m with subtle grassy banks (+0.32m)
 * - Outer agricultural fields flat with gentle organic micro-undulation
 */
export function iraqiVillageHeightAt(x: number, z: number): number {
  const { canals } = getVillageNetwork();
  let waterCut = 0;
  let bankRise = 0;

  for (let i = 0; i < canals.length; i++) {
    const c = canals[i];
    const halfW = c.width * 0.5;
    if (
      x < c.minX - 6 ||
      x > c.maxX + 6 ||
      z < c.minZ - 6 ||
      z > c.maxZ + 6
    ) {
      continue;
    }
    const d = distanceToPolyline(x, z, c.points, c.minX, c.maxX, c.minZ, c.maxZ, 8).dist;
    if (d > halfW + 7.5) continue;

    const bedDepth = c.kind === 'river' ? -2.4 : VILLAGE_CANAL_BED_Y;
    const cutT = 1 - smoothstep(halfW - 2.2, halfW + 1.8, d);
    waterCut = Math.min(waterCut, bedDepth * cutT);

    const rise =
      smoothstep(halfW + 0.5, halfW + 2.8, d) *
      (1 - smoothstep(halfW + 3.8, halfW + 7.2, d));
    bankRise = Math.max(bankRise, rise * 0.34);
  }

  if (waterCut < -0.04) {
    return waterCut;
  }

  const berm = bankRise * bridgeClearFactor(x, z);
  const radial = Math.hypot(x, z);
  const micro = Math.sin(x * 0.017) * Math.cos(z * 0.015) * 0.05 * smoothstep(250, 340, radial);
  return Math.max(0, berm + Math.max(0, micro));
}

function makeObb(
  id: number,
  originX: number,
  originZ: number,
  yaw: number,
  lx: number,
  lz: number,
  w: number,
  d: number,
  minY: number,
  maxY: number
): VillageObbCollider {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    id,
    x: originX + lx * c + lz * s,
    z: originZ - lx * s + lz * c,
    halfW: w * 0.5,
    halfD: d * 0.5,
    minY,
    maxY,
    cos: Math.cos(-yaw),
    sin: Math.sin(-yaw),
  };
}

/**
 * Generates exact architectural parts + solid OBB colliders for one unique Iraqi village house.
 */
export function buildHouseParts(h: VillageHouseSpec): VillageHouseBox[] {
  const parts: VillageHouseBox[] = [];
  const W = h.width;
  const D = h.depth;
  const H = h.height;
  const P = h.parapetHeight;
  const wallT = 0.28;
  const cIdx = h.wallColorIndex;

  const pushRoom = (
    cx: number,
    cz: number,
    rw: number,
    rd: number,
    rh: number,
    hasParapet = true,
    baseY = 0
  ) => {
    // Solid building block
    parts.push({ lx: cx, lz: cz, w: rw, d: rd, baseY, h: rh, kind: 'wall', solid: true, colorIndex: cIdx });
    // Flat concrete/earth roof slab raised slightly above top face to avoid coplanar overlap
    const topY = baseY + rh;
    parts.push({ lx: cx, lz: cz, w: Math.max(0.4, rw - 0.18), d: Math.max(0.4, rd - 0.18), baseY: topY - 0.04, h: 0.12, kind: 'roof', solid: false });
    if (hasParapet) {
      // 0.7m roof parapet (ستارة) inset 0.03m from wall edge so outer faces never Z-fight
      const inset = 0.03;
      const pSpanW = Math.max(0.4, rw - inset * 2);
      const pSpanD = Math.max(0.4, rd - inset * 2 - wallT * 2);
      parts.push({ lx: cx, lz: cz - rd * 0.5 + inset + wallT * 0.5, w: pSpanW, d: wallT, baseY: topY + 0.01, h: P, kind: 'parapet', solid: false, colorIndex: cIdx });
      parts.push({ lx: cx, lz: cz + rd * 0.5 - inset - wallT * 0.5, w: pSpanW, d: wallT, baseY: topY + 0.01, h: P, kind: 'parapet', solid: false, colorIndex: cIdx });
      parts.push({ lx: cx - rw * 0.5 + inset + wallT * 0.5, lz: cz, w: wallT, d: pSpanD, baseY: topY + 0.01, h: P, kind: 'parapet', solid: false, colorIndex: cIdx });
      parts.push({ lx: cx + rw * 0.5 - inset - wallT * 0.5, lz: cz, w: wallT, d: pSpanD, baseY: topY + 0.01, h: P, kind: 'parapet', solid: false, colorIndex: cIdx });
    }
  };

  const pushOpeningsOnFront = (cx: number, czFront: number, spanW: number, rh: number) => {
    // Door (#4A321F) cleanly proud of wall face (back at +0.01, front at +0.12)
    const doorX = cx - spanW * 0.18;
    parts.push({ lx: doorX, lz: czFront + 0.065, w: 1.15, d: 0.11, baseY: 0, h: Math.min(2.15, rh - 0.4), kind: 'door', solid: false });
    // Windows (#2B3A42) cleanly proud of wall face
    if (spanW >= 5.5) {
      parts.push({ lx: cx + spanW * 0.22, lz: czFront + 0.065, w: 1.25, d: 0.11, baseY: 1.15, h: 1.05, kind: 'window', solid: false });
    }
    if (spanW >= 9.0) {
      parts.push({ lx: cx - spanW * 0.36, lz: czFront + 0.065, w: 1.05, d: 0.11, baseY: 1.2, h: 1.0, kind: 'window', solid: false });
    }
  };

  const pushCourtyardEnclosure = (yardW: number, _yardD: number, frontZ: number, backZ: number) => {
    const wt = 0.26;
    const ch = VILLAGE_WALL_HEIGHT;
    const inset = 0.04;
    const spanZ = Math.max(0.4, Math.abs(frontZ - backZ) - inset);
    const midZ = (frontZ + backZ) * 0.5 + inset * 0.5;
    // Left wall (slightly inset from main house outer plane to prevent Z-fighting)
    parts.push({ lx: -yardW * 0.5 + inset + wt * 0.5, lz: midZ, w: wt, d: spanZ, baseY: 0, h: ch, kind: 'courtyard_wall', solid: true, colorIndex: cIdx });
    // Right wall
    parts.push({ lx: yardW * 0.5 - inset - wt * 0.5, lz: midZ, w: wt, d: spanZ, baseY: 0, h: ch, kind: 'courtyard_wall', solid: true, colorIndex: cIdx });
    // Front wall split by iron gate (2.4m wide)
    const gateW = 2.4;
    const segW = Math.max(1.2, (yardW - inset * 2 - gateW) * 0.5);
    parts.push({ lx: -yardW * 0.5 + inset + segW * 0.5, lz: frontZ - wt * 0.5, w: segW, d: wt, baseY: 0, h: ch, kind: 'courtyard_wall', solid: true, colorIndex: cIdx });
    parts.push({ lx: yardW * 0.5 - inset - segW * 0.5, lz: frontZ - wt * 0.5, w: segW, d: wt, baseY: 0, h: ch, kind: 'courtyard_wall', solid: true, colorIndex: cIdx });
    // Recessed dark iron gate leaf inside opening (no overlap with side piers)
    parts.push({ lx: 0, lz: frontZ - wt * 0.55, w: gateW - 0.04, d: 0.12, baseY: 0, h: ch - 0.18, kind: 'gate', solid: true });
  };

  if (h.archetype === 'courtyard_L') {
    const mainD = D * 0.48;
    const wingW = W * 0.42;
    const wingD = Math.max(1.0, D - mainD - 0.04);
    // Back main wing
    pushRoom(0, -D * 0.5 + mainD * 0.5, W, mainD, H);
    pushOpeningsOnFront(0, -D * 0.5 + mainD, W, H);
    // Side wing along left edge, stepped slightly inward/forward to avoid coplanar walls
    pushRoom(-W * 0.5 + wingW * 0.5 + 0.03, D * 0.5 - wingD * 0.5 - 0.02, wingW - 0.06, wingD, H * 0.94);
    // Front-right courtyard wall + gate enclosing the حوش
    pushCourtyardEnclosure(W, wingD, D * 0.5, -D * 0.5 + mainD);
    // Tin awning (چينكو) over part of the inner yard
    parts.push({ lx: -W * 0.08, lz: -D * 0.5 + mainD + 1.25, w: Math.min(4.6, W * 0.38), d: 2.5, baseY: H * 0.76, h: 0.12, kind: 'tin', solid: false });
  } else if (h.archetype === 'courtyard_U') {
    const mainD = D * 0.44;
    const wingW = W * 0.28;
    const wingD = Math.max(1.0, D - mainD - 0.04);
    // Back main wing
    pushRoom(0, -D * 0.5 + mainD * 0.5, W, mainD, H);
    pushOpeningsOnFront(0, -D * 0.5 + mainD, W, H);
    // Left & Right side wings framing the inner حوش, slightly inset from outer edge
    pushRoom(-W * 0.5 + wingW * 0.5 + 0.03, D * 0.5 - wingD * 0.5 - 0.02, wingW - 0.06, wingD, H * 0.92);
    pushRoom(W * 0.5 - wingW * 0.5 - 0.03, D * 0.5 - wingD * 0.5 - 0.02, wingW - 0.06, wingD, H * 0.92);
    // Front courtyard wall + iron gate
    pushCourtyardEnclosure(W, wingD, D * 0.5, D * 0.5 - 0.35);
    // Side window on inner courtyard
    parts.push({ lx: -W * 0.5 + wingW + 0.035, lz: 0.4, w: 0.11, d: 1.2, baseY: 1.15, h: 1.0, kind: 'window', solid: false });
    if (h.hasTinShed) {
      parts.push({ lx: W * 0.16, lz: -D * 0.5 + mainD + 1.3, w: 3.4, d: 2.6, baseY: H * 0.72, h: 0.12, kind: 'tin', solid: false });
    }
  } else if (h.archetype === 'rect_roofroom') {
    const bodyD = D * 0.72;
    const bodyZ = -D * 0.5 + bodyD * 0.5;
    pushRoom(0, bodyZ, W, bodyD, H);
    pushOpeningsOnFront(0, bodyZ + bodyD * 0.5, W, H);
    // Rooftop stairwell room (بيتونة) cleanly stacked on top of the roof slab
    const rrW = Math.min(4.2, W * 0.36);
    const rrD = Math.min(3.8, bodyD * 0.46);
    pushRoom(-W * 0.22, bodyZ - bodyD * 0.12, rrW, rrD, 2.15, false, H + 0.08);
    parts.push({ lx: -W * 0.22, lz: bodyZ - bodyD * 0.12 + rrD * 0.5 + 0.065, w: 0.95, d: 0.11, baseY: H + 0.08, h: 1.88, kind: 'door', solid: false });
    if (h.hasCourtyard) {
      pushCourtyardEnclosure(W, D - bodyD, D * 0.5, bodyZ + bodyD * 0.5);
    }
  } else if (h.archetype === 'rect_tin_shed') {
    const bodyW = W * 0.7;
    const bodyD = D * 0.84;
    pushRoom(-W * 0.15, -D * 0.04, bodyW, bodyD, H);
    pushOpeningsOnFront(-W * 0.15, -D * 0.04 + bodyD * 0.5, bodyW, H);
    // Side corrugated tin roof annex (ملحق چينكو), separated by 0.04m seam
    const shW = W * 0.28;
    const shD = D * 0.62;
    parts.push({ lx: W * 0.35 + 0.04, lz: -D * 0.08, w: shW, d: shD, baseY: 0, h: H * 0.74, kind: 'wall', solid: true, colorIndex: cIdx });
    parts.push({ lx: W * 0.35 + 0.04, lz: -D * 0.08, w: shW + 0.4, d: shD + 0.4, baseY: H * 0.74 + 0.02, h: 0.14, kind: 'tin', solid: false });
    // Street awning in front of door
    parts.push({ lx: -W * 0.18, lz: -D * 0.04 + bodyD * 0.5 + 0.96, w: 3.4, d: 1.8, baseY: Math.min(2.65, H - 0.6), h: 0.1, kind: 'tin', solid: false });
  } else {
    // rect_compound: clean main block behind walled front yard (حوش)
    const bodyD = D * 0.58;
    const bodyZ = -D * 0.5 + bodyD * 0.5;
    pushRoom(0, bodyZ, W * 0.94, bodyD, H);
    pushOpeningsOnFront(0, bodyZ + bodyD * 0.5, W * 0.94, H);
    pushCourtyardEnclosure(W, D - bodyD, D * 0.5, bodyZ + bodyD * 0.5);
    // Front tin shade covering half the courtyard
    parts.push({ lx: W * 0.2, lz: bodyZ + bodyD * 0.5 + 1.45, w: Math.min(4.6, W * 0.42), d: 2.8, baseY: 2.55, h: 0.12, kind: 'tin', solid: false });
  }

  return parts;
}

/**
 * Spatial hash grid storing ALL 500 house solid wall OBBs + ALL 1,200 palm trunk colliders.
 * Delivers O(1) collision checks for soldier, enemies, vehicles, drones & bullets.
 */
export function buildVillageSpatialGrid(
  obbs: VillageObbCollider[],
  palms: VillagePalmCollider[],
  cellSize = 24
): VillageSpatialGrid {
  const obbBuckets = new Map<number, VillageObbCollider[]>();
  const palmBuckets = new Map<number, VillagePalmCollider[]>();
  const keyOf = (cx: number, cz: number) => (cx + 2048) * 4096 + (cz + 2048);

  for (let i = 0; i < obbs.length; i++) {
    const o = obbs[i];
    const r = Math.hypot(o.halfW, o.halfD);
    const minCx = Math.floor((o.x - r) / cellSize);
    const maxCx = Math.floor((o.x + r) / cellSize);
    const minCz = Math.floor((o.z - r) / cellSize);
    const maxCz = Math.floor((o.z + r) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = keyOf(cx, cz);
        let arr = obbBuckets.get(k);
        if (!arr) {
          arr = [];
          obbBuckets.set(k, arr);
        }
        arr.push(o);
      }
    }
  }

  for (let i = 0; i < palms.length; i++) {
    const p = palms[i];
    const k = keyOf(Math.floor(p.x / cellSize), Math.floor(p.z / cellSize));
    let arr = palmBuckets.get(k);
    if (!arr) {
      arr = [];
      palmBuckets.set(k, arr);
    }
    arr.push(p);
  }

  const queryObbs = (x: number, z: number, range: number): VillageObbCollider[] => {
    const out: VillageObbCollider[] = [];
    const seen = new Set<number>();
    const minCx = Math.floor((x - range) / cellSize);
    const maxCx = Math.floor((x + range) / cellSize);
    const minCz = Math.floor((z - range) / cellSize);
    const maxCz = Math.floor((z + range) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const arr = obbBuckets.get(keyOf(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const o = arr[i];
          if (!seen.has(o.id)) {
            seen.add(o.id);
            out.push(o);
          }
        }
      }
    }
    return out;
  };

  const queryPalms = (x: number, z: number, range: number): VillagePalmCollider[] => {
    const out: VillagePalmCollider[] = [];
    const minCx = Math.floor((x - range) / cellSize);
    const maxCx = Math.floor((x + range) / cellSize);
    const minCz = Math.floor((z - range) / cellSize);
    const maxCz = Math.floor((z + range) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const arr = palmBuckets.get(keyOf(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          if (Math.abs(p.x - x) <= range + p.radius && Math.abs(p.z - z) <= range + p.radius) {
            out.push(p);
          }
        }
      }
    }
    return out;
  };

  const queryAabbs = (x: number, z: number, range: number) => {
    const nearObbs = queryObbs(x, z, range);
    const nearPalms = queryPalms(x, z, range);
    const out: Array<{ minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }> = [];
    for (let i = 0; i < nearObbs.length; i++) {
      const o = nearObbs[i];
      const ac = Math.abs(o.cos);
      const as = Math.abs(o.sin);
      const hx = o.halfW * ac + o.halfD * as;
      const hz = o.halfW * as + o.halfD * ac;
      out.push({ minX: o.x - hx, maxX: o.x + hx, minY: o.minY, maxY: o.maxY, minZ: o.z - hz, maxZ: o.z + hz });
    }
    for (let i = 0; i < nearPalms.length; i++) {
      const p = nearPalms[i];
      out.push({
        minX: p.x - p.radius,
        maxX: p.x + p.radius,
        minY: 0,
        maxY: p.height * 0.9,
        minZ: p.z - p.radius,
        maxZ: p.z + p.radius,
      });
    }
    return out;
  };

  const slideCircle = (
    x: number,
    z: number,
    footY: number,
    radius: number,
    entityHeight = 1.78
  ): { x: number; z: number; collided: boolean } => {
    let outX = x;
    let outZ = z;
    let collided = false;

    const nearObbs = queryObbs(x, z, radius + 12);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < nearObbs.length; i++) {
        const o = nearObbs[i];
        if (o.maxY <= footY + 0.45 || o.minY >= footY + entityHeight) continue;
        const dx = outX - o.x;
        const dz = outZ - o.z;
        // World -> local (exact inverse of Three.js rotation.y)
        const lx = dx * o.cos + dz * o.sin;
        const lz = -dx * o.sin + dz * o.cos;

        const cx = clamp(lx, -o.halfW, o.halfW);
        const cz = clamp(lz, -o.halfD, o.halfD);
        let vx = lx - cx;
        let vz = lz - cz;
        const dSq = vx * vx + vz * vz;
        if (dSq >= radius * radius) continue;

        collided = true;
        let pushLx = 0;
        let pushLz = 0;
        if (dSq > 1e-8) {
          const d = Math.sqrt(dSq);
          const push = radius - d;
          pushLx = (vx / d) * push;
          pushLz = (vz / d) * push;
        } else {
          // Inside box: push out along shallowest axis
          const penX = o.halfW - Math.abs(lx);
          const penZ = o.halfD - Math.abs(lz);
          if (penX < penZ) {
            pushLx = (lx >= 0 ? 1 : -1) * (penX + radius);
          } else {
            pushLz = (lz >= 0 ? 1 : -1) * (penZ + radius);
          }
        }
        // Local -> world
        outX += pushLx * o.cos - pushLz * o.sin;
        outZ += pushLx * o.sin + pushLz * o.cos;
      }
    }

    const nearPalms = queryPalms(outX, outZ, radius + 1.5);
    for (let i = 0; i < nearPalms.length; i++) {
      const p = nearPalms[i];
      const dx = outX - p.x;
      const dz = outZ - p.z;
      const minDist = radius + p.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 1e-8) {
        collided = true;
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        outX += (dx / d) * push;
        outZ += (dz / d) * push;
      }
    }

    return { x: outX, z: outZ, collided };
  };

  const raycastSegment = (
    p0x: number,
    p0y: number,
    p0z: number,
    p1x: number,
    p1y: number,
    p1z: number
  ): VillageRayHit | null => {
    const midX = (p0x + p1x) * 0.5;
    const midZ = (p0z + p1z) * 0.5;
    const halfLen = Math.hypot(p1x - p0x, p1z - p0z) * 0.5 + 10;
    const nearObbs = queryObbs(midX, midZ, halfLen);
    const dx = p1x - p0x;
    const dy = p1y - p0y;
    const dz = p1z - p0z;

    let bestHit: VillageRayHit | null = null;
    for (let i = 0; i < nearObbs.length; i++) {
      const o = nearObbs[i];
      // Transform segment into OBB local frame
      const r0x = (p0x - o.x) * o.cos + (p0z - o.z) * o.sin;
      const r0z = -(p0x - o.x) * o.sin + (p0z - o.z) * o.cos;
      const rdx = dx * o.cos + dz * o.sin;
      const rdz = -dx * o.sin + dz * o.cos;

      let tMin = 0;
      let tMax = 1;
      let nAxis = 0;
      let nSign = 0;

      // X slab
      if (Math.abs(rdx) < 1e-7) {
        if (r0x < -o.halfW || r0x > o.halfW) continue;
      } else {
        const inv = 1 / rdx;
        let t1 = (-o.halfW - r0x) * inv;
        let t2 = (o.halfW - r0x) * inv;
        let s = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          s = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          nAxis = 0;
          nSign = s;
        }
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      // Y slab
      if (Math.abs(dy) < 1e-7) {
        if (p0y < o.minY || p0y > o.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (o.minY - p0y) * inv;
        let t2 = (o.maxY - p0y) * inv;
        let s = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          s = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          nAxis = 1;
          nSign = s;
        }
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }
      // Z slab
      if (Math.abs(rdz) < 1e-7) {
        if (r0z < -o.halfD || r0z > o.halfD) continue;
      } else {
        const inv = 1 / rdz;
        let t1 = (-o.halfD - r0z) * inv;
        let t2 = (o.halfD - r0z) * inv;
        let s = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          s = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          nAxis = 2;
          nSign = s;
        }
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) continue;
      }

      if (bestHit === null || tMin < bestHit.t) {
        let nx = 0;
        let ny = 0;
        let nz = 0;
        if (nAxis === 0) {
          nx = nSign * o.cos;
          nz = -nSign * o.sin;
        } else if (nAxis === 1) {
          ny = nSign;
        } else {
          nx = nSign * o.sin;
          nz = nSign * o.cos;
        }
        bestHit = {
          t: tMin,
          x: p0x + dx * tMin,
          y: p0y + dy * tMin,
          z: p0z + dz * tMin,
          nx,
          ny,
          nz,
        };
      }
    }
    return bestHit;
  };

  return {
    cellSize,
    obbs,
    palms,
    queryObbs,
    queryPalms,
    queryAabbs,
    slideCircle,
    raycastSegment,
  };
}

/**
 * Generates the complete Iraqi Rural Village layout:
 * - Winding roads & alleys
 * - Ring + branch canals + auto bridges
 * - 500 unique varied houses (>= 3m from road edge, zero overlap via Spatial Grid)
 * - 1,200 date palms (perimeter groves, canal banks, select courtyards)
 * - Green agricultural plots (#4E6E3A)
 */
export function generateIraqiVillageLayout(seed = 20260717): IraqiVillageLayout {
  const rand = createVillageRng(seed);
  const { roads, canals, bridges, spawn } = generateNetwork();

  // Fast 20m spatial placement hash for O(1) non-overlap house checks
  const pCell = 24;
  const placedHouseBuckets = new Map<number, VillageHouseSpec[]>();
  const keyOf = (cx: number, cz: number) => (cx + 1024) * 2048 + (cz + 1024);

  const hasHouseOverlap = (x: number, z: number, r: number, pad = 1.6): boolean => {
    const reach = r + 13 + pad;
    const minCx = Math.floor((x - reach) / pCell);
    const maxCx = Math.floor((x + reach) / pCell);
    const minCz = Math.floor((z - reach) / pCell);
    const maxCz = Math.floor((z + reach) / pCell);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const arr = placedHouseBuckets.get(keyOf(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const h = arr[i];
          const minD = h.boundRadius + r + pad;
          const dx = x - h.x;
          const dz = z - h.z;
          if (dx * dx + dz * dz < minD * minD) return true;
        }
      }
    }
    return false;
  };

  const recordHouse = (h: VillageHouseSpec) => {
    const k = keyOf(Math.floor(h.x / pCell), Math.floor(h.z / pCell));
    let arr = placedHouseBuckets.get(k);
    if (!arr) {
      arr = [];
      placedHouseBuckets.set(k, arr);
    }
    arr.push(h);
  };

  const isClearOfRoads = (x: number, z: number, footprintHalf: number, extraMin = VILLAGE_ROAD_CLEARANCE_M): boolean => {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const need = r.width * 0.5 + footprintHalf + extraMin;
      if (x < r.minX - need || x > r.maxX + need || z < r.minZ - need || z > r.maxZ + need) {
        continue;
      }
      const d = distanceToPolyline(x, z, r.points, r.minX, r.maxX, r.minZ, r.maxZ, need).dist;
      if (d < need) return false;
    }
    return true;
  };

  const isClearOfBridgesAndSpawn = (x: number, z: number, r: number): boolean => {
    if (Math.hypot(x - spawn.x, z - spawn.z) < r + 14) return false;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      if (Math.hypot(x - b.x, z - b.z) < r + b.length * 0.65 + 4) return false;
    }
    return true;
  };

  const archetypes: VillageHouseArchetype[] = [
    'courtyard_L',
    'courtyard_U',
    'rect_roofroom',
    'rect_tin_shed',
    'rect_compound',
  ];

  const houses: VillageHouseSpec[] = [];
  const allObbs: VillageObbCollider[] = [];
  let obbId = 1;

  const tryPlaceHouse = (
    hx: number,
    hz: number,
    roadTx: number,
    roadTz: number,
    sideSign: number,
    preferSmaller = false
  ): boolean => {
    if (houses.length >= VILLAGE_HOUSE_COUNT) return false;
    if (Math.abs(hx) > VILLAGE_HALF - 26 || Math.abs(hz) > VILLAGE_HALF - 26) return false;

    const width = preferSmaller ? 8.0 + rand() * 4.8 : 8.4 + rand() * 7.2; // 8..15.6m
    const depth = preferSmaller ? 8.0 + rand() * 4.4 : 8.2 + rand() * 6.4; // 8..14.6m
    const height = 3.2 + rand() * 1.3; // 3.2..4.5m
    // Effective organic courtyard footprint radius (matches snug village blocks in aerial view)
    const boundRadius = (width + depth) * 0.28;

    // Must stay >= 3m away from EVERY road edge
    const minExtent = Math.min(width, depth) * 0.46;
    if (!isClearOfRoads(hx, hz, minExtent, VILLAGE_ROAD_CLEARANCE_M)) return false;
    if (isInVillageWater(hx, hz, boundRadius + 1.5)) return false;
    if (!isClearOfBridgesAndSpawn(hx, hz, boundRadius)) return false;
    if (hasHouseOverlap(hx, hz, boundRadius, 0.45)) return false;

    // Face toward the nearest winding road!
    const faceX = -roadTz * sideSign;
    const faceZ = roadTx * sideSign;
    const yaw = Math.atan2(faceX, faceZ) + (rand() - 0.5) * 0.08;

    const archIdx = (houses.length + Math.floor(rand() * 3)) % archetypes.length;
    const archetype = archetypes[archIdx];
    const wallColorIndex = (houses.length + Math.floor(rand() * 3)) % VILLAGE_WALL_COLORS.length;

    // Place spacious courtyard palm anchor on ~38% of courtyard houses
    let courtyardPalmLocal: Vec2 | undefined;
    if ((archetype === 'courtyard_L' || archetype === 'courtyard_U' || archetype === 'rect_compound') && rand() < 0.42) {
      if (archetype === 'courtyard_L') {
        courtyardPalmLocal = { x: width * 0.22, z: depth * 0.16 };
      } else if (archetype === 'courtyard_U') {
        courtyardPalmLocal = { x: 0, z: depth * 0.18 };
      } else {
        courtyardPalmLocal = { x: -width * 0.2, z: depth * 0.26 };
      }
    }

    const house: VillageHouseSpec = {
      id: houses.length + 1,
      x: hx,
      z: hz,
      yaw,
      width,
      depth,
      height,
      parapetHeight: VILLAGE_PARAPET_HEIGHT,
      archetype,
      wallColorHex: VILLAGE_WALL_COLORS[wallColorIndex],
      wallColorIndex,
      hasCourtyard: archetype !== 'rect_tin_shed' && (archetype !== 'rect_roofroom' || rand() < 0.65),
      hasTinShed: archetype === 'rect_tin_shed' || archetype === 'courtyard_L' || archetype === 'rect_compound' || rand() < 0.45,
      hasRoofRoom: archetype === 'rect_roofroom',
      boundRadius,
      colliders: [],
      courtyardPalmLocal,
    };

    const parts = buildHouseParts(house);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.solid) continue;
      const o = makeObb(obbId++, hx, hz, yaw, p.lx, p.lz, p.w, p.d, p.baseY, p.baseY + p.h);
      house.colliders.push(o);
      allObbs.push(o);
    }

    recordHouse(house);
    houses.push(house);
    return true;
  };

  // Pass 1: Line BOTH sides of every winding road inside the village ring (<= 288m) first!
  for (let rIdx = 0; rIdx < roads.length && houses.length < VILLAGE_HOUSE_COUNT; rIdx++) {
    const road = roads[rIdx];
    for (let i = 1; i < road.samples.length - 1 && houses.length < VILLAGE_HOUSE_COUNT; i++) {
      const s = road.samples[i];
      if (Math.hypot(s.x, s.z) > 286) continue;
      const nx = -s.tz;
      const nz = s.tx;
      for (const side of [-1, 1]) {
        const offset = road.width * 0.5 + VILLAGE_ROAD_CLEARANCE_M + 6.4 + rand() * 3.2;
        tryPlaceHouse(s.x + nx * side * offset, s.z + nz * side * offset, s.tx, s.tz, -side, true);
      }
    }
  }

  // Pass 2: Dense organic village infill inside the canal ring (radius < 285m)
  let guard = 0;
  while (houses.length < VILLAGE_HOUSE_COUNT && guard < 12000) {
    guard++;
    const th = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 282;
    const hx = Math.cos(th) * rad;
    const hz = Math.sin(th) * rad;

    // Align to nearest road tangent
    let bestD = Infinity;
    let bestTx = 1;
    let bestTz = 0;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const res = distanceToPolyline(hx, hz, r.points, r.minX, r.maxX, r.minZ, r.maxZ, 75);
      if (res.dist < bestD) {
        bestD = res.dist;
        bestTx = res.tx;
        bestTz = res.tz;
      }
    }
    tryPlaceHouse(hx, hz, bestTx, bestTz, rand() > 0.5 ? 1 : -1, guard > 2500);
  }

  // Pass 3: Scatter charming outer rural farmhouses along roads beyond the ring canal (like the photo!)
  guard = 0;
  while (houses.length < VILLAGE_HOUSE_COUNT && guard < 12000) {
    guard++;
    const road = roads[Math.floor(rand() * 4)]; // main roads leading out through groves
    const s = road.samples[Math.floor(rand() * road.samples.length)];
    if (Math.hypot(s.x, s.z) < 285 || Math.hypot(s.x, s.z) > 455) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const offset = road.width * 0.5 + VILLAGE_ROAD_CLEARANCE_M + 8.5 + rand() * 8.0;
    tryPlaceHouse(s.x - s.tz * side * offset, s.z + s.tx * side * offset, s.tx, s.tz, -side, true);
  }

  // Pass 4: Fallback anywhere inside safe playable bounds to guarantee EXACTLY 500 houses
  guard = 0;
  while (houses.length < VILLAGE_HOUSE_COUNT && guard < 15000) {
    guard++;
    const hx = (rand() - 0.5) * 860;
    const hz = (rand() - 0.5) * 860;
    const ang = rand() * Math.PI * 2;
    tryPlaceHouse(hx, hz, Math.cos(ang), Math.sin(ang), 1, true);
  }

  // --- Walkable bridge deck + approach ramp slabs ---
  const walkableSlabs: VillageWalkableSlab[] = [];
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const c = Math.abs(Math.cos(b.yaw));
    const s = Math.abs(Math.sin(b.yaw));
    const fullLen = b.length + b.rampLength * 2;
    const hx = (b.width * c + fullLen * s) * 0.5;
    const hz = (b.width * s + fullLen * c) * 0.5;
    walkableSlabs.push({
      minX: b.x - hx,
      maxX: b.x + hx,
      minZ: b.z - hz,
      maxZ: b.z + hz,
      yStart: b.deckY,
      yEnd: b.deckY,
      slopeAxis: 'none',
    });
  }

  // --- Agricultural green irrigated plots (#4E6E3A) surrounding the village ---
  const plots: VillagePlotSpec[] = [];
  for (let i = 0; i < 95; i++) {
    const th = (i / 95) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const rad = 308 + rand() * 145;
    const cx = Math.cos(th) * rad;
    const cz = Math.sin(th) * rad;
    if (Math.abs(cx) > 458 || Math.abs(cz) > 458) continue;
    if (isInVillageWater(cx, cz, 8)) continue;
    if (!isClearOfRoads(cx, cz, 12, 4)) continue;
    plots.push({
      cx,
      cz,
      w: 24 + rand() * 34,
      d: 18 + rand() * 28,
      yaw: th + Math.PI * 0.5 + (rand() - 0.5) * 0.35,
      shade: rand(),
    });
  }

  // --- 1,200 Date Palms (courtyards + canal banks + dense outer groves) ---
  const palms: VillagePalmSpec[] = [];
  const palmColliders: VillagePalmCollider[] = [];
  const palmCell = 8;
  const palmBuckets = new Map<number, Vec2[]>();
  const hasPalmNearby = (x: number, z: number, minDist = 4.6): boolean => {
    const minCx = Math.floor((x - minDist) / palmCell);
    const maxCx = Math.floor((x + minDist) / palmCell);
    const minCz = Math.floor((z - minDist) / palmCell);
    const maxCz = Math.floor((z + minDist) / palmCell);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const arr = palmBuckets.get(keyOf(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          const dx = x - p.x;
          const dz = z - p.z;
          if (dx * dx + dz * dz < minDist * minDist) return true;
        }
      }
    }
    return false;
  };
  const addPalm = (x: number, z: number, inCourtyard: boolean): boolean => {
    if (palms.length >= VILLAGE_PALM_COUNT) return false;
    const h = inCourtyard ? 6.5 + rand() * 4.5 : 6.0 + rand() * 7.0; // 6..13m
    const radius = 0.24 + (h - 6) * 0.012;
    const y = Math.max(0, iraqiVillageHeightAt(x, z));
    palms.push({
      id: palms.length + 1,
      x,
      y,
      z,
      height: h,
      trunkRadius: radius,
      yaw: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.14,
      leanZ: (rand() - 0.5) * 0.14,
      frondColorIndex: rand() < 0.52 ? 0 : 1,
      inCourtyard,
    });
    palmColliders.push({ x, z, radius, height: h });
    const k = keyOf(Math.floor(x / palmCell), Math.floor(z / palmCell));
    let arr = palmBuckets.get(k);
    if (!arr) {
      arr = [];
      palmBuckets.set(k, arr);
    }
    arr.push({ x, z });
    return true;
  };

  // 1) Date palms tucked INSIDE select spacious courtyards (أحواش)
  for (let i = 0; i < houses.length && palms.length < 180; i++) {
    const h = houses[i];
    if (!h.courtyardPalmLocal) continue;
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    const px = h.x + h.courtyardPalmLocal.x * c + h.courtyardPalmLocal.z * s;
    const pz = h.z - h.courtyardPalmLocal.x * s + h.courtyardPalmLocal.z * c;
    if (!hasPalmNearby(px, pz, 4.6)) {
      addPalm(px, pz, true);
    }
  }

  // 2) Dense date palms lining both banks of ALL canals & the east river
  for (let ci = 0; ci < canals.length && palms.length < 760; ci++) {
    const canal = canals[ci];
    const halfW = canal.width * 0.5;
    for (let i = 0; i < canal.points.length - 1 && palms.length < 760; i++) {
      const a = canal.points[i];
      const b = canal.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      for (const side of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          const dist = halfW + 2.8 + row * 4.6 + rand() * 3.8;
          const px = a.x + dx * rand() + nx * side * dist;
          const pz = a.z + dz * rand() + nz * side * dist;
          if (Math.abs(px) > VILLAGE_HALF - 12 || Math.abs(pz) > VILLAGE_HALF - 12) continue;
          if (isInVillageWater(px, pz, 1.5)) continue;
          if (!isClearOfRoads(px, pz, 1.9, 1.2)) continue;
          if (hasHouseOverlap(px, pz, 2.2, 0.4)) continue;
          if (hasPalmNearby(px, pz, 4.1)) continue;
          addPalm(px, pz, false);
        }
      }
    }
  }

  // 3) Dense outer palm groves surrounding the entire village up to 1,800 hosted palms
  let pGuard = 0;
  while (palms.length < VILLAGE_PALM_COUNT && pGuard < 48000) {
    pGuard++;
    let px: number;
    let pz: number;
    if (rand() < 0.85) {
      // Lush perimeter orchards beyond the ring canal (310..488m)
      const th = rand() * Math.PI * 2;
      const rad = 310 + Math.pow(rand(), 0.72) * 182;
      px = clamp(Math.cos(th) * rad, -488, 488);
      pz = clamp(Math.sin(th) * rad, -488, 488);
    } else {
      // Green palm pockets scattered inside village gaps
      px = (rand() - 0.5) * 520;
      pz = (rand() - 0.5) * 520;
    }
    if (isInVillageWater(px, pz, 1.8)) continue;
    if (!isClearOfRoads(px, pz, 2.0, 1.2)) continue;
    if (hasHouseOverlap(px, pz, 2.4, 0.4)) continue;
    if (!isClearOfBridgesAndSpawn(px, pz, 2.8)) continue;
    if (hasPalmNearby(px, pz, 4.2)) continue;
    addPalm(px, pz, false);
  }

  // 4) 650 hosted rural trees (realistic_tree.glb & tree_low_poly_lowpoly.glb) filling orchards & canal banks
  const trees: VillageTreeSpec[] = [];
  let tGuard = 0;
  while (trees.length < VILLAGE_TREE_COUNT && tGuard < 26000) {
    tGuard++;
    let tx: number;
    let tz: number;
    if (rand() < 0.78) {
      const th = rand() * Math.PI * 2;
      const rad = 304 + Math.pow(rand(), 0.76) * 186;
      tx = clamp(Math.cos(th) * rad, -486, 486);
      tz = clamp(Math.sin(th) * rad, -486, 486);
    } else {
      tx = (rand() - 0.5) * 540;
      tz = (rand() - 0.5) * 540;
    }
    if (isInVillageWater(tx, tz, 1.8)) continue;
    if (!isClearOfRoads(tx, tz, 2.2, 1.3)) continue;
    if (hasHouseOverlap(tx, tz, 2.8, 0.5)) continue;
    if (!isClearOfBridgesAndSpawn(tx, tz, 3.2)) continue;
    if (hasPalmNearby(tx, tz, 3.6)) continue;

    const r = rand();
    const species: VillageTreeSpec['species'] =
      r < 0.36 ? 'realisticTree' : r < 0.68 ? 'tree1' : 'tree2';
    const h = 4.5 + rand() * 4.0; // 4.5..8.5m
    const radius = 0.24;
    trees.push({
      id: trees.length + 1,
      species,
      x: tx,
      y: Math.max(0, iraqiVillageHeightAt(tx, tz)),
      z: tz,
      height: h,
      trunkRadius: radius,
      yaw: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.06,
      leanZ: (rand() - 0.5) * 0.06,
      tintIndex: Math.floor(rand() * 4),
    });
    palmColliders.push({ x: tx, z: tz, radius, height: h });
    const k = keyOf(Math.floor(tx / palmCell), Math.floor(tz / palmCell));
    let arr = palmBuckets.get(k);
    if (!arr) {
      arr = [];
      palmBuckets.set(k, arr);
    }
    arr.push({ x: tx, z: tz });
  }

  // 5) 1,200 hosted orchard fern/shrub clumps (polypody_fern_2555 & 4355) under palms & along canals
  const shrubs: VillageShrubSpec[] = [];
  let sGuard = 0;
  const maxShrubAttempts = 28000;
  while (shrubs.length < VILLAGE_SHRUB_COUNT && sGuard < maxShrubAttempts) {
    sGuard++;
    let sx: number;
    let sz: number;
    const mode = rand();
    if (mode < 0.55 && palms.length > 0) {
      // Lush undergrowth clustered around existing orchard palms (outside village center roads)
      const anchor = palms[Math.floor(rand() * palms.length)];
      const ang = rand() * Math.PI * 2;
      const dist = 1.1 + rand() * 4.2;
      sx = clamp(anchor.x + Math.cos(ang) * dist, -488, 488);
      sz = clamp(anchor.z + Math.sin(ang) * dist, -488, 488);
    } else if (mode < 0.8 && trees.length > 0) {
      // Undergrowth beneath shade trees
      const anchor = trees[Math.floor(rand() * trees.length)];
      const ang = rand() * Math.PI * 2;
      const dist = 1.2 + rand() * 3.8;
      sx = clamp(anchor.x + Math.cos(ang) * dist, -488, 488);
      sz = clamp(anchor.z + Math.sin(ang) * dist, -488, 488);
    } else {
      // Perimeter orchards beyond the ring canal
      const th = rand() * Math.PI * 2;
      const rad = 304 + Math.pow(rand(), 0.72) * 184;
      sx = clamp(Math.cos(th) * rad, -488, 488);
      sz = clamp(Math.sin(th) * rad, -488, 488);
    }
    if (isInVillageWater(sx, sz, 0.9)) continue;
    if (!isClearOfRoads(sx, sz, 1.0, 0.8)) continue;
    if (hasHouseOverlap(sx, sz, 1.4, 0.25)) continue;
    if (!isClearOfBridgesAndSpawn(sx, sz, 2.2)) continue;

    shrubs.push({
      id: shrubs.length + 1,
      species: rand() < 0.5 ? 'fern1' : 'fern2',
      x: sx,
      y: Math.max(0, iraqiVillageHeightAt(sx, sz)),
      z: sz,
      height: 0.95 + rand() * 1.2, // 0.95..2.15m
      yaw: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.1,
      leanZ: (rand() - 0.5) * 0.1,
      tintIndex: Math.floor(rand() * 4),
    });
  }

  const spatialGrid = buildVillageSpatialGrid(allObbs, palmColliders, 24);

  return {
    roads,
    canals,
    bridges,
    plots,
    houses,
    palms,
    trees,
    shrubs,
    walkableSlabs,
    spatialGrid,
    spawn,
  };
}

/**
 * Computes approximate surface area covered by canal-only water ribbons (width * padFactor)
 * so tests can verify elimination of the full 1,000,000 m² transparent water sheet.
 */
export function estimateCanalWaterAreaSqm(
  canals: readonly VillageCanalSpec[],
  padFactor = 1.24
): number {
  let total = 0;
  for (let ci = 0; ci < canals.length; ci++) {
    const c = canals[ci];
    const pts = c.points;
    const width = c.width * padFactor;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      total += Math.hypot(b.x - a.x, b.z - a.z) * width;
    }
    if (c.closed && pts.length > 2) {
      const last = pts[pts.length - 1];
      const first = pts[0];
      total += Math.hypot(first.x - last.x, first.z - last.z) * width;
    }
  }
  return total;
}

export const BASRA_EXTRA_STORY_HEIGHT_M = 3.3;

/**
 * Deterministically assigns 1, 2, or 3 stories to village houses so the central
 * urban district forms an unmistakable Squad Al Basrah concrete skyline.
 */
export function getBasraHouseStories(h: Pick<VillageHouseSpec, 'id' | 'x' | 'z' | 'archetype'>): 1 | 2 | 3 {
  const dist = Math.hypot(h.x, h.z);
  if (dist > 285) return 1;
  // Deterministic hash per house
  let v = (h.id * 2654435761) >>> 0;
  v ^= v >>> 15;
  const r = (v % 100) / 100;
  // Dense inner core & central avenue corridor gets iconic 2-3 story apartment blocks
  if (dist < 165) {
    if (h.archetype === 'rect_roofroom' || h.archetype === 'rect_compound') {
      return r < 0.34 ? 3 : r < 0.88 ? 2 : 1;
    }
    return r < 0.16 ? 3 : r < 0.68 ? 2 : 1;
  }
  // Mid ring transitions smoothly from 2-story townhomes to outer 1-story rural compounds
  return r < 0.42 ? 2 : 1;
}

/**
 * Returns the visual main roof elevation above local ground (including extra urban stories).
 */
export function getBasraHouseRoofY(h: Pick<VillageHouseSpec, 'id' | 'x' | 'z' | 'height' | 'archetype'>): number {
  const stories = getBasraHouseStories(h);
  return h.height + (stories - 1) * BASRA_EXTRA_STORY_HEIGHT_M;
}
