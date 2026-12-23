import * as THREE from 'three';
import { WeaponId } from '../types/controls';

/**
 * Brand-new procedural 3D weapon arsenal replacing all legacy external GLB
 * packs and older inline weapon meshes.
 *
 * Every model obeys the unified internal frame:
 *   - Muzzle forward: -Z
 *   - Up:             +Y
 *   - Right:          +X
 *   - Real-world metric scale (1 unit = 1 meter)
 *   - Exact soldier grip coordinates matching `weaponGripPrograms.ts` and
 *     `weaponHoldProfiles.ts` so every hand pose remains locked with zero drift.
 *   - Mobile-friendly (zero shadow casting/receiving, `ignoreRaycast = true`,
 *     shared tracked geometries & materials for clean disposal).
 */

export interface ArsenalSharedMaterials {
  mattePolymerMat: THREE.MeshStandardMaterial;
  rubberGripMat: THREE.MeshStandardMaterial;
  gunmetalMat: THREE.MeshStandardMaterial;
  darkAnodizedMat: THREE.MeshStandardMaterial;
  chromeBoltMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  copperBulletMat: THREE.MeshStandardMaterial;
  oliveDrabMat: THREE.MeshStandardMaterial;
  woodShieldMat: THREE.MeshStandardMaterial;
}

export interface ArsenalWeaponAnchor {
  muzzlePos: THREE.Vector3;
  ejectionPos: THREE.Vector3;
  rightGripPos: THREE.Vector3;
  leftGripPos: THREE.Vector3;
  topRailY: number;
  topRailZ: number;
}

export interface ArsenalArticulatedParts {
  thompson: {
    group: THREE.Group;
    boltGroup: THREE.Group;
    cockHandle: THREE.Mesh;
    magGroup: THREE.Group;
  };
  bazooka: {
    group: THREE.Group;
    loadedRocketGroup: THREE.Group;
  };
  at4: {
    group: THREE.Group;
    frontCapMesh: THREE.Mesh;
  };
  jokr: {
    group: THREE.Group;
    cluGroup: THREE.Group;
    tubeGroup: THREE.Group;
  };
  mg42: {
    group: THREE.Group;
    topCoverPivot: THREE.Group;
    boltGroup: THREE.Group;
    drumGroup: THREE.Group;
    ammoBeltGroup: THREE.Group;
  };
  kar98k: {
    group: THREE.Group;
    boltGroup: THREE.Group;
    boltHandlePivot: THREE.Group;
    magGroup: THREE.Group;
  };
  byWeaponId: Partial<
    Record<
      WeaponId,
      {
        group: THREE.Group;
        anchor: ArsenalWeaponAnchor;
        magGroup?: THREE.Group;
        boltGroup?: THREE.Group;
        boltHandlePivot?: THREE.Group;
      }
    >
  >;
  dispose: () => void;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.9, hh * 0.9);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

export function createProceduralArsenal(
  shared: ArsenalSharedMaterials
): ArsenalArticulatedParts {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Dedicated realistic PBR accent materials (shared across newly designed arsenal)
  const fdeTanMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb29a70, roughness: 0.52, metalness: 0.25 })
  );
  const fdeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d7854, roughness: 0.68, metalness: 0.1 })
  );
  const walnutRichMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6f3e1d, roughness: 0.72, metalness: 0.04 })
  );
  const slateReceiverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.36, metalness: 0.72 })
  );
  const bluedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.28, metalness: 0.82 })
  );
  const stainlessMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb2bcc7, roughness: 0.24, metalness: 0.88 })
  );
  const awpGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x455336, roughness: 0.62, metalness: 0.1 })
  );
  const fiberglassOdMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.58, metalness: 0.16 })
  );
  const jokrOdMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x465239, roughness: 0.66, metalness: 0.14 })
  );
  const yellowBandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9a81e, roughness: 0.48, metalness: 0.08 })
  );
  const smokedMagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b352d,
      roughness: 0.42,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
    })
  );
  const opticGlassBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c4a6b,
      emissive: 0x0b2638,
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.35,
    })
  );
  const opticGlassAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c4a1d,
      emissive: 0x382008,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.3,
    })
  );
  const whiteDotMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xf4f7fa })
  );
  const redSafetyMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xd93025 })
  );

  // Utility geometry builders
  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
    ry = 0,
    rz = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  const addCylZ = (
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    len: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const g = trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, segs));
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const addRoundedBarZ = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    len: number,
    bevel: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const shape = makeRoundedRectShape(w, h, bevel);
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.002, len - bevel * 0.8),
        bevelEnabled: true,
        bevelThickness: bevel * 0.4,
        bevelSize: bevel * 0.4,
        bevelSegments: 2,
      })
    );
    geo.center();
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const addPicatinnyRail = (
    parent: THREE.Object3D,
    cx: number,
    cy: number,
    zStart: number,
    zEnd: number,
    step: number,
    width: number,
    mat: THREE.Material = shared.darkAnodizedMat
  ) => {
    const len = Math.abs(zEnd - zStart);
    const midZ = (zStart + zEnd) * 0.5;
    addBox(parent, width, 0.005, len, cx, cy, midZ, mat);
    const dir = zEnd < zStart ? -1 : 1;
    const count = Math.floor(len / step);
    const toothGeo = trackGeo(new THREE.BoxGeometry(width * 0.96, 0.004, step * 0.52));
    for (let i = 0; i <= count; i++) {
      const t = new THREE.Mesh(toothGeo, mat);
      t.position.set(cx, cy + 0.004, zStart + dir * i * step);
      parent.add(t);
    }
  };

  const addPistolGrip = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rakeRad = 0.24,
    height = 0.105,
    depth = 0.036,
    width = 0.029
  ) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const body = addRoundedBarZ(grp, width, height, depth, 0.004, 0, -0.006, 0, mat);
    body.rotation.x = rakeRad;
    // Beavertail & finger groove ridges
    addBox(grp, width * 0.96, 0.012, depth * 0.95, 0, -height * 0.45, 0.014, shared.darkAnodizedMat, rakeRad);
    // Trigger guard loop + curved trigger
    addBox(grp, 0.008, 0.004, 0.056, 0, 0.026, -0.036, shared.darkAnodizedMat);
    addBox(grp, 0.008, 0.026, 0.004, 0, 0.039, -0.062, shared.darkAnodizedMat);
    addBox(grp, 0.004, 0.018, 0.006, 0, 0.041, -0.032, shared.chromeBoltMat, 0.28);
    parent.add(grp);
  };

  const addCurvedMag = (
    magGroup: THREE.Group,
    centerY: number,
    centerZ: number,
    width: number,
    depth: number,
    segLen: number,
    curveRad: number,
    mat: THREE.Material,
    ribMat: THREE.Material = shared.darkAnodizedMat
  ) => {
    const segs = 4;
    let curY = centerY;
    let curZ = centerZ;
    for (let i = 0; i < segs; i++) {
      const a = curveRad * (i + 0.5);
      addBox(magGroup, width, segLen * 1.12, depth, 0, curY, curZ, mat, a);
      addBox(magGroup, width * 1.08, 0.004, depth * 1.04, 0, curY, curZ, ribMat, a);
      curY -= Math.cos(a) * segLen * 0.9;
      curZ -= Math.sin(a) * segLen * 0.9;
    }
    // Baseplate
    addBox(magGroup, width * 1.12, 0.008, depth * 1.15, 0, curY + 0.012, curZ + 0.005, ribMat, curveRad * segs);
  };

  const addMountedScope = (
    parent: THREE.Object3D,
    centerY: number,
    centerZ: number,
    len: number,
    tubeR: number,
    objR: number,
    eyepieceR: number,
    mat: THREE.Material = bluedSteelMat
  ) => {
    const sg = new THREE.Group();
    // Dual tactical scope rings
    addBox(sg, tubeR * 2.5, 0.022, 0.018, 0, centerY - tubeR * 0.78, centerZ - len * 0.2, shared.darkAnodizedMat);
    addBox(sg, tubeR * 2.5, 0.022, 0.018, 0, centerY - tubeR * 0.78, centerZ + len * 0.18, shared.darkAnodizedMat);
    // Main tube
    addCylZ(sg, tubeR, tubeR, len * 0.62, 12, 0, centerY, centerZ, mat);
    // Front flare & objective bell
    addCylZ(sg, objR, tubeR, len * 0.15, 14, 0, centerY, centerZ - len * 0.34, mat);
    addCylZ(sg, objR, objR, len * 0.14, 14, 0, centerY, centerZ - len * 0.45, mat);
    addCylZ(sg, objR * 0.86, objR * 0.86, 0.006, 12, 0, centerY, centerZ - len * 0.52, opticGlassBlueMat);
    // Eyepiece bell & rear glass
    addCylZ(sg, tubeR, eyepieceR, len * 0.12, 12, 0, centerY, centerZ + len * 0.34, mat);
    addCylZ(sg, eyepieceR * 0.82, eyepieceR * 0.82, 0.006, 12, 0, centerY, centerZ + len * 0.4, opticGlassBlueMat);
    // Windage / elevation turrets
    const turret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 10)), shared.darkAnodizedMat);
    turret.position.set(0, centerY + tubeR + 0.008, centerZ);
    sg.add(turret);
    const windage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.018, 10)), shared.darkAnodizedMat);
    windage.rotation.z = Math.PI / 2;
    windage.position.set(tubeR + 0.008, centerY, centerZ);
    sg.add(windage);
    parent.add(sg);
  };

  const addFoldedBipod = (parent: THREE.Object3D, y: number, z: number, legLen: number, spreadX = 0.032) => {
    const bg = new THREE.Group();
    addBox(bg, 0.044, 0.018, 0.028, 0, y, z, shared.darkAnodizedMat);
    for (const sx of [-1, 1]) {
      const leg = addCylZ(bg, 0.006, 0.006, legLen, 8, sx * spreadX, y - 0.014, z + legLen * 0.45, shared.gunmetalMat);
      leg.rotation.y = sx * -0.05;
      addCylZ(bg, 0.01, 0.008, 0.018, 8, sx * (spreadX + 0.008), y - 0.014, z + legLen * 0.92, shared.rubberGripMat);
    }
    parent.add(bg);
  };

  // =========================================================================
  // 1. HK MP5 SD TACTICAL (thompson) — 0.68 m
  // rightGrip: (0, -0.056, 0.072), leftGrip: (0, -0.009, -0.188)
  // =========================================================================
  const thompsonGroup = new THREE.Group();
  thompsonGroup.name = 'Arsenal_MP5SD';
  addRoundedBarZ(thompsonGroup, 0.042, 0.046, 0.24, 0.008, 0, 0.012, -0.04, shared.gunmetalMat);
  addCylZ(thompsonGroup, 0.018, 0.018, 0.23, 12, 0, 0.034, -0.045, slateReceiverMat);
  // Collapsible wire stock
  addBox(thompsonGroup, 0.044, 0.052, 0.028, 0, 0.008, 0.088, shared.darkAnodizedMat);
  addBox(thompsonGroup, 0.006, 0.01, 0.145, -0.022, 0.012, 0.16, shared.gunmetalMat);
  addBox(thompsonGroup, 0.006, 0.01, 0.145, 0.022, 0.012, 0.16, shared.gunmetalMat);
  addRoundedBarZ(thompsonGroup, 0.034, 0.086, 0.024, 0.006, 0, -0.008, 0.228, shared.rubberGripMat);
  // Ribbed cylindrical SD handguard & integrated suppressor
  addCylZ(thompsonGroup, 0.026, 0.026, 0.155, 14, 0, 0.008, -0.20, shared.rubberGripMat);
  for (let i = 0; i < 6; i++) {
    addCylZ(thompsonGroup, 0.0285, 0.0285, 0.008, 14, 0, 0.008, -0.135 - i * 0.024, shared.darkAnodizedMat);
  }
  addCylZ(thompsonGroup, 0.02, 0.02, 0.17, 14, 0, 0.016, -0.355, shared.darkAnodizedMat);
  // H&K drum rear sight & hooded front sight
  addCylZ(thompsonGroup, 0.012, 0.012, 0.016, 10, 0, 0.056, 0.042, shared.darkAnodizedMat);
  addBox(thompsonGroup, 0.022, 0.032, 0.014, 0, 0.048, -0.265, shared.darkAnodizedMat);
  addCylZ(thompsonGroup, 0.011, 0.011, 0.014, 10, 0, 0.058, -0.265, shared.darkAnodizedMat);
  // Lower Navy grip + selector
  addPistolGrip(thompsonGroup, 0, -0.056, 0.072, shared.mattePolymerMat, 0.24, 0.105, 0.034, 0.028);
  addBox(thompsonGroup, 0.008, 0.006, 0.016, -0.022, 0.0, 0.068, redSafetyMat);
  // Articulated bolt + cocking handle
  const tBoltGroup = new THREE.Group();
  addBox(tBoltGroup, 0.012, 0.018, 0.068, 0.02, 0.018, -0.022, shared.chromeBoltMat);
  thompsonGroup.add(tBoltGroup);
  const mp5CockHandle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.028, 8)),
    shared.rubberGripMat
  );
  mp5CockHandle.rotation.z = Math.PI / 2;
  mp5CockHandle.position.set(-0.022, 0.03, -0.145);
  thompsonGroup.add(mp5CockHandle);
  // Curved 9mm magazine
  const drumGroup = new THREE.Group();
  addCurvedMag(drumGroup, -0.03, -0.068, 0.022, 0.032, 0.042, 0.09, shared.darkAnodizedMat, slateReceiverMat);
  thompsonGroup.add(drumGroup);

  // =========================================================================
  // 2. FN SCAR-L TACTICAL (scarl) — 0.85 m
  // rightGrip: (0, -0.056, 0.088), leftGrip: (0, -0.014, -0.205)
  // =========================================================================
  const scarGroup = new THREE.Group();
  scarGroup.name = 'Arsenal_SCARL';
  // Monolithic FDE extruded upper receiver
  addRoundedBarZ(scarGroup, 0.046, 0.064, 0.44, 0.006, 0, 0.022, -0.09, fdeTanMat);
  addBox(scarGroup, 0.048, 0.028, 0.24, 0, -0.02, 0.01, fdeDarkMat);
  addPicatinnyRail(scarGroup, 0, 0.056, 0.09, -0.30, 0.016, 0.022);
  addPicatinnyRail(scarGroup, 0, -0.012, -0.12, -0.28, 0.016, 0.02);
  // Iconic folding boot-shaped buttstock with raised cheek riser
  addBox(scarGroup, 0.036, 0.056, 0.21, 0, 0.014, 0.21, fdeTanMat);
  addRoundedBarZ(scarGroup, 0.038, 0.03, 0.13, 0.005, 0, 0.048, 0.19, fdeDarkMat);
  addRoundedBarZ(scarGroup, 0.036, 0.105, 0.036, 0.006, 0, -0.004, 0.322, shared.rubberGripMat);
  // Barrel + folding triangular front sight + muzzle brake
  addCylZ(scarGroup, 0.011, 0.012, 0.22, 12, 0, 0.024, -0.40, bluedSteelMat);
  addBox(scarGroup, 0.016, 0.044, 0.022, 0, 0.052, -0.34, shared.darkAnodizedMat);
  addCylZ(scarGroup, 0.015, 0.014, 0.048, 10, 0, 0.024, -0.486, shared.darkAnodizedMat);
  // Side gas block regulator
  addBox(scarGroup, 0.024, 0.024, 0.034, 0, 0.042, -0.32, shared.gunmetalMat);
  // Rear flip sight
  addBox(scarGroup, 0.024, 0.024, 0.022, 0, 0.068, 0.075, shared.darkAnodizedMat);
  // Pistol grip & magwell
  addPistolGrip(scarGroup, 0, -0.056, 0.088, shared.rubberGripMat, 0.22, 0.102, 0.036, 0.029);
  const scarBoltGroup = new THREE.Group();
  addBox(scarBoltGroup, 0.022, 0.012, 0.056, 0.026, 0.028, -0.085, shared.chromeBoltMat);
  scarGroup.add(scarBoltGroup);
  const scarMagGroup = new THREE.Group();
  addBox(scarMagGroup, 0.024, 0.135, 0.058, 0, -0.088, -0.062, fdeDarkMat, 0.12);
  addBox(scarMagGroup, 0.026, 0.012, 0.062, 0, -0.155, -0.072, shared.darkAnodizedMat, 0.12);
  scarGroup.add(scarMagGroup);

  // =========================================================================
  // 3. AN-94 ABAKAN (an94) — 0.94 m
  // rightGrip: (0, -0.056, 0.088), leftGrip: (0, -0.014, -0.205)
  // =========================================================================
  const an94Group = new THREE.Group();
  an94Group.name = 'Arsenal_AN94';
  addRoundedBarZ(an94Group, 0.04, 0.06, 0.34, 0.006, 0, 0.018, -0.05, slateReceiverMat);
  addRoundedBarZ(an94Group, 0.038, 0.048, 0.21, 0.005, 0, 0.012, -0.23, shared.mattePolymerMat);
  // Folding sleek polymer stock
  addBox(an94Group, 0.028, 0.062, 0.22, 0, 0.004, 0.22, shared.mattePolymerMat, -0.06);
  addRoundedBarZ(an94Group, 0.032, 0.105, 0.024, 0.005, 0, -0.006, 0.328, shared.rubberGripMat);
  // Extended barrel + iconic dual-chamber canted muzzle brake
  addCylZ(an94Group, 0.01, 0.011, 0.28, 12, 0, 0.024, -0.45, bluedSteelMat);
  addBox(an94Group, 0.028, 0.026, 0.072, 0, 0.024, -0.564, shared.darkAnodizedMat, 0, 0, 0.16);
  // Offset sight tower + rear diopter
  addBox(an94Group, 0.018, 0.046, 0.018, 0, 0.052, -0.44, shared.darkAnodizedMat);
  addBox(an94Group, 0.024, 0.026, 0.022, 0, 0.058, 0.05, shared.darkAnodizedMat);
  addPistolGrip(an94Group, 0, -0.056, 0.088, shared.rubberGripMat, 0.26, 0.104, 0.036, 0.028);
  const an94BoltGroup = new THREE.Group();
  addBox(an94BoltGroup, 0.014, 0.014, 0.062, 0.026, 0.026, -0.04, shared.chromeBoltMat);
  an94Group.add(an94BoltGroup);
  // Signature canted 5.45mm curved polymer magazine
  const an94MagGroup = new THREE.Group();
  an94MagGroup.rotation.z = -0.08;
  addCurvedMag(an94MagGroup, -0.04, -0.10, 0.024, 0.056, 0.042, 0.1, shared.mattePolymerMat, shared.darkAnodizedMat);
  an94Group.add(an94MagGroup);

  // =========================================================================
  // 4. HK G36C COMPACT (g36) — 0.72 m
  // rightGrip: (0, -0.056, 0.088), leftGrip: (0, -0.014, -0.205)
  // =========================================================================
  const g36Group = new THREE.Group();
  g36Group.name = 'Arsenal_G36C';
  addRoundedBarZ(g36Group, 0.046, 0.068, 0.34, 0.006, 0, 0.016, -0.06, shared.mattePolymerMat);
  // Iconic hollow raised carry-handle rail bridge
  addBox(g36Group, 0.024, 0.032, 0.028, 0, 0.064, 0.055, shared.mattePolymerMat);
  addBox(g36Group, 0.024, 0.032, 0.028, 0, 0.064, -0.175, shared.mattePolymerMat);
  addBox(g36Group, 0.026, 0.014, 0.258, 0, 0.084, -0.06, shared.mattePolymerMat);
  addPicatinnyRail(g36Group, 0, 0.094, 0.055, -0.175, 0.016, 0.022);
  // Slotted compact handguard + flash hider
  addBox(g36Group, 0.048, 0.052, 0.145, 0, 0.01, -0.275, shared.mattePolymerMat);
  for (let i = 0; i < 3; i++) {
    addBox(g36Group, 0.052, 0.016, 0.022, 0, 0.014, -0.23 - i * 0.038, shared.darkAnodizedMat);
  }
  addCylZ(g36Group, 0.011, 0.011, 0.075, 10, 0, 0.018, -0.382, bluedSteelMat);
  // Skeletonized side-folding stock
  addBox(g36Group, 0.018, 0.016, 0.18, 0, 0.032, 0.19, shared.mattePolymerMat);
  addBox(g36Group, 0.018, 0.016, 0.18, 0, -0.022, 0.19, shared.mattePolymerMat, 0.18);
  addRoundedBarZ(g36Group, 0.028, 0.102, 0.026, 0.006, 0, -0.004, 0.286, shared.rubberGripMat);
  addPistolGrip(g36Group, 0, -0.056, 0.088, shared.rubberGripMat, 0.22, 0.102, 0.036, 0.028);
  const g36BoltGroup = new THREE.Group();
  addBox(g36BoltGroup, 0.012, 0.016, 0.046, 0, 0.058, -0.06, shared.chromeBoltMat);
  g36Group.add(g36BoltGroup);
  // Translucent smoked 5.56 mag
  const g36MagGroup = new THREE.Group();
  addBox(g36MagGroup, 0.026, 0.135, 0.058, 0, -0.086, -0.062, smokedMagMat, 0.14);
  addBox(g36MagGroup, 0.028, 0.012, 0.06, 0, -0.15, -0.072, shared.darkAnodizedMat, 0.14);
  g36Group.add(g36MagGroup);

  // =========================================================================
  // 5. OTs-14 GROZA BULLPUP (groza) — 0.72 m
  // rightGrip: (0, -0.056, 0.088), leftGrip: (0, -0.042, -0.155)
  // Bullpup: magazine sits BEHIND the trigger grip!
  // =========================================================================
  const grozaGroup = new THREE.Group();
  grozaGroup.name = 'Arsenal_Groza';
  addRoundedBarZ(grozaGroup, 0.044, 0.066, 0.44, 0.006, 0, 0.014, 0.14, slateReceiverMat);
  addRoundedBarZ(grozaGroup, 0.038, 0.105, 0.032, 0.006, 0, -0.002, 0.364, shared.rubberGripMat);
  // Raised bullpup carry handle
  addBox(grozaGroup, 0.022, 0.046, 0.028, 0, 0.066, 0.22, slateReceiverMat);
  addBox(grozaGroup, 0.022, 0.046, 0.028, 0, 0.066, 0.02, slateReceiverMat);
  addBox(grozaGroup, 0.024, 0.018, 0.23, 0, 0.09, 0.12, shared.darkAnodizedMat);
  // Stubby forward barrel + compact integral suppressor
  addCylZ(grozaGroup, 0.022, 0.022, 0.24, 14, 0, 0.018, -0.22, shared.darkAnodizedMat);
  // Front vertical foregrip (exact leftGrip anchor at z=-0.155)
  addCylZ(grozaGroup, 0.014, 0.014, 0.092, 10, 0, -0.048, -0.155, shared.rubberGripMat);
  const vfg = addCylZ(grozaGroup, 0.015, 0.014, 0.09, 10, 0, -0.048, -0.155, shared.rubberGripMat);
  vfg.rotation.x = Math.PI / 2;
  grozaGroup.remove(vfg); // replace cleanly with vertical cylinder
  const vfgVert = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.095, 10)), shared.rubberGripMat);
  vfgVert.position.set(0, -0.048, -0.155);
  grozaGroup.add(vfgVert);
  // Forward pistol grip (exact rightGrip anchor at z=+0.088)
  addPistolGrip(grozaGroup, 0, -0.056, 0.088, walnutRichMat, 0.2, 0.104, 0.036, 0.029);
  const grozaBoltGroup = new THREE.Group();
  addBox(grozaBoltGroup, 0.014, 0.014, 0.056, 0.026, 0.028, 0.14, shared.chromeBoltMat);
  grozaGroup.add(grozaBoltGroup);
  // Rear curved 7.62 magazine BEHIND the pistol grip
  const grozaMagGroup = new THREE.Group();
  addCurvedMag(grozaMagGroup, -0.036, 0.232, 0.024, 0.058, 0.042, 0.11, shared.darkAnodizedMat, slateReceiverMat);
  grozaGroup.add(grozaMagGroup);

  // =========================================================================
  // 6. M14 EBR DMR (m14) — 1.12 m
  // rightGrip: (0, -0.056, 0.088), leftGrip: (0, -0.014, -0.205)
  // =========================================================================
  const m14Group = new THREE.Group();
  m14Group.name = 'Arsenal_M14EBR';
  // Tactical aluminum chassis
  addRoundedBarZ(m14Group, 0.044, 0.052, 0.50, 0.005, 0, 0.008, -0.08, shared.gunmetalMat);
  addBox(m14Group, 0.048, 0.04, 0.22, 0, 0.012, -0.22, shared.darkAnodizedMat);
  addPicatinnyRail(m14Group, 0, 0.042, 0.05, -0.32, 0.018, 0.024);
  addPicatinnyRail(m14Group, 0, -0.016, -0.14, -0.32, 0.018, 0.022);
  // Telescoping twin-rod buttstock + raised cheek riser
  addCylZ(m14Group, 0.007, 0.007, 0.22, 8, -0.018, 0.014, 0.25, stainlessMat);
  addCylZ(m14Group, 0.007, 0.007, 0.22, 8, 0.018, 0.014, 0.25, stainlessMat);
  addRoundedBarZ(m14Group, 0.036, 0.026, 0.12, 0.005, 0, 0.038, 0.29, shared.rubberGripMat);
  addRoundedBarZ(m14Group, 0.036, 0.105, 0.03, 0.006, 0, -0.004, 0.365, shared.rubberGripMat);
  // Exposed stainless barrel + under-barrel gas cylinder + slotted flash hider
  addCylZ(m14Group, 0.011, 0.012, 0.42, 12, 0, 0.022, -0.50, stainlessMat);
  addCylZ(m14Group, 0.008, 0.008, 0.32, 10, 0, 0.002, -0.45, shared.darkAnodizedMat);
  addBox(m14Group, 0.014, 0.032, 0.016, 0, 0.042, -0.66, shared.darkAnodizedMat);
  addCylZ(m14Group, 0.014, 0.012, 0.068, 10, 0, 0.022, -0.706, bluedSteelMat);
  addPistolGrip(m14Group, 0, -0.056, 0.088, shared.rubberGripMat, 0.2, 0.104, 0.036, 0.029);
  const m14BoltGroup = new THREE.Group();
  addBox(m14BoltGroup, 0.024, 0.014, 0.082, 0.016, 0.03, -0.03, shared.chromeBoltMat);
  m14Group.add(m14BoltGroup);
  // Long straight 20-rd 7.62 box mag
  const m14MagGroup = new THREE.Group();
  addBox(m14MagGroup, 0.026, 0.145, 0.072, 0, -0.086, -0.072, bluedSteelMat, 0.06);
  addBox(m14MagGroup, 0.028, 0.012, 0.076, 0, -0.158, -0.076, shared.darkAnodizedMat, 0.06);
  m14Group.add(m14MagGroup);

  // =========================================================================
  // 7. M249 SAW LMG (mg42) — 1.04 m
  // rightGrip: (0, -0.058, 0.095), leftGrip: (0, -0.026, -0.145)
  // =========================================================================
  const mg42Group = new THREE.Group();
  mg42Group.name = 'Arsenal_M249SAW';
  // Heavy stamped steel receiver
  addRoundedBarZ(mg42Group, 0.062, 0.076, 0.38, 0.006, 0, 0.022, -0.08, shared.gunmetalMat);
  // Hinged top feed cover with Picatinny rail
  const mTopCoverPivot = new THREE.Group();
  mTopCoverPivot.position.set(0, 0.062, -0.22);
  addRoundedBarZ(mTopCoverPivot, 0.058, 0.02, 0.25, 0.004, 0, 0.004, 0.125, shared.darkAnodizedMat);
  addPicatinnyRail(mTopCoverPivot, 0, 0.016, 0.02, 0.23, 0.016, 0.022);
  mg42Group.add(mTopCoverPivot);
  // Heavy ventilated barrel shroud & thick quick-change barrel
  addBox(mg42Group, 0.056, 0.052, 0.28, 0, 0.018, -0.34, shared.darkAnodizedMat);
  for (let i = 0; i < 6; i++) {
    addBox(mg42Group, 0.06, 0.016, 0.018, 0, 0.026, -0.23 - i * 0.036, shared.gunmetalMat);
  }
  addCylZ(mg42Group, 0.013, 0.014, 0.30, 12, 0, 0.022, -0.53, bluedSteelMat);
  addCylZ(mg42Group, 0.017, 0.014, 0.056, 10, 0, 0.022, -0.672, shared.darkAnodizedMat);
  // Carrying handle on barrel
  addBox(mg42Group, 0.012, 0.036, 0.012, -0.024, 0.056, -0.32, shared.gunmetalMat);
  addCylZ(mg42Group, 0.01, 0.01, 0.068, 8, -0.024, 0.072, -0.35, shared.rubberGripMat);
  // Folded front bipod
  addFoldedBipod(mg42Group, -0.012, -0.44, 0.24, 0.038);
  // Heavy para/saw buttstock
  addRoundedBarZ(mg42Group, 0.044, 0.076, 0.23, 0.008, 0, 0.008, 0.22, shared.mattePolymerMat);
  addRoundedBarZ(mg42Group, 0.042, 0.115, 0.028, 0.006, 0, -0.004, 0.326, shared.rubberGripMat);
  // Pistol grip
  addPistolGrip(mg42Group, 0, -0.058, 0.095, shared.rubberGripMat, 0.22, 0.105, 0.038, 0.03);
  const mBoltGroup = new THREE.Group();
  addBox(mBoltGroup, 0.016, 0.02, 0.064, 0.038, 0.024, -0.06, shared.chromeBoltMat);
  mg42Group.add(mBoltGroup);
  // OD 100-rd ammo box + linked brass ammo belt
  const mDrumGroup = new THREE.Group();
  mDrumGroup.position.set(0, -0.068, -0.045);
  addRoundedBarZ(mDrumGroup, 0.078, 0.112, 0.118, 0.006, 0, -0.02, 0, shared.oliveDrabMat);
  addBox(mDrumGroup, 0.082, 0.014, 0.12, 0, 0.034, 0, shared.darkAnodizedMat);
  mg42Group.add(mDrumGroup);
  const mAmmoBeltGroup = new THREE.Group();
  mAmmoBeltGroup.position.set(0, -0.068, -0.045);
  for (let i = 0; i < 6; i++) {
    const bx = -0.038 + Math.sin(i * 0.45) * 0.008;
    const by = 0.038 + i * 0.014;
    addCylZ(mAmmoBeltGroup, 0.0048, 0.0048, 0.044, 6, bx, by, 0, shared.brassMat);
    addCylZ(mAmmoBeltGroup, 0.0038, 0.0044, 0.014, 6, bx, by, -0.026, shared.copperBulletMat);
  }
  mg42Group.add(mAmmoBeltGroup);

  // =========================================================================
  // 8. BARRETT M82 .50 BMG (kar98k) — 1.45 m
  // rightGrip: (0, -0.064, 0.145), leftGrip: (0, -0.008, -0.125)
  // =========================================================================
  const kar98kGroup = new THREE.Group();
  kar98kGroup.name = 'Arsenal_BarrettM82';
  addRoundedBarZ(kar98kGroup, 0.06, 0.088, 0.62, 0.006, 0, 0.012, 0.04, slateReceiverMat);
  addPicatinnyRail(kar98kGroup, 0, 0.058, 0.14, -0.26, 0.018, 0.024);
  // Thick rubber buttpad + rear monopod
  addRoundedBarZ(kar98kGroup, 0.058, 0.126, 0.036, 0.006, 0, 0.0, 0.352, shared.rubberGripMat);
  addCylZ(kar98kGroup, 0.01, 0.01, 0.09, 8, 0, -0.068, 0.31, shared.darkAnodizedMat);
  // Long heavy fluted barrel + iconic wide arrowhead muzzle brake
  addCylZ(kar98kGroup, 0.02, 0.022, 0.68, 12, 0, 0.022, -0.60, bluedSteelMat);
  addBox(kar98kGroup, 0.064, 0.042, 0.125, 0, 0.022, -1.015, shared.darkAnodizedMat);
  addBox(kar98kGroup, 0.068, 0.016, 0.028, 0, 0.022, -0.975, shared.gunmetalMat);
  addBox(kar98kGroup, 0.068, 0.016, 0.028, 0, 0.022, -1.045, shared.gunmetalMat);
  // Heavy folded bipod
  addFoldedBipod(kar98kGroup, -0.036, -0.26, 0.28, 0.048);
  // Long high-mounted 8x scope
  addMountedScope(kar98kGroup, 0.098, -0.04, 0.36, 0.018, 0.03, 0.024, bluedSteelMat);
  addPistolGrip(kar98kGroup, 0, -0.064, 0.145, shared.rubberGripMat, 0.22, 0.106, 0.038, 0.03);
  const kBoltGroup = new THREE.Group();
  const kBoltHandlePivot = new THREE.Group();
  kBoltHandlePivot.position.set(0.03, 0.024, 0.05);
  addCylZ(kBoltHandlePivot, 0.008, 0.008, 0.065, 8, 0, 0, 0, shared.chromeBoltMat);
  addBox(kBoltHandlePivot, 0.044, 0.012, 0.014, 0.026, 0, 0.018, shared.chromeBoltMat);
  const kKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.013, 8, 8)), shared.rubberGripMat);
  kKnob.position.set(0.048, 0, 0.018);
  kBoltHandlePivot.add(kKnob);
  kBoltGroup.add(kBoltHandlePivot);
  kar98kGroup.add(kBoltGroup);
  // Large .50 BMG box magazine
  const kMagGroup = new THREE.Group();
  kMagGroup.position.set(0, -0.038, -0.035);
  addBox(kMagGroup, 0.038, 0.155, 0.118, 0, -0.055, 0, bluedSteelMat);
  addBox(kMagGroup, 0.042, 0.014, 0.122, 0, -0.132, 0, shared.darkAnodizedMat);
  kar98kGroup.add(kMagGroup);

  // =========================================================================
  // 9. AWP .338 LAPUA (awp) — 1.18 m
  // rightGrip: (0, -0.064, 0.145), leftGrip: (0, -0.008, -0.125)
  // =========================================================================
  const awpGroup = new THREE.Group();
  awpGroup.name = 'Arsenal_AWP';
  // Iconic olive-green thumbhole chassis stock
  addRoundedBarZ(awpGroup, 0.048, 0.062, 0.62, 0.008, 0, 0.004, 0.04, awpGreenMat);
  addRoundedBarZ(awpGroup, 0.046, 0.026, 0.14, 0.005, 0, 0.042, 0.27, shared.rubberGripMat);
  addRoundedBarZ(awpGroup, 0.048, 0.116, 0.028, 0.006, 0, -0.004, 0.366, shared.rubberGripMat);
  // Heavy black receiver & fluted barrel + slotted muzzle brake
  addCylZ(awpGroup, 0.019, 0.019, 0.26, 12, 0, 0.034, 0.03, bluedSteelMat);
  addCylZ(awpGroup, 0.012, 0.015, 0.56, 12, 0, 0.034, -0.44, bluedSteelMat);
  addBox(awpGroup, 0.032, 0.026, 0.072, 0, 0.034, -0.764, shared.darkAnodizedMat);
  // High-mounted 8x scope
  addMountedScope(awpGroup, 0.094, -0.01, 0.34, 0.017, 0.028, 0.022, bluedSteelMat);
  addPistolGrip(awpGroup, 0, -0.064, 0.145, awpGreenMat, 0.16, 0.104, 0.036, 0.03);
  const awpBoltGroup = new THREE.Group();
  const awpBoltPivot = new THREE.Group();
  awpBoltPivot.position.set(0.022, 0.034, 0.085);
  addBox(awpBoltPivot, 0.04, 0.01, 0.012, 0.02, -0.012, 0.01, shared.chromeBoltMat, 0, 0, -0.35);
  const awpKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.012, 8, 8)), shared.rubberGripMat);
  awpKnob.position.set(0.04, -0.022, 0.01);
  awpBoltPivot.add(awpKnob);
  awpBoltGroup.add(awpBoltPivot);
  awpGroup.add(awpBoltGroup);
  const awpMagGroup = new THREE.Group();
  addBox(awpMagGroup, 0.028, 0.092, 0.082, 0, -0.056, -0.035, shared.darkAnodizedMat);
  awpGroup.add(awpMagGroup);

  // =========================================================================
  // 10. M24 SWS (m24) — 1.09 m
  // rightGrip: (0, -0.064, 0.145), leftGrip: (0, -0.008, -0.125)
  // =========================================================================
  const m24Group = new THREE.Group();
  m24Group.name = 'Arsenal_M24';
  addRoundedBarZ(m24Group, 0.044, 0.058, 0.64, 0.009, 0, 0.006, 0.03, shared.mattePolymerMat);
  addRoundedBarZ(m24Group, 0.044, 0.022, 0.14, 0.006, 0, 0.04, 0.255, shared.rubberGripMat);
  addRoundedBarZ(m24Group, 0.044, 0.112, 0.026, 0.006, 0, -0.004, 0.348, shared.rubberGripMat);
  addCylZ(m24Group, 0.018, 0.018, 0.24, 12, 0, 0.036, 0.03, bluedSteelMat);
  addCylZ(m24Group, 0.011, 0.014, 0.56, 12, 0, 0.036, -0.45, bluedSteelMat);
  addMountedScope(m24Group, 0.092, -0.01, 0.32, 0.016, 0.026, 0.021, shared.darkAnodizedMat);
  addPistolGrip(m24Group, 0, -0.064, 0.145, shared.mattePolymerMat, 0.3, 0.098, 0.036, 0.028);
  const m24BoltGroup = new THREE.Group();
  const m24BoltPivot = new THREE.Group();
  m24BoltPivot.position.set(0.02, 0.036, 0.08);
  addBox(m24BoltPivot, 0.038, 0.01, 0.01, 0.018, -0.014, 0.01, shared.chromeBoltMat, 0, 0, -0.42);
  m24BoltGroup.add(m24BoltPivot);
  m24Group.add(m24BoltGroup);
  const m24MagGroup = new THREE.Group();
  addBox(m24MagGroup, 0.026, 0.042, 0.076, 0, -0.032, -0.03, shared.darkAnodizedMat);
  m24Group.add(m24MagGroup);

  // =========================================================================
  // 11. KAR98K CLASSIC (kar98_bolt) — 1.11 m
  // rightGrip: (0, -0.064, 0.145), leftGrip: (0, -0.008, -0.125)
  // =========================================================================
  const kar98BoltGroup = new THREE.Group();
  kar98BoltGroup.name = 'Arsenal_Kar98k';
  // Warm full-length walnut stock
  addRoundedBarZ(kar98BoltGroup, 0.042, 0.056, 0.84, 0.008, 0, 0.008, -0.08, walnutRichMat);
  addRoundedBarZ(kar98BoltGroup, 0.04, 0.114, 0.02, 0.004, 0, -0.006, 0.358, bluedSteelMat);
  // Steel barrel bands
  addBox(kar98BoltGroup, 0.046, 0.062, 0.02, 0, 0.014, -0.26, bluedSteelMat);
  addBox(kar98BoltGroup, 0.046, 0.062, 0.024, 0, 0.014, -0.48, bluedSteelMat);
  // Exposed barrel + cleaning rod + hooded front sight
  addCylZ(kar98BoltGroup, 0.01, 0.014, 0.68, 12, 0, 0.034, -0.40, bluedSteelMat);
  addCylZ(kar98BoltGroup, 0.0038, 0.0038, 0.30, 8, 0, 0.006, -0.58, shared.gunmetalMat);
  addBox(kar98BoltGroup, 0.014, 0.024, 0.016, 0, 0.05, -0.71, bluedSteelMat);
  // Tangent rear sight + compact vintage ZF-39 scope
  addBox(kar98BoltGroup, 0.022, 0.016, 0.052, 0, 0.05, -0.14, bluedSteelMat);
  addMountedScope(kar98BoltGroup, 0.08, 0.01, 0.24, 0.013, 0.019, 0.016, bluedSteelMat);
  addPistolGrip(kar98BoltGroup, 0, -0.064, 0.145, walnutRichMat, 0.38, 0.092, 0.034, 0.027);
  const kClassicBoltGroup = new THREE.Group();
  const kClassicPivot = new THREE.Group();
  kClassicPivot.position.set(0.02, 0.034, 0.08);
  addBox(kClassicPivot, 0.036, 0.009, 0.01, 0.018, -0.016, 0.006, shared.chromeBoltMat, 0, 0, -0.58);
  kClassicBoltGroup.add(kClassicPivot);
  kar98BoltGroup.add(kClassicBoltGroup);

  // =========================================================================
  // 12. BENELLI M1014 (m1014) — 1.01 m
  // rightGrip: (0, -0.054, 0.095), leftGrip: (0, -0.014, -0.145)
  // =========================================================================
  const m1014Group = new THREE.Group();
  m1014Group.name = 'Arsenal_M1014';
  addRoundedBarZ(m1014Group, 0.042, 0.058, 0.26, 0.006, 0, 0.014, -0.02, shared.darkAnodizedMat);
  addPicatinnyRail(m1014Group, 0, 0.046, 0.08, -0.12, 0.018, 0.022);
  addBox(m1014Group, 0.024, 0.02, 0.018, 0, 0.058, 0.065, shared.gunmetalMat); // Ghost ring
  // Collapsible tactical stock
  addCylZ(m1014Group, 0.016, 0.016, 0.22, 10, 0, 0.012, 0.22, shared.gunmetalMat);
  addRoundedBarZ(m1014Group, 0.036, 0.06, 0.14, 0.006, 0, 0.006, 0.28, shared.mattePolymerMat);
  addRoundedBarZ(m1014Group, 0.038, 0.112, 0.024, 0.006, 0, -0.004, 0.348, shared.rubberGripMat);
  // Ribbed polymer forend + barrel + under-barrel magazine tube
  addRoundedBarZ(m1014Group, 0.044, 0.048, 0.22, 0.008, 0, 0.002, -0.24, shared.rubberGripMat);
  for (let i = 0; i < 6; i++) {
    addBox(m1014Group, 0.048, 0.032, 0.008, 0, -0.004, -0.15 - i * 0.028, shared.darkAnodizedMat);
  }
  addCylZ(m1014Group, 0.0125, 0.013, 0.50, 12, 0, 0.026, -0.40, bluedSteelMat);
  addCylZ(m1014Group, 0.0115, 0.0115, 0.44, 12, 0, -0.002, -0.37, bluedSteelMat);
  addBox(m1014Group, 0.012, 0.024, 0.014, 0, 0.046, -0.63, shared.darkAnodizedMat);
  addPistolGrip(m1014Group, 0, -0.054, 0.095, shared.rubberGripMat, 0.2, 0.104, 0.036, 0.029);
  const m1014BoltGroup = new THREE.Group();
  addBox(m1014BoltGroup, 0.014, 0.014, 0.052, 0.024, 0.02, -0.035, shared.chromeBoltMat);
  m1014Group.add(m1014BoltGroup);

  // =========================================================================
  // 13. M1873 LEVER-ACTION (m1873) — 0.95 m
  // rightGrip: (0, -0.054, 0.095), leftGrip: (0, -0.014, -0.145)
  // =========================================================================
  const m1873Group = new THREE.Group();
  m1873Group.name = 'Arsenal_M1873';
  // Classic blued receiver with brass sideplates
  addRoundedBarZ(m1873Group, 0.036, 0.054, 0.18, 0.004, 0, 0.014, -0.01, bluedSteelMat);
  addBox(m1873Group, 0.039, 0.036, 0.12, 0, 0.014, -0.01, shared.brassMat);
  // Straight walnut rifle stock + brass buttplate
  addRoundedBarZ(m1873Group, 0.036, 0.058, 0.28, 0.008, 0, -0.014, 0.21, walnutRichMat);
  addRoundedBarZ(m1873Group, 0.036, 0.104, 0.016, 0.004, 0, -0.016, 0.342, shared.brassMat);
  // Walnut forend + barrel band
  addRoundedBarZ(m1873Group, 0.038, 0.038, 0.21, 0.008, 0, 0.004, -0.20, walnutRichMat);
  addBox(m1873Group, 0.042, 0.052, 0.018, 0, 0.012, -0.30, shared.brassMat);
  // Octagonal barrel + full-length under-barrel tubular magazine
  addCylZ(m1873Group, 0.011, 0.0115, 0.50, 8, 0, 0.026, -0.35, bluedSteelMat);
  addCylZ(m1873Group, 0.0095, 0.0095, 0.48, 10, 0, 0.002, -0.34, bluedSteelMat);
  addBox(m1873Group, 0.006, 0.016, 0.01, 0, 0.042, -0.58, shared.brassMat);
  // Distinctive finger lever loop
  const lever = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.032, 0.0045, 6, 12)),
    bluedSteelMat
  );
  lever.scale.set(0.32, 0.65, 1.45);
  lever.rotation.y = Math.PI / 2;
  lever.position.set(0, -0.036, 0.055);
  m1873Group.add(lever);
  addPistolGrip(m1873Group, 0, -0.054, 0.095, walnutRichMat, 0.45, 0.072, 0.032, 0.026);

  // =========================================================================
  // 14. MINI UZI SMG (mini_uzi) — 0.47 m
  // rightGrip: (0, -0.055, 0.05), leftGrip: (0, -0.02, -0.11)
  // =========================================================================
  const uziGroup = new THREE.Group();
  uziGroup.name = 'Arsenal_MiniUzi';
  addRoundedBarZ(uziGroup, 0.044, 0.056, 0.25, 0.005, 0, 0.014, -0.01, slateReceiverMat);
  // Slotted barrel nut + short barrel
  addCylZ(uziGroup, 0.017, 0.017, 0.028, 12, 0, 0.016, -0.145, shared.darkAnodizedMat);
  addCylZ(uziGroup, 0.01, 0.01, 0.13, 10, 0, 0.016, -0.215, bluedSteelMat);
  // Ribbed forward grip shroud
  addBox(uziGroup, 0.042, 0.034, 0.092, 0, -0.012, -0.088, shared.rubberGripMat);
  // Folded wire buttstock along right side
  addBox(uziGroup, 0.008, 0.01, 0.19, 0.026, 0.01, 0.09, shared.gunmetalMat);
  addBox(uziGroup, 0.028, 0.068, 0.016, 0.014, 0.004, 0.182, shared.gunmetalMat);
  // Top charging knob
  const uziBoltGroup = new THREE.Group();
  addBox(uziBoltGroup, 0.022, 0.016, 0.024, 0, 0.048, -0.01, shared.chromeBoltMat);
  uziGroup.add(uziBoltGroup);
  // Pistol grip housing with inserted straight magazine
  addPistolGrip(uziGroup, 0, -0.055, 0.05, shared.mattePolymerMat, 0.04, 0.106, 0.04, 0.03);
  const uziMagGroup = new THREE.Group();
  addBox(uziMagGroup, 0.022, 0.135, 0.032, 0, -0.135, 0.05, bluedSteelMat, 0.04);
  uziGroup.add(uziMagGroup);

  // =========================================================================
  // 15. BERETTA M9 PISTOL (m9) — 0.22 m
  // rightGrip: (0, -0.055, 0.03), leftGrip: (-0.018, -0.06, 0.028)
  // =========================================================================
  const m9Group = new THREE.Group();
  m9Group.name = 'Arsenal_BerettaM9';
  addRoundedBarZ(m9Group, 0.026, 0.024, 0.165, 0.004, 0, 0.01, -0.038, shared.darkAnodizedMat);
  // Open-top slide revealing exposed barrel
  const m9BoltGroup = new THREE.Group();
  addBox(m9BoltGroup, 0.027, 0.026, 0.052, 0, 0.03, 0.02, slateReceiverMat);
  addBox(m9BoltGroup, 0.027, 0.024, 0.04, 0, 0.03, -0.108, slateReceiverMat);
  addBox(m9BoltGroup, 0.006, 0.026, 0.14, -0.011, 0.028, -0.042, slateReceiverMat);
  addBox(m9BoltGroup, 0.006, 0.026, 0.14, 0.011, 0.028, -0.042, slateReceiverMat);
  // White 3-dot sights
  addBox(m9BoltGroup, 0.005, 0.005, 0.004, 0, 0.044, -0.122, whiteDotMat);
  addBox(m9BoltGroup, 0.004, 0.004, 0.004, -0.007, 0.044, 0.038, whiteDotMat);
  addBox(m9BoltGroup, 0.004, 0.004, 0.004, 0.007, 0.044, 0.038, whiteDotMat);
  m9Group.add(m9BoltGroup);
  addCylZ(m9Group, 0.0075, 0.0075, 0.14, 10, 0, 0.032, -0.09, bluedSteelMat);
  // Checkered grip + beaver tail + mag
  addPistolGrip(m9Group, 0, -0.055, 0.03, shared.rubberGripMat, 0.2, 0.106, 0.036, 0.028);
  const m9MagGroup = new THREE.Group();
  addBox(m9MagGroup, 0.02, 0.012, 0.038, 0, -0.108, 0.042, shared.darkAnodizedMat, 0.2);
  m9Group.add(m9MagGroup);

  // =========================================================================
  // 16. RPG-7 (bazooka) — 1.35 m (tube centered y=0.046)
  // EXACT grip match to weaponHoldProfiles.ts:
  //   rightGrip: (0, -0.068, 0.12), leftGrip: (0, -0.062, -0.10)
  // =========================================================================
  const bazookaGroup = new THREE.Group();
  bazookaGroup.name = 'Arsenal_RPG7';
  const bTubeY = 0.046;
  // Steel main launch tube
  addCylZ(bazookaGroup, 0.026, 0.026, 0.96, 16, 0, bTubeY, 0.06, slateReceiverMat);
  // Front collar reinforcement ring
  addCylZ(bazookaGroup, 0.033, 0.033, 0.042, 16, 0, bTubeY, -0.405, shared.darkAnodizedMat);
  // Ribbed walnut wooden heat shield around central shoulder-rest section
  addCylZ(bazookaGroup, 0.034, 0.034, 0.34, 14, 0, bTubeY, 0.08, walnutRichMat);
  for (let i = 0; i < 6; i++) {
    addCylZ(bazookaGroup, 0.037, 0.037, 0.012, 14, 0, bTubeY, -0.06 + i * 0.056, shared.woodShieldMat);
  }
  // Flared rear venturi exhaust cone (LatheGeometry)
  const venturiPts = [
    new THREE.Vector2(0.026, 0.0),
    new THREE.Vector2(0.029, 0.04),
    new THREE.Vector2(0.052, 0.14),
    new THREE.Vector2(0.058, 0.18),
    new THREE.Vector2(0.046, 0.18),
    new THREE.Vector2(0.022, 0.06),
  ];
  const venturiGeo = trackGeo(new THREE.LatheGeometry(venturiPts, 18));
  venturiGeo.rotateX(Math.PI / 2);
  const venturi = new THREE.Mesh(venturiGeo, shared.darkAnodizedMat);
  venturi.position.set(0, bTubeY, 0.495);
  bazookaGroup.add(venturi);
  // Iron sights (front ladder & rear folding leaf)
  addBox(bazookaGroup, 0.008, 0.056, 0.02, 0, bTubeY + 0.048, -0.34, shared.darkAnodizedMat);
  addBox(bazookaGroup, 0.014, 0.044, 0.024, 0, bTubeY + 0.042, 0.02, shared.darkAnodizedMat);
  // Side-mounted PGO-7 optical sight (left side)
  addBox(bazookaGroup, 0.032, 0.038, 0.028, -0.044, bTubeY + 0.012, 0.06, shared.darkAnodizedMat);
  addCylZ(bazookaGroup, 0.016, 0.016, 0.135, 12, -0.064, bTubeY + 0.034, 0.05, shared.gunmetalMat);
  addCylZ(bazookaGroup, 0.02, 0.02, 0.026, 12, -0.064, bTubeY + 0.034, -0.02, opticGlassBlueMat);
  addCylZ(bazookaGroup, 0.021, 0.018, 0.038, 12, -0.064, bTubeY + 0.034, 0.13, shared.rubberGripMat);
  // Trigger frame + Rear pistol grip EXACTLY at (0, -0.068, 0.12)
  addBox(bazookaGroup, 0.028, 0.028, 0.11, 0, bTubeY - 0.046, 0.105, shared.darkAnodizedMat);
  addPistolGrip(bazookaGroup, 0, -0.068, 0.12, walnutRichMat, 0.18, 0.112, 0.038, 0.03);
  // Forward wood vertical grip EXACTLY at (0, -0.062, -0.10)
  addBox(bazookaGroup, 0.028, 0.032, 0.042, 0, bTubeY - 0.046, -0.10, shared.darkAnodizedMat);
  addRoundedBarZ(bazookaGroup, 0.03, 0.11, 0.034, 0.008, 0, -0.062, -0.10, walnutRichMat);
  // Loaded PG-7V Warhead (articulated for muzzle-load reload animation)
  const bLoadedRocket = new THREE.Group();
  bLoadedRocket.name = 'RPG7_Warhead';
  addCylZ(bLoadedRocket, 0.019, 0.019, 0.16, 12, 0, bTubeY, -0.45, shared.gunmetalMat);
  const warheadPts = [
    new THREE.Vector2(0.019, 0.0),
    new THREE.Vector2(0.052, 0.08),
    new THREE.Vector2(0.048, 0.145),
    new THREE.Vector2(0.016, 0.25),
    new THREE.Vector2(0.006, 0.29),
    new THREE.Vector2(0.002, 0.305),
  ];
  const warheadGeo = trackGeo(new THREE.LatheGeometry(warheadPts, 16));
  warheadGeo.rotateX(-Math.PI / 2);
  const warheadMesh = new THREE.Mesh(warheadGeo, fiberglassOdMat);
  warheadMesh.position.set(0, bTubeY, -0.37);
  bLoadedRocket.add(warheadMesh);
  addCylZ(bLoadedRocket, 0.051, 0.051, 0.014, 16, 0, bTubeY, -0.46, yellowBandMat);
  addCylZ(bLoadedRocket, 0.008, 0.012, 0.036, 10, 0, bTubeY, -0.66, stainlessMat);
  bazookaGroup.add(bLoadedRocket);

  // =========================================================================
  // 17. M136 AT4 (at4) — 1.02 m (tube centered y=0.048)
  // EXACT grip match to weaponsModel.ts & weaponHoldProfiles.ts:
  //   rightGrip: (0, -0.036, -0.015), leftGrip: (0, -0.032, -0.235)
  // =========================================================================
  const at4Group = new THREE.Group();
  at4Group.name = 'Arsenal_AT4';
  const at4TubeY = 0.048;
  // Main fiberglass 84mm launch tube
  addCylZ(at4Group, 0.044, 0.044, 0.84, 18, 0, at4TubeY, 0.0, fiberglassOdMat);
  // Signature yellow & black live-round ID bands
  addCylZ(at4Group, 0.0455, 0.0455, 0.032, 18, 0, at4TubeY, -0.28, yellowBandMat);
  addCylZ(at4Group, 0.0455, 0.0455, 0.022, 18, 0, at4TubeY, -0.24, shared.darkAnodizedMat);
  addCylZ(at4Group, 0.0455, 0.0455, 0.018, 18, 0, at4TubeY, 0.24, yellowBandMat);
  // Stepped rubber front shock bumper
  addCylZ(at4Group, 0.06, 0.048, 0.088, 18, 0, at4TubeY, -0.455, shared.rubberGripMat);
  // Removable front cap (hides when tube is spent)
  const at4FrontCap = addCylZ(at4Group, 0.056, 0.056, 0.016, 16, 0, at4TubeY, -0.498, yellowBandMat);
  // Rear flared venturi bell
  const at4VentPts = [
    new THREE.Vector2(0.044, 0.0),
    new THREE.Vector2(0.056, 0.06),
    new THREE.Vector2(0.072, 0.125),
    new THREE.Vector2(0.056, 0.125),
  ];
  const at4VentGeo = trackGeo(new THREE.LatheGeometry(at4VentPts, 18));
  at4VentGeo.rotateX(Math.PI / 2);
  const at4Vent = new THREE.Mesh(at4VentGeo, shared.rubberGripMat);
  at4Vent.position.set(0, at4TubeY, 0.395);
  at4Group.add(at4Vent);
  // Folding sight housings & firing linkage rod
  addBox(at4Group, 0.028, 0.026, 0.068, -0.022, at4TubeY + 0.052, -0.18, shared.darkAnodizedMat);
  addBox(at4Group, 0.028, 0.026, 0.062, -0.022, at4TubeY + 0.052, 0.14, shared.darkAnodizedMat);
  addBox(at4Group, 0.016, 0.016, 0.26, 0, at4TubeY - 0.048, -0.12, shared.darkAnodizedMat);
  // Trigger safety & rear grip EXACTLY at (0, -0.036, -0.015)
  addBox(at4Group, 0.03, 0.02, 0.068, 0, at4TubeY - 0.046, -0.015, redSafetyMat);
  addRoundedBarZ(at4Group, 0.032, 0.088, 0.04, 0.006, 0, -0.036, -0.015, shared.rubberGripMat);
  // Front vertical ribbed grip EXACTLY at (0, -0.032, -0.235)
  addRoundedBarZ(at4Group, 0.03, 0.086, 0.036, 0.008, 0, -0.032, -0.235, shared.rubberGripMat);
  // Shoulder stop brace
  addRoundedBarZ(at4Group, 0.042, 0.028, 0.06, 0.005, 0, at4TubeY - 0.058, 0.2, shared.mattePolymerMat);

  // =========================================================================
  // 18. FGM-148 JAVELIN / JOKR (jokr) — 1.20 m (tube centered y=0.056)
  // EXACT grip match to weaponHoldProfiles.ts:
  //   rightGrip: (+0.032, -0.088, -0.135), leftGrip: (-0.228, -0.088, -0.135)
  // Preserves jCluGroup & jTubeGroup for swap-tube reload animation.
  // =========================================================================
  const jokrGroup = new THREE.Group();
  jokrGroup.name = 'Arsenal_JOKR';
  const jTubeY = 0.056;

  // Launch tube assembly (jTubeGroup)
  const jTubeGroup = new THREE.Group();
  jTubeGroup.name = 'JOKR_TubeGroup';
  addCylZ(jTubeGroup, 0.072, 0.072, 0.96, 20, 0, jTubeY, 0.0, jokrOdMat);
  // Protective ribbed shock rings
  addCylZ(jTubeGroup, 0.086, 0.086, 0.048, 20, 0, jTubeY, -0.18, shared.rubberGripMat);
  addCylZ(jTubeGroup, 0.086, 0.086, 0.048, 20, 0, jTubeY, 0.24, shared.rubberGripMat);
  // Stepped Lathe front shock bumper & rear end cap
  const jCapPts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.095, 0.03),
    new THREE.Vector2(0.102, 0.075),
    new THREE.Vector2(0.092, 0.12),
    new THREE.Vector2(0.004, 0.12),
  ];
  const jFrontGeo = trackGeo(new THREE.LatheGeometry(jCapPts, 20));
  jFrontGeo.rotateX(-Math.PI / 2);
  const jFrontBumper = new THREE.Mesh(jFrontGeo, shared.rubberGripMat);
  jFrontBumper.position.set(0, jTubeY, -0.48);
  jTubeGroup.add(jFrontBumper);
  const jRearGeo = trackGeo(new THREE.LatheGeometry(jCapPts, 20));
  jRearGeo.rotateX(Math.PI / 2);
  const jRearBumper = new THREE.Mesh(jRearGeo, shared.rubberGripMat);
  jRearBumper.position.set(0, jTubeY, 0.48);
  jTubeGroup.add(jRearBumper);
  // Yellow warning band
  addCylZ(jTubeGroup, 0.074, 0.074, 0.028, 20, 0, jTubeY, -0.34, yellowBandMat);
  jokrGroup.add(jTubeGroup);

  // Command Launch Unit (CLU) armor pod & twin yoke grips (jCluGroup)
  const jCluGroup = new THREE.Group();
  jCluGroup.name = 'JOKR_CLUGroup';
  // Left-side armor body housing
  addRoundedBarZ(jCluGroup, 0.185, 0.128, 0.24, 0.014, -0.105, -0.028, -0.12, jokrOdMat);
  // Dual coated optic lenses on front face
  addCylZ(jCluGroup, 0.034, 0.034, 0.024, 16, -0.072, -0.018, -0.242, shared.darkAnodizedMat);
  addCylZ(jCluGroup, 0.026, 0.026, 0.008, 16, -0.072, -0.018, -0.255, opticGlassBlueMat);
  addCylZ(jCluGroup, 0.038, 0.038, 0.028, 16, -0.156, -0.022, -0.242, shared.darkAnodizedMat);
  addCylZ(jCluGroup, 0.03, 0.03, 0.008, 16, -0.156, -0.022, -0.257, opticGlassAmberMat);
  // Rear accordion eyecup pointing toward gunner's eye
  addCylZ(jCluGroup, 0.032, 0.024, 0.068, 14, -0.122, -0.016, 0.03, shared.rubberGripMat);
  // Shoulder cradle bridge
  addRoundedBarZ(jCluGroup, 0.095, 0.032, 0.12, 0.006, 0.0, -0.022, 0.05, shared.rubberGripMat);
  // Twin raked ergonomic control yoke handles matching exact grip coordinates:
  // rightGrip: (+0.032, -0.088, -0.135), leftGrip: (-0.228, -0.088, -0.135)
  const buildYokeGrip = (gx: number, side: 1 | -1) => {
    const yg = new THREE.Group();
    yg.position.set(gx, -0.088, -0.135);
    yg.rotation.set(-0.26, 0, side * -0.05);
    addRoundedBarZ(yg, 0.036, 0.118, 0.044, 0.009, 0, 0, 0, shared.rubberGripMat);
    addBox(yg, 0.022, 0.018, 0.016, side * -0.016, 0.036, 0.018, redSafetyMat);
    addBox(yg, 0.052, 0.016, 0.058, side * -0.018, -0.062, 0.0, shared.darkAnodizedMat);
    jCluGroup.add(yg);
  };
  buildYokeGrip(0.032, 1);
  buildYokeGrip(-0.228, -1);
  jokrGroup.add(jCluGroup);

  // Cleanly flag every mesh for mobile performance & raycast skipping
  const allGroups: THREE.Group[] = [
    thompsonGroup,
    scarGroup,
    an94Group,
    g36Group,
    grozaGroup,
    m14Group,
    mg42Group,
    kar98kGroup,
    awpGroup,
    m24Group,
    kar98BoltGroup,
    m1014Group,
    m1873Group,
    uziGroup,
    m9Group,
    bazookaGroup,
    at4Group,
    jokrGroup,
  ];
  for (const g of allGroups) {
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
      obj.userData.ignoreRaycast = true;
    });
  }

  const byWeaponId: ArsenalArticulatedParts['byWeaponId'] = {
    thompson: {
      group: thompsonGroup,
      magGroup: drumGroup,
      boltGroup: tBoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.016, -0.44),
        ejectionPos: new THREE.Vector3(0.024, 0.022, -0.022),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.072),
        leftGripPos: new THREE.Vector3(0, -0.009, -0.188),
        topRailY: 0.048,
        topRailZ: -0.03,
      },
    },
    scarl: {
      group: scarGroup,
      magGroup: scarMagGroup,
      boltGroup: scarBoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.024, -0.51),
        ejectionPos: new THREE.Vector3(0.026, 0.028, -0.085),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.088),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.205),
        topRailY: 0.06,
        topRailZ: -0.05,
      },
    },
    an94: {
      group: an94Group,
      magGroup: an94MagGroup,
      boltGroup: an94BoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.024, -0.60),
        ejectionPos: new THREE.Vector3(0.026, 0.026, -0.04),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.088),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.205),
        topRailY: 0.052,
        topRailZ: -0.04,
      },
    },
    g36: {
      group: g36Group,
      magGroup: g36MagGroup,
      boltGroup: g36BoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.018, -0.42),
        ejectionPos: new THREE.Vector3(0.026, 0.022, -0.06),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.088),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.205),
        topRailY: 0.098,
        topRailZ: -0.06,
      },
    },
    groza: {
      group: grozaGroup,
      magGroup: grozaMagGroup,
      boltGroup: grozaBoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.018, -0.34),
        ejectionPos: new THREE.Vector3(0.026, 0.028, 0.14),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.088),
        leftGripPos: new THREE.Vector3(0, -0.042, -0.155),
        topRailY: 0.102,
        topRailZ: 0.10,
      },
    },
    m14: {
      group: m14Group,
      magGroup: m14MagGroup,
      boltGroup: m14BoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.022, -0.74),
        ejectionPos: new THREE.Vector3(0.024, 0.03, -0.03),
        rightGripPos: new THREE.Vector3(0, -0.056, 0.088),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.205),
        topRailY: 0.048,
        topRailZ: -0.08,
      },
    },
    mg42: {
      group: mg42Group,
      magGroup: mDrumGroup,
      boltGroup: mBoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.022, -0.70),
        ejectionPos: new THREE.Vector3(0.036, 0.024, -0.02),
        rightGripPos: new THREE.Vector3(0, -0.058, 0.095),
        leftGripPos: new THREE.Vector3(0, -0.026, -0.145),
        topRailY: 0.082,
        topRailZ: -0.06,
      },
    },
    kar98k: {
      group: kar98kGroup,
      magGroup: kMagGroup,
      boltGroup: kBoltGroup,
      boltHandlePivot: kBoltHandlePivot,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.022, -1.08),
        ejectionPos: new THREE.Vector3(0.034, 0.028, 0.02),
        rightGripPos: new THREE.Vector3(0, -0.064, 0.145),
        leftGripPos: new THREE.Vector3(0, -0.008, -0.125),
        topRailY: 0.098,
        topRailZ: -0.04,
      },
    },
    awp: {
      group: awpGroup,
      magGroup: awpMagGroup,
      boltGroup: awpBoltGroup,
      boltHandlePivot: awpBoltPivot,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.034, -0.80),
        ejectionPos: new THREE.Vector3(0.028, 0.038, 0.04),
        rightGripPos: new THREE.Vector3(0, -0.064, 0.145),
        leftGripPos: new THREE.Vector3(0, -0.008, -0.125),
        topRailY: 0.094,
        topRailZ: -0.01,
      },
    },
    m24: {
      group: m24Group,
      magGroup: m24MagGroup,
      boltGroup: m24BoltGroup,
      boltHandlePivot: m24BoltPivot,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.036, -0.73),
        ejectionPos: new THREE.Vector3(0.028, 0.038, 0.04),
        rightGripPos: new THREE.Vector3(0, -0.064, 0.145),
        leftGripPos: new THREE.Vector3(0, -0.008, -0.125),
        topRailY: 0.092,
        topRailZ: -0.01,
      },
    },
    kar98_bolt: {
      group: kar98BoltGroup,
      boltGroup: kClassicBoltGroup,
      boltHandlePivot: kClassicPivot,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.034, -0.74),
        ejectionPos: new THREE.Vector3(0.026, 0.036, 0.04),
        rightGripPos: new THREE.Vector3(0, -0.064, 0.145),
        leftGripPos: new THREE.Vector3(0, -0.008, -0.125),
        topRailY: 0.08,
        topRailZ: 0.01,
      },
    },
    m1014: {
      group: m1014Group,
      boltGroup: m1014BoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.026, -0.65),
        ejectionPos: new THREE.Vector3(0.026, 0.026, -0.03),
        rightGripPos: new THREE.Vector3(0, -0.054, 0.095),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.145),
        topRailY: 0.052,
        topRailZ: -0.02,
      },
    },
    m1873: {
      group: m1873Group,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.026, -0.60),
        ejectionPos: new THREE.Vector3(0.022, 0.024, -0.01),
        rightGripPos: new THREE.Vector3(0, -0.054, 0.095),
        leftGripPos: new THREE.Vector3(0, -0.014, -0.145),
        topRailY: 0.044,
        topRailZ: -0.01,
      },
    },
    mini_uzi: {
      group: uziGroup,
      magGroup: uziMagGroup,
      boltGroup: uziBoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.016, -0.28),
        ejectionPos: new THREE.Vector3(0.024, 0.022, -0.01),
        rightGripPos: new THREE.Vector3(0, -0.055, 0.05),
        leftGripPos: new THREE.Vector3(0, -0.02, -0.11),
        topRailY: 0.046,
        topRailZ: -0.01,
      },
    },
    m9: {
      group: m9Group,
      magGroup: m9MagGroup,
      boltGroup: m9BoltGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.032, -0.16),
        ejectionPos: new THREE.Vector3(0.02, 0.034, -0.02),
        rightGripPos: new THREE.Vector3(0, -0.055, 0.03),
        leftGripPos: new THREE.Vector3(-0.018, -0.06, 0.028),
        topRailY: 0.044,
        topRailZ: -0.02,
      },
    },
    bazooka: {
      group: bazookaGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.046, -0.675),
        ejectionPos: new THREE.Vector3(0, 0.046, 0.675),
        rightGripPos: new THREE.Vector3(0, -0.068, 0.12),
        leftGripPos: new THREE.Vector3(0, -0.062, -0.10),
        topRailY: 0.095,
        topRailZ: 0.0,
      },
    },
    at4: {
      group: at4Group,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.048, -0.5),
        ejectionPos: new THREE.Vector3(0, 0.048, 0.52),
        rightGripPos: new THREE.Vector3(0, -0.036, -0.015),
        leftGripPos: new THREE.Vector3(0, -0.032, -0.235),
        topRailY: 0.102,
        topRailZ: 0.0,
      },
    },
    jokr: {
      group: jokrGroup,
      anchor: {
        muzzlePos: new THREE.Vector3(0, 0.056, -0.60),
        ejectionPos: new THREE.Vector3(0, 0.056, 0.60),
        rightGripPos: new THREE.Vector3(0.032, -0.088, -0.135),
        leftGripPos: new THREE.Vector3(-0.228, -0.088, -0.135),
        topRailY: 0.14,
        topRailZ: -0.10,
      },
    },
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    thompson: {
      group: thompsonGroup,
      boltGroup: tBoltGroup,
      cockHandle: mp5CockHandle,
      magGroup: drumGroup,
    },
    bazooka: {
      group: bazookaGroup,
      loadedRocketGroup: bLoadedRocket,
    },
    at4: {
      group: at4Group,
      frontCapMesh: at4FrontCap,
    },
    jokr: {
      group: jokrGroup,
      cluGroup: jCluGroup,
      tubeGroup: jTubeGroup,
    },
    mg42: {
      group: mg42Group,
      topCoverPivot: mTopCoverPivot,
      boltGroup: mBoltGroup,
      drumGroup: mDrumGroup,
      ammoBeltGroup: mAmmoBeltGroup,
    },
    kar98k: {
      group: kar98kGroup,
      boltGroup: kBoltGroup,
      boltHandlePivot: kBoltHandlePivot,
      magGroup: kMagGroup,
    },
    byWeaponId,
    dispose,
  };
}
