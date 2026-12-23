import * as THREE from 'three';

/**
 * Freshly redesigned procedural AK-47 Assault Rifle (Rev 1.5 Blueprint).
 * Total Length: 880 mm (0.880 m) | Caliber: 7.62x39mm | Weight: 3.47 kg | Ammo: 30-rd Box Mag
 *
 * Preserves exact internal coordinate system & soldier grip contracts:
 *   - RightGrip Socket (`gripPivot`) at EXACT (0, 0, 0) on the Bakelite pistol grip
 *   - +X = Right Axis | +Y = Up Axis | -Z = Forward Aim Axis
 */
export const AK47_RIFLE_DIMENSIONS = {
  totalLengthM: 0.88,
  buttstockLengthM: 0.245,
  receiverLengthM: 0.26,
  barrelLengthM: 0.415,
  pistolGripFromRearM: 0.265,
  forendGripFromRearM: 0.52,
  buttstockRearZ: 0.265,
  receiverRearZ: 0.02,
  receiverFrontZ: -0.24,
  muzzleTipZ: -0.615,
  boreCenterY: 0.086,
  gasTubeCenterY: 0.114,
  topCoverY: 0.116,
  shoulderAnchor: { x: 0, y: 0.044, z: 0.262 },
  rightGrip: { x: 0, y: 0, z: 0 },
  leftHandSupportGrip: { x: -0.012, y: 0.052, z: -0.255 },
  muzzlePoint: { x: 0, y: 0.086, z: -0.615 },
  ejectionPoint: { x: 0.026, y: 0.094, z: -0.068 },
  magWellCenter: { x: 0, y: 0.036, z: -0.125 },
  topRailY: 0.122,
  topRailZ: -0.05,
} as const;

export const AK47_BLUEPRINT_MATERIALS = {
  woodHex: '#8B4513',
  woodRoughness: 0.7,
  woodMetalness: 0.04,
  bakeliteHex: '#A0522D',
  bakeliteRoughness: 0.5,
  bakeliteMetalness: 0.08,
  steelHex: '#2B2E2F',
  steelRoughness: 0.35,
  steelMetalness: 0.65,
  magazineHex: '#383E40',
  magazineRoughness: 0.45,
  magazineMetalness: 0.8,
  boltCarrierHex: '#8C9296',
  boltCarrierRoughness: 0.25,
  boltCarrierMetalness: 0.9,
} as const;

export interface AK47RifleRig {
  root: THREE.Group;
  gripPivot: THREE.Object3D;
  buttstockShoulderAnchor: THREE.Object3D;
  leftHandSupportGrip: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  ejectionPoint: THREE.Object3D;
  boltGroup: THREE.Group;
  magGroup: THREE.Group;
  topRailY: number;
  topRailZ: number;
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

function createWoodGrainTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  if (typeof ctx.createLinearGradient === 'function') {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#9E501C');
    grad.addColorStop(0.5, '#8B4513');
    grad.addColorStop(1.0, '#622C0A');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#8B4513';
  }
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * 128;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(54,22,5,0.22)' : 'rgba(205,120,52,0.12)';
    ctx.lineWidth = 1.2 + (i % 3) * 0.5;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const yy = y + Math.sin(x * 0.04 + i * 0.6) * 2.8;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createAK47Rifle(options?: { name?: string }): AK47RifleRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const woodTex = createWoodGrainTexture();
  if (woodTex) textures.push(woodTex);

  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: AK47_BLUEPRINT_MATERIALS.woodHex,
      ...(woodTex ? { map: woodTex } : {}),
      roughness: AK47_BLUEPRINT_MATERIALS.woodRoughness,
      metalness: AK47_BLUEPRINT_MATERIALS.woodMetalness,
    })
  );
  const bakeliteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: AK47_BLUEPRINT_MATERIALS.bakeliteHex,
      roughness: AK47_BLUEPRINT_MATERIALS.bakeliteRoughness,
      metalness: AK47_BLUEPRINT_MATERIALS.bakeliteMetalness,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: AK47_BLUEPRINT_MATERIALS.steelHex,
      roughness: AK47_BLUEPRINT_MATERIALS.steelRoughness,
      metalness: AK47_BLUEPRINT_MATERIALS.steelMetalness,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e20,
      roughness: 0.42,
      metalness: 0.68,
    })
  );
  const magMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: AK47_BLUEPRINT_MATERIALS.magazineHex,
      roughness: AK47_BLUEPRINT_MATERIALS.magazineRoughness,
      metalness: AK47_BLUEPRINT_MATERIALS.magazineMetalness,
    })
  );
  const boltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: AK47_BLUEPRINT_MATERIALS.boltCarrierHex,
      roughness: AK47_BLUEPRINT_MATERIALS.boltCarrierRoughness,
      metalness: AK47_BLUEPRINT_MATERIALS.boltCarrierMetalness,
    })
  );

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
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  const addCylZ = (
    parent: THREE.Object3D,
    rT: number,
    rB: number,
    len: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
    const g = trackGeo(new THREE.CylinderGeometry(rT, rB, len, segs));
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const addRoundedZ = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    len: number,
    bevel: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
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

  const root = new THREE.Group();
  root.name = options?.name ?? 'AK47_Blueprint_Redesigned';

  // --- 1. Sculpted Stamped Steel Receiver & Ribbed Dust Cover ---
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'AK47_Receiver';
  addRoundedZ(receiverGroup, 0.036, 0.056, 0.258, 0.004, 0, 0.072, -0.109, steelMat);
  // Side magwell dimples
  addBox(receiverGroup, 0.038, 0.012, 0.022, 0, 0.068, -0.125, darkMetalMat);
  // Dovetail side optic rail
  addBox(receiverGroup, 0.006, 0.018, 0.105, -0.02, 0.076, -0.035, darkMetalMat);
  // Arched stamped ribbed dust cover
  addRoundedZ(receiverGroup, 0.034, 0.026, 0.232, 0.008, 0, 0.106, -0.088, steelMat);
  for (let i = 0; i < 4; i++) {
    addBox(receiverGroup, 0.035, 0.004, 0.008, 0, 0.118, -0.02 - i * 0.034, darkMetalMat);
  }
  // Selector lever on right side
  addBox(receiverGroup, 0.004, 0.012, 0.078, 0.02, 0.078, -0.045, darkMetalMat, -0.06);
  // Rear tangent sight block
  addBox(receiverGroup, 0.024, 0.024, 0.048, 0, 0.116, -0.228, darkMetalMat);
  // Rivets along receiver
  for (const rz of [-0.008, -0.185, -0.21]) {
    addCylZ(receiverGroup, 0.003, 0.003, 0.04, 6, 0, 0.088, rz, boltMat);
  }
  root.add(receiverGroup);

  // --- 2. Sculpted Laminated Wooden Buttstock (z: +0.020 -> +0.265) ---
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.02, 0.094);
  stockShape.lineTo(0.258, 0.086);
  stockShape.lineTo(0.258, -0.022);
  stockShape.lineTo(0.02, 0.044);
  stockShape.closePath();
  const stockGeo = trackGeo(
    new THREE.ExtrudeGeometry(stockShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
    })
  );
  // ExtrudeGeometry puts shape X->X, Y->Y, depth->Z; rotate so shape X maps to +Z rear
  stockGeo.translate(0, 0, -0.014);
  stockGeo.rotateY(-Math.PI / 2);
  const stockMesh = new THREE.Mesh(stockGeo, woodMat);
  stockMesh.name = 'AK47_WoodStock';
  root.add(stockMesh);
  // Stamped steel buttplate flush at exact blueprint z = +0.265
  addRoundedZ(root, 0.032, 0.112, 0.008, 0.002, 0, 0.032, 0.265, darkMetalMat);

  // --- 3. Bakelite Pistol Grip centered cleanly around (0, 0, 0) ---
  const gripGroup = new THREE.Group();
  gripGroup.name = 'AK47_BakeliteGrip';
  const gripBody = addRoundedZ(gripGroup, 0.028, 0.104, 0.036, 0.005, 0, -0.006, 0, bakeliteMat);
  gripBody.rotation.x = 0.28;
  // Trigger guard & trigger
  addBox(gripGroup, 0.01, 0.004, 0.058, 0, 0.024, -0.042, darkMetalMat);
  addBox(gripGroup, 0.01, 0.028, 0.004, 0, 0.038, -0.068, darkMetalMat);
  addBox(gripGroup, 0.004, 0.02, 0.006, 0, 0.036, -0.034, boltMat, 0.25);
  root.add(gripGroup);

  // --- 4. Contoured Palm-Swell Wooden Handguard & Gas Tube ---
  const forendGroup = new THREE.Group();
  forendGroup.name = 'AK47_Handguard';
  addRoundedZ(forendGroup, 0.038, 0.036, 0.155, 0.007, 0, 0.072, -0.315, woodMat);
  addRoundedZ(forendGroup, 0.032, 0.024, 0.115, 0.006, 0, 0.112, -0.305, woodMat);
  // Handguard retainer caps + cooling vents
  addBox(forendGroup, 0.04, 0.04, 0.014, 0, 0.072, -0.39, darkMetalMat);
  for (let i = 0; i < 3; i++) {
    addBox(forendGroup, 0.04, 0.006, 0.018, 0, 0.092, -0.285 - i * 0.026, darkMetalMat);
  }
  root.add(forendGroup);

  // --- 5. Chrome-Lined Barrel, Gas Block, Cleaning Rod, Front Sight & Slant Brake ---
  addCylZ(root, 0.009, 0.0105, 0.37, 12, 0, AK47_RIFLE_DIMENSIONS.boreCenterY, -0.415, steelMat);
  addCylZ(root, 0.0085, 0.0085, 0.145, 10, 0, AK47_RIFLE_DIMENSIONS.gasTubeCenterY, -0.395, darkMetalMat);
  addBox(root, 0.022, 0.042, 0.028, 0, 0.102, -0.468, darkMetalMat, -0.22); // 45-deg gas block
  addCylZ(root, 0.0032, 0.0032, 0.25, 6, 0, 0.07, -0.49, darkMetalMat); // cleaning rod
  // Front sight base + protective ears + post
  addBox(root, 0.02, 0.05, 0.024, 0, 0.106, -0.572, darkMetalMat);
  addBox(root, 0.003, 0.018, 0.012, -0.008, 0.132, -0.572, darkMetalMat);
  addBox(root, 0.003, 0.018, 0.012, 0.008, 0.132, -0.572, darkMetalMat);
  addBox(root, 0.003, 0.014, 0.004, 0, 0.13, -0.572, boltMat);
  // Iconic AKM Slant Muzzle Brake ending at z = -0.615
  const brake = addCylZ(root, 0.0115, 0.0115, 0.032, 10, 0, AK47_RIFLE_DIMENSIONS.boreCenterY, -0.599, darkMetalMat);
  brake.rotation.x = 0.0;
  addBox(root, 0.016, 0.014, 0.014, 0, AK47_RIFLE_DIMENSIONS.boreCenterY - 0.004, -0.608, darkMetalMat, -0.42);

  // --- 6. Articulated Bolt Carrier Group (boltGroup.children.length >= 2) ---
  const boltGroup = new THREE.Group();
  boltGroup.name = 'AK47_BoltGroup';
  addCylZ(boltGroup, 0.012, 0.012, 0.095, 10, 0.014, 0.094, -0.068, boltMat);
  addBox(boltGroup, 0.026, 0.008, 0.01, 0.028, 0.094, -0.064, boltMat);
  root.add(boltGroup);

  // --- 7. Iconic Ribbed Curved 30-rd Steel Magazine (magGroup.children.length >= 4) ---
  const magGroup = new THREE.Group();
  magGroup.name = 'AK47_Magazine';
  magGroup.position.set(
    AK47_RIFLE_DIMENSIONS.magWellCenter.x,
    AK47_RIFLE_DIMENSIONS.magWellCenter.y,
    AK47_RIFLE_DIMENSIONS.magWellCenter.z
  );
  let my = -0.01;
  let mz = 0;
  for (let i = 0; i < 5; i++) {
    const a = 0.13 * (i + 0.5);
    addBox(magGroup, 0.024, 0.044, 0.056, 0, my, mz, magMat, a);
    addBox(magGroup, 0.027, 0.005, 0.058, 0, my, mz, darkMetalMat, a);
    my -= Math.cos(a) * 0.036;
    mz -= Math.sin(a) * 0.036;
  }
  root.add(magGroup);

  // --- 8. Exact Sockets & Rigging Anchors ---
  const gripPivot = new THREE.Object3D();
  gripPivot.name = 'RightGripSocket';
  gripPivot.position.set(0, 0, 0);
  root.add(gripPivot);

  const buttstockShoulderAnchor = new THREE.Object3D();
  buttstockShoulderAnchor.name = 'ButtstockShoulderAnchor';
  buttstockShoulderAnchor.position.set(
    AK47_RIFLE_DIMENSIONS.shoulderAnchor.x,
    AK47_RIFLE_DIMENSIONS.shoulderAnchor.y,
    AK47_RIFLE_DIMENSIONS.shoulderAnchor.z
  );
  root.add(buttstockShoulderAnchor);

  const leftHandSupportGrip = new THREE.Object3D();
  leftHandSupportGrip.name = 'LeftHandSupportGrip';
  leftHandSupportGrip.position.set(
    AK47_RIFLE_DIMENSIONS.leftHandSupportGrip.x,
    AK47_RIFLE_DIMENSIONS.leftHandSupportGrip.y,
    AK47_RIFLE_DIMENSIONS.leftHandSupportGrip.z
  );
  root.add(leftHandSupportGrip);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'muzzlePoint';
  muzzlePoint.position.set(
    AK47_RIFLE_DIMENSIONS.muzzlePoint.x,
    AK47_RIFLE_DIMENSIONS.muzzlePoint.y,
    AK47_RIFLE_DIMENSIONS.muzzlePoint.z
  );
  root.add(muzzlePoint);

  const ejectionPoint = new THREE.Object3D();
  ejectionPoint.name = 'ejectionPoint';
  ejectionPoint.position.set(
    AK47_RIFLE_DIMENSIONS.ejectionPoint.x,
    AK47_RIFLE_DIMENSIONS.ejectionPoint.y,
    AK47_RIFLE_DIMENSIONS.ejectionPoint.z
  );
  root.add(ejectionPoint);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
    obj.userData.ignoreRaycast = true;
  });

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    gripPivot,
    buttstockShoulderAnchor,
    leftHandSupportGrip,
    muzzlePoint,
    ejectionPoint,
    boltGroup,
    magGroup,
    topRailY: AK47_RIFLE_DIMENSIONS.topRailY,
    topRailZ: AK47_RIFLE_DIMENSIONS.topRailZ,
    dispose,
  };
}
