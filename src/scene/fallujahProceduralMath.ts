/**
 * Pure TypeScript procedural urban map specifications & deterministic layout generator
 * for Fallujah — Squad Edition (4m metric grid, exact hex palette, sewer tunnels,
 * Euphrates River with bridges & palm groves, covered bazaar alleys, faded shopfronts
 * with iron shutter gates & sniper loopholes, and dense tactical fortifications/debris).
 *
 * Zero Three.js imports so every dimension, spacing, collision, and color code is
 * verified directly under Node.js unit tests.
 */

import type { Aabb3, WalkableSlab } from './desertOutpostMath';
import type { FallujahLayout } from './fallujahMapMath';

export const FALLUJAH_SPEC = {
  gridUnit: 4.0,
  wall: { w: 4.0, h: 3.5, t: 0.30 },
  courtyardWall: { w: 4.0, h: 2.3, t: 0.35 },
  parapet: { w: 4.0, h: 1.1, t: 0.25 },
  openings: {
    door: { w: 1.2, h: 2.2 },
    shopGate: { w: 3.2, h: 2.8 },
    window: { w: 1.2, h: 1.4, sillY: 1.0 },
    sniperHole: { w: 0.4, h: 0.4 },
  },
  heights: {
    mudHouse: 3.5,
    res2: 7.0,
    res3: 10.5,
    apt4: 14.0,
    blueMosqueMinaret: 38.0,
  },
  streets: {
    highway: 20.0,
    mainStreet: 14.0,
    mainAsphalt: 10.0,
    mainSidewalk: 2.0,
    sidewalkHeight: 0.20,
    sideStreet: 8.0,
    bazaarAlley: 3.0,
  },
  sewer: {
    width: 2.5,
    height: 2.4,
    floorY: -2.8,
    shaftSize: 1.2,
    shaftSpacing: 60.0,
  },
  euphrates: {
    centerX: -372.0,
    width: 48.0,
    halfLength: 1800.0,
    waterY: -0.35,
    bankSlope: 14.0,
    bridgeZs: [-132, 0, 132] as readonly number[],
  },
  props: {
    tWall: { w: 1.5, h: 3.0, d: 0.60 },
    jersey: { w: 2.0, h: 0.85, d: 0.60 },
    razorWire: { w: 3.0, h: 0.90, d: 0.90 },
    dumpster: { w: 1.8, h: 1.3, d: 1.2 },
    barrel: { d: 0.6, h: 0.9 },
    wreck: { w: 1.8, h: 1.4, l: 4.2 },
  },
} as const;

export const FALLUJAH_HEX = {
  desertGround: '#D8C39E',
  dirtRoad: '#C2A87E',
  asphalt: '#5A5856',
  sandEdge: '#C9B28B',
  concrete: '#9E9991',
  concreteWear: '#6E685F',
  mudWall: '#C6A67B',
  exposedBrick: '#9C7A54',
  shopYellow: '#D4B475',
  shopGreen: '#8FA382',
  shopBlue: '#7D98A1',
  shutterSteel: '#3B5366',
  shutterRust: '#7A3E1D',
  blueMosqueDome: '#2B5B84',
  river: '#4A707A',
  palmFrond: '#6E7F52',
  tWall: '#96938E',
  jersey: '#96938E',
  razorWire: '#A8AEB2',
  razorPicket: '#593520',
  rubbleConcrete: '#85827D',
  rubbleRebar: '#5E3219',
  rubbleGypsum: '#DED5C4',
  trashBlack: '#1F2124',
  trashBlue: '#29527A',
  dumpster: '#4A5D3F',
  cardboard: '#A68963',
  burnedTire: '#2B2B2B',
  metalBarrel: '#63696B',
  wreckBody: '#383635',
  wreckRust: '#6E351A',
  warmSun: '#FFF2DC',
  distanceFog: '#E6D5B8',
} as const;

export interface TransformItem {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  colorIdx?: number;
  tiltX?: number;
  tiltZ?: number;
}

export interface ShopfrontSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  colorHex: string;
  hasRust: boolean;
  hasSniperHole: boolean;
}

export interface BazaarCanopySpec {
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  yaw: number;
  isCloth: boolean;
  colorHex: string;
}

export interface SewerShaftSpec {
  id: number;
  x: number;
  z: number;
  size: number;
  topY: number;
  bottomY: number;
}

export interface SewerSegmentSpec {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
  height: number;
  floorY: number;
}

export interface EuphratesBridgeSpec {
  z: number;
  centerX: number;
  span: number;
  width: number;
  deckY: number;
}

export interface RubbleMoundSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  depth: number;
}

export interface FallujahProceduralDetailData {
  shopfronts: ShopfrontSpec[];
  sniperHoles: TransformItem[];
  bazaarCanopies: BazaarCanopySpec[];
  highwayMedians: TransformItem[];
  sewerSegments: SewerSegmentSpec[];
  sewerShafts: SewerShaftSpec[];
  euphratesBridges: EuphratesBridgeSpec[];
  riverPalmGroves: TransformItem[];
  tWalls: TransformItem[];
  jerseys: TransformItem[];
  razorWires: TransformItem[];
  rubbleMounds: RubbleMoundSpec[];
  trashBags: TransformItem[];
  dumpsters: TransformItem[];
  cardboard: TransformItem[];
  burnedTires: TransformItem[];
  barrels: TransformItem[];
  carWrecks: TransformItem[];
  colliders: Aabb3[];
  walkableSlabs: WalkableSlab[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates all supplemental architectural, underground sewer, river, bazaar,
 * fortification, and war-torn street details strictly aligned to the 4m metric
 * grid & exact hex palette.
 */
export function generateFallujahProceduralDetails(
  layout: FallujahLayout
): FallujahProceduralDetailData {
  const rand = mulberry32(20041108); // Deterministic Fallujah seed
  const shopColors = [
    FALLUJAH_HEX.shopYellow,
    FALLUJAH_HEX.shopGreen,
    FALLUJAH_HEX.shopBlue,
  ] as const;

  const shopfronts: ShopfrontSpec[] = [];
  const sniperHoles: TransformItem[] = [];
  const bazaarCanopies: BazaarCanopySpec[] = [];
  const highwayMedians: TransformItem[] = [];
  const sewerSegments: SewerSegmentSpec[] = [];
  const sewerShafts: SewerShaftSpec[] = [];
  const euphratesBridges: EuphratesBridgeSpec[] = [];
  const riverPalmGroves: TransformItem[] = [];
  const tWalls: TransformItem[] = [];
  const jerseys: TransformItem[] = [];
  const razorWires: TransformItem[] = [];
  const rubbleMounds: RubbleMoundSpec[] = [];
  const trashBags: TransformItem[] = [];
  const dumpsters: TransformItem[] = [];
  const cardboard: TransformItem[] = [];
  const burnedTires: TransformItem[] = [];
  const barrels: TransformItem[] = [];
  const carWrecks: TransformItem[] = [];
  const colliders: Aabb3[] = [];
  const walkableSlabs: WalkableSlab[] = [];

  const sp = layout.spawn;
  const nearSpawn = (x: number, z: number, r = 8.0) => Math.hypot(x - sp.x, z - sp.z) < r;
  const nearMosque = (x: number, z: number, r = 24.0) =>
    Math.hypot(x - layout.landmarks.mosque.x, z - layout.landmarks.mosque.z) < r;

  const isOnRoad = (x: number, z: number, pad = 1.0): boolean => {
    for (let i = 0; i < layout.roads.length; i++) {
      const r = layout.roads[i];
      const isEW =
        r.id.includes('_ew') ||
        r.id.startsWith('street_') ||
        r.id.startsWith('ring_n') ||
        r.id.startsWith('ring_s');
      const hw = (isEW ? r.length : r.width) * 0.5 + pad;
      const hd = (isEW ? r.width : r.length) * 0.5 + pad;
      if (Math.abs(x - r.x) <= hw && Math.abs(z - r.z) <= hd) return true;
    }
    return false;
  };

  // 1. HIGHWAY CONCRETE MEDIAN ISLANDS (20m Route Michigan highway center divider)
  for (let x = -280; x <= 280; x += 28) {
    if (
      Math.abs(x) < 16 ||
      Math.abs(Math.abs(x) - 74) < 14 ||
      Math.abs(Math.abs(x) - 148) < 14 ||
      Math.abs(Math.abs(x) - 230) < 14
    ) {
      continue;
    }
    if (nearSpawn(x, 0, 12)) continue;
    highwayMedians.push({ x, y: 0, z: 0, yaw: 0, scaleX: 14, scaleY: 0.34, scaleZ: 1.25 });
    colliders.push({
      minX: x - 7, minY: 0, minZ: -0.625,
      maxX: x + 7, maxY: 0.34, maxZ: 0.625,
    });
  }

  // 2. FADED COMMERCIAL SHOPFRONTS (3.2x2.8m iron shutters + #D4B475/#8FA382/#7D98A1 paint)
  // & 0.4x0.4m SNIPER LOOPHOLES mounted flush on side/upper walls without blocking doorways!
  for (let i = 0; i < layout.houses.length; i++) {
    const h = layout.houses[i];
    if (Math.abs(h.x) > 250 || Math.abs(h.z) > 220) continue;
    const isNearCommercial = Math.abs(h.z) < 62 || Math.abs(h.x) < 52;
    if (isNearCommercial && h.stories >= 1) {
      // Mount shopfront shutter cleanly on the side wall opposite or flanking (never blocking front door!)
      const sideSign = i % 4 === 0 ? 1 : -1;
      const sx = h.bound.minX + (h.bound.maxX - h.bound.minX) * (sideSign > 0 ? 1 : 0);
      const sz = (h.bound.minZ + h.bound.maxZ) * 0.5;
      const outX = sideSign > 0 ? sx + 0.08 : sx - 0.08;
      shopfronts.push({
        x: outX,
        y: 0,
        z: sz,
        yaw: sideSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        colorHex: shopColors[i % shopColors.length],
        hasRust: rand() < 0.72,
        hasSniperHole: h.stories >= 2,
      });
    }
    // Add 0.4x0.4m sniper murder-holes on upper floors facing Route Michigan or Central Ave
    if (h.stories >= 2 && (Math.abs(h.z) < 110 || Math.abs(h.x) < 110)) {
      const zFace = h.z < 0 ? h.bound.maxZ + 0.03 : h.bound.minZ - 0.03;
      const yHole = 3.6 + 1.45;
      for (const frac of [-0.28, 0.28]) {
        const hx = h.x + frac * (h.bound.maxX - h.bound.minX);
        sniperHoles.push({ x: hx, y: yHole, z: zFace, yaw: 0 });
      }
    }
  }

  // 3. COVERED 3M NARROW BAZAAR ALLEYS (metal sheets + draped cloth canopies)
  const bazaarStrips: Array<[number, number, number, number]> = [
    [-128, -14.2, 24, 0],
    [-92, 14.2, 20, 0],
    [28, 14.2, 20, 0],
    [60, -14.2, 16, 0],
    [116, 14.2, 24, 0],
    [168, -14.2, 20, 0],
    [-162, 14.2, 20, 0],
    [14.2, -96, 16, Math.PI * 0.5],
    [-14.2, 92, 16, Math.PI * 0.5],
  ];
  const clothPalette = ['#B89A6C', '#9E4B39', '#4D6D7A', '#8FA382'] as const;
  for (let i = 0; i < bazaarStrips.length; i++) {
    const [bx, bz, len, yaw] = bazaarStrips[i];
    const segLen = 4.0;
    const count = Math.max(2, Math.floor(len / segLen));
    for (let s = 0; s < count; s++) {
      const off = (s - (count - 1) * 0.5) * segLen;
      const cx = yaw === 0 ? bx + off : bx;
      const cz = yaw === 0 ? bz : bz + off;
      if (nearSpawn(cx, cz, 8) || nearMosque(cx, cz, 22)) continue;
      const isCloth = (s + i) % 2 === 0;
      bazaarCanopies.push({
        x: cx,
        y: 3.15 + (isCloth ? 0.05 : 0.12),
        z: cz,
        width: FALLUJAH_SPEC.streets.bazaarAlley,
        length: segLen - 0.15,
        yaw,
        isCloth,
        colorHex: isCloth ? clothPalette[(s + i) % clothPalette.length] : '#7A7E82',
      });
    }
  }

  // 4. SECRET UNDERGROUND SEWER TUNNEL NETWORK (2.5m x 2.4m) + 1.2x1.2m SHAFTS EVERY 60m
  const sw = FALLUJAH_SPEC.sewer;
  sewerSegments.push(
    { x0: -180, z0: 0, x1: 180, z1: 0, width: sw.width, height: sw.height, floorY: sw.floorY },
    { x0: 0, z0: -120, x1: 0, z1: 120, width: sw.width, height: sw.height, floorY: sw.floorY }
  );
  // Walkable underground tunnel slabs
  for (const seg of sewerSegments) {
    const minX = Math.min(seg.x0, seg.x1) - seg.width * 0.5;
    const maxX = Math.max(seg.x0, seg.x1) + seg.width * 0.5;
    const minZ = Math.min(seg.z0, seg.z1) - seg.width * 0.5;
    const maxZ = Math.max(seg.z0, seg.z1) + seg.width * 0.5;
    walkableSlabs.push({
      minX, maxX, minZ, maxZ, yStart: seg.floorY, yEnd: seg.floorY, slopeAxis: 'none',
    });
  }
  // Vertical 1.2x1.2m climbable shafts spaced EXACTLY 60m apart!
  let shaftId = 1;
  for (let sx = -180; sx <= 180; sx += sw.shaftSpacing) {
    sewerShafts.push({
      id: shaftId++,
      x: sx,
      z: 0,
      size: sw.shaftSize,
      topY: 0.08,
      bottomY: sw.floorY,
    });
  }
  for (const sz of [-120, -60, 60, 120]) {
    sewerShafts.push({
      id: shaftId++,
      x: 0,
      z: sz,
      size: sw.shaftSize,
      topY: 0.08,
      bottomY: sw.floorY,
    });
  }

  // 5. WEST SIDE: EUPHRATES RIVER (#4A707A), 3 CONCRETE BRIDGES & LOW-POLY PALM GROVES (#6E7F52)
  const eu = FALLUJAH_SPEC.euphrates;
  for (const bz of eu.bridgeZs) {
    const span = eu.width + eu.bankSlope * 2 + 8;
    const width = bz === 0 ? 20 : 14;
    const deckY = 0.65;
    euphratesBridges.push({ z: bz, centerX: eu.centerX, span, width, deckY });
    walkableSlabs.push({
      minX: eu.centerX - span * 0.5,
      maxX: eu.centerX + span * 0.5,
      minZ: bz - width * 0.5,
      maxZ: bz + width * 0.5,
      yStart: deckY,
      yEnd: deckY,
      slopeAxis: 'none',
    });
    // Bridge concrete guardrails as solid colliders
    for (const side of [-1, 1]) {
      const rz = bz + side * (width * 0.5 - 0.35);
      colliders.push({
        minX: eu.centerX - span * 0.5, minY: deckY, minZ: rz - 0.28,
        maxX: eu.centerX + span * 0.5, maxY: deckY + 1.05, maxZ: rz + 0.28,
      });
    }
  }
  // Low-poly Euphrates date palm groves lining both west & east riverbanks
  for (let z = -520; z <= 520; z += 18) {
    if (eu.bridgeZs.some((bz) => Math.abs(z - bz) < 16)) continue;
    for (const side of [-1, 1]) {
      const px = eu.centerX + side * (eu.width * 0.5 + 9 + rand() * 14);
      const pz = z + (rand() - 0.5) * 6;
      riverPalmGroves.push({
        x: px,
        y: 0,
        z: pz,
        yaw: rand() * Math.PI * 2,
        scaleX: 0.9 + rand() * 0.35,
        scaleY: 0.85 + rand() * 0.55,
        scaleZ: 0.9 + rand() * 0.35,
      });
    }
  }

  // 6. TACTICAL FORTIFICATIONS & WAR DEBRIS (EXACT METRIC DIMENSIONS & HEX CODES)
  // 6A. T-Walls (1.5 x 3.0 x 0.60m, #96938E)
  const twCoords: Array<[number, number, number]> = [
    [-26, -8.5, 0], [-24.4, -8.5, 0], [-22.8, -8.5, 0],
    [10, 8.5, 0], [11.6, 8.5, 0], [13.2, 8.5, 0],
    [44, -8.5, 0], [45.6, -8.5, 0],
    [-68, 8.5, 0], [-66.4, 8.5, 0],
    [88, 8.5, 0], [89.6, 8.5, 0],
    [-122, -8.5, 0], [-120.4, -8.5, 0],
    [156, -8.5, 0], [157.6, -8.5, 0],
    [-186, 8.5, 0], [-184.4, 8.5, 0],
    [8.2, -32, Math.PI * 0.5], [8.2, -30.4, Math.PI * 0.5],
    [-8.2, 32, Math.PI * 0.5], [-8.2, 30.4, Math.PI * 0.5],
  ];
  for (const [tx, tz, yaw] of twCoords) {
    if (nearSpawn(tx, tz, 6)) continue;
    tWalls.push({ x: tx, y: 0, z: tz, yaw });
    const hw = yaw === 0 ? 0.75 : 0.30;
    const hd = yaw === 0 ? 0.30 : 0.75;
    colliders.push({ minX: tx - hw, minY: 0, minZ: tz - hd, maxX: tx + hw, maxY: 3.0, maxZ: tz + hd });
  }

  // 6B. Jersey Barriers (2.0 x 0.85 x 0.60m, #96938E)
  const jbCoords: Array<[number, number, number]> = [
    [-16, 6.8, 0.08], [-13.8, 6.8, -0.04],
    [4, -6.8, 0], [6.2, -6.8, 0.06],
    [32, 6.8, 0], [34.2, 6.8, 0],
    [66, -6.8, 0.1], [-50, -6.8, -0.06],
    [104, 6.8, 0], [-104, 6.8, 0],
    [138, -6.8, 0], [-138, -6.8, 0],
    [-332, -6.2, 0.08], [-332, 6.2, -0.08], // Bridgehead checkpoint barriers!
  ];
  for (const [jx, jz, yaw] of jbCoords) {
    if (nearSpawn(jx, jz, 5)) continue;
    jerseys.push({ x: jx, y: 0, z: jz, yaw });
    colliders.push({ minX: jx - 1.0, minY: 0, minZ: jz - 0.3, maxX: jx + 1.0, maxY: 0.85, maxZ: jz + 0.3 });
  }

  // 6C. Coiled Razor Wire (3.0 x 0.90 x 0.90m, #A8AEB2 silver + #593520 rusted pickets)
  const rwCoords: Array<[number, number, number]> = [
    [-25, -7.2, 0], [11.5, 7.2, 0], [45, -7.2, 0], [-67, 7.2, 0],
    [89, 7.2, 0], [-121, -7.2, 0], [157, -7.2, 0], [-185, 7.2, 0],
    [7.2, -31, Math.PI * 0.5], [-7.2, 31, Math.PI * 0.5],
    [-330, -7.8, 0], [-330, 7.8, 0],
  ];
  for (const [wx, wz, yaw] of rwCoords) {
    if (nearSpawn(wx, wz, 6)) continue;
    razorWires.push({ x: wx, y: 0, z: wz, yaw });
  }

  // 6D. Rubble Mounds (3–5m wide, 0.6–1.4m tall at ruined building corners: concrete + rebar + gypsum)
  for (const ru of layout.ruins) {
    for (const corner of [[-1, -1], [1, 1]] as const) {
      const rx = ru.x + corner[0] * (ru.width * 0.42);
      const rz = ru.z + corner[1] * (ru.depth * 0.42);
      if (nearSpawn(rx, rz, 8)) continue;
      rubbleMounds.push({
        x: rx,
        y: 0,
        z: rz,
        yaw: rand() * Math.PI * 2,
        width: 3.0 + rand() * 2.0,
        height: 0.6 + rand() * 0.8,
        depth: 2.6 + rand() * 1.8,
      });
    }
  }

  // 6E. Garbage Bags (#1F2124 black, #29527A blue)
  for (let i = 0; i < 180; i++) {
    const alongEW = i % 3 !== 0;
    const x = alongEW ? (rand() - 0.5) * 440 : (rand() < 0.5 ? -1 : 1) * (9.0 + rand() * 2.5);
    const z = alongEW ? (rand() < 0.5 ? -1 : 1) * (8.6 + rand() * 3.0) : (rand() - 0.5) * 320;
    if (nearSpawn(x, z, 7) || isOnRoad(x, z, 0.2)) continue;
    trashBags.push({
      x,
      y: 0,
      z,
      yaw: rand() * Math.PI * 2,
      scaleX: 0.8 + rand() * 0.5,
      scaleY: 0.7 + rand() * 0.45,
      scaleZ: 0.8 + rand() * 0.5,
      colorIdx: i % 2, // 0 = black #1F2124, 1 = blue #29527A
    });
  }

  // 6F. Olive Dumpsters (1.8 x 1.3 x 1.2m, #4A5D3F)
  for (let i = 0; i < 36; i++) {
    const x = -220 + (i / 36) * 440 + (rand() - 0.5) * 6;
    const z = (i % 2 === 0 ? -1 : 1) * (10.4 + rand() * 1.8);
    if (nearSpawn(x, z, 10) || isOnRoad(x, z, 0.5) || nearMosque(x, z, 22)) continue;
    dumpsters.push({ x, y: 0, z, yaw: (rand() - 0.5) * 0.25 });
    colliders.push({ minX: x - 0.9, minY: 0, minZ: z - 0.6, maxX: x + 0.9, maxY: 1.3, maxZ: z + 0.6 });
  }

  // 6G. Torn Cardboard (#A68963)
  for (let i = 0; i < 120; i++) {
    const x = (rand() - 0.5) * 420;
    const z = (rand() < 0.5 ? -1 : 1) * (8.4 + rand() * 6.0);
    if (nearSpawn(x, z, 6)) continue;
    cardboard.push({
      x,
      y: 0.04,
      z,
      yaw: rand() * Math.PI * 2,
      scaleX: 0.7 + rand() * 0.7,
      scaleY: 1.0,
      scaleZ: 0.7 + rand() * 0.65,
    });
  }

  // 6H. Burned Tires (#2B2B2B) — scattered & defensive tire barricades!
  for (let i = 0; i < 96; i++) {
    const stacked = i % 4 === 0;
    const x = (rand() - 0.5) * 400;
    const z = (rand() < 0.5 ? -1 : 1) * (7.2 + rand() * 5.2);
    if (nearSpawn(x, z, 7)) continue;
    if (stacked) {
      burnedTires.push({ x, y: 0.16, z, yaw: rand() * Math.PI * 2 });
      burnedTires.push({ x: x + 0.06, y: 0.44, z: z - 0.04, yaw: rand() * Math.PI * 2 });
    } else {
      burnedTires.push({ x, y: 0.16, z, yaw: rand() * Math.PI * 2, tiltX: (rand() - 0.5) * 0.2 });
    }
  }

  // 6I. Metal Barrels (0.6 x 0.9m, #63696B)
  for (let i = 0; i < 84; i++) {
    const x = (rand() - 0.5) * 420;
    const z = (rand() < 0.5 ? -1 : 1) * (9.2 + rand() * 4.0);
    if (nearSpawn(x, z, 8) || isOnRoad(x, z, 0.35)) continue;
    barrels.push({ x, y: 0, z, yaw: rand() * Math.PI * 2 });
    colliders.push({ minX: x - 0.3, minY: 0, minZ: z - 0.3, maxX: x + 0.3, maxY: 0.9, maxZ: z + 0.3 });
  }

  // 6J. Destroyed & Burned Car Wrecks (1.8 x 1.4 x 4.2m, #383635 with rust #6E351A)
  const wreckSpots: Array<[number, number, number]> = [
    [-14, 5.2, 0.18],
    [18, -5.6, Math.PI - 0.12],
    [48, 5.4, 0.26],
    [92, -5.5, -0.22],
    [-64, -5.2, Math.PI + 0.15],
    [-118, 5.4, -0.18],
    [144, 5.0, 0.32],
    [-168, -5.6, 0.1],
    [206, -5.4, Math.PI - 0.2],
    [-212, 5.6, 0.22],
    [5.2, -52, Math.PI * 0.5 + 0.14],
    [-5.4, 58, -Math.PI * 0.5 - 0.1],
  ];
  for (const [wx, wz, yaw] of wreckSpots) {
    if (nearSpawn(wx, wz, 10)) continue;
    carWrecks.push({ x: wx, y: 0, z: wz, yaw });
    const isEW = Math.abs(Math.sin(yaw)) > 0.5;
    const hw = isEW ? 2.1 : 0.9;
    const hd = isEW ? 0.9 : 2.1;
    colliders.push({ minX: wx - hw, minY: 0, minZ: wz - hd, maxX: wx + hw, maxY: 1.4, maxZ: wz + hd });
  }

  return {
    shopfronts,
    sniperHoles,
    bazaarCanopies,
    highwayMedians,
    sewerSegments,
    sewerShafts,
    euphratesBridges,
    riverPalmGroves,
    tWalls,
    jerseys,
    razorWires,
    rubbleMounds,
    trashBags,
    dumpsters,
    cardboard,
    burnedTires,
    barrels,
    carWrecks,
    colliders,
    walkableSlabs,
  };
}
