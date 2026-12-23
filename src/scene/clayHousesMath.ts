import {
  desertOutpostHeightAt,
  desertRiverCenterX,
  isInDesertWater,
} from './desertOutpostMath';

export const CLAY_HOUSE_COUNT = 500;
export const CLAY_VARIANT_COUNT = 5;
export const CLAY_CITY_STREET_WIDTH = 7.2;
export const CLAY_AVENUE_WIDTH = 8.6;
export const CLAY_WORLD_HALF = 1250;
export const CLAY_MIN_SPACING_M = 12.8;
export const CLAY_MIN_ROAD_CLEARANCE_M = 11.5;
export const CLAY_SPATIAL_CELL_SIZE = 100;
export const CLAY_PLAYER_RADIUS_M = 0.45;

// Base unscaled modular clay house dimensions (meters)
export const CLAY_HOUSE_BASE_W = 8.4; // Main body width (X)
export const CLAY_HOUSE_BASE_D = 6.6; // Main body depth (Z)
export const CLAY_HOUSE_BASE_H = 3.6; // Main body height (Y)
export const CLAY_PARAPET_H = 0.52;
export const CLAY_PARAPET_T = 0.3;
export const CLAY_COURTYARD_W = 12.6;
export const CLAY_COURTYARD_D = 11.4;
export const CLAY_COURTYARD_WALL_H = 1.6;
export const CLAY_COURTYARD_WALL_T = 0.28;
export const CLAY_COURTYARD_GATE_W = 2.6;

/**
 * Rich, realistic matte Iraqi architectural plaster/brick palette (10 distinct tones)
 * so neighboring houses look organic and never cloned.
 */
export const CLAY_HOUSE_COLOR_PALETTE = [
  '#ccb89a', // Warm adobe clay
  '#c2a178', // Sun-baked ochre
  '#cfc4b0', // Dusty limestone wash
  '#d6ccb8', // Weathered cream plaster
  '#a9a296', // Aged grey-beige cement
  '#b88f70', // Muted terracotta clay
  '#c9ba9e', // Pale sand plaster
  '#a88e6d', // Raw mudbrick brown
  '#aea88d', // Faded olive-lime wash
  '#b59e88', // Warm desert taupe
] as const;

/**
 * Per-variant base collision height (unscaled, meters) matching each architectural variant's geometry.
 */
export const CLAY_VARIANT_COLLIDER_HEIGHTS: ReadonlyArray<number> = [
  CLAY_HOUSE_BASE_H + CLAY_PARAPET_H, // V0: Single-story courtyard (4.12m)
  6.85, // V1: Two-story urban townhouse (6.85m)
  CLAY_HOUSE_BASE_H + CLAY_PARAPET_H + 0.1, // V2: L-shaped family compound (4.22m)
  4.05, // V3: Shaded veranda / iwan house (4.05m)
  5.15, // V4: Corner shop-house w/ tall stepped parapet (5.15m)
];

export interface ClayRoadSegment {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
}

export interface ClayFootprintBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ClayHouseInstance {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  colorHex: (typeof CLAY_HOUSE_COLOR_PALETTE)[number];
  clusterIndex: number;
  /** Architectural style index (0..4) eliminating repetitive clone appearance */
  variantIndex: number;
}

export interface ClayHouseCollider {
  x: number;
  y: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  cos: number;
  sin: number;
}

export interface ClayHouseSpatialGrid {
  cellSize: number;
  buckets: Map<string, ClayHouseCollider[]>;
  query: (x: number, z: number, range?: number) => ClayHouseCollider[];
}

export interface ClayHouseRayHit {
  t: number;
  x: number;
  y: number;
  z: number;
  house: ClayHouseCollider;
}

export interface ClayCityDistrict {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  blockCols: number;
}

/**
 * Centered 500-house Basra city districts ordered FROM THE MAP CENTER (0, 0) OUTWARD.
 * Player spawns right on the main central avenue (-38, -8) surrounded immediately by
 * varied city blocks stretching across both sides of the canals and river bridge.
 */
export const CLAY_CITY_DISTRICTS: ReadonlyArray<ClayCityDistrict> = [
  // Core urban heart around (0, 0)
  { name: 'Central Heart North', minX: -74, maxX: 118, minZ: -124, maxZ: -18, blockCols: 4 },
  { name: 'Central Heart South', minX: -74, maxX: 118, minZ: 6, maxZ: 108, blockCols: 4 },
  // Immediately across West Canal (-85)
  { name: 'West Core District', minX: -245, maxX: -98, minZ: -124, maxZ: 108, blockCols: 4 },
  // Immediately across Main River Bridge (~150)
  { name: 'East Riverfront Core', minX: 190, maxX: 360, minZ: -145, maxZ: 135, blockCols: 4 },
  // Immediately North & South of the inner canals (Z=-135, Z=120)
  { name: 'Inner North Quarter', minX: -195, maxX: 118, minZ: -285, maxZ: -148, blockCols: 5 },
  { name: 'Inner South Quarter', minX: -195, maxX: 118, minZ: 132, maxZ: 280, blockCols: 5 },
  // Surrounding tight ring around central city (stays well inside playable ±485m)
  { name: 'Inner NW Quarter', minX: -360, maxX: -205, minZ: -275, maxZ: -148, blockCols: 4 },
  { name: 'Inner SW Quarter', minX: -360, maxX: -205, minZ: 132, maxZ: 275, blockCols: 4 },
  { name: 'Inner NE Bank', minX: 190, maxX: 360, minZ: -285, maxZ: -152, blockCols: 4 },
  { name: 'Inner SE Bank', minX: 190, maxX: 360, minZ: 144, maxZ: 285, blockCols: 4 },
  { name: 'West Mid Ring', minX: -405, maxX: -255, minZ: -124, maxZ: 108, blockCols: 4 },
  { name: 'North Mid Ring', minX: -195, maxX: 118, minZ: -415, maxZ: -292, blockCols: 5 },
  { name: 'South Mid Ring', minX: -195, maxX: 118, minZ: 288, maxZ: 415, blockCols: 5 },
  // Safety overflow rings (inside playable ±485m)
  { name: 'NW Edge Ring', minX: -445, maxX: -205, minZ: -425, maxZ: -286, blockCols: 4 },
  { name: 'SW Edge Ring', minX: -445, maxX: -205, minZ: 286, maxZ: 425, blockCols: 4 },
  { name: 'NE Edge Ring', minX: 190, maxX: 445, minZ: -425, maxZ: -292, blockCols: 4 },
  { name: 'SE Edge Ring', minX: 190, maxX: 445, minZ: 292, maxZ: 425, blockCols: 4 },
];

function createSeededRandom(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function distToSegment2D(
  px: number,
  pz: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number
): number {
  const vx = x1 - x0;
  const vz = z1 - z0;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - x0, pz - z0);
  const t = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / lenSq));
  return Math.hypot(px - (x0 + vx * t), pz - (z0 + vz * t));
}

function isInOuterRiverCorridor(x: number, z: number, extraPad = 0): boolean {
  if (Math.abs(x) <= 500 && Math.abs(z) <= 500) {
    if (isInDesertWater(x, z)) return true;
    if (extraPad > 0) {
      if (
        isInDesertWater(x - extraPad, z) ||
        isInDesertWater(x + extraPad, z) ||
        isInDesertWater(x, z - extraPad) ||
        isInDesertWater(x, z + extraPad)
      ) {
        return true;
      }
    }
    return false;
  }
  if (z < -500) {
    const blend = Math.min(1, (-z - 500) / 1400);
    const rx = desertRiverCenterX(-500) - Math.sin((-z - 500) * 0.0007) * 520 - blend * 360;
    const halfW = (36 + blend * 92) * 0.5 + 16 + extraPad;
    if (Math.abs(x - rx) < halfW) return true;
  } else if (z > 500) {
    const blend = Math.min(1, (z - 500) / 1400);
    const rx = desertRiverCenterX(500) + Math.sin((z - 500) * 0.00065) * 480 + blend * 420;
    const halfW = (36 + blend * 92) * 0.5 + 16 + extraPad;
    if (Math.abs(x - rx) < halfW) return true;
  }
  const eastRx = 1580 + Math.sin(z * 0.00052) * 420 + Math.cos(z * 0.00024) * 190;
  const eastHalf = (240 + Math.sin(z * 0.0008) * 38) * 0.5 + 18 + extraPad;
  if (Math.abs(x - eastRx) < eastHalf) return true;

  return false;
}

export function sampleClayHouseGroundY(x: number, z: number): number {
  if (Math.abs(x) <= 500 && Math.abs(z) <= 500) {
    return Math.max(0, desertOutpostHeightAt(x, z));
  }
  return 0;
}

/**
 * Generates an organized, CENTERED 500-house clay city with 5 distinct architectural
 * variants, 10 natural Iraqi plaster/brick colors, and a connected dirt street grid.
 */
export function generateClayHouseLayout(
  roadSegments: ReadonlyArray<ClayRoadSegment>,
  existingFootprints: ReadonlyArray<ClayFootprintBox> = [],
  seed = 9021500
): {
  houses: ClayHouseInstance[];
  colliders: ClayHouseCollider[];
  cityRoads: ClayRoadSegment[];
  districtCounts: number[];
} {
  const rand = createSeededRandom(seed);
  const houses: ClayHouseInstance[] = [];
  const colliders: ClayHouseCollider[] = [];
  const cityRoads: ClayRoadSegment[] = [];
  const districtCounts = new Array<number>(CLAY_CITY_DISTRICTS.length).fill(0);

  // Fast 20m spatial hash for O(1) spacing checks during layout generation
  const genCell = 20;
  const genBuckets = new Map<string, Array<{ x: number; z: number }>>();
  const hasNearbyHouse = (x: number, z: number): boolean => {
    const cx = Math.floor(x / genCell);
    const cz = Math.floor(z / genCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = genBuckets.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const h = list[i];
          if (Math.hypot(x - h.x, z - h.z) <= CLAY_MIN_SPACING_M) {
            return true;
          }
        }
      }
    }
    return false;
  };
  const recordGenHouse = (x: number, z: number) => {
    const key = `${Math.floor(x / genCell)},${Math.floor(z / genCell)}`;
    let list = genBuckets.get(key);
    if (!list) {
      list = [];
      genBuckets.set(key, list);
    }
    list.push({ x, z });
  };

  // Lot & street grid geometry (meters) — tight authentic Middle-Eastern city grid
  const lotPitchX = 15.2;
  const backAlleyOffsetZ = 13.8; // back-to-back row spacing
  const streetGapZ = 20.6; // facing row spacing across a ~7.2m dirt street
  const blockPairPitchZ = backAlleyOffsetZ + streetGapZ; // 34.4m per double-row block
  const crossStreetGapX = 9.8; // N-S cross dirt streets between blocks

  const isTooCloseToMainRoads = (x: number, z: number): boolean => {
    for (let i = 0; i < roadSegments.length; i++) {
      const r = roadSegments[i];
      if (distToSegment2D(x, z, r.x0, r.z0, r.x1, r.z1) < CLAY_MIN_ROAD_CLEARANCE_M) {
        return true;
      }
    }
    return false;
  };

  const isOverlappingFootprint = (x: number, z: number, pad = 7.8): boolean => {
    for (let i = 0; i < existingFootprints.length; i++) {
      const f = existingFootprints[i];
      if (
        x >= f.minX - pad &&
        x <= f.maxX + pad &&
        z >= f.minZ - pad &&
        z <= f.maxZ + pad
      ) {
        return true;
      }
    }
    return false;
  };

  const isValidHouseSpot = (x: number, z: number): boolean => {
    if (Math.abs(x) > CLAY_WORLD_HALF - 30 || Math.abs(z) > CLAY_WORLD_HALF - 30) return false;
    if (isTooCloseToMainRoads(x, z)) return false;
    if (isInOuterRiverCorridor(x, z, 7.0)) return false;
    if (isOverlappingFootprint(x, z, 7.8)) return false;

    // Small open spawn plaza around (-38, -8) so player starts cleanly with clear sightlines
    if (x > -58 && x < -10 && z > -22 && z < 6) return false;

    if (hasNearbyHouse(x, z)) return false;
    return true;
  };

  const pushSafeStreet = (x0: number, z0: number, x1: number, z1: number, width: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 12) return;
    const steps = Math.max(1, Math.ceil(len / 14));
    let segStart: number | null = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sx = x0 + (x1 - x0) * t;
      const sz = z0 + (z1 - z0) * t;
      const dry =
        s < steps &&
        !isInOuterRiverCorridor(
          sx + ((x1 - x0) / steps) * 0.5,
          sz + ((z1 - z0) / steps) * 0.5,
          1.0
        );
      if (dry && segStart === null) {
        segStart = t;
      } else if (!dry && segStart !== null) {
        const ax = x0 + (x1 - x0) * segStart;
        const az = z0 + (z1 - z0) * segStart;
        const bx = x0 + (x1 - x0) * t;
        const bz = z0 + (z1 - z0) * t;
        if (Math.hypot(bx - ax, bz - az) >= 12) {
          cityRoads.push({ x0: ax, z0: az, x1: bx, z1: bz, width });
        }
        segStart = null;
      }
    }
  };

  let lastVariant = -1;
  let lastColorIdx = -1;

  for (let dIdx = 0; dIdx < CLAY_CITY_DISTRICTS.length && houses.length < CLAY_HOUSE_COUNT; dIdx++) {
    const d = CLAY_CITY_DISTRICTS[dIdx];
    const startHouseCount = houses.length;

    const colXs: number[] = [];
    const crossStreetXs: number[] = [];
    let cx = d.minX + 9;
    let colInBlock = 0;
    while (cx <= d.maxX - 9) {
      colXs.push(cx);
      colInBlock++;
      if (colInBlock >= d.blockCols) {
        const roadX = cx + lotPitchX * 0.5 + crossStreetGapX * 0.5;
        if (roadX < d.maxX - 6) crossStreetXs.push(roadX);
        cx += lotPitchX + crossStreetGapX;
        colInBlock = 0;
      } else {
        cx += lotPitchX;
      }
    }

    const blockStartZ = d.minZ + 11;
    const hStreetZs: number[] = [];
    let minZPlaced = Infinity;
    let maxZPlaced = -Infinity;
    let minXPlaced = Infinity;
    let maxXPlaced = -Infinity;

    for (
      let zBase = blockStartZ;
      zBase <= d.maxZ - 11 && houses.length < CLAY_HOUSE_COUNT;
      zBase += blockPairPitchZ
    ) {
      const northRowZ = zBase;
      const southRowZ = zBase + backAlleyOffsetZ;
      const facingStreetNorthZ = northRowZ - streetGapZ * 0.5;
      const facingStreetSouthZ = southRowZ + streetGapZ * 0.5;

      const rowDefs: Array<{ z: number; baseRotY: number }> = [
        { z: northRowZ, baseRotY: Math.PI },
        { z: southRowZ, baseRotY: 0 },
      ];

      let placedOnNorth = 0;
      let placedOnSouth = 0;

      for (let rIdx = 0; rIdx < rowDefs.length && houses.length < CLAY_HOUSE_COUNT; rIdx++) {
        const row = rowDefs[rIdx];
        if (row.z > d.maxZ - 9) continue;

        for (let c = 0; c < colXs.length && houses.length < CLAY_HOUSE_COUNT; c++) {
          const x = colXs[c] + (rand() - 0.5) * 1.1;
          const z = row.z + (rand() - 0.5) * 0.8;

          if (!isValidHouseSpot(x, z)) continue;

          // Guarantee neighbors differ in both architectural style & color tone
          let variantIndex = Math.floor(rand() * CLAY_VARIANT_COUNT);
          if (variantIndex === lastVariant) {
            variantIndex = (variantIndex + 1 + Math.floor(rand() * (CLAY_VARIANT_COUNT - 1))) % CLAY_VARIANT_COUNT;
          }
          lastVariant = variantIndex;

          let colorIdx = Math.floor(rand() * CLAY_HOUSE_COLOR_PALETTE.length);
          if (colorIdx === lastColorIdx) {
            colorIdx = (colorIdx + 1 + Math.floor(rand() * (CLAY_HOUSE_COLOR_PALETTE.length - 1))) % CLAY_HOUSE_COLOR_PALETTE.length;
          }
          lastColorIdx = colorIdx;

          const y = sampleClayHouseGroundY(x, z);
          const sx = 0.84 + rand() * 0.24; // [0.84, 1.08]
          const sy = 0.88 + rand() * 0.28; // [0.88, 1.16]
          const sz = 0.84 + rand() * 0.24; // [0.84, 1.08]
          // Natural slight angular variance while facing the street
          const rotY = row.baseRotY + (rand() - 0.5) * 0.1;
          const colorHex = CLAY_HOUSE_COLOR_PALETTE[colorIdx];

          houses.push({
            x,
            y,
            z,
            sx,
            sy,
            sz,
            rotY,
            colorHex,
            clusterIndex: dIdx,
            variantIndex,
          });
          recordGenHouse(x, z);

          colliders.push({
            x,
            y,
            z,
            halfW: CLAY_HOUSE_BASE_W * 0.5 * sx,
            halfD: CLAY_HOUSE_BASE_D * 0.5 * sz,
            height: CLAY_VARIANT_COLLIDER_HEIGHTS[variantIndex] * sy,
            cos: Math.cos(-rotY),
            sin: Math.sin(-rotY),
          });

          districtCounts[dIdx]++;
          if (rIdx === 0) placedOnNorth++;
          else placedOnSouth++;
          if (z < minZPlaced) minZPlaced = z;
          if (z > maxZPlaced) maxZPlaced = z;
          if (x < minXPlaced) minXPlaced = x;
          if (x > maxXPlaced) maxXPlaced = x;
        }
      }

      if (placedOnNorth > 0 && facingStreetNorthZ >= d.minZ - 2) {
        hStreetZs.push(facingStreetNorthZ);
      }
      if (placedOnSouth > 0 && facingStreetSouthZ <= d.maxZ + 2) {
        hStreetZs.push(facingStreetSouthZ);
      }
    }

    if (houses.length > startHouseCount) {
      const roadX0 = Math.max(d.minX, minXPlaced - 9);
      const roadX1 = Math.min(d.maxX, maxXPlaced + 9);
      const uniqueHZ: number[] = [];
      for (const hz of hStreetZs) {
        if (!uniqueHZ.some((existing) => Math.abs(existing - hz) < 8)) {
          uniqueHZ.push(hz);
        }
      }
      for (let i = 0; i < uniqueHZ.length; i++) {
        const w = i === 0 || i === uniqueHZ.length - 1 ? CLAY_AVENUE_WIDTH : CLAY_CITY_STREET_WIDTH;
        pushSafeStreet(roadX0, uniqueHZ[i], roadX1, uniqueHZ[i], w);
      }

      const roadZ0 = Math.max(d.minZ, minZPlaced - 9);
      const roadZ1 = Math.min(d.maxZ, maxZPlaced + 9);
      for (const vx of crossStreetXs) {
        if (vx >= roadX0 - 4 && vx <= roadX1 + 4) {
          pushSafeStreet(vx, roadZ0, vx, roadZ1, CLAY_CITY_STREET_WIDTH);
        }
      }
      pushSafeStreet(roadX0, roadZ0, roadX0, roadZ1, CLAY_AVENUE_WIDTH);
      pushSafeStreet(roadX1, roadZ0, roadX1, roadZ1, CLAY_AVENUE_WIDTH);
    }
  }

  return { houses, colliders, cityRoads, districtCounts };
}

export function buildClayHouseSpatialGrid(
  colliders: ReadonlyArray<ClayHouseCollider>,
  cellSize = CLAY_SPATIAL_CELL_SIZE
): ClayHouseSpatialGrid {
  const buckets = new Map<string, ClayHouseCollider[]>();

  for (let i = 0; i < colliders.length; i++) {
    const h = colliders[i];
    const boundR = Math.hypot(h.halfW, h.halfD) + 1.0;
    const minCx = Math.floor((h.x - boundR) / cellSize);
    const maxCx = Math.floor((h.x + boundR) / cellSize);
    const minCz = Math.floor((h.z - boundR) / cellSize);
    const maxCz = Math.floor((h.z + boundR) / cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push(h);
      }
    }
  }

  return {
    cellSize,
    buckets,
    query: (x: number, z: number, range = cellSize): ClayHouseCollider[] => {
      const seen = new Set<ClayHouseCollider>();
      const out: ClayHouseCollider[] = [];
      const minCx = Math.floor((x - range) / cellSize);
      const maxCx = Math.floor((x + range) / cellSize);
      const minCz = Math.floor((z - range) / cellSize);
      const maxCz = Math.floor((z + range) / cellSize);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const list = buckets.get(`${cx},${cz}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const h = list[i];
            if (!seen.has(h)) {
              seen.add(h);
              out.push(h);
            }
          }
        }
      }
      return out;
    },
  };
}

export function resolveClayHousePlayerSlide(
  px: number,
  pz: number,
  playerFootY: number,
  nearbyHouses: ReadonlyArray<ClayHouseCollider>,
  playerRadius = CLAY_PLAYER_RADIUS_M
): { x: number; z: number; collided: boolean } {
  let outX = px;
  let outZ = pz;
  let collided = false;

  for (let i = 0; i < nearbyHouses.length; i++) {
    const h = nearbyHouses[i];
    if (playerFootY >= h.y + h.height) continue;
    if (playerFootY + 1.78 <= h.y) continue;

    const dx = outX - h.x;
    const dz = outZ - h.z;
    let localX = dx * h.cos + dz * h.sin;
    let localZ = -dx * h.sin + dz * h.cos;

    const limitX = h.halfW + playerRadius;
    const limitZ = h.halfD + playerRadius;

    if (Math.abs(localX) < limitX && Math.abs(localZ) < limitZ) {
      const overlapX = limitX - Math.abs(localX);
      const overlapZ = limitZ - Math.abs(localZ);
      if (overlapX < overlapZ) {
        localX = localX >= 0 ? limitX : -limitX;
      } else {
        localZ = localZ >= 0 ? limitZ : -limitZ;
      }
      outX = h.x + localX * h.cos - localZ * h.sin;
      outZ = h.z + localX * h.sin + localZ * h.cos;
      collided = true;
    }
  }

  return { x: outX, z: outZ, collided };
}

export function intersectSegmentClayHouses(
  p0x: number,
  p0y: number,
  p0z: number,
  p1x: number,
  p1y: number,
  p1z: number,
  grid: ClayHouseSpatialGrid
): ClayHouseRayHit | null {
  const midX = (p0x + p1x) * 0.5;
  const midZ = (p0z + p1z) * 0.5;
  const segHalf = Math.hypot(p1x - p0x, p1z - p0z) * 0.5;
  const candidates = grid.query(midX, midZ, segHalf + 18);
  if (candidates.length === 0) return null;

  let bestT = 2;
  let bestHouse: ClayHouseCollider | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const h = candidates[i];
    const minY = h.y;
    const maxY = h.y + h.height;

    if (p0y > maxY && p1y > maxY) continue;
    if (p0y < minY && p1y < minY) continue;

    const dx0 = p0x - h.x;
    const dz0 = p0z - h.z;
    const l0x = dx0 * h.cos + dz0 * h.sin;
    const l0z = -dx0 * h.sin + dz0 * h.cos;

    const dx1 = p1x - h.x;
    const dz1 = p1z - h.z;
    const l1x = dx1 * h.cos + dz1 * h.sin;
    const l1z = -dx1 * h.sin + dz1 * h.cos;

    const dirX = l1x - l0x;
    const dirY = p1y - p0y;
    const dirZ = l1z - l0z;

    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dirX) < 1e-8) {
      if (Math.abs(l0x) > h.halfW) continue;
    } else {
      const inv = 1 / dirX;
      let t1 = (-h.halfW - l0x) * inv;
      let t2 = (h.halfW - l0x) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dirY) < 1e-8) {
      if (p0y < minY || p0y > maxY) continue;
    } else {
      const inv = 1 / dirY;
      let t1 = (minY - p0y) * inv;
      let t2 = (maxY - p0y) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dirZ) < 1e-8) {
      if (Math.abs(l0z) > h.halfD) continue;
    } else {
      const inv = 1 / dirZ;
      let t1 = (-h.halfD - l0z) * inv;
      let t2 = (h.halfD - l0z) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin >= 0 && tMin <= 1 && tMin < bestT) {
      bestT = tMin;
      bestHouse = h;
    }
  }

  if (!bestHouse) return null;
  return {
    t: bestT,
    x: p0x + (p1x - p0x) * bestT,
    y: p0y + (p1y - p0y) * bestT,
    z: p0z + (p1z - p0z) * bestT,
    house: bestHouse,
  };
}
