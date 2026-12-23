/**
 * Pure deterministic math, architecture & collision engine for Map 3:
 * Fallujah — Squad Edition (1000m x 1000m).
 *
 * Key guarantees enforced mathematically and verified by unit tests:
 * - Zero rivers, canals, or reeds (continuous arid urban/desert terrain at y = 0).
 * - Iconic Squad Fallujah layout: Route Michigan main 4-lane highway, central
 *   crossroads with Jersey barriers & T-wall checkpoints, Al-Rashid Mosque plaza,
 *   central Bazaar souq, Water Tower landmark, dense orthogonal neighborhoods,
 *   and outer Iraqi date palm groves.
 * - EVERY SINGLE HOUSE is:
 *     1. Solid (wall-by-wall 3D OBB colliders blocking movement & bullets).
 *     2. Enterable (open front doorway >= 1.6m wide x 2.45m high).
 *     3. Equipped with real open WINDOWS on ALL 4 exterior walls (see-through & shoot-through).
 *     4. Equipped with a physical walkable STAIRCASE leading directly to an open rooftop hatch,
 *        plus flat rooftop walkable slabs surrounded by waist-high tactical parapet walls.
 *
 * Zero Three.js imports so it runs cleanly in Node.js unit tests.
 */

import type { Aabb3, WalkableSlab } from './desertOutpostMath';
import type { ClayHouseRayHit } from './clayHousesMath';

export const FALLUJAH_SIZE = 5000;
export const FALLUJAH_HALF = FALLUJAH_SIZE * 0.5;
export const FALLUJAH_PLAYABLE_LIMIT = 2450;

export const FALLUJAH_HIGHWAY_WIDTH = 16.0;
export const FALLUJAH_AVENUE_WIDTH = 12.0;
export const FALLUJAH_STREET_WIDTH = 7.5;
export const FALLUJAH_ALLEY_WIDTH = 5.0;
export const FALLUJAH_PACKED_ALLEY = 2.0;

export const FALLUJAH_FLOOR_SLAB_Y = 0.08;
export const FALLUJAH_WALL_T = 0.34;
export const FALLUJAH_FLOOR_H = 3.6;
export const FALLUJAH_PARAPET_H = 0.95;
export const FALLUJAH_DOOR_W = 1.65;
export const FALLUJAH_DOOR_H = 2.45;
export const FALLUJAH_WINDOW_W = 1.5;
export const FALLUJAH_WINDOW_SILL_Y = 1.05;
export const FALLUJAH_WINDOW_TOP_Y = 2.28;
export const FALLUJAH_STAIR_W = 1.55;
export const FALLUJAH_STAIR_RUN = 5.6;

export const FALLUJAH_WALL_PALETTE = [
  '#D9CCB6', // Sun-bleached limestone plaster
  '#CBBBA3', // Warm Fallujah sandstone
  '#BEB4A4', // Weathered Iraqi cement
  '#CCA985', // Dusty ochre brick plaster
  '#B8AE9E', // Dusty grey stucco
  '#C49678', // Faded Iraqi terracotta plaster
  '#B8C1B4', // Pale dusty sage cement
  '#A9B7BE', // Weathered powder-blue plaster
  '#A69B8C', // Grimy mortar brown
  '#9E9B95', // Raw poured concrete
  '#D4BE9B', // Sun-baked pale saffron stucco
  '#B59F8E', // Scorched dusty sienna
] as const;

export const FALLUJAH_ROOF_COLOR = '#948876';
export const FALLUJAH_PARAPET_COLOR = '#B4A894';
export const FALLUJAH_INTERIOR_WALL_COLOR = '#C9BEAA';
export const FALLUJAH_STAIR_COLOR = '#9E9383';
export const FALLUJAH_FRAME_COLOR = '#3F3125';
export const FALLUJAH_SILL_COLOR = '#B0A490';
export const FALLUJAH_TWALL_COLOR = '#9E978B';
export const FALLUJAH_REBAR_COLOR = '#4E3A2F';
export const FALLUJAH_SCORCH_COLOR = '#2C2824';
export const FALLUJAH_SHUTTER_COLOR = '#5A6165';

export type FallujahDistrict =
  | 'michigan_bazaar'
  | 'jolan_nw'
  | 'nazal_sw'
  | 'east_quarter'
  | 'industrial_se'
  | 'downtown_towers'
  | 'villa_estates'
  | 'outskirts';

export type FallujahHouseArchetype = 'house' | 'villa' | 'highrise';
export type FallujahStyleVariant =
  | 'traditional'
  | 'modern_concrete'
  | 'bazaar_arched'
  | 'balcony_flat'
  | 'corner_fortified';
export type FallujahDamageState = 'scarred' | 'partially_ruined' | 'shelled_skeleton';

export type FallujahCardinalYaw = 0 | 1 | 2 | 3; // * Math.PI/2 (door faces +Z, +X, -Z, -X)

export interface FallujahRoadSpec {
  id: string;
  kind: 'highway' | 'avenue' | 'street' | 'alley';
  x: number;
  z: number;
  width: number;
  length: number;
}

export interface FallujahBox3D {
  /** World-space min/max corners */
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  kind:
    | 'wall_ext'
    | 'wall_int'
    | 'floor'
    | 'roof'
    | 'parapet'
    | 'stair_step'
    | 'frame'
    | 'sill'
    | 'awning'
    | 'water_tank'
    | 'ac_unit'
    | 'twall'
    | 'jersey'
    | 'hesco'
    | 'mosque_wall'
    | 'mosque_arch'
    | 'minaret'
    | 'dome_base'
    | 'tower'
    | 'car'
    | 'balcony'
    | 'pilaster'
    | 'cornice'
    | 'shutter'
    | 'stair_cap'
    | 'scorch'
    | 'rebar'
    | 'ruin_slab';
  solid: boolean;
  /** True when the collider blocks movement & bullets completely */
  bulletSolid: boolean;
  colorHex: string;
  /** Optional awning tint index */
  awningColorIdx?: number;
}

export interface FallujahWindowOpening {
  wall: 'front' | 'back' | 'left' | 'right';
  floorIndex: number; // 0 = ground, 1 = second floor
  /** World center of window opening */
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
}

export interface FallujahHouseSpec {
  id: number;
  district: FallujahDistrict;
  archetype: FallujahHouseArchetype;
  styleVariant: FallujahStyleVariant;
  damageState: FallujahDamageState;
  /** World center of building footprint */
  x: number;
  z: number;
  /** 0 = door faces +Z, 1 = door faces +X, 2 = door faces -Z, 3 = door faces -X */
  yawQuarter: FallujahCardinalYaw;
  /** Local footprint size BEFORE rotation (X = width left-right, Z = depth front-back) */
  width: number;
  depth: number;
  stories: 1 | 2 | 3 | 4 | 5;
  wallColorHex: string;
  wallColorIdx: number;
  hasAwning: boolean;
  awningColorIdx: number;
  hasRoofTank: boolean;
  hasAcUnit: boolean;
  /** World-space doorway entry point just outside the door */
  doorOutside: { x: number; z: number };
  /** World-space doorway center point on the threshold */
  doorThreshold: { x: number; z: number };
  /** World-space interior room standing point inside the house */
  interiorCenter: { x: number; z: number };
  /** World-space rooftop standing center */
  roofCenter: { x: number; y: number; z: number };
  /** World-space staircase bottom & top anchor points */
  stairBottom: { x: number; y: number; z: number };
  stairTop: { x: number; y: number; z: number };
  /** Real open window openings (guaranteed on all 4 exterior walls) */
  windows: FallujahWindowOpening[];
  /** World-space solid geometry & collider parts */
  boxes: FallujahBox3D[];
  /** World-space walkable floor, stair & roof slabs */
  walkableSlabs: WalkableSlab[];
  /** World-space AABB footprint for fast spatial queries */
  bound: Aabb3;
}

export interface FallujahPalmSpec {
  id: number;
  x: number;
  y: number;
  z: number;
  height: number;
  trunkRadius: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  frondColorIndex: 0 | 1;
}

export interface FallujahTreeSpec {
  id: number;
  species: 'realisticTree' | 'tree1' | 'tree2';
  x: number;
  y: number;
  z: number;
  height: number;
  trunkRadius: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  tintIndex: number;
}

export interface FallujahPropCollider {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface FallujahPalmCollider {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface FallujahLandmarkInfo {
  mosque: { x: number; z: number; w: number; d: number };
  waterTower: { x: number; z: number; radius: number; height: number };
  checkpointAlpha: { x: number; z: number };
  checkpointBravo: { x: number; z: number };
}

export interface FallujahSpatialGrid {
  cellSize: number;
  allBoxes: Aabb3[];
  palms: FallujahPalmCollider[];
  queryBoxes: (x: number, z: number, range: number) => Aabb3[];
  queryPalms: (x: number, z: number, range: number) => FallujahPalmCollider[];
  slideCircle: (
    x: number,
    z: number,
    footY: number,
    radius?: number,
    entityHeight?: number
  ) => { x: number; z: number; collided: boolean };
  raycastSegment: (
    p0x: number,
    p0y: number,
    p0z: number,
    p1x: number,
    p1y: number,
    p1z: number
  ) => ClayHouseRayHit | null;
}

export interface FallujahParkSpec {
  id: string;
  nameAr: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  hasFountain: boolean;
  hasPergolas: boolean;
}

export interface FallujahSkylineTowerSpec {
  id: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  roofY: number;
  floors: number;
  colorIdx: number;
  hasPenthouse: boolean;
  hasAntenna: boolean;
  hasTanks: boolean;
  stairBoxes: FallujahBox3D[];
  walkableSlabs: WalkableSlab[];
}

export interface FallujahDetailTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale?: number;
  tiltX?: number;
  tiltZ?: number;
  colorIdx?: number;
}

export interface FallujahRuinSpec {
  id: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: 1 | 2 | 3 | 4;
  yawQuarter: FallujahCardinalYaw;
  wallColorHex: string;
  boxes: FallujahBox3D[];
  walkableSlabs: WalkableSlab[];
  stairBottom: { x: number; y: number; z: number };
  stairTop: { x: number; y: number; z: number };
}

export interface FallujahFurnitureItem {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scaleX?: number;
  scaleZ?: number;
  tiltX?: number;
  tiltZ?: number;
  colorIdx?: number;
  houseId: number;
  floorIndex: number;
}

export interface FallujahFurnitureCollections {
  rugs: FallujahFurnitureItem[];
  sofas: FallujahFurnitureItem[];
  tables: FallujahFurnitureItem[];
  chairs: FallujahFurnitureItem[];
  beds: FallujahFurnitureItem[];
  cabinets: FallujahFurnitureItem[];
  shelves: FallujahFurnitureItem[];
  indoorDebris: FallujahFurnitureItem[];
  totalCount: number;
}

export interface FallujahDetailCollections {
  streetLamps: FallujahDetailTransform[];
  brokenLamps: FallujahDetailTransform[];
  crates: FallujahDetailTransform[];
  barrels: FallujahDetailTransform[];
  rubble: FallujahDetailTransform[];
  sandbags: FallujahDetailTransform[];
  bollards: FallujahDetailTransform[];
  trashBins: FallujahDetailTransform[];
  dumpsters: FallujahDetailTransform[];
  trashBags: FallujahDetailTransform[];
  cardboard: FallujahDetailTransform[];
  razorWire: FallujahDetailTransform[];
  craters: FallujahDetailTransform[];
  asphaltChunks: FallujahDetailTransform[];
  benches: FallujahDetailTransform[];
  pergolas: FallujahDetailTransform[];
  bushes: FallujahDetailTransform[];
  signs: FallujahDetailTransform[];
  dragonsTeeth: FallujahDetailTransform[];
  acBanks: FallujahDetailTransform[];
  extraTanks: FallujahDetailTransform[];
  satelliteDishes: FallujahDetailTransform[];
  marketStalls: FallujahDetailTransform[];
  totalCount: number;
}

export interface FallujahLayout {
  spawn: { x: number; z: number; yaw: number };
  roads: FallujahRoadSpec[];
  houses: FallujahHouseSpec[];
  ruins: FallujahRuinSpec[];
  skylineTowers: FallujahSkylineTowerSpec[];
  parks: FallujahParkSpec[];
  props: FallujahBox3D[];
  furniture: FallujahFurnitureCollections;
  details: FallujahDetailCollections;
  palms: FallujahPalmSpec[];
  trees: FallujahTreeSpec[];
  walkableSlabs: WalkableSlab[];
  landmarks: FallujahLandmarkInfo;
  spatialGrid: FallujahSpatialGrid;
}

export function createFallujahRng(seed = 20041108): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Flat, continuous arid terrain inside 5km city core with gentle outer desert dunes (zero rivers/canals). */
export function fallujahHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= 560) return 0;
  const blend = Math.min(1, (r - 560) / 680);
  const dunes =
    (Math.sin(x * 0.0042) * Math.cos(z * 0.0038) * 2.2 +
      Math.sin((x + z) * 0.0021) * 1.4 +
      1.2) *
    blend;
  return Math.max(0, dunes);
}

/**
 * Transforms a local AABB (centered at 0,0) by a cardinal 90-degree rotation
 * and translates it by (ox, oz). Guaranteed exact axis-aligned output!
 */
function transformLocalBox(
  ox: number,
  oz: number,
  yawQuarter: FallujahCardinalYaw,
  lx0: number,
  ly0: number,
  lz0: number,
  lx1: number,
  ly1: number,
  lz1: number
): { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number } {
  const corners: Array<[number, number]> = [
    [lx0, lz0],
    [lx1, lz0],
    [lx1, lz1],
    [lx0, lz1],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < 4; i++) {
    const [cx, cz] = corners[i];
    let wx = cx;
    let wz = cz;
    if (yawQuarter === 1) {
      // +90°: local +Z -> world +X, local +X -> world -Z
      wx = cz;
      wz = -cx;
    } else if (yawQuarter === 2) {
      // 180°: local +Z -> world -Z, local +X -> world -X
      wx = -cx;
      wz = -cz;
    } else if (yawQuarter === 3) {
      // 270°: local +Z -> world -X, local +X -> world +Z
      wx = -cz;
      wz = cx;
    }
    if (ox + wx < minX) minX = ox + wx;
    if (ox + wx > maxX) maxX = ox + wx;
    if (oz + wz < minZ) minZ = oz + wz;
    if (oz + wz > maxZ) maxZ = oz + wz;
  }

  return {
    minX,
    minY: Math.min(ly0, ly1),
    minZ,
    maxX,
    maxY: Math.max(ly0, ly1),
    maxZ,
  };
}

function transformLocalPoint(
  ox: number,
  oz: number,
  yawQuarter: FallujahCardinalYaw,
  lx: number,
  lz: number
): { x: number; z: number } {
  if (yawQuarter === 1) return { x: ox + lz, z: oz - lx };
  if (yawQuarter === 2) return { x: ox - lx, z: oz - lz };
  if (yawQuarter === 3) return { x: ox - lz, z: oz + lx };
  return { x: ox + lx, z: oz + lz };
}

function transformLocalSlab(
  ox: number,
  oz: number,
  yawQuarter: FallujahCardinalYaw,
  lx0: number,
  lz0: number,
  lx1: number,
  lz1: number,
  yStart: number,
  yEnd: number,
  localSlope: 'none' | 'x' | 'z' = 'none'
): WalkableSlab {
  const b = transformLocalBox(ox, oz, yawQuarter, lx0, 0, lz0, lx1, 0, lz1);
  if (localSlope === 'none') {
    return {
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      yStart,
      yEnd,
      slopeAxis: 'none',
    };
  }
  // Map slope direction cleanly through the 90-degree rotation
  // In local coords: 'z' means height goes from yStart (at lz0) to yEnd (at lz1).
  if (localSlope === 'z') {
    if (yawQuarter === 0) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart, yEnd, slopeAxis: 'z' };
    if (yawQuarter === 1) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart, yEnd, slopeAxis: 'x' };
    if (yawQuarter === 2) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart: yEnd, yEnd: yStart, slopeAxis: 'z' };
    return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart: yEnd, yEnd: yStart, slopeAxis: 'x' };
  }
  // localSlope === 'x'
  if (yawQuarter === 0) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart, yEnd, slopeAxis: 'x' };
  if (yawQuarter === 1) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart: yEnd, yEnd: yStart, slopeAxis: 'z' };
  if (yawQuarter === 2) return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart: yEnd, yEnd: yStart, slopeAxis: 'x' };
  return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, yStart, yEnd, slopeAxis: 'z' };
}

/**
 * Generates one complete enterable Iraqi Fallujah house:
 * - Solid exterior walls with REAL open doorway (+Z) & open windows on ALL 4 sides.
 * - Stepped interior staircase leading straight up to an open rooftop hatch.
 * - Split walkable roof slabs around the stairwell opening (no floating floor over stairs!).
 * - Waist-high tactical parapet walls with corner battlements surrounding the roof.
 * - Roof water tank, AC unit, and optional bazaar awning on main-street buildings.
 */
function buildEnterableHouse(
  id: number,
  district: FallujahDistrict,
  x: number,
  z: number,
  yawQuarter: FallujahCardinalYaw,
  width: number,
  depth: number,
  stories: 1 | 2 | 3 | 4 | 5,
  wallColorIdx: number,
  hasAwning: boolean,
  awningColorIdx: number,
  hasRoofTank: boolean,
  hasAcUnit: boolean,
  archetype: FallujahHouseArchetype = 'house',
  styleVariant: FallujahStyleVariant = 'traditional',
  damageState: FallujahDamageState = 'scarred',
  allowOverhang = true
): FallujahHouseSpec {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const t = FALLUJAH_WALL_T;
  const floorY = FALLUJAH_FLOOR_SLAB_Y;
  const wallColorHex = FALLUJAH_WALL_PALETTE[wallColorIdx % FALLUJAH_WALL_PALETTE.length];
  const trimHex =
    styleVariant === 'modern_concrete'
      ? '#959086'
      : styleVariant === 'bazaar_arched'
        ? '#B79D7E'
        : styleVariant === 'balcony_flat'
          ? '#A89F92'
          : FALLUJAH_SILL_COLOR;
  const boxes: FallujahBox3D[] = [];
  const walkableSlabs: WalkableSlab[] = [];
  const windows: FallujahWindowOpening[] = [];

  const pushBox = (
    lx0: number,
    ly0: number,
    lz0: number,
    lx1: number,
    ly1: number,
    lz1: number,
    kind: FallujahBox3D['kind'],
    solid: boolean,
    bulletSolid: boolean,
    colorHex: string,
    extra?: { awningColorIdx?: number }
  ) => {
    const b = transformLocalBox(x, z, yawQuarter, lx0, ly0, lz0, lx1, ly1, lz1);
    boxes.push({ ...b, kind, solid, bulletSolid, colorHex, ...extra });
  };

  // Helper: Build a wall along local X axis at lzCenter with optional doorway + windows
  const addWallX = (
    lzCenter: number,
    wallName: 'front' | 'back',
    floorIdx: number,
    yBase: number,
    h: number,
    openings: Array<{ cx: number; w: number; y0: number; y1: number; isWindow: boolean }>
  ) => {
    const lz0 = lzCenter - t * 0.5;
    const lz1 = lzCenter + t * 0.5;
    const sorted = [...openings].sort((a, b) => a.cx - b.cx);
    let cursor = -hw;
    for (const op of sorted) {
      const ox0 = Math.max(-hw + t, op.cx - op.w * 0.5);
      const ox1 = Math.min(hw - t, op.cx + op.w * 0.5);
      if (ox0 > cursor + 0.02) {
        pushBox(cursor, yBase, lz0, ox0, yBase + h, lz1, 'wall_ext', true, true, wallColorHex);
      }
      if (op.y0 > 0.02) {
        pushBox(ox0, yBase, lz0, ox1, yBase + op.y0, lz1, 'wall_ext', true, true, wallColorHex);
      }
      if (op.y1 < h - 0.02) {
        pushBox(ox0, yBase + op.y1, lz0, ox1, yBase + h, lz1, 'wall_ext', true, true, wallColorHex);
      }
      if (op.isWindow) {
        pushBox(ox0 - 0.08, yBase + op.y0 - 0.09, lz0 - 0.07, ox1 + 0.08, yBase + op.y0 + 0.03, lz1 + 0.07, 'sill', false, false, trimHex);
        // Projecting sun-hood / window brow for distinct Iraqi architectural shadow relief
        if (styleVariant !== 'corner_fortified') {
          const hoodOut = wallName === 'front' ? 0.24 : 0.14;
          pushBox(
            ox0 - 0.12,
            yBase + op.y1 + 0.02,
            wallName === 'front' ? lz0 : lz0 - hoodOut,
            ox1 + 0.12,
            yBase + op.y1 + 0.14,
            wallName === 'front' ? lz1 + hoodOut : lz1,
            'cornice',
            false,
            false,
            trimHex
          );
        }
        pushBox(ox0, yBase + op.y0, lz0 + 0.06, ox0 + 0.06, yBase + op.y1, lz1 - 0.06, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(ox1 - 0.06, yBase + op.y0, lz0 + 0.06, ox1, yBase + op.y1, lz1 - 0.06, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(ox0, yBase + op.y1 - 0.06, lz0 + 0.06, ox1, yBase + op.y1, lz1 - 0.06, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        const midX = (ox0 + ox1) * 0.5;
        pushBox(midX - 0.025, yBase + op.y0, lz0 + 0.1, midX + 0.025, yBase + op.y1, lz1 - 0.1, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        // Dark soot scorch plume above blasted windows on ruined/scarred buildings
        if (damageState !== 'scarred' || ((id + floorIdx) % 3 === 0 && wallName === 'front')) {
          const sOut = wallName === 'front' ? lz1 + 0.02 : lz0 - 0.02;
          pushBox(
            ox0 - 0.04,
            yBase + op.y1 + 0.04,
            Math.min(sOut, sOut - 0.02),
            ox1 + 0.04,
            Math.min(yBase + h - 0.08, yBase + op.y1 + 0.72),
            Math.max(sOut, sOut + 0.02),
            'scorch',
            false,
            false,
            FALLUJAH_SCORCH_COLOR
          );
        }
        const wPt = transformLocalPoint(x, z, yawQuarter, op.cx, lzCenter);
        windows.push({
          wall: wallName,
          floorIndex: floorIdx,
          cx: wPt.x,
          cy: yBase + (op.y0 + op.y1) * 0.5,
          cz: wPt.z,
          width: ox1 - ox0,
          height: op.y1 - op.y0,
        });
      } else {
        pushBox(ox0, yBase, lz0 + 0.04, ox0 + 0.07, yBase + op.y1, lz1 - 0.04, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(ox1 - 0.07, yBase, lz0 + 0.04, ox1, yBase + op.y1, lz1 - 0.04, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(ox0, yBase + op.y1 - 0.07, lz0 + 0.04, ox1, yBase + op.y1, lz1 - 0.04, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        // Projecting lintel hood over doorway
        pushBox(ox0 - 0.16, yBase + op.y1 + 0.02, lz0, ox1 + 0.16, yBase + op.y1 + 0.18, lz1 + 0.28, 'cornice', false, false, trimHex);
      }
      cursor = ox1;
    }
    if (cursor < hw - 0.02) {
      pushBox(cursor, yBase, lz0, hw, yBase + h, lz1, 'wall_ext', true, true, wallColorHex);
    }
  };

  // Helper: Build a wall along local Z axis at lxCenter with windows
  const addWallZ = (
    lxCenter: number,
    wallName: 'left' | 'right',
    floorIdx: number,
    yBase: number,
    h: number,
    openings: Array<{ cz: number; w: number; y0: number; y1: number; isWindow: boolean }>
  ) => {
    const lx0 = lxCenter - t * 0.5;
    const lx1 = lxCenter + t * 0.5;
    const sorted = [...openings].sort((a, b) => a.cz - b.cz);
    let cursor = -hd + t;
    const endZ = hd - t;
    for (const op of sorted) {
      const oz0 = Math.max(-hd + t, op.cz - op.w * 0.5);
      const oz1 = Math.min(endZ, op.cz + op.w * 0.5);
      if (oz0 > cursor + 0.02) {
        pushBox(lx0, yBase, cursor, lx1, yBase + h, oz0, 'wall_ext', true, true, wallColorHex);
      }
      if (op.y0 > 0.02) {
        pushBox(lx0, yBase, oz0, lx1, yBase + op.y0, oz1, 'wall_ext', true, true, wallColorHex);
      }
      if (op.y1 < h - 0.02) {
        pushBox(lx0, yBase + op.y1, oz0, lx1, yBase + h, oz1, 'wall_ext', true, true, wallColorHex);
      }
      if (op.isWindow) {
        pushBox(lx0 - 0.07, yBase + op.y0 - 0.09, oz0 - 0.08, lx1 + 0.07, yBase + op.y0 + 0.03, oz1 + 0.08, 'sill', false, false, trimHex);
        pushBox(lx0 + 0.06, yBase + op.y0, oz0, lx1 - 0.06, yBase + op.y1, oz0 + 0.06, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(lx0 + 0.06, yBase + op.y0, oz1 - 0.06, lx1 - 0.06, yBase + op.y1, oz1, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        pushBox(lx0 + 0.06, yBase + op.y1 - 0.06, oz0, lx1 - 0.06, yBase + op.y1, oz1, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        const midZ = (oz0 + oz1) * 0.5;
        pushBox(lx0 + 0.1, yBase + op.y0, midZ - 0.025, lx1 - 0.1, yBase + op.y1, midZ + 0.025, 'frame', false, false, FALLUJAH_FRAME_COLOR);
        if (damageState === 'shelled_skeleton' || (damageState === 'partially_ruined' && (id + floorIdx) % 2 === 0)) {
          const sx = wallName === 'right' ? lx1 + 0.02 : lx0 - 0.02;
          pushBox(sx - 0.015, yBase + op.y1 + 0.03, oz0, sx + 0.015, Math.min(yBase + h - 0.1, yBase + op.y1 + 0.65), oz1, 'scorch', false, false, FALLUJAH_SCORCH_COLOR);
        }
        const wPt = transformLocalPoint(x, z, yawQuarter, lxCenter, op.cz);
        windows.push({
          wall: wallName,
          floorIndex: floorIdx,
          cx: wPt.x,
          cy: yBase + (op.y0 + op.y1) * 0.5,
          cz: wPt.z,
          width: oz1 - oz0,
          height: op.y1 - op.y0,
        });
      }
      cursor = oz1;
    }
    if (cursor < endZ - 0.02) {
      pushBox(lx0, yBase, cursor, lx1, yBase + h, endZ, 'wall_ext', true, true, wallColorHex);
    }
  };

  // --- Ground floor slab (flush solid base) ---
  pushBox(-hw, 0, -hd, hw, floorY, hd, 'floor', false, false, FALLUJAH_INTERIOR_WALL_COLOR);
  walkableSlabs.push(transformLocalSlab(x, z, yawQuarter, -hw, -hd, hw, hd, floorY, floorY, 'none'));

  // Stairwell hugs interior right wall (+X side): clear climb from front-right (+Z) toward back-right (-Z)
  const stairW = Math.min(FALLUJAH_STAIR_W, Math.max(1.35, width * 0.16));
  const stairX1 = hw - t - 0.02;
  const stairX0 = stairX1 - stairW;
  const stairRun = Math.min(FALLUJAH_STAIR_RUN, Math.max(4.4, depth - 3.6));
  const stairZ0 = -hd + t + 1.35;
  const stairZ1 = stairZ0 + stairRun;

  const addStairFlight = (yStart: number, yEnd: number) => {
    const stepCount = 12;
    const stepH = (yEnd - yStart) / stepCount;
    const stepD = (stairZ1 - stairZ0) / stepCount;
    for (let s = 0; s < stepCount; s++) {
      const sz1 = stairZ1 - s * stepD;
      const sz0 = sz1 - stepD;
      const topY = yStart + (s + 1) * stepH;
      pushBox(stairX0, Math.max(yStart, topY - stepH - 0.14), sz0, stairX1, topY, sz1, 'stair_step', false, true, FALLUJAH_STAIR_COLOR);
    }
    walkableSlabs.push(
      transformLocalSlab(x, z, yawQuarter, stairX0 - 0.08, stairZ0 - 0.08, stairX1 + 0.08, stairZ1 + 0.08, yEnd, yStart, 'z')
    );
    if (stairZ1 - 1.25 > stairZ0 + 1.25) {
      pushBox(stairX0 - 0.12, yStart, stairZ0 + 1.25, stairX0, yStart + 0.9, stairZ1 - 1.25, 'wall_int', true, true, FALLUJAH_INTERIOR_WALL_COLOR);
    }
  };

  const addFloorOrRoofWithHatch = (yTop: number, thickness: number, isRoof: boolean) => {
    const y0 = yTop - thickness;
    const color = isRoof ? FALLUJAH_ROOF_COLOR : FALLUJAH_INTERIOR_WALL_COLOR;
    const kind: FallujahBox3D['kind'] = isRoof ? 'roof' : 'floor';
    const hatchZ0 = stairZ0 - 0.02;
    const hatchZ1 = stairZ1 - 0.6;
    pushBox(-hw, y0, -hd, stairX0, yTop, hd, kind, false, true, color);
    walkableSlabs.push(transformLocalSlab(x, z, yawQuarter, -hw + t * 0.6, -hd + t * 0.6, stairX0, hd - t * 0.6, yTop, yTop, 'none'));
    if (hatchZ0 > -hd + 0.1) {
      pushBox(stairX0, y0, -hd, hw, yTop, hatchZ0, kind, false, true, color);
      walkableSlabs.push(transformLocalSlab(x, z, yawQuarter, stairX0, -hd + t * 0.6, hw - t * 0.6, hatchZ0 + 0.06, yTop, yTop, 'none'));
    }
    if (hatchZ1 < hd - 0.1) {
      pushBox(stairX0, y0, hatchZ1, hw, yTop, hd, kind, false, true, color);
      walkableSlabs.push(transformLocalSlab(x, z, yawQuarter, stairX0, hatchZ1, hw - t * 0.6, hd - t * 0.6, yTop, yTop, 'none'));
    }
  };

  for (let f = 0; f < stories; f++) {
    const yBase = floorY + f * FALLUJAH_FLOOR_H;
    const isGround = f === 0;
    const yTop = yBase + FALLUJAH_FLOOR_H;

    const frontOpenings: Array<{ cx: number; w: number; y0: number; y1: number; isWindow: boolean }> = [];
    if (isGround) {
      const doorCx = -1.25;
      frontOpenings.push({ cx: doorCx, w: FALLUJAH_DOOR_W, y0: 0, y1: FALLUJAH_DOOR_H, isWindow: false });
      const winLeftCx = -hw + t + 1.45;
      if (winLeftCx < doorCx - FALLUJAH_DOOR_W * 0.5 - 0.9) {
        frontOpenings.push({ cx: winLeftCx, w: Math.min(FALLUJAH_WINDOW_W, 1.35), y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true });
      }
      frontOpenings.push({ cx: 1.55, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true });
    } else {
      frontOpenings.push({ cx: -hw * 0.44, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true });
      frontOpenings.push({ cx: hw * 0.16, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true });
    }
    addWallX(hd - t * 0.5, 'front', f, yBase, FALLUJAH_FLOOR_H, frontOpenings);

    addWallX(-hd + t * 0.5, 'back', f, yBase, FALLUJAH_FLOOR_H, [
      { cx: -hw * 0.45, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true },
      { cx: Math.min(0.65, stairX0 - 1.1), w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true },
    ]);

    addWallZ(-hw + t * 0.5, 'left', f, yBase, FALLUJAH_FLOOR_H, [
      { cz: -hd * 0.4, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true },
      { cz: hd * 0.35, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true },
    ]);

    addWallZ(hw - t * 0.5, 'right', f, yBase, FALLUJAH_FLOOR_H, [
      { cz: 0.4, w: FALLUJAH_WINDOW_W, y0: FALLUJAH_WINDOW_SILL_Y, y1: FALLUJAH_WINDOW_TOP_Y, isWindow: true },
    ]);

    addStairFlight(yBase, yTop);
    addFloorOrRoofWithHatch(yTop, 0.24, f === stories - 1);

    // Horizontal concrete floor belt cornice between stories (breaks up flat cube facades!)
    if (f > 0 || styleVariant !== 'traditional') {
      pushBox(-hw - 0.14, yTop - 0.22, -hd - 0.14, hw + 0.14, yTop + 0.04, hd + 0.14, 'cornice', false, false, trimHex);
    }

    // Cantilevered Iraqi balconies with railings on street-facing upper floors only (keep 2m alleys completely open!)
    if (allowOverhang && !isGround && (styleVariant === 'balcony_flat' || archetype === 'highrise' || (archetype === 'villa' && f === 1))) {
      const bW = Math.min(width * 0.62, 6.2);
      const bX0 = -hw + 0.7;
      const bX1 = bX0 + bW;
      const bZ0 = hd;
      const bZ1 = hd + 1.25;
      pushBox(bX0, yBase - 0.06, bZ0, bX1, yBase + 0.14, bZ1, 'balcony', true, true, trimHex);
      // Solid concrete half-wall or open steel rail
      if (styleVariant === 'balcony_flat' || id % 2 === 0) {
        pushBox(bX0, yBase + 0.14, bZ1 - 0.14, bX1, yBase + 0.96, bZ1, 'balcony', true, true, wallColorHex);
        pushBox(bX0, yBase + 0.14, bZ0, bX0 + 0.14, yBase + 0.96, bZ1, 'balcony', true, true, trimHex);
        pushBox(bX1 - 0.14, yBase + 0.14, bZ0, bX1, yBase + 0.96, bZ1, 'balcony', true, true, trimHex);
      } else {
        pushBox(bX0, yBase + 0.88, bZ1 - 0.08, bX1, yBase + 0.96, bZ1, 'frame', true, true, FALLUJAH_SHUTTER_COLOR);
        for (let rx = bX0 + 0.2; rx <= bX1 - 0.1; rx += 0.9) {
          pushBox(rx - 0.03, yBase + 0.14, bZ1 - 0.07, rx + 0.03, yBase + 0.9, bZ1 - 0.01, 'frame', false, false, FALLUJAH_SHUTTER_COLOR);
        }
      }
    }

    // Storefront roll-down corrugated metal shutter on right side of bazaar/house ground floor
    if (isGround && (styleVariant === 'bazaar_arched' || (hasAwning && id % 3 === 0))) {
      const shX0 = Math.max(0.25, hw - 3.6);
      const shX1 = hw - 0.65;
      if (shX1 > shX0 + 0.8) {
        pushBox(shX0, 1.55, hd + 0.02, shX1, 2.68, hd + 0.11, 'shutter', false, true, FALLUJAH_SHUTTER_COLOR);
      }
    }

    if (allowOverhang && isGround && hasAwning) {
      pushBox(-hw + 0.6, 2.75, hd, hw - 0.6, 2.92, hd + 1.45, 'awning', false, false, FALLUJAH_WALL_PALETTE[0], {
        awningColorIdx,
      });
    }
  }

  // --- Exterior corner pilasters / structural columns (SOLID! eliminates flat-box sameness!) ---
  const roofY = floorY + stories * FALLUJAH_FLOOR_H;
  if (styleVariant === 'modern_concrete' || styleVariant === 'bazaar_arched' || archetype !== 'house') {
    for (const px of [-hw - 0.06, hw - 0.28]) {
      for (const pz of [-hd - 0.06, hd - 0.28]) {
        pushBox(px, 0, pz, px + 0.34, roofY + 0.1, pz + 0.34, 'pilaster', true, true, trimHex);
      }
    }
    if (width >= 12) {
      pushBox(-0.18, 0, -hd - 0.1, 0.18, roofY, -hd + 0.08, 'pilaster', true, true, trimHex);
    }
  }

  // --- Varied & Battle-Damaged Rooftop Parapet Walls ---
  const pH = FALLUJAH_PARAPET_H + (styleVariant === 'corner_fortified' ? 0.32 : 0);
  const pT = 0.28;
  if (damageState === 'partially_ruined') {
    // Broken/stepped front parapet with collapsed notch!
    pushBox(-hw, roofY, hd - pT, -1.2, roofY + pH, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-1.2, roofY, hd - pT, 1.4, roofY + pH * 0.38, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(1.4, roofY, hd - pT, hw, roofY + pH * 0.86, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd, hw, roofY + pH, -hd + pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd + pT, -hw + pT, roofY + pH, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(hw - pT, roofY, -hd + pT, hw, roofY + pH * 0.72, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    // Exposed rusted steel rebar rods poking from damaged front corner
    for (let r = 0; r < 4; r++) {
      pushBox(-0.9 + r * 0.55, roofY + pH * 0.36, hd - 0.18, -0.84 + r * 0.55, roofY + pH * 0.36 + 0.65 + (r % 2) * 0.3, hd - 0.12, 'rebar', false, false, FALLUJAH_REBAR_COLOR);
    }
  } else if (damageState === 'shelled_skeleton') {
    // Heavy blast-scarred jagged parapet + corner concrete blast pillars + rebar bundles
    pushBox(-hw, roofY, hd - pT, -hw + 2.2, roofY + pH * 1.1, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(hw - 2.4, roofY, hd - pT, hw, roofY + pH * 0.55, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd, hw * 0.3, roofY + pH * 0.9, -hd + pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd + pT, -hw + pT, roofY + pH * 0.85, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(hw - pT, roofY, -hd + pT, hw, roofY + pH * 0.45, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    for (let r = 0; r < 5; r++) {
      pushBox(-hw + 2.4 + r * 0.6, roofY, hd - 0.18, -hw + 2.46 + r * 0.6, roofY + 0.75 + (r % 3) * 0.28, hd - 0.12, 'rebar', false, false, FALLUJAH_REBAR_COLOR);
    }
  } else {
    pushBox(-hw, roofY, hd - pT, hw, roofY + pH, hd, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd, hw, roofY + pH, -hd + pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(-hw, roofY, -hd + pT, -hw + pT, roofY + pH, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    pushBox(hw - pT, roofY, -hd + pT, hw, roofY + pH, hd - pT, 'parapet', true, true, FALLUJAH_PARAPET_COLOR);
    // Corner battlement piers for distinctive Iraqi skyline silhouettes
    if (styleVariant === 'corner_fortified' || archetype === 'villa') {
      for (const [cx, cz] of [[-hw, -hd], [hw - 0.55, -hd], [-hw, hd - 0.55], [hw - 0.55, hd - 0.55]] as const) {
        pushBox(cx, roofY + pH, cz, cx + 0.55, roofY + pH + 0.42, cz + 0.55, 'parapet', false, false, trimHex);
      }
    }
  }

  // Solid rooftop utility penthouse placed strictly clear of stairwell exit & water tank
  if ((archetype === 'highrise' || (stories >= 2 && id % 3 === 0)) && width >= 10.5) {
    const capH = archetype === 'highrise' ? 2.6 : 2.05;
    pushBox(-hw + 2.85, roofY, -hd + 0.35, Math.min(stairX0 - 0.9, -hw + 4.75), roofY + capH, -hd + 2.15, 'stair_cap', true, true, trimHex);
  }

  // Unfinished Iraqi construction rebar rods projecting from rooftop corner columns
  if (damageState === 'scarred' && id % 4 === 1) {
    for (const [cx, cz] of [[-hw + 0.2, hd - 0.2], [hw - 0.2, -hd + 0.2]] as const) {
      pushBox(cx - 0.04, roofY + pH, cz - 0.04, cx + 0.04, roofY + pH + 0.95, cz + 0.04, 'rebar', false, false, FALLUJAH_REBAR_COLOR);
      pushBox(cx + 0.1, roofY + pH, cz - 0.04, cx + 0.18, roofY + pH + 0.78, cz + 0.04, 'rebar', false, false, FALLUJAH_REBAR_COLOR);
    }
  }

  if (hasRoofTank) {
    pushBox(-hw + 1.1, roofY, -hd + 1.1, -hw + 2.45, roofY + 1.65, -hd + 2.45, 'water_tank', true, true, '#2B4E6E');
  }
  if (hasAcUnit) {
    pushBox(-hw + 1.15, roofY, hd - 2.35, -hw + 2.2, roofY + 0.85, hd - 1.35, 'ac_unit', true, true, '#A8A49B');
  }

  // Subtle dark blast-scorch patches on ground/lower facade corners for war-torn realism
  if (damageState !== 'scarred' || id % 2 === 0) {
    pushBox(-hw + 0.4, 0.25, hd + 0.01, -hw + 1.6, 1.85, hd + 0.04, 'scorch', false, false, FALLUJAH_SCORCH_COLOR);
  }

  const doorOutside = transformLocalPoint(x, z, yawQuarter, -1.25, hd + 1.45);
  const doorThreshold = transformLocalPoint(x, z, yawQuarter, -1.25, hd - t * 0.5);
  const interiorCenter = transformLocalPoint(x, z, yawQuarter, -1.25, 0);
  const roofCenterPt = transformLocalPoint(x, z, yawQuarter, -1.25, 0);
  const stairBottomPt = transformLocalPoint(x, z, yawQuarter, (stairX0 + stairX1) * 0.5, stairZ1 - 0.3);
  const stairTopPt = transformLocalPoint(x, z, yawQuarter, (stairX0 + stairX1) * 0.5, stairZ0 + 0.3);

  const bound = transformLocalBox(x, z, yawQuarter, -hw, 0, -hd, hw, roofY + pH + 1.7, hd + (allowOverhang && hasAwning ? 1.5 : 0));

  return {
    id,
    district,
    archetype,
    styleVariant,
    damageState,
    x,
    z,
    yawQuarter,
    width,
    depth,
    stories,
    wallColorHex,
    wallColorIdx,
    hasAwning,
    awningColorIdx,
    hasRoofTank,
    hasAcUnit,
    doorOutside,
    doorThreshold,
    interiorCenter,
    roofCenter: { x: roofCenterPt.x, y: roofY, z: roofCenterPt.z },
    stairBottom: { x: stairBottomPt.x, y: floorY, z: stairBottomPt.z },
    stairTop: { x: stairTopPt.x, y: roofY, z: stairTopPt.z },
    windows,
    boxes,
    walkableSlabs,
    bound,
  };
}

/**
 * Generates a dramatically bombed-out skeletal concrete war ruin:
 * - Exposed reinforced concrete columns & sagging/partial floor slabs.
 * - Jagged blown-open walls exposing rubble piles inside.
 * - Protruding rusted steel rebar rods jutting out of shattered edges!
 */
function buildDestroyedRuin(
  id: number,
  x: number,
  z: number,
  yawQuarter: FallujahCardinalYaw,
  width: number,
  depth: number,
  floors: 1 | 2 | 3 | 4,
  wallColorHex: string
): FallujahRuinSpec {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const boxes: FallujahBox3D[] = [];
  const walkableSlabs: WalkableSlab[] = [];
  const pushBox = (
    lx0: number, ly0: number, lz0: number,
    lx1: number, ly1: number, lz1: number,
    kind: FallujahBox3D['kind'],
    solid: boolean,
    colorHex: string
  ) => {
    const b = transformLocalBox(x, z, yawQuarter, lx0, ly0, lz0, lx1, ly1, lz1);
    boxes.push({ ...b, kind, solid, bulletSolid: solid, colorHex });
  };

  const concrete = '#9B9488';
  const totalH = floors * FALLUJAH_FLOOR_H;

  // Exposed structural corner & mid concrete columns (some snapped short!)
  for (const cx of [-hw + 0.25, 0, hw - 0.25]) {
    for (const cz of [-hd + 0.25, hd - 0.25]) {
      const snapped = cx > 0 && cz > 0 ? totalH * 0.62 : cx < 0 && cz < 0 ? totalH : totalH * 0.84;
      pushBox(cx - 0.22, 0, cz - 0.22, cx + 0.22, snapped, cz + 0.22, 'pilaster', true, concrete);
      for (let r = 0; r < 3; r++) {
        const rx = cx - 0.12 + r * 0.12;
        pushBox(rx, snapped, cz - 0.05, rx + 0.04, snapped + 0.7 + r * 0.25, cz + 0.01, 'rebar', false, FALLUJAH_REBAR_COLOR);
      }
    }
  }

  // Jagged blown-open residual exterior wall stumps (solid hollow war shell)
  pushBox(-hw, 0, -hd, hw * 0.55, Math.min(totalH, 5.2), -hd + 0.36, 'wall_ext', true, wallColorHex);
  pushBox(-hw, 0, -hd + 0.36, -hw + 0.36, Math.min(totalH * 0.75, 6.2), hd * 0.45, 'wall_ext', true, wallColorHex);
  pushBox(hw - 0.36, 0, -hd + 0.36, hw, 2.35, hd * 0.18, 'wall_ext', true, wallColorHex);
  pushBox(-hw, 0, hd - 0.36, -hw + 2.8, 1.9, hd, 'wall_ext', true, wallColorHex);
  pushBox(hw - 2.6, 0, hd - 0.36, hw, 2.6, hd, 'wall_ext', true, wallColorHex);
  pushBox(-hw + 0.6, 0.2, -hd + 0.36, -hw + 3.2, 3.1, -hd + 0.42, 'scorch', false, FALLUJAH_SCORCH_COLOR);

  // Solid rubble/concrete slab ground base + climbable exterior/interior stair up to 2nd floor!
  const stairX1 = hw - 0.6;
  const stairX0 = stairX1 - 1.5;
  const stairZ0 = -hd + 0.8;
  const stairZ1 = Math.min(hd - 0.8, stairZ0 + 5.6);
  const topH = Math.min(FALLUJAH_FLOOR_H, totalH);
  const steps = 12;
  const stepH = topH / steps;
  const stepD = (stairZ1 - stairZ0) / steps;
  for (let s = 0; s < steps; s++) {
    const sz1 = stairZ1 - s * stepD;
    const sz0 = sz1 - stepD;
    const y1 = (s + 1) * stepH;
    pushBox(stairX0, Math.max(0, y1 - stepH - 0.16), sz0, stairX1, y1, sz1, 'stair_step', false, FALLUJAH_STAIR_COLOR);
  }
  walkableSlabs.push(
    transformLocalSlab(x, z, yawQuarter, stairX0 - 0.1, stairZ0 - 0.1, stairX1 + 0.1, stairZ1 + 0.1, topH, 0, 'z')
  );
  // Connecting solid upper landing slab from stair top to broken 2nd-floor deck
  if (floors >= 2) {
    pushBox(-hw + 0.1, FALLUJAH_FLOOR_H - 0.24, -hd + 0.1, hw - 0.5, FALLUJAH_FLOOR_H, hd * 0.35, 'ruin_slab', false, concrete);
    walkableSlabs.push(
      transformLocalSlab(x, z, yawQuarter, -hw + 0.2, -hd + 0.2, hw - 0.5, hd * 0.35, FALLUJAH_FLOOR_H, FALLUJAH_FLOOR_H, 'none')
    );
  } else {
    walkableSlabs.push(
      transformLocalSlab(x, z, yawQuarter, stairX0 - 0.2, -hd + 0.2, hw - 0.4, stairZ0 + 0.2, topH, topH, 'none')
    );
  }
  for (let f = 2; f < floors; f++) {
    const sy = f * FALLUJAH_FLOOR_H;
    const xCut = f % 2 === 0 ? hw * 0.2 : -hw * 0.15;
    pushBox(-hw + 0.1, sy, -hd + 0.1, xCut, sy + 0.28, hd * 0.35, 'ruin_slab', false, concrete);
    walkableSlabs.push(
      transformLocalSlab(x, z, yawQuarter, -hw + 0.2, -hd + 0.2, xCut, hd * 0.35, sy + 0.28, sy + 0.28, 'none')
    );
    for (let r = 0; r < 5; r++) {
      pushBox(xCut, sy + 0.08, -hd + 0.8 + r * 1.15, xCut + 0.85 + (r % 2) * 0.4, sy + 0.15, -hd + 0.86 + r * 1.15, 'rebar', false, FALLUJAH_REBAR_COLOR);
    }
  }

  // Ground-floor fallen concrete chunk (solid cover, kept clear of stair climb!)
  pushBox(-hw * 0.72, 0, -hd * 0.3, -hw * 0.15, 0.78, hd * 0.28, 'ruin_slab', true, concrete);

  const stairBottomPt = transformLocalPoint(x, z, yawQuarter, (stairX0 + stairX1) * 0.5, stairZ1 - 0.25);
  const stairTopPt = transformLocalPoint(x, z, yawQuarter, (stairX0 + stairX1) * 0.5, stairZ0 + 0.25);

  return {
    id, x, z, width, depth, floors, yawQuarter, wallColorHex, boxes, walkableSlabs,
    stairBottom: { x: stairBottomPt.x, y: 0, z: stairBottomPt.z },
    stairTop: { x: stairTopPt.x, y: topH, z: stairTopPt.z },
  };
}

/**
 * Generates the iconic Al-Rashid Mosque landmark (open walled courtyard,
 * dome prayer hall, twin tall minarets, entrance arch) — zero dead interior!
 */
function buildFallujahMosque(mx: number, mz: number): FallujahBox3D[] {
  const out: FallujahBox3D[] = [];
  const add = (
    dx0: number, y0: number, dz0: number, dx1: number, y1: number, dz1: number,
    kind: FallujahBox3D['kind'], colorHex: string, solid = true
  ) => {
    out.push({
      minX: mx + dx0, minY: y0, minZ: mz + dz0,
      maxX: mx + dx1, maxY: y1, maxZ: mz + dz1,
      kind, solid, bulletSolid: solid, colorHex,
    });
  };
  const plaster = '#E2D6BF';
  const trim = '#C5B596';
  const domeTeal = '#2F8F83';
  const w = 34;
  const d = 30;
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Courtyard outer walls (with wide southern entrance facing Route Michigan)
  add(-hw, 0, hd - 0.5, -3.2, 3.1, hd, 'mosque_wall', plaster);
  add(3.2, 0, hd - 0.5, hw, 3.1, hd, 'mosque_wall', plaster);
  add(-3.2, 3.1, hd - 0.6, 3.2, 5.2, hd + 0.1, 'mosque_arch', trim);
  add(-hw, 0, -hd, hw, 3.1, -hd + 0.5, 'mosque_wall', plaster);
  add(-hw, 0, -hd + 0.5, -hw + 0.5, 3.1, hd - 0.5, 'mosque_wall', plaster);
  add(hw - 0.5, 0, -hd + 0.5, hw, 3.1, hd - 0.5, 'mosque_wall', plaster);

  // Main prayer hall on northern half of courtyard (open tall archway entrance)
  add(-11, 0, -hd + 0.8, 11, 7.6, -2.5, 'mosque_wall', plaster);
  add(-11.4, 7.6, -hd + 0.4, 11.4, 8.6, -2.1, 'mosque_arch', trim);
  // Stepped turquoise dome drum (cylindrical/turquoise dome visual rendered in fallujahMap.ts)
  add(-4.4, 8.6, -11.5, 4.4, 10.6, -3.2, 'dome_base', domeTeal);

  // Twin tall Fallujah minarets flanking south courtyard facade
  for (const sx of [-13.5, 13.5]) {
    add(sx - 1.4, 0, hd - 3.6, sx + 1.4, 21.0, hd - 0.8, 'minaret', plaster);
    add(sx - 2.0, 15.0, hd - 4.2, sx + 2.0, 16.0, hd - 0.2, 'mosque_arch', trim);
    add(sx - 1.1, 21.0, hd - 3.3, sx + 1.1, 23.6, hd - 1.1, 'dome_base', domeTeal);
  }
  return out;
}

/**
 * Generates iconic elevated Fallujah concrete water tower landmark.
 */
function buildWaterTower(tx: number, tz: number): FallujahBox3D[] {
  const out: FallujahBox3D[] = [];
  const legCol = '#9A9286';
  const tankCol = '#BDB4A5';
  for (const lx of [-3.2, 3.2]) {
    for (const lz of [-3.2, 3.2]) {
      out.push({
        minX: tx + lx - 0.55, minY: 0, minZ: tz + lz - 0.55,
        maxX: tx + lx + 0.55, maxY: 16.5, maxZ: tz + lz + 0.55,
        kind: 'tower', solid: true, bulletSolid: true, colorHex: legCol,
      });
    }
  }
  // Elevated concrete tank drum bounding box
  out.push({
    minX: tx - 4.8, minY: 16.5, minZ: tz - 4.8,
    maxX: tx + 4.8, maxY: 23.2, maxZ: tz + 4.8,
    kind: 'tower', solid: true, bulletSolid: true, colorHex: tankCol,
  });
  return out;
}

function overlapsAny(a: Aabb3, list: ReadonlyArray<Aabb3>, pad = 0): boolean {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (
      a.maxX + pad >= b.minX &&
      a.minX - pad <= b.maxX &&
      a.maxZ + pad >= b.minZ &&
      a.minZ - pad <= b.maxZ
    ) {
      return true;
    }
  }
  return false;
}

function buildSpatialGrid(
  solidBoxes: Aabb3[],
  bulletBoxes: Aabb3[],
  palms: FallujahPalmCollider[],
  cellSize = 20
): FallujahSpatialGrid {
  const boxMap = new Map<string, Aabb3[]>();
  const bulletMap = new Map<string, Aabb3[]>();
  const palmMap = new Map<string, FallujahPalmCollider[]>();

  const key = (cx: number, cz: number) => `${cx},${cz}`;

  const insertBoxes = (target: Map<string, Aabb3[]>, list: Aabb3[]) => {
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const cx0 = Math.floor(b.minX / cellSize);
      const cx1 = Math.floor(b.maxX / cellSize);
      const cz0 = Math.floor(b.minZ / cellSize);
      const cz1 = Math.floor(b.maxZ / cellSize);
      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const k = key(cx, cz);
          let arr = target.get(k);
          if (!arr) {
            arr = [];
            target.set(k, arr);
          }
          arr.push(b);
        }
      }
    }
  };
  insertBoxes(boxMap, solidBoxes);
  insertBoxes(bulletMap, bulletBoxes);

  for (let i = 0; i < palms.length; i++) {
    const p = palms[i];
    const cx = Math.floor(p.x / cellSize);
    const cz = Math.floor(p.z / cellSize);
    const k = key(cx, cz);
    let arr = palmMap.get(k);
    if (!arr) {
      arr = [];
      palmMap.set(k, arr);
    }
    arr.push(p);
  }

  const queryBoxes = (x: number, z: number, range: number): Aabb3[] => {
    const cx0 = Math.floor((x - range) / cellSize);
    const cx1 = Math.floor((x + range) / cellSize);
    const cz0 = Math.floor((z - range) / cellSize);
    const cz1 = Math.floor((z + range) / cellSize);
    const seen = new Set<Aabb3>();
    const out: Aabb3[] = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const arr = boxMap.get(key(cx, cz));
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
  };

  const queryPalms = (x: number, z: number, range: number): FallujahPalmCollider[] => {
    const cx0 = Math.floor((x - range) / cellSize);
    const cx1 = Math.floor((x + range) / cellSize);
    const cz0 = Math.floor((z - range) / cellSize);
    const cz1 = Math.floor((z + range) / cellSize);
    const out: FallujahPalmCollider[] = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const arr = palmMap.get(key(cx, cz));
        if (arr) out.push(...arr);
      }
    }
    return out;
  };

  const slideCircle = (
    x: number,
    z: number,
    footY: number,
    radius = 0.44,
    entityHeight = 1.78
  ): { x: number; z: number; collided: boolean } => {
    let cx = x;
    let cz = z;
    let collided = false;
    const nearBoxes = queryBoxes(x, z, radius + 3.0);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < nearBoxes.length; i++) {
        const b = nearBoxes[i];
        // Ignore boxes below auto-step height or above soldier head
        if (b.maxY <= footY + 0.45 || b.minY >= footY + entityHeight) continue;
        const nearX = Math.max(b.minX, Math.min(b.maxX, cx));
        const nearZ = Math.max(b.minZ, Math.min(b.maxZ, cz));
        const dx = cx - nearX;
        const dz = cz - nearZ;
        const distSq = dx * dx + dz * dz;
        if (distSq >= radius * radius) continue;
        collided = true;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          cx += (dx / dist) * push;
          cz += (dz / dist) * push;
        } else {
          // Push out along shallowest axis
          const dl = cx - b.minX;
          const dr = b.maxX - cx;
          const dt = cz - b.minZ;
          const db = b.maxZ - cz;
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) cx = b.minX - radius;
          else if (m === dr) cx = b.maxX + radius;
          else if (m === dt) cz = b.minZ - radius;
          else cz = b.maxZ + radius;
        }
      }
    }
    const nearPalms = queryPalms(cx, cz, radius + 1.2);
    for (let i = 0; i < nearPalms.length; i++) {
      const p = nearPalms[i];
      const dx = cx - p.x;
      const dz = cz - p.z;
      const minDist = radius + p.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        collided = true;
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      }
    }
    return { x: cx, z: cz, collided };
  };

  // Exact slab-intersection raycast against solid bullet walls/slabs/parapets
  const raycastSegment = (
    p0x: number, p0y: number, p0z: number,
    p1x: number, p1y: number, p1z: number
  ): ClayHouseRayHit | null => {
    const minX = Math.min(p0x, p1x);
    const maxX = Math.max(p0x, p1x);
    const minZ = Math.min(p0z, p1z);
    const maxZ = Math.max(p0z, p1z);
    const dx = p1x - p0x;
    const dy = p1y - p0y;
    const dz = p1z - p0z;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const range = Math.max(maxX - minX, maxZ - minZ) * 0.5 + 2;
    const cx0 = Math.floor((midX - range) / cellSize);
    const cx1 = Math.floor((midX + range) / cellSize);
    const cz0 = Math.floor((midZ - range) / cellSize);
    const cz1 = Math.floor((midZ + range) / cellSize);
    const seen = new Set<Aabb3>();
    const near: Aabb3[] = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const arr = bulletMap.get(key(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (!seen.has(b)) {
            seen.add(b);
            near.push(b);
          }
        }
      }
    }

    let bestT = Infinity;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    for (let i = 0; i < near.length; i++) {
      const b = near[i];
      let tmin = 0;
      let tmax = 1;
      let nx = 0;
      let ny = 0;
      let nz = 0;

      // X slab
      if (Math.abs(dx) < 1e-8) {
        if (p0x < b.minX || p0x > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - p0x) * inv;
        let t2 = (b.maxX - p0x) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1; t1 = t2; t2 = tmp; sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1; nx = sign; ny = 0; nz = 0;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      // Y slab
      if (Math.abs(dy) < 1e-8) {
        if (p0y < b.minY || p0y > b.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (b.minY - p0y) * inv;
        let t2 = (b.maxY - p0y) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1; t1 = t2; t2 = tmp; sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1; nx = 0; ny = sign; nz = 0;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      // Z slab
      if (Math.abs(dz) < 1e-8) {
        if (p0z < b.minZ || p0z > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - p0z) * inv;
        let t2 = (b.maxZ - p0z) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1; t1 = t2; t2 = tmp; sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1; nx = 0; ny = 0; nz = sign;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (tmin >= 0 && tmin < bestT && tmin <= 1) {
        bestT = tmin;
        bestNx = nx;
        bestNy = ny;
        bestNz = nz;
      }
    }

    if (bestT > 1) return null;
    const hx = p0x + dx * bestT;
    const hy = p0y + dy * bestT;
    const hz = p0z + dz * bestT;
    void bestNx;
    void bestNy;
    void bestNz;
    return {
      t: bestT,
      x: hx,
      y: hy,
      z: hz,
      house: {
        x: hx,
        y: Math.max(0, hy - 0.5),
        z: hz,
        halfW: 0.5,
        halfD: 0.5,
        height: 4.0,
        cos: 1,
        sin: 0,
      },
    };
  };

  return { cellSize, allBoxes: solidBoxes, palms, queryBoxes, queryPalms, slideCircle, raycastSegment };
}

let cachedFallujahLayout: FallujahLayout | null = null;

/**
 * Generates the complete deterministic Squad-inspired Fallujah map layout.
 */
export function generateFallujahLayout(): FallujahLayout {
  if (cachedFallujahLayout) return cachedFallujahLayout;
  const rand = createFallujahRng(20041108);

  // 1. Road Network — Full 5km x 5km Fallujah highway grid centered on Route Michigan
  const roads: FallujahRoadSpec[] = [
    // Route Michigan (East-West 4-lane main highway spanning 4.8 km)
    { id: 'michigan_ew', kind: 'highway', x: 0, z: 0, width: FALLUJAH_HIGHWAY_WIDTH, length: 4800 },
    // Main North-South Boulevard spanning 4.8 km
    { id: 'central_ns', kind: 'avenue', x: 0, z: 0, width: FALLUJAH_AVENUE_WIDTH, length: 4800 },

    // Inner dense E-W city streets
    { id: 'street_n1', kind: 'street', x: 0, z: -64, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'street_s1', kind: 'street', x: 0, z: 64, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'street_n2', kind: 'street', x: 0, z: -132, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'street_s2', kind: 'street', x: 0, z: 132, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'street_n3', kind: 'street', x: 0, z: -210, width: FALLUJAH_STREET_WIDTH, length: 1650 },
    { id: 'street_s3', kind: 'street', x: 0, z: 210, width: FALLUJAH_STREET_WIDTH, length: 1650 },
    { id: 'street_n4', kind: 'avenue', x: 0, z: -310, width: FALLUJAH_AVENUE_WIDTH, length: 2400 },
    { id: 'street_s4', kind: 'avenue', x: 0, z: 310, width: FALLUJAH_AVENUE_WIDTH, length: 2400 },

    // Inner dense N-S streets
    { id: 'avenue_w1', kind: 'street', x: -74, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'avenue_e1', kind: 'street', x: 74, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'avenue_w2', kind: 'street', x: -148, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'avenue_e2', kind: 'street', x: 148, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1400 },
    { id: 'avenue_w3', kind: 'street', x: -230, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1650 },
    { id: 'avenue_e3', kind: 'street', x: 230, z: 0, width: FALLUJAH_STREET_WIDTH, length: 1650 },
    { id: 'avenue_w4', kind: 'avenue', x: -340, z: 0, width: FALLUJAH_AVENUE_WIDTH, length: 2400 },
    { id: 'avenue_e4', kind: 'avenue', x: 340, z: 0, width: FALLUJAH_AVENUE_WIDTH, length: 2400 },

    // Outer 5km Fallujah Ring Highways & Beltways
    { id: 'ring_n_inner', kind: 'avenue', x: 0, z: -560, width: FALLUJAH_AVENUE_WIDTH, length: 3200 },
    { id: 'ring_s_inner', kind: 'avenue', x: 0, z: 560, width: FALLUJAH_AVENUE_WIDTH, length: 3200 },
    { id: 'ring_w_inner', kind: 'avenue', x: -580, z: 0, width: FALLUJAH_AVENUE_WIDTH, length: 3200 },
    { id: 'ring_e_inner', kind: 'avenue', x: 580, z: 0, width: FALLUJAH_AVENUE_WIDTH, length: 3200 },

    { id: 'ring_n_outer', kind: 'highway', x: 0, z: -1150, width: FALLUJAH_HIGHWAY_WIDTH, length: 4400 },
    { id: 'ring_s_outer', kind: 'highway', x: 0, z: 1150, width: FALLUJAH_HIGHWAY_WIDTH, length: 4400 },
    { id: 'ring_w_outer', kind: 'highway', x: -1150, z: 0, width: FALLUJAH_HIGHWAY_WIDTH, length: 4400 },
    { id: 'ring_e_outer', kind: 'highway', x: 1150, z: 0, width: FALLUJAH_HIGHWAY_WIDTH, length: 4400 },

    // Outer desert supply tracks out near the 2.2km perimeter
    { id: 'ring_n_far', kind: 'alley', x: 0, z: -1850, width: FALLUJAH_ALLEY_WIDTH, length: 4400 },
    { id: 'ring_s_far', kind: 'alley', x: 0, z: 1850, width: FALLUJAH_ALLEY_WIDTH, length: 4400 },
    { id: 'ring_w_far', kind: 'alley', x: -1850, z: 0, width: FALLUJAH_ALLEY_WIDTH, length: 4400 },
    { id: 'ring_e_far', kind: 'alley', x: 1850, z: 0, width: FALLUJAH_ALLEY_WIDTH, length: 4400 },
  ];

  // Landmarks
  const mosquePos = { x: 37, z: -34, w: 34, d: 30 };
  const towerPos = { x: -37, z: 34, radius: 5.5, height: 23.2 };
  const props: FallujahBox3D[] = [
    ...buildFallujahMosque(mosquePos.x, mosquePos.z),
    ...buildWaterTower(towerPos.x, towerPos.z),
  ];

  // 2. Six Landscaped Public Parks & Gardens
  const parks: FallujahParkSpec[] = [
    { id: 'mosque_garden', nameAr: 'حديقة جامع الرشيد', x: 108, z: -36, width: 38, depth: 28, hasFountain: true, hasPergolas: true },
    { id: 'freedom_park', nameAr: 'حديقة الفلوجة المركزية', x: 108, z: 36, width: 46, depth: 32, hasFountain: true, hasPergolas: true },
    { id: 'tower_plaza', nameAr: 'حديقة برج المياه', x: -108, z: 36, width: 38, depth: 28, hasFountain: true, hasPergolas: true },
    { id: 'jolan_park', nameAr: 'حديقة حي الجولان', x: -108, z: -36, width: 40, depth: 30, hasFountain: true, hasPergolas: true },
    { id: 'east_oasis', nameAr: 'متنزه الحي الشرقي', x: 192, z: -98, width: 54, depth: 40, hasFountain: true, hasPergolas: true },
    { id: 'south_botanical', nameAr: 'حديقة النزال الكبرى', x: -192, z: 98, width: 54, depth: 40, hasFountain: true, hasPergolas: true },
  ];

  // Reserved footprints (never place houses/towers over mosque, water tower, parks, or crossroads)
  const reservedBounds: Aabb3[] = [
    { minX: mosquePos.x - 19, minY: 0, minZ: mosquePos.z - 17, maxX: mosquePos.x + 19, maxY: 25, maxZ: mosquePos.z + 17 },
    { minX: towerPos.x - 10, minY: 0, minZ: towerPos.z - 10, maxX: towerPos.x + 10, maxY: 25, maxZ: towerPos.z + 10 },
    ...parks.map((p) => ({
      minX: p.x - p.width * 0.5 - 3,
      minY: 0,
      minZ: p.z - p.depth * 0.5 - 3,
      maxX: p.x + p.width * 0.5 + 3,
      maxY: 20,
      maxZ: p.z + p.depth * 0.5 + 3,
    })),
  ];

  // Concrete Jersey barriers along Route Michigan central median across the entire urban corridor
  for (let bx = -540; bx <= 540; bx += 22) {
    if (
      Math.abs(bx) < 16 ||
      Math.abs(Math.abs(bx) - 74) < 12 ||
      Math.abs(Math.abs(bx) - 148) < 12 ||
      Math.abs(Math.abs(bx) - 230) < 12 ||
      Math.abs(Math.abs(bx) - 340) < 14
    ) {
      continue;
    }
    props.push({
      minX: bx - 4.2, minY: 0, minZ: -0.42,
      maxX: bx + 4.2, maxY: 1.05, maxZ: 0.42,
      kind: 'jersey', solid: true, bulletSolid: true, colorHex: '#A7A095',
    });
  }

  // Checkpoint Alpha & Bravo + outer beltway checkpoints
  const checkpointAlpha = { x: -16, z: -13 };
  const checkpointBravo = { x: 18, z: 13 };
  const addTWall = (x: number, z: number, lenX: number, lenZ: number) => {
    props.push({
      minX: x - lenX * 0.5, minY: 0, minZ: z - lenZ * 0.5,
      maxX: x + lenX * 0.5, maxY: 3.1, maxZ: z + lenZ * 0.5,
      kind: 'twall', solid: true, bulletSolid: true, colorHex: FALLUJAH_TWALL_COLOR,
    });
  };
  const addHesco = (x: number, z: number, w = 2.6, d = 1.6, h = 1.65) => {
    props.push({
      minX: x - w * 0.5, minY: 0, minZ: z - d * 0.5,
      maxX: x + w * 0.5, maxY: h, maxZ: z + d * 0.5,
      kind: 'hesco', solid: true, bulletSolid: true, colorHex: '#B6A27C',
    });
  };

  addTWall(-19, -11, 0.85, 6.5);
  addTWall(-13, -15, 5.2, 0.85);
  addHesco(-11, -11);
  addTWall(19, 11, 0.85, 6.5);
  addTWall(13, 15, 5.2, 0.85);
  addHesco(11, 11);

  for (const cx of [-66, 66, -162, 162, -256, 256, -370, 370, -550, 550]) {
    addTWall(cx, cx < 0 ? -11.5 : 11.5, 6.0, 0.85);
    addHesco(cx + (cx < 0 ? 6 : -6), cx < 0 ? 11.5 : -11.5, 2.8, 1.5, 1.55);
  }
  for (const cz of [-148, 148, -328, 328, -540, 540]) {
    addTWall(cz < 0 ? -9.5 : 9.5, cz, 0.85, 5.8);
    addHesco(cz < 0 ? 9.5 : -9.5, cz + 6, 1.8, 2.6, 1.6);
  }

  // Burnt parked car hulls flanking Route Michigan & main boulevards
  const carSpots: Array<[number, number]> = [
    [-42, -5.6], [48, 5.6], [-98, 5.4], [108, -5.4],
    [-168, -5.5], [176, 5.5], [-248, -5.4], [254, 5.4],
    [-312, 5.5], [318, -5.5], [-418, -5.5], [428, 5.5],
    [-510, 5.4], [520, -5.4], [-4.8, -86], [4.8, 92],
    [-4.8, -176], [4.8, 184], [-4.8, -280], [4.8, 286],
    [-82, -62], [86, 62], [-156, 130], [162, -130],
    [-242, -208], [248, 208], [610, -5.5], [-620, 5.5],
  ];
  for (const [cx, cz] of carSpots) {
    props.push({
      minX: cx - 2.25, minY: 0, minZ: cz - 1.0,
      maxX: cx + 2.25, maxY: 1.5, maxZ: cz + 1.0,
      kind: 'car', solid: true, bulletSolid: true, colorHex: '#47433E',
    });
  }

  // 3. Tightly Packed City Blocks — ZERO empty gaps, EXACT 2.0m CQB alleys between ALL buildings!
  const houses: FallujahHouseSpec[] = [];
  const ruins: FallujahRuinSpec[] = [];
  const houseBounds: Aabb3[] = [...reservedBounds];
  let nextHouseId = 1;

  // Inner street edges dividing the urban core [-340..+340] x [-310..+310] into 8x8 orthogonal blocks
  // Each span reserves a clean 1.6m sidewalk from road asphalt edge (stays strictly east of Euphrates river at x=-348).
  const sidewalkSetback = 1.6;
  const blockSpansX: Array<[number, number]> = [
    [-334 + sidewalkSetback, -233.75 - sidewalkSetback],
    [-226.25 + sidewalkSetback, -151.75 - sidewalkSetback],
    [-144.25 + sidewalkSetback, -77.75 - sidewalkSetback],
    [-70.25 + sidewalkSetback, -6.0 - sidewalkSetback],
    [6.0 + sidewalkSetback, 70.25 - sidewalkSetback],
    [77.75 + sidewalkSetback, 144.25 - sidewalkSetback],
    [151.75 + sidewalkSetback, 226.25 - sidewalkSetback],
    [233.75 + sidewalkSetback, 334 - sidewalkSetback],
  ];
  const blockSpansZ: Array<[number, number]> = [
    [-304 + sidewalkSetback, -213.75 - sidewalkSetback],
    [-206.25 + sidewalkSetback, -135.75 - sidewalkSetback],
    [-128.25 + sidewalkSetback, -67.75 - sidewalkSetback],
    [-60.25 + sidewalkSetback, -8.0 - sidewalkSetback],
    [8.0 + sidewalkSetback, 60.25 - sidewalkSetback],
    [67.75 + sidewalkSetback, 128.25 - sidewalkSetback],
    [135.75 + sidewalkSetback, 206.25 - sidewalkSetback],
    [213.75 + sidewalkSetback, 304 - sidewalkSetback],
  ];

  // Splits a block axis [s0..s1] into tightly packed lots separated by EXACT 2.0m alleys.
  // Deterministic slight size jitter keeps neighboring buildings varied without ever opening empty gaps!
  const splitPackedAxis = (s0: number, s1: number, count: number, gap: number): Array<[number, number]> => {
    const total = s1 - s0;
    const avail = total - (count - 1) * gap;
    const weights: number[] = [];
    let wSum = 0;
    for (let i = 0; i < count; i++) {
      const w = 0.88 + rand() * 0.24;
      weights.push(w);
      wSum += w;
    }
    const out: Array<[number, number]> = [];
    let cursor = s0;
    for (let i = 0; i < count; i++) {
      const seg = i === count - 1 ? s1 - cursor : (avail * weights[i]) / wSum;
      const segClamped = Math.max(9.8, seg);
      const end = i === count - 1 ? s1 : cursor + segClamped;
      out.push([cursor, end]);
      cursor = end + gap;
    }
    return out;
  };

  interface PackedCell {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    yaw: FallujahCardinalYaw;
    facingStreet: boolean;
    district: FallujahDistrict;
    archetype: FallujahHouseArchetype;
    stories: 1 | 2 | 3 | 4 | 5;
    isRuin: boolean;
  }

  const packedCells: PackedCell[] = [];
  for (let bxIdx = 0; bxIdx < blockSpansX.length; bxIdx++) {
    const [bx0, bx1] = blockSpansX[bxIdx];
    const bw = bx1 - bx0;
    const isCoreX = bxIdx >= 2 && bxIdx <= 5;
    // Target realistic Iraqi urban footprints (~17-22m outer, ~14-18m core) so all 64 blocks are 100% full & fast
    const cols = bw > 85 ? 4 : isCoreX && bw > 58 ? 3 : 3;
    const xs = splitPackedAxis(bx0, bx1, cols, FALLUJAH_PACKED_ALLEY);

    for (let bzIdx = 0; bzIdx < blockSpansZ.length; bzIdx++) {
      const [bz0, bz1] = blockSpansZ[bzIdx];
      const bd = bz1 - bz0;
      const isCoreZ = bzIdx >= 2 && bzIdx <= 5;
      const rows = bd > 80 ? 3 : bd > 56 && isCoreZ ? 3 : isCoreZ && bd >= 48 ? 3 : 2;
      const zs = splitPackedAxis(bz0, bz1, rows, FALLUJAH_PACKED_ALLEY);

      for (let r = 0; r < zs.length; r++) {
        const [z0, z1] = zs[r];
        for (let c = 0; c < xs.length; c++) {
          const [x0, x1] = xs[c];
          const cx = (x0 + x1) * 0.5;
          const cz = (z0 + z1) * 0.5;
          const cellW = x1 - x0;
          const cellD = z1 - z0;
          const cellBound: Aabb3 = { minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: 20, maxZ: z1 };

          // Keep Mosque, Water Tower & all 6 Public Parks completely clear!
          if (overlapsAny(cellBound, reservedBounds, 0.2)) continue;

          // Determine front-door facing strictly toward a wide street or clear 2.0m alley!
          let yaw: FallujahCardinalYaw = (r + c) % 2 === 0 ? 0 : 2;
          let facingStreet = false;
          if (r === zs.length - 1) {
            yaw = 0; // South edge -> door faces +Z street
            facingStreet = true;
          } else if (r === 0) {
            yaw = 2; // North edge -> door faces -Z street
            facingStreet = true;
          } else if (c === xs.length - 1) {
            yaw = 1; // East edge -> door faces +X street
            facingStreet = true;
          } else if (c === 0) {
            yaw = 3; // West edge -> door faces -X street
            facingStreet = true;
          }

          const nearMichigan = Math.abs(cz) < 28;
          const dist = Math.hypot(cx, cz);
          const district: FallujahDistrict = nearMichigan
            ? 'michigan_bazaar'
            : cx < 0 && cz < 0
              ? 'jolan_nw'
              : cx < 0 && cz > 0
                ? 'nazal_sw'
                : cx > 0 && cz < 0
                  ? 'east_quarter'
                  : 'industrial_se';

          const stRoll = rand();
          const isCornerHero = nearMichigan && (Math.abs(cx) > 78 && Math.abs(cx) < 270) && stRoll < 0.42;
          const stories: 1 | 2 | 3 | 4 | 5 = isCornerHero
            ? (stRoll < 0.22 ? 5 : 4)
            : dist < 170 && stRoll < 0.2
              ? 4
              : dist < 245 && stRoll < 0.42
                ? 3
                : stRoll < 0.78
                  ? 2
                  : 1;

          const archetype: FallujahHouseArchetype =
            stories >= 4
              ? 'highrise'
              : cellW >= 15.2 && cellD >= 15.2 && stories <= 2 && rand() < 0.28
                ? 'villa'
                : 'house';

          // Convert ~11% of packed cells into bombed-out war ruins right inside the tight blocks!
          const isRuin =
            !isCornerHero &&
            (bxIdx + bzIdx + r * 3 + c * 5) % 9 === 0 &&
            Math.hypot(cx - (-34), cz - 3.4) > 16;

          packedCells.push({
            x0, x1, z0, z1, yaw, facingStreet,
            district: archetype === 'highrise' ? 'downtown_towers' : archetype === 'villa' ? 'villa_estates' : district,
            archetype, stories, isRuin,
          });
        }
      }
    }
  }

  const styleVariants: FallujahStyleVariant[] = [
    'traditional',
    'modern_concrete',
    'bazaar_arched',
    'balcony_flat',
    'corner_fortified',
  ];
  const colorBag = FALLUJAH_WALL_PALETTE.map((_, i) => i);

  for (let si = 0; si < packedCells.length; si++) {
    const cell = packedCells[si];
    const cx = (cell.x0 + cell.x1) * 0.5;
    const cz = (cell.z0 + cell.z1) * 0.5;
    const cellW = cell.x1 - cell.x0;
    const cellD = cell.z1 - cell.z0;
    // Match rotated local (width, depth) strictly to exact world footprint (cellW x cellD)!
    const localW = cell.yaw % 2 === 0 ? cellW : cellD;
    const localD = cell.yaw % 2 === 0 ? cellD : cellW;

    if (cell.isRuin) {
      const colHex = FALLUJAH_WALL_PALETTE[(ruins.length * 3 + 2) % FALLUJAH_WALL_PALETTE.length];
      const rfl = Math.min(4, Math.max(2, cell.stories)) as 2 | 3 | 4;
      const ruin = buildDestroyedRuin(ruins.length + 1, cx, cz, cell.yaw, localW, localD, rfl, colHex);
      ruins.push(ruin);
      houseBounds.push({
        minX: cell.x0, minY: 0, minZ: cell.z0,
        maxX: cell.x1, maxY: rfl * FALLUJAH_FLOOR_H, maxZ: cell.z1,
      });
      continue;
    }

    const colorIdx = colorBag[(si * 5 + Math.floor(rand() * 7)) % colorBag.length];
    const awningColorIdx = (si + Math.floor(rand() * 4)) % 4;
    const styleVariant =
      cell.district === 'michigan_bazaar'
        ? styleVariants[(si + (rand() < 0.45 ? 2 : 0)) % styleVariants.length]
        : cell.archetype === 'highrise'
          ? (si % 2 === 0 ? 'balcony_flat' : 'modern_concrete')
          : cell.archetype === 'villa'
            ? (si % 2 === 0 ? 'corner_fortified' : 'balcony_flat')
            : styleVariants[(si * 3 + Math.floor(rand() * 3)) % styleVariants.length];
    const dmgRoll = rand();
    const damageState: FallujahDamageState =
      dmgRoll < 0.24
        ? 'shelled_skeleton'
        : dmgRoll < 0.62
          ? 'partially_ruined'
          : 'scarred';

    const allowAwning = cell.facingStreet && (cell.district === 'michigan_bazaar' || rand() < 0.34);
    const h = buildEnterableHouse(
      nextHouseId,
      cell.district,
      cx,
      cz,
      cell.yaw,
      localW,
      localD,
      cell.stories,
      colorIdx,
      allowAwning,
      awningColorIdx,
      rand() < 0.78,
      rand() < 0.72,
      cell.archetype,
      styleVariant,
      damageState,
      cell.facingStreet
    );
    houses.push(h);
    houseBounds.push({
      minX: cell.x0, minY: 0, minZ: cell.z0,
      maxX: cell.x1, maxY: cell.stories * FALLUJAH_FLOOR_H + 2.0, maxZ: cell.z1,
    });
    nextHouseId++;
  }

  // Helper: check if point lies on any road
  const isOnRoad = (x: number, z: number, pad = 2.0): boolean => {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const isEW = r.id.includes('_ew') || r.id.startsWith('street_') || r.id.startsWith('ring_n') || r.id.startsWith('ring_s');
      const hw = (isEW ? r.length : r.width) * 0.5 + pad;
      const hd = (isEW ? r.width : r.length) * 0.5 + pad;
      if (Math.abs(x - r.x) <= hw && Math.abs(z - r.z) <= hd) return true;
    }
    return false;
  };

  // 4. Outer Skyline Multi-Story Apartment Towers (5km urban horizon — solid AABBs!)
  const skylineTowers: FallujahSkylineTowerSpec[] = [];
  const towerCandidates: Array<[number, number, number, number, number]> = [];
  // Structured avenue clusters around the 300m–1600m ring
  const ringRadii = [305, 420, 520, 680, 860, 1060, 1320, 1600];
  for (const rad of ringRadii) {
    const count = rad <= 680 ? 28 : 22;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rad * 0.013);
      const jitterR = rad + (rand() - 0.5) * 48;
      const tx = Math.round(Math.cos(angle) * jitterR);
      const tz = Math.round(Math.sin(angle) * jitterR);
      const w = 16 + Math.round(rand() * 14);
      const d = 14 + Math.round(rand() * 12);
      const floors = rad < 600 ? 4 + Math.floor(rand() * 5) : 3 + Math.floor(rand() * 6);
      towerCandidates.push([tx, tz, w, d, floors]);
    }
  }
  // Extra dramatic tall skyline towers flanking the distant east/west Route Michigan vista
  for (const sx of [380, 490, 640, 820, -380, -490, -640, -820]) {
    towerCandidates.push([sx, -52, 22, 18, 6 + Math.floor(rand() * 4)]);
    towerCandidates.push([sx, 52, 22, 18, 5 + Math.floor(rand() * 4)]);
  }

  for (const [tx, tz, w, d, floors] of towerCandidates) {
    if (Math.abs(tx) < 260 && Math.abs(tz) < 260) continue;
    const tb: Aabb3 = {
      minX: tx - w * 0.5, minY: 0, minZ: tz - d * 0.5,
      maxX: tx + w * 0.5, maxY: floors * 3.6 + 2.0, maxZ: tz + d * 0.5,
    };
    if (isOnRoad(tx, tz, Math.max(w, d) * 0.55 + 2.5)) continue;
    if (overlapsAny(tb, houseBounds, 2.0)) continue;
    const height = floors * 3.6;
    const y0 = fallujahHeightAt(tx, tz);
    const roofY = y0 + height;
    const hw = w * 0.5;
    const hd = d * 0.5;

    // Physical visible exterior reinforced-concrete switchback staircase climbing to the rooftop!
    const stairBoxes: FallujahBox3D[] = [];
    const towerWalkable: WalkableSlab[] = [
      // Walkable flat rooftop slab
      { minX: tx - hw + 0.2, maxX: tx + hw - 0.2, minZ: tz - hd + 0.2, maxZ: tz + hd - 0.2, yStart: roofY, yEnd: roofY, slopeAxis: 'none' },
    ];
    const flightW = 1.65;
    const zIn = tz + hd;
    const zOut = tz + hd + flightW;
    const xLeft = tx - hw + 0.5;
    const xRight = tx + hw - 0.5;
    const runX = xRight - xLeft;
    for (let fl = 0; fl < floors; fl++) {
      const yStart = y0 + fl * 3.6;
      const yEnd = yStart + 3.6;
      const goingRight = fl % 2 === 0;
      // Stepped visual treads rising cleanly along south (+Z) exterior facade
      const segs = 10;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const sx0 = goingRight ? xLeft + runX * t0 : xRight - runX * t1;
        const sx1 = goingRight ? xLeft + runX * t1 : xRight - runX * t0;
        const sy1 = yStart + 3.6 * t1;
        stairBoxes.push({
          minX: Math.min(sx0, sx1),
          minY: Math.max(y0, sy1 - 0.42),
          minZ: zIn,
          maxX: Math.max(sx0, sx1),
          maxY: sy1,
          maxZ: zOut,
          kind: 'stair_step',
          solid: false,
          bulletSolid: true,
          colorHex: FALLUJAH_STAIR_COLOR,
        });
      }
      // Continuous sloped WalkableSlab for silky-smooth climb all the way up!
      towerWalkable.push({
        minX: xLeft - 0.2,
        maxX: xRight + 0.2,
        minZ: zIn - 0.05,
        maxZ: zOut + 0.05,
        yStart: goingRight ? yStart : yEnd,
        yEnd: goingRight ? yEnd : yStart,
        slopeAxis: 'x',
      });
      // Landing deck bridging switchback turn
      const lx = goingRight ? xRight : xLeft;
      stairBoxes.push({
        minX: lx - 1.0,
        minY: yEnd - 0.24,
        minZ: zIn,
        maxX: lx + 1.0,
        maxY: yEnd,
        maxZ: zOut + 0.25,
        kind: 'balcony',
        solid: false,
        bulletSolid: true,
        colorHex: FALLUJAH_SILL_COLOR,
      });
      towerWalkable.push({
        minX: lx - 1.05,
        maxX: lx + 1.05,
        minZ: zIn - 0.05,
        maxZ: zOut + 0.3,
        yStart: yEnd,
        yEnd: yEnd,
        slopeAxis: 'none',
      });
      // Outer safety handrail
      stairBoxes.push({
        minX: xLeft,
        minY: yStart + 0.75,
        minZ: zOut - 0.1,
        maxX: xRight,
        maxY: yEnd + 0.9,
        maxZ: zOut + 0.04,
        kind: 'frame',
        solid: true,
        bulletSolid: false,
        colorHex: FALLUJAH_SHUTTER_COLOR,
      });
    }

    skylineTowers.push({
      id: skylineTowers.length + 1,
      x: tx,
      z: tz,
      width: w,
      depth: d,
      height,
      roofY,
      floors,
      colorIdx: Math.floor(rand() * FALLUJAH_WALL_PALETTE.length),
      hasPenthouse: rand() < 0.82,
      hasAntenna: rand() < 0.45,
      hasTanks: rand() < 0.72,
      stairBoxes,
      walkableSlabs: towerWalkable,
    });
    houseBounds.push(tb);
  }

  // 4B. Standalone Destroyed Ruins already packed seamlessly inside blocks (fill any deficit to >= 38!)
  const ruinCandidates: Array<[number, number, FallujahCardinalYaw, number, number, 1 | 2 | 3 | 4]> = [
    // Prominent war-torn ruins flanking Route Michigan sightlines & midtown blocks
    [-58, -19.5, 0, 11.5, 10.0, 2],
    [5, -19.5, 0, 10.5, 9.6, 2],
    [72, 24, 2, 11.0, 9.8, 3],
    [-98, 22, 2, 11.8, 10.0, 2],
    [138, 22, 2, 12.2, 10.4, 3],
    [-142, -22, 0, 12.0, 10.2, 2],
    [224, -22, 0, 12.8, 10.8, 3],
    [-224, 22, 2, 12.5, 10.5, 3],
    [42, -52, 1, 10.8, 9.6, 2],
    [-42, 52, 3, 10.8, 9.6, 2],
    [116, 56, 0, 12.0, 10.2, 3],
    [-116, -56, 2, 12.0, 10.2, 2],
    [186, 56, 0, 13.0, 11.0, 4],
    [-186, -56, 2, 12.8, 10.6, 3],
    [275, -24, 0, 13.5, 11.2, 3],
    [275, 24, 2, 12.5, 10.4, 2],
    [-275, -24, 0, 13.0, 10.8, 3],
    [-275, 24, 2, 12.4, 10.4, 2],
    [68, -138, 0, 11.8, 10.0, 2],
    [-68, 138, 2, 11.8, 10.0, 3],
    [164, -124, 1, 12.4, 10.6, 3],
    [-164, 124, 3, 12.4, 10.6, 2],
    [295, 92, 0, 13.2, 11.0, 4],
    [-295, -92, 2, 13.2, 11.0, 3],
    [340, -64, 1, 14.0, 11.5, 4],
    [-340, 64, 3, 13.5, 11.0, 3],
    [98, 204, 0, 12.2, 10.4, 2],
    [-98, -204, 2, 12.2, 10.4, 2],
    [212, -210, 0, 12.6, 10.8, 3],
    [-212, 210, 2, 12.6, 10.8, 3],
  ];
  // Also scatter extra bombed-out rubble shells in outer blocks
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.3;
    const rad = 290 + (i % 4) * 58;
    ruinCandidates.push([
      Math.round(Math.cos(ang) * rad),
      Math.round(Math.sin(ang) * rad),
      (i % 4) as FallujahCardinalYaw,
      11.5 + (i % 3) * 1.4,
      9.8 + (i % 2) * 1.4,
      (2 + (i % 3)) as 2 | 3 | 4,
    ]);
  }
  for (const [rx, rz, ryaw, rw, rd, rfl] of ruinCandidates) {
    if (Math.hypot(rx - mosquePos.x, rz - mosquePos.z) < 28) continue;
    if (Math.hypot(rx - towerPos.x, rz - towerPos.z) < 18) continue;
    if (Math.hypot(rx - (-34), rz - 3.4) < 14) continue;
    if (isOnRoad(rx, rz, Math.max(rw, rd) * 0.55 + 1.5)) continue;
    const rb: Aabb3 = {
      minX: rx - rw * 0.5, minY: 0, minZ: rz - rd * 0.5,
      maxX: rx + rw * 0.5, maxY: rfl * FALLUJAH_FLOOR_H, maxZ: rz + rd * 0.5,
    };
    if (overlapsAny(rb, houseBounds, 1.5)) continue;
    const colHex = FALLUJAH_WALL_PALETTE[(ruins.length * 3 + 2) % FALLUJAH_WALL_PALETTE.length];
    const ruin = buildDestroyedRuin(ruins.length + 1, rx, rz, ryaw, rw, rd, rfl, colHex);
    ruins.push(ruin);
    houseBounds.push(rb);
  }
  // Fill extra clear urban/outskirt gaps dynamically until we have >= 36 standalone war ruins!
  let ruinAttempts = 0;
  while (ruins.length < 38 && ruinAttempts < 1200) {
    ruinAttempts++;
    const rad = 75 + rand() * 480;
    const ang = rand() * Math.PI * 2;
    const rx = Math.round(Math.cos(ang) * rad);
    const rz = Math.round(Math.sin(ang) * rad);
    const rw = 10.6 + Math.round(rand() * 2.8);
    const rd = 9.4 + Math.round(rand() * 2.0);
    const rfl = (2 + Math.floor(rand() * 3)) as 2 | 3 | 4;
    if (Math.hypot(rx - mosquePos.x, rz - mosquePos.z) < 28) continue;
    if (Math.hypot(rx - towerPos.x, rz - towerPos.z) < 18) continue;
    if (Math.hypot(rx - (-34), rz - 3.4) < 16) continue;
    if (isOnRoad(rx, rz, Math.max(rw, rd) * 0.55 + 2.5)) continue;
    const rb: Aabb3 = {
      minX: rx - rw * 0.5, minY: 0, minZ: rz - rd * 0.5,
      maxX: rx + rw * 0.5, maxY: rfl * FALLUJAH_FLOOR_H, maxZ: rz + rd * 0.5,
    };
    if (overlapsAny(rb, houseBounds, 2.0)) continue;
    const colHex = FALLUJAH_WALL_PALETTE[(ruins.length * 3 + 2) % FALLUJAH_WALL_PALETTE.length];
    const ruin = buildDestroyedRuin(ruins.length + 1, rx, rz, (ruins.length % 4) as FallujahCardinalYaw, rw, rd, rfl, colHex);
    ruins.push(ruin);
    houseBounds.push(rb);
  }

  // Tall concrete Iraqi T-Walls (Bremer blast walls) fortifying Route Michigan combat corridors
  const tWallRuns: Array<[number, number, number, number]> = [
    [-22, -7.8, 3.0, 0.72], [-18.5, -7.8, 3.0, 0.72],
    [16, -7.8, 3.0, 0.72], [19.5, -7.8, 3.0, 0.72], [23, -7.8, 3.0, 0.72],
    [52, 7.8, 3.0, 0.72], [55.5, 7.8, 3.0, 0.72],
    [-60, 7.8, 3.0, 0.72], [-63.5, 7.8, 3.0, 0.72],
    [98, -7.8, 3.2, 0.72], [101.6, -7.8, 3.2, 0.72],
    [-112, -7.8, 3.2, 0.72], [-108.4, -7.8, 3.2, 0.72],
    [172, 7.8, 3.2, 0.72], [175.6, 7.8, 3.2, 0.72],
    [-176, 7.8, 3.2, 0.72], [-172.4, 7.8, 3.2, 0.72],
  ];
  for (const [tx, tz, tw, td] of tWallRuns) {
    props.push({
      minX: tx - tw * 0.5, minY: 0, minZ: tz - td * 0.5,
      maxX: tx + tw * 0.5, maxY: 3.15, maxZ: tz + td * 0.5,
      kind: 'twall', solid: true, bulletSolid: true, colorHex: FALLUJAH_TWALL_COLOR,
    });
  }

  // Gather solid movement colliders (strictly b.solid === true) separately from bullet-only colliders!
  // Keeping non-solid stair_step, floor, roof, balcony & shutter slabs out of solidBoxes guarantees
  // players smoothly climb EVERY staircase in EVERY house, ruin, and skyline tower without invisible blockers.
  const solidBoxes: Aabb3[] = [];
  const bulletBoxes: Aabb3[] = [];
  const walkableSlabs: WalkableSlab[] = [];

  for (const t of skylineTowers) {
    const y0 = fallujahHeightAt(t.x, t.z);
    // Solid body ends exactly at roofY so soldiers are blocked by exterior walls yet walk cleanly on the rooftop slab!
    const bodyBox: Aabb3 = {
      minX: t.x - t.width * 0.5,
      minY: y0,
      minZ: t.z - t.depth * 0.5,
      maxX: t.x + t.width * 0.5,
      maxY: t.roofY,
      maxZ: t.z + t.depth * 0.5,
    };
    solidBoxes.push(bodyBox);
    bulletBoxes.push(bodyBox);
    for (const b of t.stairBoxes) {
      const ab: Aabb3 = { minX: b.minX, minY: b.minY, minZ: b.minZ, maxX: b.maxX, maxY: b.maxY, maxZ: b.maxZ };
      if (b.solid) solidBoxes.push(ab);
      if (b.solid || b.bulletSolid) bulletBoxes.push(ab);
    }
    walkableSlabs.push(...t.walkableSlabs);
  }

  for (const ru of ruins) {
    for (const b of ru.boxes) {
      const ab: Aabb3 = { minX: b.minX, minY: b.minY, minZ: b.minZ, maxX: b.maxX, maxY: b.maxY, maxZ: b.maxZ };
      if (b.solid) solidBoxes.push(ab);
      if (b.solid || b.bulletSolid) bulletBoxes.push(ab);
    }
    walkableSlabs.push(...ru.walkableSlabs);
  }

  for (const h of houses) {
    for (const b of h.boxes) {
      const ab: Aabb3 = { minX: b.minX, minY: b.minY, minZ: b.minZ, maxX: b.maxX, maxY: b.maxY, maxZ: b.maxZ };
      if (b.solid) solidBoxes.push(ab);
      if (b.solid || b.bulletSolid) bulletBoxes.push(ab);
    }
    walkableSlabs.push(...h.walkableSlabs);
  }
  for (const p of props) {
    const ab: Aabb3 = { minX: p.minX, minY: p.minY, minZ: p.minZ, maxX: p.maxX, maxY: p.maxY, maxZ: p.maxZ };
    if (p.solid) solidBoxes.push(ab);
    if (p.solid || p.bulletSolid) bulletBoxes.push(ab);
  }

  // 5. 2,800+ Deterministic Street, Market, Park, Rooftop & War-Torn Devastation Details
  const streetLamps: FallujahDetailTransform[] = [];
  const brokenLamps: FallujahDetailTransform[] = [];
  const crates: FallujahDetailTransform[] = [];
  const barrels: FallujahDetailTransform[] = [];
  const rubble: FallujahDetailTransform[] = [];
  const sandbags: FallujahDetailTransform[] = [];
  const bollards: FallujahDetailTransform[] = [];
  const trashBins: FallujahDetailTransform[] = [];
  const dumpsters: FallujahDetailTransform[] = [];
  const trashBags: FallujahDetailTransform[] = [];
  const cardboard: FallujahDetailTransform[] = [];
  const razorWire: FallujahDetailTransform[] = [];
  const craters: FallujahDetailTransform[] = [];
  const asphaltChunks: FallujahDetailTransform[] = [];
  const benches: FallujahDetailTransform[] = [];
  const pergolas: FallujahDetailTransform[] = [];
  const bushes: FallujahDetailTransform[] = [];
  const signs: FallujahDetailTransform[] = [];
  const dragonsTeeth: FallujahDetailTransform[] = [];
  const acBanks: FallujahDetailTransform[] = [];
  const extraTanks: FallujahDetailTransform[] = [];
  const satelliteDishes: FallujahDetailTransform[] = [];
  const marketStalls: FallujahDetailTransform[] = [];

  // Streetlamps lining Route Michigan & Central Boulevard (some blasted crooked/bent!)
  for (let x = -600; x <= 600; x += 24) {
    if (Math.abs(x) < 12) continue;
    if (Math.abs(x) < 280 && rand() < 0.22) {
      brokenLamps.push({ x, y: 0, z: -8.8, yaw: 0, tiltX: 0.22 + rand() * 0.28, tiltZ: (rand() - 0.5) * 0.22 });
    } else {
      streetLamps.push({ x, y: 0, z: -8.8, yaw: 0 });
    }
    if (Math.abs(x) < 280 && rand() < 0.22) {
      brokenLamps.push({ x, y: 0, z: 8.8, yaw: Math.PI, tiltX: -(0.22 + rand() * 0.28), tiltZ: (rand() - 0.5) * 0.22 });
    } else {
      streetLamps.push({ x, y: 0, z: 8.8, yaw: Math.PI });
    }
  }
  for (let z = -420; z <= 420; z += 30) {
    if (Math.abs(z) < 14) continue;
    streetLamps.push({ x: -7.2, y: 0, z, yaw: -Math.PI * 0.5 });
    streetLamps.push({ x: 7.2, y: 0, z, yaw: Math.PI * 0.5 });
  }

  // Market stalls, Arabic shop signs, overflowing dumpsters & trash bins flanking Route Michigan
  for (let x = -220; x <= 220; x += 18) {
    if (Math.abs(x) < 18 || Math.abs(Math.abs(x) - 74) < 12 || Math.abs(Math.abs(x) - 148) < 12) continue;
    if (rand() < 0.65) {
      marketStalls.push({ x: x + (rand() - 0.5) * 3, y: 0, z: -12.2, yaw: 0 });
      signs.push({ x: x + 2, y: 3.1, z: -13.1, yaw: 0 });
    }
    if (rand() < 0.65) {
      marketStalls.push({ x: x + (rand() - 0.5) * 3, y: 0, z: 12.2, yaw: Math.PI });
      signs.push({ x: x - 2, y: 3.1, z: 13.1, yaw: Math.PI });
    }
    trashBins.push({ x: x + 5.2, y: 0, z: -9.8, yaw: 0 });
    trashBins.push({ x: x - 5.2, y: 0, z: 9.8, yaw: Math.PI });
  }

  // Overflowing dented green/rust dumpsters (some knocked tilted!) along curbs & alleys
  for (let i = 0; i < 64; i++) {
    const alongEW = i % 3 !== 0;
    const x = alongEW ? (rand() - 0.5) * 460 : (rand() < 0.5 ? -1 : 1) * (9.2 + rand() * 2.5);
    const z = alongEW ? (rand() < 0.5 ? -1 : 1) * (9.8 + rand() * 2.6) : (rand() - 0.5) * 320;
    if (Math.hypot(x - (-34), z - 3.4) < 11) continue;
    if (isOnRoad(x, z, 0.6)) continue;
    const tipped = rand() < 0.28;
    dumpsters.push({
      x, y: tipped ? -0.1 : 0, z,
      yaw: rand() * Math.PI * 2,
      tiltX: tipped ? 0.36 : 0,
      tiltZ: tipped ? (rand() - 0.5) * 0.16 : 0,
      colorIdx: i % 3,
    });
    // Pile garbage bags right beside every dumpster!
    for (let b = 0; b < 3; b++) {
      trashBags.push({
        x: x + (rand() - 0.5) * 2.6,
        y: 0,
        z: z + (rand() - 0.5) * 2.2,
        yaw: rand() * Math.PI * 2,
        scale: 0.72 + rand() * 0.55,
        colorIdx: b % 3,
      });
    }
  }
  // Extra visible hero garbage piles near Route Michigan sidewalks ahead of spawn!
  for (const [gx, gz] of [[-18, 8.6], [-10, -8.4], [8, 8.4], [24, -8.5], [40, 8.2], [-44, -8.6]] as const) {
    for (let b = 0; b < 4; b++) {
      trashBags.push({
        x: gx + (rand() - 0.5) * 2.4,
        y: 0,
        z: gz + (rand() - 0.5) * 1.4,
        yaw: rand() * Math.PI * 2,
        scale: 0.7 + rand() * 0.55,
        colorIdx: (b + Math.floor(rand() * 3)) % 3,
      });
    }
  }

  // Scattered street plastic trash bags & flattened cardboard across the devastated city
  for (let i = 0; i < 240; i++) {
    const alongEW = i % 3 !== 0;
    const x = alongEW ? (rand() - 0.5) * 620 : (rand() < 0.5 ? -1 : 1) * (6.5 + rand() * 14);
    const z = alongEW ? (rand() < 0.5 ? -1 : 1) * (6.2 + rand() * 16) : (rand() - 0.5) * 440;
    if (Math.hypot(x - (-34), z - 3.4) < 7) continue;
    trashBags.push({
      x, y: 0, z,
      yaw: rand() * Math.PI * 2,
      scale: 0.55 + rand() * 0.55,
      colorIdx: i % 3,
    });
  }
  for (let i = 0; i < 230; i++) {
    const x = (rand() - 0.5) * 600;
    const z = (rand() < 0.5 ? -1 : 1) * (4.0 + rand() * 18);
    if (Math.hypot(x - (-34), z - 3.4) < 6) continue;
    cardboard.push({
      x, y: 0.06, z,
      yaw: rand() * Math.PI * 2,
      scale: 0.7 + rand() * 0.85,
      tiltX: (rand() - 0.5) * 0.14,
      tiltZ: (rand() - 0.5) * 0.14,
    });
  }

  // Bomb/IED Craters carving destroyed streets across Route Michigan, Central Ave & side streets!
  const heroCraters: Array<[number, number, number]> = [
    [-16, 1.4, 1.15],
    [2, -2.2, 1.4],
    [28, 2.8, 1.25],
    [54, -1.6, 1.5],
    [88, 1.2, 1.3],
    [-58, -1.8, 1.35],
    [-92, 2.4, 1.45],
    [126, -2.5, 1.3],
    [164, 1.8, 1.5],
    [0, 32, 1.25],
    [0, -34, 1.3],
  ];
  for (const [cx, cz, cs] of heroCraters) {
    craters.push({ x: cx, y: 0.072, z: cz, yaw: rand() * Math.PI * 2, scale: cs });
    // Heaved shattered asphalt chunks fanning around every crater rim
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = (1.6 + rand() * 1.1) * cs;
      asphaltChunks.push({
        x: cx + Math.cos(a) * dist,
        y: 0.05,
        z: cz + Math.sin(a) * dist,
        yaw: rand() * Math.PI * 2,
        scale: 0.65 + rand() * 0.7,
        tiltX: (rand() - 0.5) * 0.18,
        tiltZ: (rand() - 0.5) * 0.18,
      });
    }
  }
  for (let i = 0; i < 56; i++) {
    const onMichigan = i % 2 === 0;
    const cx = onMichigan ? (rand() - 0.5) * 760 : (rand() - 0.5) * 10;
    const cz = onMichigan ? (rand() - 0.5) * 11 : (rand() - 0.5) * 580;
    if (Math.hypot(cx - (-34), cz - 3.4) < 10) continue;
    const cs = 0.85 + rand() * 0.8;
    craters.push({ x: cx, y: 0.072, z: cz, yaw: rand() * Math.PI * 2, scale: cs });
    for (let k = 0; k < 3; k++) {
      const a = rand() * Math.PI * 2;
      asphaltChunks.push({
        x: cx + Math.cos(a) * (1.8 + rand() * 1.2) * cs,
        y: 0.05,
        z: cz + Math.sin(a) * (1.8 + rand() * 1.2) * cs,
        yaw: rand() * Math.PI * 2,
        scale: 0.55 + rand() * 0.65,
        tiltX: (rand() - 0.5) * 0.18,
        tiltZ: (rand() - 0.5) * 0.18,
      });
    }
  }

  // Coiled military concertina / barbed razor wire along checkpoints, T-walls, curbs & ruins!
  const heroWire: Array<[number, number, number]> = [
    [-20, -6.2, 0], [-16.2, -6.2, 0],
    [17, -6.2, 0], [21.5, -6.2, 0],
    [53.5, 6.2, 0], [-61.5, 6.2, 0],
    [-12, 7.6, 0.06], [34, 7.6, -0.05],
    [76, -6.5, 0], [-76, -6.5, 0],
    [0, 12, Math.PI * 0.5], [0, -12, Math.PI * 0.5],
  ];
  for (const [wx, wz, wyaw] of heroWire) {
    razorWire.push({ x: wx, y: 0, z: wz, yaw: wyaw, scale: 1.0 });
  }
  const intersections: Array<[number, number]> = [
    [0, 0], [-74, 0], [74, 0], [-148, 0], [148, 0], [-230, 0], [230, 0],
    [0, -64], [0, 64], [0, -132], [0, 132],
  ];
  for (const [ix, iz] of intersections) {
    razorWire.push({ x: ix - 9.5, y: 0, z: iz - 8.5, yaw: 0.15, scale: 1.0 });
    razorWire.push({ x: ix + 9.5, y: 0, z: iz + 8.5, yaw: -0.12, scale: 1.0 });
    for (const [ox, oz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]] as const) {
      sandbags.push({ x: ix + ox, y: 0, z: iz + oz, yaw: Math.atan2(-ox, -oz) });
      sandbags.push({ x: ix + ox * 1.15, y: 0, z: iz + oz * 1.15, yaw: Math.atan2(-ox, -oz) + 0.15 });
      for (let b = 0; b < 3; b++) {
        bollards.push({
          x: ix + ox * 0.85 + (b - 1) * 1.2,
          y: 0,
          z: iz + oz * 0.85,
          yaw: 0,
        });
      }
    }
  }
  for (const ru of ruins) {
    razorWire.push({ x: ru.x, y: 0, z: ru.z + ru.depth * 0.5 + 1.4, yaw: 0, scale: 1.0 });
    // Dense collapsed masonry rubble mounds spilling outward from EVERY bombed-out ruin!
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rand() * 0.5;
      const dist = Math.max(ru.width, ru.depth) * (0.28 + rand() * 0.36);
      const rx = ru.x + Math.cos(a) * dist;
      const rz = ru.z + Math.sin(a) * dist;
      rubble.push({
        x: rx, y: 0, z: rz,
        yaw: rand() * Math.PI * 2,
        scale: 0.9 + rand() * 1.35,
        tiltX: (rand() - 0.5) * 0.14,
        tiltZ: (rand() - 0.5) * 0.14,
      });
    }
  }

  // Stacked supply crates & fuel drums across sidewalks, alleys & checkpoints
  for (let i = 0; i < 165; i++) {
    const alongEW = i % 3 !== 0;
    const x = alongEW ? (rand() - 0.5) * 760 : (rand() < 0.5 ? -1 : 1) * (8.5 + rand() * 3.5);
    const z = alongEW ? (rand() < 0.5 ? -1 : 1) * (10.5 + rand() * 3.8) : (rand() - 0.5) * 560;
    if (Math.hypot(x - (-34), z - 3.4) < 10) continue;
    if (isOnRoad(x, z, 0.3)) continue;
    crates.push({ x, y: 0, z, yaw: rand() * Math.PI, scale: 0.8 + rand() * 0.45 });
  }
  for (let i = 0; i < 130; i++) {
    const x = (rand() - 0.5) * 720;
    const z = (rand() < 0.5 ? -1 : 1) * (10.8 + rand() * 6.5);
    if (Math.hypot(x - (-34), z - 3.4) < 10) continue;
    if (isOnRoad(x, z, 0.3)) continue;
    barrels.push({ x, y: 0, z, yaw: rand() * Math.PI * 2, scale: 0.9 + rand() * 0.25 });
  }

  // Dense concrete rubble piles & blast debris scattered throughout Route Michigan & side streets
  for (const [rx, rz] of [[-19, 6.2], [-8, -6.5], [12, 6.4], [26, -5.8], [44, 6.0], [-42, -6.8]] as const) {
    for (let k = 0; k < 4; k++) {
      rubble.push({
        x: rx + (rand() - 0.5) * 3.5,
        y: 0,
        z: rz + (rand() - 0.5) * 2.2,
        yaw: rand() * Math.PI * 2,
        scale: 0.75 + rand() * 0.95,
        tiltX: (rand() - 0.5) * 0.14,
        tiltZ: (rand() - 0.5) * 0.14,
      });
    }
  }
  for (let i = 0; i < 360; i++) {
    const x = (rand() - 0.5) * 900;
    const z = (rand() < 0.5 ? -1 : 1) * (6.2 + rand() * 18);
    if (Math.hypot(x - (-34), z - 3.4) < 10) continue;
    rubble.push({
      x, y: 0, z,
      yaw: rand() * Math.PI * 2,
      scale: 0.65 + rand() * 1.15,
      tiltX: (rand() - 0.5) * 0.14,
      tiltZ: (rand() - 0.5) * 0.14,
    });
  }

  // Extra bollards lining Route Michigan medians & park entries
  for (let bx = -320; bx <= 320; bx += 20) {
    bollards.push({ x: bx, y: 0, z: -8.2, yaw: 0 });
    bollards.push({ x: bx, y: 0, z: 8.2, yaw: 0 });
  }

  // Anti-vehicle dragon's teeth at outer beltway checkpoints
  for (const dx of [-570, 570, -1130, 1130]) {
    for (let k = -4; k <= 4; k++) {
      dragonsTeeth.push({ x: dx, y: 0, z: k * 2.2, yaw: rand() * 0.3 });
    }
  }
  for (const dz of [-550, 550, -1130, 1130]) {
    for (let k = -3; k <= 3; k++) {
      dragonsTeeth.push({ x: k * 2.2, y: 0, z: dz, yaw: rand() * 0.3 });
    }
  }

  // Park benches, pergolas, flowering oleander bushes & park lamps in ALL 6 landscaped parks
  for (const park of parks) {
    const hw = park.width * 0.5 - 2.6;
    const hd = park.depth * 0.5 - 2.6;
    for (const [bx, bz, yaw] of [
      [-6.5, -4.5, 0], [6.5, -4.5, 0], [-6.5, 4.5, Math.PI], [6.5, 4.5, Math.PI],
      [-hw * 0.65, 0, Math.PI * 0.5], [hw * 0.65, 0, -Math.PI * 0.5],
      [0, -hd * 0.65, 0], [0, hd * 0.65, Math.PI],
    ] as const) {
      benches.push({ x: park.x + bx, y: 0.08, z: park.z + bz, yaw });
    }
    if (park.hasPergolas) {
      pergolas.push({ x: park.x - hw * 0.62, y: 0.06, z: park.z - hd * 0.62, yaw: 0 });
      pergolas.push({ x: park.x + hw * 0.62, y: 0.06, z: park.z + hd * 0.62, yaw: Math.PI * 0.5 });
    }
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const dist = 5.5 + (i % 3) * 4.5;
      const bx = park.x + Math.max(-hw, Math.min(hw, Math.cos(ang) * (hw * 0.92)));
      const bz = park.z + Math.max(-hd, Math.min(hd, Math.sin(ang) * (hd * 0.92)));
      if (i % 3 === 0) {
        bushes.push({ x: bx, y: 0.06, z: bz, yaw: rand() * Math.PI, scale: 0.85 + rand() * 0.65 });
      } else {
        bushes.push({
          x: park.x + Math.cos(ang) * Math.min(dist, hw * 0.78),
          y: 0.06,
          z: park.z + Math.sin(ang) * Math.min(dist, hd * 0.78),
          yaw: rand() * Math.PI,
          scale: 0.75 + rand() * 0.55,
        });
      }
    }
    for (const [lx, lz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]] as const) {
      streetLamps.push({ x: park.x + lx, y: 0.06, z: park.z + lz, yaw: 0 });
    }
  }

  // Rooftop satellite dishes, AC banks & water tanks across ALL enterable houses & skyline towers
  for (const h of houses) {
    if ((h.id * 17) % 11 < 7) {
      satelliteDishes.push({
        x: h.roofCenter.x + ((h.id % 3) - 1) * 1.4,
        y: h.roofCenter.y + 0.72,
        z: h.roofCenter.z + (h.id % 2 ? 1.2 : -1.2),
        yaw: (h.id * 1.3) % (Math.PI * 2),
        scale: 0.85 + (h.id % 4) * 0.12,
      });
    }
    if (h.archetype === 'highrise' || h.archetype === 'villa') {
      acBanks.push({
        x: h.roofCenter.x + 2.2,
        y: h.roofCenter.y + 0.55,
        z: h.roofCenter.z - 2.0,
        yaw: 0,
        scale: h.archetype === 'highrise' ? 1.35 : 1.0,
      });
      extraTanks.push({
        x: h.roofCenter.x - 2.4,
        y: h.roofCenter.y + 0.9,
        z: h.roofCenter.z + 2.1,
        yaw: 0,
        scale: 1.05,
      });
    }
  }
  for (const t of skylineTowers) {
    const y0 = fallujahHeightAt(t.x, t.z);
    const roofY = y0 + t.height;
    if (t.hasTanks) {
      extraTanks.push({ x: t.x - t.width * 0.25, y: roofY + 0.95, z: t.z - t.depth * 0.22, yaw: 0, scale: 1.35 });
      extraTanks.push({ x: t.x - t.width * 0.12, y: roofY + 0.95, z: t.z - t.depth * 0.22, yaw: 0, scale: 1.2 });
    }
    acBanks.push({ x: t.x + t.width * 0.22, y: roofY + 0.55, z: t.z + t.depth * 0.22, yaw: Math.PI * 0.5, scale: 1.45 });
    satelliteDishes.push({ x: t.x + t.width * 0.2, y: roofY + 0.8, z: t.z - t.depth * 0.2, yaw: rand() * Math.PI * 2, scale: 1.25 });
  }

  // 5B. FULL INTERIOR FURNITURE FOR EVERY SINGLE ENTERABLE BUILDING & FLOOR!
  // Carefully positioned inside the left living zone [-hw+0.6 .. stairX0-0.5],
  // keeping doorway lane (doorOutside -> interiorCenter) & right-side stairwell 100% clear!
  const rugs: FallujahFurnitureItem[] = [];
  const sofas: FallujahFurnitureItem[] = [];
  const tables: FallujahFurnitureItem[] = [];
  const chairs: FallujahFurnitureItem[] = [];
  const beds: FallujahFurnitureItem[] = [];
  const cabinets: FallujahFurnitureItem[] = [];
  const shelves: FallujahFurnitureItem[] = [];
  const indoorDebris: FallujahFurnitureItem[] = [];

  for (const h of houses) {
    const hw = h.width * 0.5;
    const hd = h.depth * 0.5;
    const baseYaw = h.yawQuarter * Math.PI * 0.5;
    const pushLocal = (
      arr: FallujahFurnitureItem[],
      lx: number,
      ly: number,
      lz: number,
      localYaw: number,
      floorIndex: number,
      extra?: { scaleX?: number; scaleZ?: number; tiltX?: number; tiltZ?: number; colorIdx?: number }
    ) => {
      const pt = transformLocalPoint(h.x, h.z, h.yawQuarter, lx, lz);
      arr.push({
        x: pt.x,
        y: ly,
        z: pt.z,
        yaw: baseYaw + localYaw,
        houseId: h.id,
        floorIndex,
        ...extra,
      });
    };

    for (let f = 0; f < h.stories; f++) {
      const fy = FALLUJAH_FLOOR_SLAB_Y + f * FALLUJAH_FLOOR_H;
      const messed = h.damageState !== 'scarred';
      const roomLeft = -hw + 1.05;
      const roomBack = -hd + 1.05;
      const roomCenterX = Math.max(roomLeft + 1.4, -hw * 0.34);
      const isBedroom = f > 0 && (f % 2 === 1 || h.archetype === 'villa');

      // Woven Persian/Iraqi area rug centered in main room
      pushLocal(rugs, roomCenterX, fy + 0.02, -0.35, 0, f, {
        scaleX: Math.min(3.8, h.width * 0.34),
        scaleZ: Math.min(4.6, h.depth * 0.42),
        colorIdx: (h.id + f) % 3,
      });

      if (isBedroom) {
        // Bed pushed cleanly against left-rear wall
        pushLocal(beds, roomLeft + 0.55, fy, roomBack + 0.9, 0, f, { colorIdx: (h.id + f) % 3 });
        // Wardrobe cabinet against back wall
        pushLocal(cabinets, roomCenterX + 1.25, fy, roomBack - 0.12, 0, f, { colorIdx: h.id % 2 });
        // Nightstand / side table & chair
        pushLocal(tables, roomLeft + 1.65, fy, roomBack + 0.1, 0, f, { scaleX: 0.65, scaleZ: 0.65 });
        pushLocal(chairs, roomCenterX + 0.1, fy, 1.4, messed ? 0.8 : Math.PI, f, {
          tiltX: messed && rand() < 0.35 ? 0.42 : 0,
        });
        // Tall bookshelf along left wall
        pushLocal(shelves, roomLeft - 0.25, fy, 1.4, Math.PI * 0.5, f);
      } else {
        // Living / Majlis room: Sofa along left wall, coffee table in middle, chairs flanking
        pushLocal(sofas, roomLeft + 0.2, fy, -0.45, Math.PI * 0.5, f, { colorIdx: (h.id + f) % 4 });
        // Back wall sofa/bench or second seating
        pushLocal(sofas, roomCenterX + 0.4, fy, roomBack + 0.22, 0, f, { colorIdx: (h.id + f + 1) % 4 });
        // Coffee/dining table
        pushLocal(tables, roomCenterX + 0.15, fy, -0.3, messed ? (rand() - 0.5) * 0.35 : 0, f, {
          tiltX: messed && h.damageState === 'shelled_skeleton' ? 0.25 : 0,
        });
        // Dining/visitor chairs around table (some knocked crooked in war-damaged houses!)
        pushLocal(chairs, roomCenterX + 1.15, fy, -0.3, -Math.PI * 0.5 + (messed ? 0.4 : 0), f, {
          tiltZ: messed && rand() < 0.4 ? 0.5 : 0,
        });
        pushLocal(chairs, roomCenterX + 0.15, fy, 0.72, Math.PI + (messed ? -0.3 : 0), f);
        // Tall wooden cabinet / kitchen counter & bookshelf
        pushLocal(cabinets, roomCenterX + 1.55, fy, roomBack - 0.12, 0, f, { colorIdx: (h.id + f) % 2 });
        pushLocal(shelves, roomLeft - 0.25, fy, 2.05, Math.PI * 0.5, f);
      }

      // Battle debris / fallen plaster & chunks inside every damaged floor!
      if (messed || f === h.stories - 1) {
        const dCount = h.damageState === 'shelled_skeleton' ? 4 : 2;
        for (let k = 0; k < dCount; k++) {
          pushLocal(
            indoorDebris,
            roomLeft + 0.5 + rand() * Math.max(2.2, h.width * 0.36),
            fy + 0.08,
            -hd * 0.55 + rand() * (hd * 0.9),
            rand() * Math.PI * 2,
            f,
            { scaleX: 0.45 + rand() * 0.55, scaleZ: 0.45 + rand() * 0.55 }
          );
        }
      }
    }
  }

  const furniture: FallujahFurnitureCollections = {
    rugs,
    sofas,
    tables,
    chairs,
    beds,
    cabinets,
    shelves,
    indoorDebris,
    totalCount:
      rugs.length +
      sofas.length +
      tables.length +
      chairs.length +
      beds.length +
      cabinets.length +
      shelves.length +
      indoorDebris.length,
  };

  const totalDetails =
    streetLamps.length +
    brokenLamps.length +
    crates.length +
    barrels.length +
    rubble.length +
    sandbags.length +
    bollards.length +
    trashBins.length +
    dumpsters.length +
    trashBags.length +
    cardboard.length +
    razorWire.length +
    craters.length +
    asphaltChunks.length +
    benches.length +
    pergolas.length +
    bushes.length +
    signs.length +
    dragonsTeeth.length +
    acBanks.length +
    extraTanks.length +
    satelliteDishes.length +
    marketStalls.length;

  const details: FallujahDetailCollections = {
    streetLamps,
    brokenLamps,
    crates,
    barrels,
    rubble,
    sandbags,
    bollards,
    trashBins,
    dumpsters,
    trashBags,
    cardboard,
    razorWire,
    craters,
    asphaltChunks,
    benches,
    pergolas,
    bushes,
    signs,
    dragonsTeeth,
    acBanks,
    extraTanks,
    satelliteDishes,
    marketStalls,
    totalCount: totalDetails,
  };

  // 6. Iraqi Date Palms & Park/Oasis Shade Trees spanning the 5km map!
  const palms: FallujahPalmSpec[] = [];
  const trees: FallujahTreeSpec[] = [];
  const palmColliders: FallujahPalmCollider[] = [];

  // Palms lining Route Michigan boulevard
  for (let px = -460; px <= 460; px += 28) {
    if (
      Math.abs(px) < 22 ||
      Math.abs(Math.abs(px) - 74) < 12 ||
      Math.abs(Math.abs(px) - 148) < 12 ||
      Math.abs(Math.abs(px) - 230) < 12 ||
      Math.abs(Math.abs(px) - 340) < 14
    ) {
      continue;
    }
    for (const pz of [-10.2, 10.2]) {
      const ptBound = { minX: px - 0.8, minY: 0, minZ: pz - 0.8, maxX: px + 0.8, maxY: 11, maxZ: pz + 0.8 };
      if (overlapsAny(ptBound, houseBounds, 0.5)) continue;
      const x = px + (rand() - 0.5) * 1.4;
      const h = 8.5 + rand() * 3.8;
      palms.push({
        id: palms.length + 1,
        x, y: 0, z: pz, height: h, trunkRadius: 0.34,
        yaw: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.08, leanZ: (rand() - 0.5) * 0.08,
        frondColorIndex: rand() < 0.5 ? 0 : 1,
      });
      palmColliders.push({ x, z: pz, radius: 0.36, height: h });
    }
  }

  // Lush Date Palms & Shade Trees inside ALL 6 Public Parks!
  for (const park of parks) {
    const hw = park.width * 0.5 - 3.6;
    const hd = park.depth * 0.5 - 3.6;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.2;
      const x = park.x + Math.cos(ang) * hw * 0.86;
      const z = park.z + Math.sin(ang) * hd * 0.86;
      const h = 8.0 + rand() * 3.6;
      palms.push({
        id: palms.length + 1,
        x, y: 0.06, z, height: h, trunkRadius: 0.32,
        yaw: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.08, leanZ: (rand() - 0.5) * 0.08,
        frondColorIndex: i % 2 === 0 ? 0 : 1,
      });
      palmColliders.push({ x, z, radius: 0.34, height: h });
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.55;
      const x = park.x + Math.cos(ang) * (hw * 0.58);
      const z = park.z + Math.sin(ang) * (hd * 0.58);
      const sp = i % 3 === 0 ? 'realisticTree' : i % 3 === 1 ? 'tree1' : 'tree2';
      trees.push({
        id: trees.length + 1,
        species: sp,
        x, y: 0.06, z,
        height: 5.5 + rand() * 3.2,
        trunkRadius: 0.28,
        yaw: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.04, leanZ: (rand() - 0.5) * 0.04,
        tintIndex: i % 3,
      });
    }
  }

  // Sprawling outer Iraqi date palm groves & rural desert trees across the 5km map
  let pAttempts = 0;
  while (palms.length < 1350 && pAttempts < 8500) {
    pAttempts++;
    const x = (rand() - 0.5) * 3200;
    const z = (rand() - 0.5) * 3200;
    const r = Math.hypot(x, z);
    if (r < 220 || r > 1950) continue;
    if (isOnRoad(x, z, 3.6)) continue;
    const b = { minX: x - 0.9, minY: 0, minZ: z - 0.9, maxX: x + 0.9, maxY: 10, maxZ: z + 0.9 };
    if (overlapsAny(b, houseBounds, 1.2)) continue;
    const h = 7.2 + rand() * 6.0;
    palms.push({
      id: palms.length + 1,
      x, y: fallujahHeightAt(x, z), z, height: h,
      trunkRadius: 0.32 + rand() * 0.08,
      yaw: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.14, leanZ: (rand() - 0.5) * 0.14,
      frondColorIndex: rand() < 0.55 ? 0 : 1,
    });
    palmColliders.push({ x, z, radius: 0.34, height: h });
  }

  let tAttempts = 0;
  while (trees.length < 560 && tAttempts < 4200) {
    tAttempts++;
    const x = (rand() - 0.5) * 3000;
    const z = (rand() - 0.5) * 3000;
    const r = Math.hypot(x, z);
    if (r < 220 || r > 1800) continue;
    if (isOnRoad(x, z, 3.8)) continue;
    const b = { minX: x - 1.1, minY: 0, minZ: z - 1.1, maxX: x + 1.1, maxY: 8, maxZ: z + 1.1 };
    if (overlapsAny(b, houseBounds, 1.6)) continue;
    const sp = rand() < 0.45 ? 'realisticTree' : rand() < 0.78 ? 'tree1' : 'tree2';
    trees.push({
      id: trees.length + 1,
      species: sp,
      x, y: fallujahHeightAt(x, z), z,
      height: 5.0 + rand() * 3.8,
      trunkRadius: 0.28,
      yaw: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06,
      tintIndex: Math.floor(rand() * 3),
    });
  }

  const spatialGrid = buildSpatialGrid(solidBoxes, bulletBoxes, palmColliders, 24);

  cachedFallujahLayout = {
    // Spawn on Route Michigan facing EAST directly toward Al-Rashid Mosque, Central Park & tall downtown skyline!
    spawn: { x: -34, z: 3.4, yaw: -Math.PI * 0.5 + 0.14 },
    roads,
    houses,
    ruins,
    skylineTowers,
    parks,
    props,
    furniture,
    details,
    palms,
    trees,
    walkableSlabs,
    landmarks: {
      mosque: mosquePos,
      waterTower: towerPos,
      checkpointAlpha,
      checkpointBravo,
    },
    spatialGrid,
  };
  return cachedFallujahLayout;
}

export function getFallujahSpawn() {
  return generateFallujahLayout().spawn;
}
