import * as THREE from 'three';
import {
  IraqiVillageLayout,
  VILLAGE_HALF,
  VillageObbCollider,
  VillageRoadSpec,
  VillageWalkableSlab,
  createVillageRng,
  getBasraHouseRoofY,
  iraqiVillageHeightAt,
  isInVillageWater,
} from './iraqiVillageMath';

export interface IraqiVillageDetailsHandle {
  group: THREE.Group;
  extraObbs: VillageObbCollider[];
  extraWalkableSlabs: VillageWalkableSlab[];
  dispose: () => void;
}

interface ColorBucket {
  pos: number[];
  norm: number[];
  col: number[];
  idx: number[];
}

function createColorBucket(): ColorBucket {
  return { pos: [], norm: [], col: [], idx: [] };
}

function pushOrientedBox(
  bucket: ColorBucket,
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  color: THREE.Color,
  bottomShade = 0.84,
  topShade = 1.04
) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tx = (lx: number, lz: number) => cx + lx * cos + lz * sin;
  const tz = (lx: number, lz: number) => cz - lx * sin + lz * cos;
  const rnx = (lx: number, lz: number) => lx * cos + lz * sin;
  const rnz = (lx: number, lz: number) => -lx * sin + lz * cos;

  const faces: Array<{ pts: Array<[number, number, number]>; n: [number, number, number] }> = [
    { pts: [[-hw, 0, hd], [hw, 0, hd], [hw, h, hd], [-hw, h, hd]], n: [0, 0, 1] },
    { pts: [[hw, 0, -hd], [-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd]], n: [0, 0, -1] },
    { pts: [[hw, 0, hd], [hw, 0, -hd], [hw, h, -hd], [hw, h, hd]], n: [1, 0, 0] },
    { pts: [[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd]], n: [-1, 0, 0] },
    { pts: [[-hw, h, hd], [hw, h, hd], [hw, h, -hd], [-hw, h, -hd]], n: [0, 1, 0] },
  ];

  for (let f = 0; f < faces.length; f++) {
    const face = faces[f];
    const base = bucket.pos.length / 3;
    const wnx = rnx(face.n[0], face.n[2]);
    const wnz = rnz(face.n[0], face.n[2]);
    const wny = face.n[1];
    for (let v = 0; v < 4; v++) {
      const [lx, ly, lz] = face.pts[v];
      bucket.pos.push(tx(lx, lz), baseY + ly, tz(lx, lz));
      bucket.norm.push(wnx, wny, wnz);
      const s = face.n[1] > 0.5 ? topShade : ly === 0 ? bottomShade : 1.0;
      bucket.col.push(
        Math.min(1, color.r * s),
        Math.min(1, color.g * s),
        Math.min(1, color.b * s)
      );
    }
    bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function pushCylinder(
  bucket: ColorBucket,
  cx: number,
  baseY: number,
  cz: number,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  color: THREE.Color,
  bottomShade = 0.86,
  topShade = 1.05
) {
  const startV = bucket.pos.length / 3;
  // Side ring vertices
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    bucket.pos.push(cx + ca * rBot, baseY, cz + sa * rBot);
    bucket.norm.push(ca, 0.15, sa);
    bucket.col.push(color.r * bottomShade, color.g * bottomShade, color.b * bottomShade);

    bucket.pos.push(cx + ca * rTop, baseY + h, cz + sa * rTop);
    bucket.norm.push(ca, 0.15, sa);
    bucket.col.push(Math.min(1, color.r * 1.02), Math.min(1, color.g * 1.02), Math.min(1, color.b * 1.02));
  }
  for (let i = 0; i < segs; i++) {
    const a = startV + i * 2;
    bucket.idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
  }
  // Top cap
  if (rTop > 0.01) {
    const cIdx = bucket.pos.length / 3;
    bucket.pos.push(cx, baseY + h, cz);
    bucket.norm.push(0, 1, 0);
    bucket.col.push(Math.min(1, color.r * topShade), Math.min(1, color.g * topShade), Math.min(1, color.b * topShade));
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      bucket.pos.push(cx + Math.cos(ang) * rTop, baseY + h, cz + Math.sin(ang) * rTop);
      bucket.norm.push(0, 1, 0);
      bucket.col.push(Math.min(1, color.r * topShade), Math.min(1, color.g * topShade), Math.min(1, color.b * topShade));
    }
    for (let i = 0; i < segs; i++) {
      bucket.idx.push(cIdx, cIdx + 1 + i + 1, cIdx + 1 + i);
    }
  }
}

function pushDome(
  bucket: ColorBucket,
  cx: number,
  baseY: number,
  cz: number,
  radius: number,
  height: number,
  segU: number,
  segV: number,
  color: THREE.Color
) {
  const startV = bucket.pos.length / 3;
  for (let v = 0; v <= segV; v++) {
    const tv = v / segV;
    const phi = tv * Math.PI * 0.5;
    const r = Math.cos(phi) * radius * (1 + Math.sin(tv * Math.PI) * 0.06); // subtle Iraqi onion curve
    const y = baseY + Math.sin(phi) * height;
    const shade = 0.86 + tv * 0.2;
    for (let u = 0; u <= segU; u++) {
      const th = (u / segU) * Math.PI * 2;
      const nx = Math.cos(th) * Math.cos(phi);
      const ny = Math.sin(phi);
      const nz = Math.sin(th) * Math.cos(phi);
      bucket.pos.push(cx + Math.cos(th) * r, y, cz + Math.sin(th) * r);
      bucket.norm.push(nx, ny, nz);
      bucket.col.push(
        Math.min(1, color.r * shade),
        Math.min(1, color.g * shade),
        Math.min(1, color.b * shade)
      );
    }
  }
  const stride = segU + 1;
  for (let v = 0; v < segV; v++) {
    for (let u = 0; u < segU; u++) {
      const a = startV + v * stride + u;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      bucket.idx.push(a, c, b, b, c, d);
    }
  }
}

function pushQuad(
  bucket: ColorBucket,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
  color: THREE.Color
) {
  const base = bucket.pos.length / 3;
  const pts = [p0, p1, p2, p3];
  for (let i = 0; i < 4; i++) {
    bucket.pos.push(pts[i][0], pts[i][1], pts[i][2]);
    bucket.norm.push(n[0], n[1], n[2]);
    bucket.col.push(color.r, color.g, color.b);
  }
  bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function pushCableSegment(
  bucket: ColorBucket,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  sag: number,
  thickness: number,
  color: THREE.Color
) {
  const steps = 6;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * thickness * 0.5;
  const nz = (dx / len) * thickness * 0.5;
  const base = bucket.pos.length / 3;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const pz = z0 + dz * t;
    const py = y0 + (y1 - y0) * t - 4 * sag * t * (1 - t);
    bucket.pos.push(px - nx, py, pz - nz, px + nx, py, pz + nz);
    bucket.norm.push(0, 1, 0, 0, 1, 0);
    bucket.col.push(color.r, color.g, color.b, color.r, color.g, color.b);
  }
  for (let i = 0; i < steps; i++) {
    const a = base + i * 2;
    bucket.idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
  }
}

function pushRoadShoulder(bucket: ColorBucket, road: VillageRoadSpec, extraWidth = 2.6, yOffset = 0.022) {
  const pts = road.points;
  const halfInner = road.width * 0.48;
  const halfOuter = road.width * 0.5 + extraWidth;
  const cInner = new THREE.Color('#BBA07B');
  const cOuter = new THREE.Color('#9F906C');

  for (const side of [-1, 1]) {
    const base = bucket.pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * side;
      const nz = (dx / len) * side;

      const ix = p.x + nx * halfInner;
      const iz = p.z + nz * halfInner;
      const ox = p.x + nx * halfOuter;
      const oz = p.z + nz * halfOuter;
      const iy = Math.max(0, iraqiVillageHeightAt(ix, iz)) + yOffset;
      const oy = Math.max(0, iraqiVillageHeightAt(ox, oz)) + 0.008;

      bucket.pos.push(ix, iy, iz, ox, oy, oz);
      bucket.norm.push(0, 1, 0, 0, 1, 0);
      bucket.col.push(cInner.r, cInner.g, cInner.b, cOuter.r, cOuter.g, cOuter.b);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2;
      if (side > 0) bucket.idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
      else bucket.idx.push(a, a + 3, a + 2, a, a + 1, a + 3);
    }
  }
}

function finalizeColorBucket(bucket: ColorBucket): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
  geo.setIndex(bucket.idx);
  geo.computeBoundingSphere();
  return geo;
}

function makeObb(
  id: number,
  x: number,
  z: number,
  w: number,
  d: number,
  minY: number,
  maxY: number,
  yaw: number
): VillageObbCollider {
  return {
    id,
    x,
    z,
    halfW: w * 0.5,
    halfD: d * 0.5,
    minY,
    maxY,
    cos: Math.cos(-yaw),
    sin: Math.sin(-yaw),
  };
}

/**
 * Builds Squad-style Iraqi Rural Village visual landmarks, micro-props, utility lines,
 * bridge fortifications, parked cover vehicles, road shoulders, riverbank reeds & rooftop stairs.
 * Everything merges into ~5 static vertex-colored draw calls with ZERO shadows for 60 FPS mobile perf.
 */
export function buildIraqiVillageDetails(layout: IraqiVillageLayout): IraqiVillageDetailsHandle {
  const rand = createVillageRng(20261223);
  const group = new THREE.Group();
  group.name = 'IraqiVillageSquadDetails';
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const extraObbs: VillageObbCollider[] = [];
  const extraWalkableSlabs: VillageWalkableSlab[] = [];
  let nextObbId = 900000;

  const matteBucket = createColorBucket(); // walls, T-walls, sandbags, crates, poles, vehicles, rocks
  const domeMetalBucket = createColorBucket(); // mosque blue dome, barrels, tank sheen, crescent
  const doubleSidedBucket = createColorBucket(); // sagging wires, reeds, awnings, fallen palm litter
  const shoulderBucket = createColorBucket(); // feathered dusty dirt road shoulders

  // Helper: clearance checks against roads, houses, water, and spawn
  const isClearOfAllRoads = (x: number, z: number, pad: number): boolean => {
    for (let i = 0; i < layout.roads.length; i++) {
      const r = layout.roads[i];
      const need = r.width * 0.5 + pad;
      if (x < r.minX - need || x > r.maxX + need || z < r.minZ - need || z > r.maxZ + need) continue;
      for (let j = 0; j < r.samples.length; j++) {
        const s = r.samples[j];
        if (Math.hypot(x - s.x, z - s.z) < need) return false;
      }
    }
    return true;
  };
  const isClearOfHouses = (x: number, z: number, pad: number): boolean => {
    for (let i = 0; i < layout.houses.length; i++) {
      const h = layout.houses[i];
      if (Math.hypot(x - h.x, z - h.z) < h.boundRadius + pad) return false;
    }
    return true;
  };
  const isClearOfBridgesAndSpawn = (x: number, z: number, pad: number): boolean => {
    if (Math.hypot(x - layout.spawn.x, z - layout.spawn.z) < pad + 12) return false;
    for (let i = 0; i < layout.bridges.length; i++) {
      const b = layout.bridges[i];
      if (Math.hypot(x - b.x, z - b.z) < b.length * 0.55 + pad) return false;
    }
    return true;
  };

  const findOpenLandmarkSpot = (minR: number, maxR: number, clearance: number): { x: number; z: number } | null => {
    for (let attempt = 0; attempt < 260; attempt++) {
      const ang = rand() * Math.PI * 2;
      const rad = minR + rand() * (maxR - minR);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (isInVillageWater(x, z, clearance + 3)) continue;
      if (!isClearOfAllRoads(x, z, clearance + 2)) continue;
      if (!isClearOfHouses(x, z, clearance + 1.5)) continue;
      if (!isClearOfBridgesAndSpawn(x, z, clearance + 4)) continue;
      return { x, z };
    }
    return null;
  };

  // Palette
  const cSandWall = new THREE.Color('#D1B692');
  const cWarmWall = new THREE.Color('#C4A17B');
  const cConcrete = new THREE.Color('#A69D91');
  const cDarkConcrete = new THREE.Color('#807970');
  const cTurquoise = new THREE.Color('#237394');
  const cGold = new THREE.Color('#C9A44C');
  const cTankBlack = new THREE.Color('#262A2F');
  const cTankBlue = new THREE.Color('#225B84');
  const cDish = new THREE.Color('#D4CFC5');
  const cAc = new THREE.Color('#B9B3A8');
  const cPole = new THREE.Color('#786858');
  const cWood = new THREE.Color('#6B4F35');
  const cCrate = new THREE.Color('#8D6B44');
  const cSandbag = new THREE.Color('#B99F73');
  const cBarrelRust = new THREE.Color('#75412C');
  const cBarrelBlue = new THREE.Color('#35566B');
  const cWire = new THREE.Color('#2B2926');
  const cRock = new THREE.Color('#8A8277');
  const cLitter = new THREE.Color('#8A714C');
  const cAwnings = [
    new THREE.Color('#8F3E31'),
    new THREE.Color('#2F5E72'),
    new THREE.Color('#A88342'),
    new THREE.Color('#7A848B'),
  ];
  const cCarBodies = [
    new THREE.Color('#D5CFC3'),
    new THREE.Color('#5A7080'),
    new THREE.Color('#5E644B'),
    new THREE.Color('#824D36'),
    new THREE.Color('#9A8E7A'),
  ];
  const cTire = new THREE.Color('#262624');
  const cGlass = new THREE.Color('#2D3D46');

  // =========================================================================
  // 1. LANDMARK 1: IRAQI RURAL MOSQUE (TURQUOISE DOME + 24m MINARET)
  // =========================================================================
  const mosqueSpot =
    findOpenLandmarkSpot(38, 175, 11.5) ??
    findOpenLandmarkSpot(175, 290, 11.5) ??
    { x: 118, z: -124 };
  {
    const mx = mosqueSpot.x;
    const mz = mosqueSpot.z;
    const my = Math.max(0, iraqiVillageHeightAt(mx, mz));
    // Main prayer hall (11m x 9m x 5.2m) + parapet
    pushOrientedBox(matteBucket, mx, my, mz, 11, 5.2, 9, 0, cSandWall, 0.78);
    pushOrientedBox(matteBucket, mx, my + 5.2, mz - 4.3, 11, 0.85, 0.4, 0, cWarmWall);
    pushOrientedBox(matteBucket, mx, my + 5.2, mz + 4.3, 11, 0.85, 0.4, 0, cWarmWall);
    pushOrientedBox(matteBucket, mx - 5.3, my + 5.2, mz, 0.4, 0.85, 8.2, 0, cWarmWall);
    pushOrientedBox(matteBucket, mx + 5.3, my + 5.2, mz, 0.4, 0.85, 8.2, 0, cWarmWall);
    // Drum & iconic turquoise dome
    pushCylinder(matteBucket, mx, my + 5.2, mz, 3.2, 3.35, 1.5, 14, cSandWall, 0.9, 1.0);
    pushDome(domeMetalBucket, mx, my + 6.65, mz, 3.15, 3.9, 14, 7, cTurquoise);
    pushCylinder(domeMetalBucket, mx, my + 10.5, mz, 0.08, 0.14, 1.5, 6, cGold);
    // Arched entry porch facing +Z + dark doorway & side windows
    pushOrientedBox(matteBucket, mx, my, mz + 5.1, 4.2, 3.8, 1.5, 0, cWarmWall, 0.8);
    pushOrientedBox(matteBucket, mx, my, mz + 5.88, 1.8, 2.7, 0.15, 0, cWood);
    for (const wx of [-3.4, 3.4]) {
      pushOrientedBox(matteBucket, mx + wx, my + 1.8, mz + 4.55, 1.3, 1.6, 0.15, 0, cGlass);
    }
    // Tall 24m minaret at front-right corner
    const minX = mx + 6.2;
    const minZ = mz + 3.8;
    pushOrientedBox(matteBucket, minX, my, minZ, 2.8, 4.6, 2.8, 0, cWarmWall, 0.78);
    pushCylinder(matteBucket, minX, my + 4.6, minZ, 1.05, 1.25, 14.5, 10, cSandWall, 0.86, 1.02);
    // Balcony collar + turquoise minaret cap + gold spire
    pushCylinder(matteBucket, minX, my + 16.5, minZ, 1.85, 1.75, 0.55, 10, cConcrete);
    pushCylinder(matteBucket, minX, my + 17.05, minZ, 1.78, 1.78, 0.95, 10, cSandWall);
    pushDome(domeMetalBucket, minX, my + 19.05, minZ, 1.12, 2.9, 10, 6, cTurquoise);
    pushCylinder(domeMetalBucket, minX, my + 21.9, minZ, 0.06, 0.1, 1.8, 6, cGold);

    extraObbs.push(makeObb(nextObbId++, mx, mz, 11, 9, my, my + 6.2, 0));
    extraObbs.push(makeObb(nextObbId++, minX, minZ, 2.8, 2.8, my, my + 20, 0));
  }

  // =========================================================================
  // 1B. SQUAD AL BASRAH GRAND MOSQUE (TWIN 28m MINARETS + 5.2m TURQUOISE DOME)
  //     Positioned right in the west-facing spawn sightline framing the boulevard!
  // =========================================================================
  {
    const gmx = layout.spawn.x - 118;
    const gmz = layout.spawn.z - 22;
    const findGrandSpot = (): { x: number; z: number } => {
      if (
        !isInVillageWater(gmx, gmz, 10) &&
        isClearOfAllRoads(gmx, gmz, 5.5) &&
        isClearOfHouses(gmx, gmz, 3.0)
      ) {
        return { x: gmx, z: gmz };
      }
      for (const zOff of [-20, 20, -28, 28, -36, 36]) {
        for (const xOff of [0, -18, -34, 18]) {
          const cx = gmx + xOff;
          const cz = layout.spawn.z + zOff;
          if (!isInVillageWater(cx, cz, 8) && isClearOfAllRoads(cx, cz, 4.5)) {
            return { x: cx, z: cz };
          }
        }
      }
      return { x: gmx, z: gmz };
    };
    const gs = findGrandSpot();
    const gx = gs.x;
    const gz = gs.z;
    const gy = Math.max(0, iraqiVillageHeightAt(gx, gz));
    const cPaleLime = new THREE.Color('#dfd4c2');
    // Grand rectangular sanctuary + elevated stepped parapet
    pushOrientedBox(matteBucket, gx, gy, gz, 16, 6.8, 12, 0, cPaleLime, 0.78);
    pushOrientedBox(matteBucket, gx, gy + 6.8, gz - 5.75, 16, 1.0, 0.5, 0, cConcrete);
    pushOrientedBox(matteBucket, gx, gy + 6.8, gz + 5.75, 16, 1.0, 0.5, 0, cConcrete);
    pushOrientedBox(matteBucket, gx - 7.75, gy + 6.8, gz, 0.5, 1.0, 11.0, 0, cConcrete);
    pushOrientedBox(matteBucket, gx + 7.75, gy + 6.8, gz, 0.5, 1.0, 11.0, 0, cConcrete);
    // Drum + monumental turquoise dome + gold spire
    pushCylinder(matteBucket, gx, gy + 6.8, gz, 5.1, 5.3, 2.2, 16, cPaleLime, 0.9, 1.02);
    pushDome(domeMetalBucket, gx, gy + 8.95, gz, 5.05, 6.2, 16, 8, cTurquoise);
    pushCylinder(domeMetalBucket, gx, gy + 15.1, gz, 0.1, 0.18, 2.3, 6, cGold);
    // Flanking decorative mini-domes
    for (const dx of [-5.2, 5.2]) {
      pushCylinder(matteBucket, gx + dx, gy + 6.8, gz + 3.2, 1.45, 1.5, 0.9, 10, cPaleLime);
      pushDome(domeMetalBucket, gx + dx, gy + 7.65, gz + 3.2, 1.4, 1.85, 10, 5, cTurquoise);
    }
    // Tall iconic twin 28m Al Basrah minarets framing the sanctuary
    for (const side of [-1, 1]) {
      const mnx = gx + 8.5;
      const mnz = gz + side * 6.4;
      pushOrientedBox(matteBucket, mnx, gy, mnz, 3.2, 5.8, 3.2, 0, cConcrete, 0.78);
      pushCylinder(matteBucket, mnx, gy + 5.8, mnz, 1.15, 1.42, 17.8, 10, cPaleLime, 0.86, 1.04);
      pushCylinder(matteBucket, mnx, gy + 20.5, mnz, 2.15, 2.0, 0.65, 10, cConcrete);
      pushCylinder(matteBucket, mnx, gy + 21.15, mnz, 2.08, 2.08, 1.1, 10, cPaleLime);
      pushDome(domeMetalBucket, mnx, gy + 23.55, mnz, 1.28, 3.4, 10, 6, cTurquoise);
      pushCylinder(domeMetalBucket, mnx, gy + 26.9, mnz, 0.08, 0.12, 2.1, 6, cGold);
      extraObbs.push(makeObb(nextObbId++, mnx, mnz, 3.2, 3.2, gy, gy + 24, 0));
    }
    extraObbs.push(makeObb(nextObbId++, gx, gz, 16, 12, gy, gy + 7.8, 0));
  }

  // =========================================================================
  // 2. LANDMARK 2: 22m CONCRETE WATER TOWER (SKYLINE CALLOUT)
  // =========================================================================
  const towerSpot =
    findOpenLandmarkSpot(235, 345, 7.5) ??
    findOpenLandmarkSpot(345, 415, 7.5) ??
    { x: -245, z: 185 };
  {
    const tx = towerSpot.x;
    const tz = towerSpot.z;
    const ty = Math.max(0, iraqiVillageHeightAt(tx, tz));
    // Central riser pipe
    pushCylinder(matteBucket, tx, ty, tz, 1.1, 1.25, 14.5, 8, cDarkConcrete, 0.8, 1.0);
    // 6 concrete support columns + ring brace
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const lx = tx + Math.cos(ang) * 3.1;
      const lz = tz + Math.sin(ang) * 3.1;
      pushOrientedBox(matteBucket, lx, ty, lz, 0.75, 14.5, 0.75, ang, cConcrete, 0.8);
      extraObbs.push(makeObb(nextObbId++, lx, lz, 0.85, 0.85, ty, ty + 14.5, ang));
    }
    pushCylinder(matteBucket, tx, ty + 7.2, tz, 3.4, 3.4, 0.55, 12, cDarkConcrete);
    // Main elevated tank drum & sloped cap
    pushCylinder(matteBucket, tx, ty + 14.5, tz, 4.1, 3.85, 6.2, 14, cConcrete, 0.86, 1.06);
    pushCylinder(matteBucket, tx, ty + 20.7, tz, 0.8, 4.2, 1.35, 14, cDarkConcrete);
    extraObbs.push(makeObb(nextObbId++, tx, tz, 2.4, 2.4, ty, ty + 14.5, 0));
  }

  // =========================================================================
  // 3. LANDMARK 3: RURAL SOUQ / MARKET AWNINGS NEAR SPAWN PLAZA
  // =========================================================================
  const mainRoads = layout.roads.filter((r) => r.kind === 'main');
  if (mainRoads.length > 0) {
    const spRoad = mainRoads[1] ?? mainRoads[0];
    const centerIdx = Math.floor(spRoad.samples.length * 0.49);
    for (let sOff = -2; sOff <= 2; sOff += 2) {
      const smp = spRoad.samples[Math.max(2, Math.min(spRoad.samples.length - 3, centerIdx + sOff * 3))];
      const yaw = Math.atan2(smp.tx, smp.tz);
      const side = sOff === 0 ? -1 : 1;
      const dist = spRoad.width * 0.5 + 3.4;
      const ax = smp.x - smp.tz * side * dist;
      const az = smp.z + smp.tx * side * dist;
      if (isInVillageWater(ax, az, 1.5)) continue;
      const ay = Math.max(0, iraqiVillageHeightAt(ax, az));
      const awnCol = cAwnings[Math.abs(sOff + 2) % cAwnings.length];

      // Flat corrugated canopy + 4 wooden corner posts
      pushOrientedBox(doubleSidedBucket, ax, ay + 2.85, az, 4.6, 0.14, 3.2, yaw, awnCol, 0.92, 1.06);
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const [lx, lz] of [[-2.0, -1.3], [2.0, -1.3], [-2.0, 1.3], [2.0, 1.3]]) {
        pushOrientedBox(matteBucket, ax + lx * c + lz * s, ay, az - lx * s + lz * c, 0.16, 2.85, 0.16, yaw, cWood);
      }
      // Wooden crates & fuel barrels beneath awning
      pushOrientedBox(matteBucket, ax - 1.1 * c, ay, az + 1.1 * s, 1.1, 0.85, 0.95, yaw + 0.15, cCrate);
      pushOrientedBox(matteBucket, ax - 0.1 * c, ay, az + 0.1 * s, 0.95, 0.72, 0.85, yaw - 0.12, cSandbag);
      pushCylinder(domeMetalBucket, ax + 1.2 * c, ay, az - 1.2 * s, 0.34, 0.34, 0.95, 8, cBarrelBlue);
      extraObbs.push(makeObb(nextObbId++, ax - 0.6 * c, az + 0.6 * s, 2.4, 1.2, ay, ay + 1.0, yaw));
    }
  }

  // =========================================================================
  // 4. ROOFTOP MICRO-PROPS (WATER TANKS, SATELLITE DISHES, AC UNITS)
  //    Aligned accurately to 1, 2, and 3 story Al Basrah roof elevations!
  // =========================================================================
  for (let i = 0; i < layout.houses.length; i++) {
    const h = layout.houses[i];
    const baseY = Math.max(0, iraqiVillageHeightAt(h.x, h.z));
    const roofY = baseY + getBasraHouseRoofY(h) + 0.08;
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    const toWorld = (lx: number, lz: number) => ({
      x: h.x + lx * c + lz * s,
      z: h.z - lx * s + lz * c,
    });

    // ~76% houses: Iconic black or blue rooftop water tank on steel frame
    if (rand() < 0.76) {
      const p = toWorld((rand() - 0.5) * h.width * 0.34, -h.depth * 0.2);
      const isBlue = rand() < 0.38;
      const tankCol = isBlue ? cTankBlue : cTankBlack;
      const r = 0.58 + rand() * 0.24;
      const th = 1.15 + rand() * 0.35;
      pushOrientedBox(matteBucket, p.x, roofY, p.z, r * 1.65, 0.32, r * 1.65, h.yaw, cDarkConcrete);
      pushCylinder(domeMetalBucket, p.x, roofY + 0.32, p.z, r, r, th, 8, tankCol, 0.85, 1.08);
    }

    // ~62% houses: Satellite dish pointed SW
    if (rand() < 0.62) {
      const p = toWorld((rand() - 0.5) * h.width * 0.45, h.depth * 0.14);
      pushCylinder(matteBucket, p.x, roofY, p.z, 0.05, 0.06, 0.95, 5, cDarkConcrete);
      pushOrientedBox(matteBucket, p.x, roofY + 0.82, p.z, 0.92, 0.85, 0.12, Math.PI * 0.28 + (rand() - 0.5) * 0.1, cDish);
    }

    // ~54% houses: Rooftop AC condenser box
    if (rand() < 0.54) {
      const p = toWorld(h.width * 0.22, -h.depth * 0.3);
      pushOrientedBox(matteBucket, p.x, roofY, p.z, 0.95, 0.68, 0.55, h.yaw, cAc);
    }
  }

  // =========================================================================
  // 4B. AL BASRAH MAIN BOULEVARD: CONCRETE CURBS, STREETLAMPS & SPAWN CHECKPOINT
  // =========================================================================
  const cContainerRust = new THREE.Color('#6f4734');
  const cContainerOlive = new THREE.Color('#5a6249');
  const cJersey = new THREE.Color('#beb5a6');

  for (let ri = 0; ri < Math.min(2, mainRoads.length); ri++) {
    const road = mainRoads[ri];
    const lampSide = ri % 2 === 0 ? -1 : 1;
    let lampAccum = 14;
    for (let i = 1; i < road.samples.length - 1; i++) {
      const prev = road.samples[i - 1];
      const cur = road.samples[i];
      const segLen = Math.hypot(cur.x - prev.x, cur.z - prev.z);
      const distCenter = Math.hypot(cur.x, cur.z);
      if (distCenter > 265) continue;
      if (isInVillageWater(cur.x, cur.z, 3.0)) continue;

      const yaw = Math.atan2(cur.tx, cur.tz);
      // Raised concrete curbs along urban asphalt margins
      for (const side of [-1, 1]) {
        const curbOff = road.width * 0.5 + 0.16;
        const cx = cur.x - cur.tz * side * curbOff;
        const cz = cur.z + cur.tx * side * curbOff;
        if (isInVillageWater(cx, cz, 1.0)) continue;
        const cy = Math.max(0, iraqiVillageHeightAt(cx, cz));
        pushOrientedBox(matteBucket, cx, cy, cz, 0.34, 0.22, segLen * 0.96, yaw, cJersey, 0.78);
      }

      // Tall Iraqi curved-arm streetlamps on opposite side from utility poles
      lampAccum += segLen;
      if (lampAccum >= 38) {
        lampAccum = 0;
        const lOff = road.width * 0.5 + 1.05;
        const lx = cur.x - cur.tz * lampSide * lOff;
        const lz = cur.z + cur.tx * lampSide * lOff;
        if (!isInVillageWater(lx, lz, 1.2)) {
          const ly = Math.max(0, iraqiVillageHeightAt(lx, lz));
          pushOrientedBox(matteBucket, lx, ly, lz, 0.2, 7.2, 0.2, yaw, cDarkConcrete, 0.8);
          const armDir = -lampSide;
          const ax = lx + cur.tz * armDir * 0.85;
          const az = lz - cur.tx * armDir * 0.85;
          pushOrientedBox(matteBucket, ax, ly + 7.1, az, 1.65, 0.14, 0.16, yaw, cDarkConcrete);
          pushOrientedBox(domeMetalBucket, ax + cur.tz * armDir * 0.65, ly + 7.02, az - cur.tx * armDir * 0.65, 0.42, 0.16, 0.28, yaw, cDish);
        }
      }
    }
  }

  // Forward Squad-style checkpoint flanking the main asphalt avenue ahead of spawn (keeps center lane open!)
  {
    const cpPairs: Array<{ dx: number; dz: number; side: -1 | 1; kind: 'twall' | 'container' | 'jersey' }> = [
      { dx: -32, dz: 6.2, side: 1, kind: 'jersey' },
      { dx: -38, dz: -6.4, side: -1, kind: 'jersey' },
      { dx: -44, dz: 7.2, side: 1, kind: 'twall' },
      { dx: -56, dz: -7.8, side: -1, kind: 'container' },
      { dx: -74, dz: 7.0, side: 1, kind: 'jersey' },
      { dx: -82, dz: -6.6, side: -1, kind: 'twall' },
    ];
    for (let k = 0; k < cpPairs.length; k++) {
      const item = cpPairs[k];
      const wx = layout.spawn.x + item.dx;
      const wz = layout.spawn.z + item.dz;
      if (isInVillageWater(wx, wz, 2.0)) continue;
      const wy = Math.max(0, iraqiVillageHeightAt(wx, wz));
      if (item.kind === 'jersey') {
        pushOrientedBox(matteBucket, wx, wy, wz, 3.6, 1.05, 0.68, 0.08 * item.side, cJersey, 0.78);
        pushOrientedBox(matteBucket, wx + 0.2, wy + 1.05, wz, 2.1, 0.58, 0.62, 0.08 * item.side, cSandbag, 0.85);
        extraObbs.push(makeObb(nextObbId++, wx, wz, 3.6, 0.72, wy, wy + 1.6, 0.08 * item.side));
      } else if (item.kind === 'twall') {
        pushOrientedBox(matteBucket, wx, wy, wz, 3.2, 2.85, 0.55, -0.18 * item.side, cConcrete, 0.76);
        pushOrientedBox(matteBucket, wx, wy, wz, 3.2, 0.34, 1.15, -0.18 * item.side, cDarkConcrete);
        pushCylinder(domeMetalBucket, wx + 1.4, wy, wz - item.side * 0.9, 0.34, 0.34, 0.96, 8, k % 2 === 0 ? cBarrelBlue : cBarrelRust);
        extraObbs.push(makeObb(nextObbId++, wx, wz, 3.2, 0.7, wy, wy + 2.85, -0.18 * item.side));
      } else {
        const col = k % 2 === 0 ? cContainerRust : cContainerOlive;
        pushOrientedBox(matteBucket, wx, wy, wz, 6.2, 2.65, 2.45, 0.05, col, 0.78);
        pushOrientedBox(matteBucket, wx + 3.8, wy, wz + 0.3, 1.15, 0.95, 0.95, 0.22, cCrate);
        extraObbs.push(makeObb(nextObbId++, wx, wz, 6.2, 2.45, wy, wy + 2.65, 0.05));
      }
    }
  }

  // =========================================================================
  // 5. UTILITY POLES & SAGGING OVERHEAD POWER LINES ALONG PRIMARY ARTERIES
  // (Kept on the 2 orthogonal arteries so diagonal roads don't X-cross over spawn)
  // =========================================================================
  for (let ri = 0; ri < Math.min(2, mainRoads.length); ri++) {
    const road = mainRoads[ri];
    const polePts: Array<{ x: number; y: number; z: number; nx: number; nz: number }> = [];
    let accum = 0;
    const stepTarget = 32;
    const side = ri % 2 === 0 ? 1 : -1;
    const poleHeight = ri === 0 ? 8.75 : 8.2;
    const armHeight = ri === 0 ? 7.95 : 7.4;

    for (let i = 1; i < road.samples.length - 1; i++) {
      const prev = road.samples[i - 1];
      const cur = road.samples[i];
      accum += Math.hypot(cur.x - prev.x, cur.z - prev.z);
      if (accum < stepTarget) continue;
      accum = 0;

      const offset = road.width * 0.5 + 1.85;
      const px = cur.x - cur.tz * side * offset;
      const pz = cur.z + cur.tx * side * offset;
      if (Math.abs(px) > VILLAGE_HALF - 18 || Math.abs(pz) > VILLAGE_HALF - 18) continue;
      if (isInVillageWater(px, pz, 0.8)) continue;
      if (Math.hypot(px - layout.spawn.x, pz - layout.spawn.z) < 16) continue;

      const py = Math.max(0, iraqiVillageHeightAt(px, pz));
      const yaw = Math.atan2(cur.tx, cur.tz);
      // Match pushOrientedBox local X axis exactly: (cos(yaw), -sin(yaw))
      const armNx = Math.cos(yaw);
      const armNz = -Math.sin(yaw);
      pushOrientedBox(matteBucket, px, py, pz, 0.26, poleHeight, 0.26, yaw, cPole);
      // Crossarm at top
      pushOrientedBox(matteBucket, px, py + armHeight, pz, 1.9, 0.16, 0.18, yaw, cWood);
      polePts.push({ x: px, y: py + armHeight + 0.05, z: pz, nx: armNx, nz: armNz });
      extraObbs.push(makeObb(nextObbId++, px, pz, 0.36, 0.36, py, py + poleHeight - 0.2, yaw));
    }

    // Two parallel sagging overhead cables spanning consecutive poles
    for (let i = 0; i < polePts.length - 1; i++) {
      const a = polePts[i];
      const b = polePts[i + 1];
      if (Math.hypot(b.x - a.x, b.z - a.z) > 48) continue;
      const nax = a.nx;
      const naz = a.nz;
      let nbx = b.nx;
      let nbz = b.nz;
      if (nax * nbx + naz * nbz < 0) {
        nbx = -nbx;
        nbz = -nbz;
      }
      for (const wOff of [-0.72, 0.72]) {
        const ax = a.x + nax * wOff;
        const az = a.z + naz * wOff;
        const bx = b.x + nbx * wOff;
        const bz = b.z + nbz * wOff;
        pushCableSegment(doubleSidedBucket, ax, a.y, az, bx, b.y, bz, 0.75, 0.06, cWire);
      }
    }
  }

  // =========================================================================
  // 6. BRIDGE CHECKPOINTS: T-WALLS, SANDBAGS, CRATES & BARRELS (HARD COVER!)
  // =========================================================================
  for (let i = 0; i < layout.bridges.length; i++) {
    const b = layout.bridges[i];
    const cos = Math.cos(b.yaw);
    const sin = Math.sin(b.yaw);
    const halfLen = b.length * 0.5 + b.rampLength + 1.8;
    const roadEdge = b.width * 0.5 + 0.85;

    for (const endSign of [-1, 1]) {
      for (const sideSign of [-1, 1]) {
        const lx = sideSign * roadEdge;
        const lz = endSign * halfLen;
        const wx = b.x + lx * cos + lz * sin;
        const wz = b.z - lx * sin + lz * cos;
        const wy = Math.max(0, iraqiVillageHeightAt(wx, wz));
        if (isInVillageWater(wx, wz, 0.1)) continue;

        // Concrete T-Wall barrier flanking approach (keeps center road fully clear!)
        const twYaw = b.yaw + sideSign * 0.25;
        pushOrientedBox(matteBucket, wx, wy, wz, 0.48, 2.35, 2.9, twYaw, cConcrete, 0.76);
        pushOrientedBox(matteBucket, wx, wy, wz, 1.05, 0.28, 2.9, twYaw, cDarkConcrete);
        extraObbs.push(makeObb(nextObbId++, wx, wz, 0.65, 2.9, wy, wy + 2.35, twYaw));

        // Low sandbag stack + supply crate/barrel beside opposite corner
        if ((i + (endSign > 0 ? 1 : 0)) % 2 === 0 && sideSign > 0) {
          const sx = wx + cos * 1.45;
          const sz = wz - sin * 1.45;
          pushOrientedBox(matteBucket, sx, wy, sz, 1.9, 0.92, 0.82, b.yaw + 0.15, cSandbag, 0.82);
          extraObbs.push(makeObb(nextObbId++, sx, sz, 1.9, 0.82, wy, wy + 0.95, b.yaw + 0.15));
          pushCylinder(domeMetalBucket, sx + 0.95, wy, sz + 0.55, 0.34, 0.34, 0.96, 8, cBarrelRust);
        }
      }
    }
  }

  // =========================================================================
  // 7. ABANDONED / PARKED RURAL VEHICLES ALONG MAIN ROAD SHOULDERS
  // =========================================================================
  let carsPlaced = 0;
  for (let ri = 0; ri < mainRoads.length && carsPlaced < 18; ri++) {
    const road = mainRoads[ri];
    for (let i = 4; i < road.samples.length - 4 && carsPlaced < 18; i += 6) {
      if (rand() > 0.62) continue;
      const s = road.samples[i];
      const side = rand() > 0.5 ? 1 : -1;
      const offset = road.width * 0.5 + 1.1; // tucked onto shoulder
      const cx = s.x - s.tz * side * offset;
      const cz = s.z + s.tx * side * offset;
      if (Math.abs(cx) > VILLAGE_HALF - 30 || Math.abs(cz) > VILLAGE_HALF - 30) continue;
      if (isInVillageWater(cx, cz, 2.2)) continue;
      if (!isClearOfBridgesAndSpawn(cx, cz, 6.5)) continue;
      if (!isClearOfHouses(cx, cz, 2.4)) continue;

      const cy = Math.max(0, iraqiVillageHeightAt(cx, cz));
      const yaw = Math.atan2(s.tx, s.tz) + (rand() - 0.5) * 0.25;
      const bodyCol = cCarBodies[carsPlaced % cCarBodies.length];
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);

      // Matte low-poly rural pickup / sedan hull + cab + dark glass + 4 tires
      pushOrientedBox(matteBucket, cx, cy + 0.42, cz, 1.92, 0.72, 4.45, yaw, bodyCol, 0.8);
      pushOrientedBox(matteBucket, cx + 0.35 * sn, cy + 1.14, cz + 0.35 * c, 1.76, 0.68, 1.95, yaw, bodyCol, 0.92, 1.06);
      pushOrientedBox(matteBucket, cx + 0.35 * sn, cy + 1.18, cz + 0.35 * c, 1.8, 0.44, 1.72, yaw, cGlass);
      for (const [wx, wz] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) {
        pushOrientedBox(matteBucket, cx + wx * c + wz * sn, cy, cz - wx * sn + wz * c, 0.32, 0.68, 0.68, yaw, cTire);
      }
      extraObbs.push(makeObb(nextObbId++, cx, cz, 2.0, 4.5, cy, cy + 1.85, yaw));
      carsPlaced++;
    }
  }

  // =========================================================================
  // 8. NATURAL TRANSITIONS: PALM LITTER (rivers, canals & reeds removed)
  // =========================================================================
  void cRock;

  // Dry fallen palm frond litter flecks scattered lightly beneath orchard palms
  for (let i = 0; i < layout.palms.length; i += 2) {
    const p = layout.palms[i];
    if (p.inCourtyard) continue;
    for (let k = 0; k < 2; k++) {
      const ang = rand() * Math.PI * 2;
      const dist = 0.8 + rand() * 2.8;
      const lx = p.x + Math.cos(ang) * dist;
      const lz = p.z + Math.sin(ang) * dist;
      if (isInVillageWater(lx, lz, 0.3)) continue;
      const ly = Math.max(0, iraqiVillageHeightAt(lx, lz)) + 0.032;
      const fYaw = rand() * Math.PI * 2;
      const fx = Math.cos(fYaw) * 0.9;
      const fz = Math.sin(fYaw) * 0.9;
      const wx = -Math.sin(fYaw) * 0.14;
      const wz = Math.cos(fYaw) * 0.14;
      pushQuad(
        doubleSidedBucket,
        [lx - fx - wx, ly, lz - fz - wz],
        [lx + fx - wx, ly, lz + fz - wz],
        [lx + fx + wx, ly, lz + fz + wz],
        [lx - fx + wx, ly, lz - fz + wz],
        [0, 1, 0],
        cLitter
      );
    }
  }

  // =========================================================================
  // 9. TACTICAL ROOFTOP ACCESS STEPS (CLIMBABLE OVERWATCH ON ~18 HOUSES)
  // =========================================================================
  let stairsAdded = 0;
  for (let i = 0; i < layout.houses.length && stairsAdded < 18; i++) {
    const h = layout.houses[i];
    if (getBasraHouseRoofY(h) > 4.6 || Math.hypot(h.x, h.z) > 250) continue;
    const baseY = Math.max(0, iraqiVillageHeightAt(h.x, h.z));
    const steps = 6;
    const c = Math.cos(h.yaw);
    const sn = Math.sin(h.yaw);
    const lx = h.width * 0.5 + 0.72;
    const startZ = -h.depth * 0.32;
    const totalLen = 4.6;
    const wxCenter = h.x + lx * c + (startZ + totalLen * 0.5) * sn;
    const wzCenter = h.z - lx * sn + (startZ + totalLen * 0.5) * c;
    if (isInVillageWater(wxCenter, wzCenter, 1.0) || !isClearOfAllRoads(wxCenter, wzCenter, 1.4)) continue;

    for (let st = 0; st < steps; st++) {
      const f = (st + 1) / steps;
      const sh = h.height * f;
      const segD = totalLen / steps;
      const lz = startZ + segD * (st + 0.5);
      const sx = h.x + lx * c + lz * sn;
      const sz = h.z - lx * sn + lz * c;
      pushOrientedBox(matteBucket, sx, baseY, sz, 1.25, sh, segD + 0.04, h.yaw, cConcrete, 0.8);
    }
    // Walkable ramp approximation for smooth player climbing to roof
    const padX = Math.abs(1.3 * c) * 0.5 + Math.abs(totalLen * sn) * 0.5;
    const padZ = Math.abs(1.3 * sn) * 0.5 + Math.abs(totalLen * c) * 0.5;
    extraWalkableSlabs.push({
      minX: wxCenter - padX,
      maxX: wxCenter + padX,
      minZ: wzCenter - padZ,
      maxZ: wzCenter + padZ,
      yStart: baseY + 0.4,
      yEnd: baseY + h.height,
      slopeAxis: Math.abs(c) > Math.abs(sn) ? 'z' : 'x',
    });
    stairsAdded++;
  }

  // Finalize into just 4 ultra-fast static draw calls (ZERO shadows!)
  const addMesh = (bucket: ColorBucket, mat: THREE.Material, name: string) => {
    if (bucket.pos.length === 0) return;
    const g = finalizeColorBucket(bucket);
    geos.push(g);
    mats.push(mat);
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
  };

  addMesh(
    matteBucket,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    }),
    'VillageSquadMatteProps'
  );
  addMesh(
    domeMetalBucket,
    new THREE.MeshPhongMaterial({
      vertexColors: true,
      specular: new THREE.Color('#8b969c'),
      shininess: 35,
    }),
    'VillageSquadCeramicAndMetal'
  );
  addMesh(
    doubleSidedBucket,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    'VillageSquadWiresAwnings'
  );
  // shoulderBucket intentionally empty (replaced by alpha-feathered unified road blending)
  void pushRoadShoulder;

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  };

  return { group, extraObbs, extraWalkableSlabs, dispose };
}
