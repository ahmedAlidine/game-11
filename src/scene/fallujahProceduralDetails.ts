/**
 * Procedural Urban Map Detail Builder (Three.js + TypeScript, 60 FPS mobile tuned).
 *
 * Uses `BufferGeometryUtils.mergeGeometries` for static urban blocks (shopfronts,
 * covered 3m bazaar alleys, highway median islands, secret underground sewer tunnels
 * & vertical ladder shafts, and Euphrates River concrete bridges) and `THREE.InstancedMesh`
 * for all repeated fortifications, rubble/rebar/gypsum mounds, garbage bags, dumpsters,
 * cardboard, burned tires, metal barrels, burned car wrecks, and riverbank palm groves.
 *
 * Strictly returns under 80 draw calls (typically ~26 draw calls total) along with
 * a clean `THREE.Box3[]` collider array and `WalkableSlab[]` list.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WalkableSlab } from './desertOutpostMath';
import type { FallujahLayout } from './fallujahMapMath';
import {
  FALLUJAH_HEX,
  FALLUJAH_SPEC,
  generateFallujahProceduralDetails,
  type TransformItem,
} from './fallujahProceduralMath';

export interface FallujahProceduralUrbanPackHandle {
  group: THREE.Group;
  colliders: THREE.Box3[];
  walkableSlabs: WalkableSlab[];
  drawCallCount: number;
  stats: {
    shopfronts: number;
    sniperHoles: number;
    bazaarCanopies: number;
    sewerShafts: number;
    bridges: number;
    riverPalms: number;
    tWalls: number;
    jerseys: number;
    razorWires: number;
    rubbleMounds: number;
    trashBags: number;
    dumpsters: number;
    cardboard: number;
    burnedTires: number;
    barrels: number;
    carWrecks: number;
  };
  dispose: () => void;
}

function makePaintedBoxGeo(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  colorHex: string,
  yaw = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (yaw !== 0) g.rotateY(yaw);
  g.translate(x, y, z);
  const col = new THREE.Color(colorHex);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const norms = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < count; i++) {
    const ny = norms.getY(i);
    const nx = norms.getX(i);
    const shade = ny > 0.5 ? 1.06 : ny < -0.5 ? 0.65 : nx > 0.5 ? 1.02 : 0.90;
    colors[i * 3] = Math.min(1, col.r * shade);
    colors[i * 3 + 1] = Math.min(1, col.g * shade);
    colors[i * 3 + 2] = Math.min(1, col.b * shade);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return null;
  merged.computeBoundingSphere();
  return merged;
}

function createRiverWaterTex(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = FALLUJAH_HEX.river;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130,174,186,0.22)' : 'rgba(42,68,76,0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y + 6, 192, y - 6, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 46);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(4, maxAniso));
  return tex;
}

export function buildFallujahProceduralUrbanPack(
  layout: FallujahLayout,
  maxAniso: number
): FallujahProceduralUrbanPackHandle {
  const data = generateFallujahProceduralDetails(layout);
  const group = new THREE.Group();
  group.name = 'FallujahProceduralUrbanPack';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  let drawCallCount = 0;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const addMesh = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => {
    const mesh = new THREE.Mesh(trackGeo(g), m);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    drawCallCount++;
    return mesh;
  };

  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scl = new THREE.Vector3();
  const _euler = new THREE.Euler();

  const addInstanced = (
    items: readonly TransformItem[],
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    yOffset = 0,
    palette?: THREE.Color[]
  ) => {
    if (items.length === 0) {
      geo.dispose();
      return;
    }
    trackGeo(geo);
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.name = name;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      _pos.set(it.x, it.y + yOffset, it.z);
      _euler.set(it.tiltX ?? 0, it.yaw, it.tiltZ ?? 0);
      _quat.setFromEuler(_euler);
      _scl.set(it.scaleX ?? 1, it.scaleY ?? 1, it.scaleZ ?? 1);
      _m4.compose(_pos, _quat, _scl);
      inst.setMatrixAt(i, _m4);
      if (palette && palette.length > 0) {
        inst.setColorAt(i, palette[(it.colorIdx ?? i) % palette.length]);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    group.add(inst);
    drawCallCount++;
  };

  const vtxMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.04,
    })
  );

  // =========================================================================
  // 1. MERGED STATIC URBAN ARCHITECTURE (mergeGeometries -> 1 draw call!)
  //    - Highway concrete medians (20m Route Michigan)
  //    - Faded shopfronts (#D4B475, #8FA382, #7D98A1) & iron shutters (3.2x2.8m)
  //    - Covered 3m bazaar alleys (sheet metal + draped cloth on steel posts)
  //    - Euphrates concrete bridges + guardrails + piers
  //    - Secret underground sewer tunnels (2.5x2.4m) + 1.2x1.2m manhole shafts
  // =========================================================================
  const staticParts: THREE.BufferGeometry[] = [];

  // 1A. Highway concrete median dividers
  for (const m of data.highwayMedians) {
    staticParts.push(
      makePaintedBoxGeo(
        m.scaleX ?? 14,
        m.scaleY ?? 0.34,
        m.scaleZ ?? 1.25,
        m.x,
        (m.scaleY ?? 0.34) * 0.5,
        m.z,
        FALLUJAH_HEX.concrete
      )
    );
  }

  // 1B. Commercial shopfronts (3.2 x 2.8m iron shutters #3B5366 + rust #7A3E1D)
  const sg = FALLUJAH_SPEC.openings.shopGate;
  for (const sf of data.shopfronts) {
    const c = Math.cos(sf.yaw);
    const s = Math.sin(sf.yaw);
    const pushLocal = (lx: number, ly: number, lz: number, w: number, h: number, d: number, hex: string) => {
      const wx = sf.x + lx * c + lz * s;
      const wz = sf.z - lx * s + lz * c;
      staticParts.push(makePaintedBoxGeo(w, h, d, wx, ly, wz, hex, sf.yaw));
    };
    // Painted faded plaster surround fascia
    pushLocal(0, sg.h + 0.38, 0.04, sg.w + 0.72, 0.76, 0.24, sf.colorHex);
    // Iron roll-down shutter gate (3.2 x 2.8m)
    pushLocal(0, sg.h * 0.5, 0.02, sg.w, sg.h, 0.08, FALLUJAH_HEX.shutterSteel);
    // Horizontal shutter ribs & lower rust streak
    if (sf.hasRust) {
      pushLocal(0, 0.48, 0.07, sg.w - 0.12, 0.78, 0.03, FALLUJAH_HEX.shutterRust);
    }
    pushLocal(0, 1.55, 0.07, sg.w, 0.08, 0.04, FALLUJAH_HEX.concreteWear);
  }

  // 1C. Narrow 3m Covered Bazaar Alleys (sheet metal & draped cloth canopies on grounded poles!)
  for (const bc of data.bazaarCanopies) {
    const w = bc.yaw === 0 ? bc.length : bc.width;
    const d = bc.yaw === 0 ? bc.width : bc.length;
    staticParts.push(makePaintedBoxGeo(w, 0.10, d, bc.x, bc.y, bc.z, bc.colorHex));
    // 2 steel side support poles anchored straight to y = 0
    const hw = w * 0.5 - 0.15;
    const hd = d * 0.5 - 0.15;
    staticParts.push(makePaintedBoxGeo(0.08, bc.y, 0.08, bc.x - hw, bc.y * 0.5, bc.z - hd, FALLUJAH_HEX.concreteWear));
    staticParts.push(makePaintedBoxGeo(0.08, bc.y, 0.08, bc.x + hw, bc.y * 0.5, bc.z + hd, FALLUJAH_HEX.concreteWear));
  }

  // 1D. Euphrates River concrete bridges + piers + guardrails
  const eu = FALLUJAH_SPEC.euphrates;
  for (const br of data.euphratesBridges) {
    // Reinforced concrete road deck
    staticParts.push(
      makePaintedBoxGeo(br.span, 0.65, br.width, br.centerX, br.deckY - 0.325, br.z, FALLUJAH_HEX.asphalt)
    );
    // Side concrete parapet guardrails
    for (const side of [-1, 1]) {
      staticParts.push(
        makePaintedBoxGeo(
          br.span,
          1.05,
          0.52,
          br.centerX,
          br.deckY + 0.525,
          br.z + side * (br.width * 0.5 - 0.26),
          FALLUJAH_HEX.concrete
        )
      );
    }
    // Bridge support piers sunk into riverbed
    for (const pxOff of [-16, 0, 16]) {
      for (const pzOff of [-br.width * 0.34, br.width * 0.34]) {
        staticParts.push(
          makePaintedBoxGeo(1.8, 3.2, 1.8, br.centerX + pxOff, -0.95, br.z + pzOff, FALLUJAH_HEX.concreteWear)
        );
      }
    }
  }

  // 1E. Secret underground sewer tunnel network (2.5m x 2.4m) + 1.2x1.2m vertical shafts every 60m!
  const sw = FALLUJAH_SPEC.sewer;
  for (const seg of data.sewerSegments) {
    const isEW = Math.abs(seg.x1 - seg.x0) > Math.abs(seg.z1 - seg.z0);
    const cx = (seg.x0 + seg.x1) * 0.5;
    const cz = (seg.z0 + seg.z1) * 0.5;
    const len = isEW ? Math.abs(seg.x1 - seg.x0) : Math.abs(seg.z1 - seg.z0);
    const w = isEW ? len : seg.width;
    const d = isEW ? seg.width : len;
    // Underground floor slab
    staticParts.push(makePaintedBoxGeo(w, 0.25, d, cx, seg.floorY - 0.125, cz, FALLUJAH_HEX.concreteWear));
    // Tunnel side walls
    for (const side of [-1, 1]) {
      const wx = isEW ? cx : cx + side * (seg.width * 0.5 + 0.15);
      const wz = isEW ? cz + side * (seg.width * 0.5 + 0.15) : cz;
      const ww = isEW ? len : 0.3;
      const wd = isEW ? 0.3 : len;
      staticParts.push(
        makePaintedBoxGeo(ww, seg.height, wd, wx, seg.floorY + seg.height * 0.5, wz, FALLUJAH_HEX.concrete)
      );
    }
    // Tunnel ceiling cap
    staticParts.push(
      makePaintedBoxGeo(w + 0.6, 0.22, d + 0.6, cx, seg.floorY + seg.height + 0.11, cz, FALLUJAH_HEX.concreteWear)
    );
  }
  // Surface 1.2x1.2m manhole frames, dark shaft throats & steel ladder rungs every 60m!
  for (const sh of data.sewerShafts) {
    // Low raised concrete manhole rim ring seated flush on the street
    const hs = sh.size * 0.5;
    staticParts.push(makePaintedBoxGeo(sh.size + 0.36, 0.14, 0.18, sh.x, sh.topY, sh.z - hs - 0.09, FALLUJAH_HEX.concreteWear));
    staticParts.push(makePaintedBoxGeo(sh.size + 0.36, 0.14, 0.18, sh.x, sh.topY, sh.z + hs + 0.09, FALLUJAH_HEX.concreteWear));
    staticParts.push(makePaintedBoxGeo(0.18, 0.14, sh.size, sh.x - hs - 0.09, sh.topY, sh.z, FALLUJAH_HEX.concreteWear));
    staticParts.push(makePaintedBoxGeo(0.18, 0.14, sh.size, sh.x + hs + 0.09, sh.topY, sh.z, FALLUJAH_HEX.concreteWear));
    // Dark recessed interior manhole opening cap (slightly recessed below lip)
    staticParts.push(makePaintedBoxGeo(sh.size, 0.05, sh.size, sh.x, sh.topY - 0.02, sh.z, '#1A1B1C'));
    // Steel vertical shaft ladder protruding slightly to mark entry every 60m!
    for (const side of [-0.26, 0.26]) {
      staticParts.push(makePaintedBoxGeo(0.05, 0.85, 0.05, sh.x + side, 0.38, sh.z - hs + 0.06, FALLUJAH_HEX.shutterRust));
    }
    for (let ry = 0.22; ry <= 0.72; ry += 0.24) {
      staticParts.push(makePaintedBoxGeo(0.56, 0.04, 0.04, sh.x, ry, sh.z - hs + 0.06, FALLUJAH_HEX.shutterSteel));
    }
  }
  void sw;

  const mergedStatic = mergeSafe(staticParts);
  if (mergedStatic) {
    addMesh(mergedStatic, vtxMat, 'FallujahMergedUrbanBlocks');
  }

  // =========================================================================
  // 2. WEST EUPHRATES RIVER (#4A707A) & SANDY RIVERBANKS (2 draw calls)
  // =========================================================================
  const riverTex = createRiverWaterTex(maxAniso);
  texs.push(riverTex);
  const riverMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: riverTex,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const riverGeo = new THREE.PlaneGeometry(eu.width, eu.halfLength * 2);
  riverGeo.rotateX(-Math.PI * 0.5);
  const riverMesh = addMesh(riverGeo, riverMat, 'FallujahEuphratesRiver');
  riverMesh.position.set(eu.centerX, 0.09, 0);
  riverMesh.updateMatrix();

  // Sandy riverbank mud berms flanking the Euphrates
  const bankParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    bankParts.push(
      makePaintedBoxGeo(
        eu.bankSlope,
        0.16,
        eu.halfLength * 2,
        eu.centerX + side * (eu.width * 0.5 + eu.bankSlope * 0.5),
        0.04,
        0,
        FALLUJAH_HEX.dirtRoad
      )
    );
  }
  const mergedBanks = mergeSafe(bankParts);
  if (mergedBanks) addMesh(mergedBanks, vtxMat, 'FallujahEuphratesBanks');

  // Low-poly palm groves (#6E7F52) along both Euphrates riverbanks (2 InstancedMesh draw calls!)
  if (data.riverPalmGroves.length > 0) {
    const trunkMat = trackMat(new THREE.MeshLambertMaterial({ color: FALLUJAH_HEX.exposedBrick }));
    const frondMat = trackMat(new THREE.MeshLambertMaterial({ color: FALLUJAH_HEX.palmFrond }));
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 8.6, 5);
    const frondGeo = new THREE.ConeGeometry(3.2, 2.1, 6);
    addInstanced(data.riverPalmGroves, trunkGeo, trunkMat, 'EuphratesPalmTrunks', 4.3);
    addInstanced(data.riverPalmGroves, frondGeo, frondMat, 'EuphratesPalmFronds', 9.0);
  }

  // =========================================================================
  // 3. SNIPER LOOPHOLES (0.4 x 0.4m murder holes framed in concrete)
  // =========================================================================
  if (data.sniperHoles.length > 0) {
    const holeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x161412 }));
    const holeGeo = new THREE.BoxGeometry(
      FALLUJAH_SPEC.openings.sniperHole.w,
      FALLUJAH_SPEC.openings.sniperHole.h,
      0.08
    );
    addInstanced(data.sniperHoles, holeGeo, holeMat, 'FallujahSniperLoopholes', 0);
  }

  // =========================================================================
  // 4. INSTANCED TACTICAL FORTIFICATIONS & WAR DEBRIS (Exact dimensions & hex!)
  // =========================================================================
  const concPropMat = trackMat(
    new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.tWall, roughness: 0.94, metalness: 0.02 })
  );
  // 4A. T-Walls (1.5 x 3.0 x 0.60m, #96938E)
  {
    const tShape = new THREE.Shape();
    tShape.moveTo(-0.30, 0);
    tShape.lineTo(0.30, 0);
    tShape.lineTo(0.30, 0.28);
    tShape.lineTo(0.16, 0.56);
    tShape.lineTo(0.12, 3.0);
    tShape.lineTo(-0.12, 3.0);
    tShape.lineTo(-0.16, 0.56);
    tShape.lineTo(-0.30, 0.28);
    tShape.closePath();
    const twGeo = new THREE.ExtrudeGeometry(tShape, { depth: 1.5, bevelEnabled: false });
    twGeo.translate(0, 0, -0.75);
    twGeo.rotateY(Math.PI * 0.5);
    addInstanced(data.tWalls, twGeo, concPropMat, 'InstancedTWalls', 0);
  }
  // 4B. Jersey Barriers (2.0 x 0.85 x 0.60m, #96938E)
  {
    const jShape = new THREE.Shape();
    jShape.moveTo(-0.30, 0);
    jShape.lineTo(0.30, 0);
    jShape.lineTo(0.28, 0.16);
    jShape.lineTo(0.14, 0.85);
    jShape.lineTo(-0.14, 0.85);
    jShape.lineTo(-0.28, 0.16);
    jShape.closePath();
    const jGeo = new THREE.ExtrudeGeometry(jShape, { depth: 2.0, bevelEnabled: false });
    jGeo.translate(0, 0, -1.0);
    jGeo.rotateY(Math.PI * 0.5);
    addInstanced(data.jerseys, jGeo, concPropMat, 'InstancedJerseyBarriers', 0);
  }

  // 4C. Razor Wire (3.0 x 0.90 x 0.90m, silver #A8AEB2 coils + rusted pickets #593520)
  if (data.razorWires.length > 0) {
    const wireMat = trackMat(
      new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.razorWire, roughness: 0.36, metalness: 0.82 })
    );
    const picketMat = trackMat(
      new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.razorPicket, roughness: 0.85, metalness: 0.35 })
    );
    const coilParts: THREE.BufferGeometry[] = [];
    for (let k = -2; k <= 2; k++) {
      const c = new THREE.TorusGeometry(0.42, 0.028, 5, 12).toNonIndexed();
      c.rotateY(Math.PI * 0.5 + k * 0.15);
      c.translate(k * 0.62, 0.45, 0);
      coilParts.push(c);
    }
    const mergedCoils = mergeSafe(coilParts);
    if (mergedCoils) {
      addInstanced(data.razorWires, mergedCoils, wireMat, 'InstancedRazorWireCoils', 0);
    }
    const picketParts: THREE.BufferGeometry[] = [];
    for (const ox of [-1.42, 1.42]) {
      for (const tilt of [-0.30, 0.30]) {
        const p = new THREE.CylinderGeometry(0.024, 0.028, 1.05, 5).toNonIndexed();
        p.rotateX(tilt);
        p.translate(ox, 0.48, 0);
        picketParts.push(p);
      }
    }
    const mergedPickets = mergeSafe(picketParts);
    if (mergedPickets) {
      addInstanced(data.razorWires, mergedPickets, picketMat, 'InstancedRazorWirePickets', 0);
    }
  }

  // 4D. Rubble Mounds (3–5m wide x 0.6–1.4m tall: concrete #85827D + rebar #5E3219 + gypsum #DED5C4)
  if (data.rubbleMounds.length > 0) {
    const moundConcGeo = new THREE.DodecahedronGeometry(0.5, 0);
    const moundGypGeo = new THREE.CylinderGeometry(0.38, 0.58, 0.32, 7);
    const rebarGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4);
    const moundConcMat = trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.rubbleConcrete, roughness: 0.96 }));
    const moundGypMat = trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.rubbleGypsum, roughness: 0.98 }));
    const rebarMat = trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.rubbleRebar, roughness: 0.85, metalness: 0.45 }));

    const concItems: TransformItem[] = data.rubbleMounds.map((r) => ({
      x: r.x, y: r.height * 0.22, z: r.z, yaw: r.yaw, scaleX: r.width * 0.72, scaleY: r.height * 0.95, scaleZ: r.depth * 0.72,
    }));
    const gypItems: TransformItem[] = data.rubbleMounds.map((r) => ({
      x: r.x, y: 0.14, z: r.z, yaw: r.yaw, scaleX: r.width * 0.88, scaleY: 1, scaleZ: r.depth * 0.88,
    }));
    const rebarItems: TransformItem[] = [];
    for (const r of data.rubbleMounds) {
      rebarItems.push(
        { x: r.x + 0.4, y: r.height * 0.65, z: r.z - 0.3, yaw: r.yaw, tiltX: 0.45, tiltZ: 0.32 },
        { x: r.x - 0.5, y: r.height * 0.60, z: r.z + 0.35, yaw: r.yaw + 1.2, tiltX: -0.38, tiltZ: -0.25 }
      );
    }
    addInstanced(concItems, moundConcGeo, moundConcMat, 'InstancedRubbleConcrete', 0);
    addInstanced(gypItems, moundGypGeo, moundGypMat, 'InstancedRubbleGypsum', 0);
    addInstanced(rebarItems, rebarGeo, rebarMat, 'InstancedRubbleRebar', 0);
  }

  // 4E. Garbage Bags (#1F2124 black, #29527A blue)
  addInstanced(
    data.trashBags,
    new THREE.DodecahedronGeometry(0.32, 1),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.40, metalness: 0.08 })),
    'InstancedTrashBags',
    0.16,
    [new THREE.Color(FALLUJAH_HEX.trashBlack), new THREE.Color(FALLUJAH_HEX.trashBlue)]
  );

  // 4F. Dumpsters (1.8 x 1.3 x 1.2m, #4A5D3F)
  addInstanced(
    data.dumpsters,
    new THREE.BoxGeometry(FALLUJAH_SPEC.props.dumpster.w, FALLUJAH_SPEC.props.dumpster.h, FALLUJAH_SPEC.props.dumpster.d),
    trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.dumpster, roughness: 0.84, metalness: 0.20 })),
    'InstancedDumpsters',
    FALLUJAH_SPEC.props.dumpster.h * 0.5
  );

  // 4G. Torn Cardboard (#A68963)
  addInstanced(
    data.cardboard,
    new THREE.BoxGeometry(0.75, 0.06, 0.58),
    trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.cardboard, roughness: 0.96 })),
    'InstancedCardboard',
    0.03
  );

  // 4H. Burned Tires (#2B2B2B)
  {
    const tireGeo = new THREE.TorusGeometry(0.28, 0.11, 6, 12);
    tireGeo.rotateX(Math.PI * 0.5);
    addInstanced(
      data.burnedTires,
      tireGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.burnedTire, roughness: 0.95 })),
      'InstancedBurnedTires',
      0
    );
  }

  // 4I. Metal Barrels (0.6 x 0.9m, #63696B)
  addInstanced(
    data.barrels,
    new THREE.CylinderGeometry(
      FALLUJAH_SPEC.props.barrel.d * 0.5,
      FALLUJAH_SPEC.props.barrel.d * 0.5,
      FALLUJAH_SPEC.props.barrel.h,
      10
    ),
    trackMat(new THREE.MeshStandardMaterial({ color: FALLUJAH_HEX.metalBarrel, roughness: 0.72, metalness: 0.42 })),
    'InstancedMetalBarrels',
    FALLUJAH_SPEC.props.barrel.h * 0.5
  );

  // 4J. Destroyed Burned Car Wrecks (1.8 x 1.4 x 4.2m, #383635 with rust #6E351A — merged wreck mesh!)
  if (data.carWrecks.length > 0) {
    const wSpec = FALLUJAH_SPEC.props.wreck;
    const wreckParts: THREE.BufferGeometry[] = [
      // Lower charred chassis
      makePaintedBoxGeo(wSpec.w, 0.68, wSpec.l, 0, 0.58, 0, FALLUJAH_HEX.wreckBody),
      // Upper cabin shell
      makePaintedBoxGeo(wSpec.w - 0.18, 0.56, 2.05, 0, 1.12, -0.15, FALLUJAH_HEX.wreckBody),
      // Rusted hood & roof panels
      makePaintedBoxGeo(wSpec.w - 0.12, 0.08, 1.25, 0, 0.93, 1.35, FALLUJAH_HEX.wreckRust),
      makePaintedBoxGeo(wSpec.w - 0.24, 0.07, 1.9, 0, 1.42, -0.15, FALLUJAH_HEX.wreckRust),
      // 4 burned tires resting solidly on y = 0
      makePaintedBoxGeo(0.28, 0.56, 0.56, -wSpec.w * 0.48, 0.28, 1.28, FALLUJAH_HEX.burnedTire),
      makePaintedBoxGeo(0.28, 0.56, 0.56, wSpec.w * 0.48, 0.28, 1.28, FALLUJAH_HEX.burnedTire),
      makePaintedBoxGeo(0.28, 0.56, 0.56, -wSpec.w * 0.48, 0.28, -1.28, FALLUJAH_HEX.burnedTire),
      makePaintedBoxGeo(0.28, 0.56, 0.56, wSpec.w * 0.48, 0.28, -1.28, FALLUJAH_HEX.burnedTire),
    ];
    const mergedWreck = mergeSafe(wreckParts);
    if (mergedWreck) {
      addInstanced(data.carWrecks, mergedWreck, vtxMat, 'InstancedBurnedCarWrecks', 0);
    }
  }

  // Convert Aabb3 colliders to THREE.Box3[]
  const colliders: THREE.Box3[] = data.colliders.map(
    (b) => new THREE.Box3(new THREE.Vector3(b.minX, b.minY, b.minZ), new THREE.Vector3(b.maxX, b.maxY, b.maxZ))
  );

  const dispose = () => {
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return {
    group,
    colliders,
    walkableSlabs: data.walkableSlabs,
    drawCallCount,
    stats: {
      shopfronts: data.shopfronts.length,
      sniperHoles: data.sniperHoles.length,
      bazaarCanopies: data.bazaarCanopies.length,
      sewerShafts: data.sewerShafts.length,
      bridges: data.euphratesBridges.length,
      riverPalms: data.riverPalmGroves.length,
      tWalls: data.tWalls.length,
      jerseys: data.jerseys.length,
      razorWires: data.razorWires.length,
      rubbleMounds: data.rubbleMounds.length,
      trashBags: data.trashBags.length,
      dumpsters: data.dumpsters.length,
      cardboard: data.cardboard.length,
      burnedTires: data.burnedTires.length,
      barrels: data.barrels.length,
      carWrecks: data.carWrecks.length,
    },
    dispose,
  };
}
