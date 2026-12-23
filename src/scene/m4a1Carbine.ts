import * as THREE from 'three';

/**
 * Freshly redesigned procedural M4A1 Carbine (0.79 m compact SOPMOD Position-1).
 * Preserves exact internal coordinate frame, required sub-assembly names,
 * composite PBR contrast, and soldier grip contracts.
 */
export const M4A1_CARBINE_DIMENSIONS = {
  totalLengthM: 0.79,
  buttstockRearZ: 0.235,
  muzzleTipZ: -0.555,
  boreCenterY: 0.088,
  railTopY: 0.121,
  buttstockShoulderAnchor: { x: 0, y: 0.072, z: 0.23 },
  leftHandSupportGrip: { x: -0.012, y: 0.044, z: -0.25 },
  muzzlePoint: { x: 0, y: 0.088, z: -0.555 },
  ejectionPoint: { x: 0.028, y: 0.092, z: -0.056 },
  magWellCenter: { x: 0, y: 0.026, z: -0.118 },
} as const;

export interface M4A1CarbineRig {
  root: THREE.Group;
  gripPivot: THREE.Object3D;
  buttstockShoulderAnchor: THREE.Object3D;
  leftHandSupportGrip: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  ejectionPoint: THREE.Object3D;
  carryHandleGroup: THREE.Group;
  magGroup: THREE.Group;
  boltGroup: THREE.Group;
  topRailY: number;
  topRailZ: number;
  dispose: () => void;
}

function makeRoundedShape(w: number, h: number, r: number): THREE.Shape {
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

export function createM4A1Carbine(options?: { name?: string }): M4A1CarbineRig {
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

  // Distinct anodized aluminum vs matte polymer PBR finishes (|roughness delta| >= 0.25, metalness rec > grip)
  const anodizedReceiverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x313740, roughness: 0.34, metalness: 0.78 })
  );
  const darkBarrelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.3, metalness: 0.85 })
  );
  const mattePolymerMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.78, metalness: 0.06 })
  );
  const rubberPadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x13161a, roughness: 0.88, metalness: 0.03 })
  );
  const boltCarrierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.24, metalness: 0.9 })
  );
  const railPanelTanMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x766448, roughness: 0.76, metalness: 0.05 })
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
    rx = 0
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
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
    const geo = trackGeo(
      new THREE.ExtrudeGeometry(makeRoundedShape(w, h, bevel), {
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
  root.name = options?.name ?? 'M4A1_Carbine_Redesigned';

  // --- 1. Forged Upper & Lower Receiver ("MainReceiver") ---
  const mainReceiver = new THREE.Group();
  mainReceiver.name = 'MainReceiver';
  addRoundedZ(mainReceiver, 0.036, 0.046, 0.212, 0.005, 0, 0.09, -0.068, anodizedReceiverMat);
  // Lower magwell & brass deflector + forward assist
  addBox(mainReceiver, 0.034, 0.044, 0.072, 0, 0.048, -0.118, anodizedReceiverMat);
  addBox(mainReceiver, 0.012, 0.018, 0.022, 0.022, 0.092, -0.025, anodizedReceiverMat);
  addCylZ(mainReceiver, 0.007, 0.007, 0.034, 8, 0.024, 0.088, 0.004, darkBarrelMat);
  // Full flat-top MIL-STD-1913 Picatinny rail
  addBox(mainReceiver, 0.022, 0.006, 0.2, 0, 0.117, -0.066, anodizedReceiverMat);
  const toothGeo = trackGeo(new THREE.BoxGeometry(0.021, 0.004, 0.007));
  for (let i = 0; i < 12; i++) {
    const t = new THREE.Mesh(toothGeo, darkBarrelMat);
    t.position.set(0, 0.121, 0.022 - i * 0.016);
    mainReceiver.add(t);
  }
  root.add(mainReceiver);

  // --- 2. Detachable Arched Carry Handle ("CarryHandle") ---
  const carryHandleGroup = new THREE.Group();
  carryHandleGroup.name = 'CarryHandle';
  addBox(carryHandleGroup, 0.024, 0.012, 0.15, 0, 0.128, -0.045, anodizedReceiverMat);
  addBox(carryHandleGroup, 0.018, 0.032, 0.022, 0, 0.146, 0.018, anodizedReceiverMat);
  addBox(carryHandleGroup, 0.018, 0.032, 0.022, 0, 0.146, -0.105, anodizedReceiverMat);
  addBox(carryHandleGroup, 0.022, 0.012, 0.15, 0, 0.162, -0.045, anodizedReceiverMat);
  // Dual thumbscrew clamp knobs
  addCylZ(carryHandleGroup, 0.008, 0.008, 0.008, 10, -0.016, 0.128, -0.01, darkBarrelMat);
  addCylZ(carryHandleGroup, 0.008, 0.008, 0.008, 10, -0.016, 0.128, -0.08, darkBarrelMat);
  root.add(carryHandleGroup);

  // --- 3. Collapsible Crane/SOPMOD Buttstock ("Buttstock", rear at +0.235) ---
  const buttstock = new THREE.Group();
  buttstock.name = 'Buttstock';
  addCylZ(buttstock, 0.016, 0.016, 0.19, 12, 0, 0.088, 0.128, anodizedReceiverMat);
  addRoundedZ(buttstock, 0.042, 0.052, 0.135, 0.008, 0, 0.086, 0.155, mattePolymerMat);
  addRoundedZ(buttstock, 0.036, 0.068, 0.115, 0.006, 0, 0.042, 0.17, mattePolymerMat);
  addRoundedZ(buttstock, 0.038, 0.118, 0.02, 0.005, 0, 0.056, 0.225, rubberPadMat);
  root.add(buttstock);

  // --- 4. Matte Polymer Ribbed A2 Pistol Grip ("PistolGrip", encloses (0,0,0)) ---
  const pistolGrip = new THREE.Group();
  pistolGrip.name = 'PistolGrip';
  const gripMesh = addRoundedZ(pistolGrip, 0.028, 0.112, 0.04, 0.005, 0, 0.0, 0.0, mattePolymerMat);
  gripMesh.rotation.x = 0.24;
  // Trigger guard & curved trigger
  addBox(pistolGrip, 0.01, 0.004, 0.056, 0, 0.038, -0.036, anodizedReceiverMat);
  addBox(pistolGrip, 0.004, 0.02, 0.006, 0, 0.05, -0.03, boltCarrierMat, 0.22);
  root.add(pistolGrip);

  // --- 5. KAC Quad-Rail Handguard ("QuadRailHandguard") ---
  const handguard = new THREE.Group();
  handguard.name = 'QuadRailHandguard';
  addRoundedZ(handguard, 0.044, 0.05, 0.172, 0.006, 0, 0.088, -0.258, anodizedReceiverMat);
  // Subtle tan rail covers on left/right panels
  addBox(handguard, 0.006, 0.022, 0.125, -0.024, 0.088, -0.258, railPanelTanMat);
  addBox(handguard, 0.006, 0.022, 0.125, 0.024, 0.088, -0.258, railPanelTanMat);
  // Bottom rail teeth (flush at y=0.056)
  addBox(handguard, 0.02, 0.008, 0.165, 0, 0.06, -0.258, darkBarrelMat);
  root.add(handguard);

  // --- 6. Triangular A-Frame Front Sight Post ("FrontSightPost") ---
  const fsp = new THREE.Group();
  fsp.name = 'FrontSightPost';
  addBox(fsp, 0.018, 0.068, 0.028, 0, 0.114, -0.365, darkBarrelMat);
  addBox(fsp, 0.004, 0.016, 0.014, -0.007, 0.15, -0.365, darkBarrelMat);
  addBox(fsp, 0.004, 0.016, 0.014, 0.007, 0.15, -0.365, darkBarrelMat);
  addBox(fsp, 0.003, 0.014, 0.004, 0, 0.148, -0.365, boltCarrierMat);
  root.add(fsp);

  // --- 7. Stepped M4 Profile Barrel ("Barrel") & A2 Flash Hider ("FlashHider") ---
  const barrel = new THREE.Group();
  barrel.name = 'Barrel';
  addCylZ(barrel, 0.0095, 0.011, 0.34, 12, 0, M4A1_CARBINE_DIMENSIONS.boreCenterY, -0.34, darkBarrelMat);
  root.add(barrel);

  const flashHider = new THREE.Group();
  flashHider.name = 'FlashHider';
  addCylZ(flashHider, 0.012, 0.011, 0.048, 12, 0, M4A1_CARBINE_DIMENSIONS.boreCenterY, -0.531, darkBarrelMat);
  root.add(flashHider);

  // --- 8. Curved 30-rd STANAG Magazine ("Magazine") ---
  const magGroup = new THREE.Group();
  magGroup.name = 'Magazine';
  magGroup.position.set(
    M4A1_CARBINE_DIMENSIONS.magWellCenter.x,
    M4A1_CARBINE_DIMENSIONS.magWellCenter.y,
    M4A1_CARBINE_DIMENSIONS.magWellCenter.z
  );
  addBox(magGroup, 0.023, 0.072, 0.058, 0, -0.032, 0, anodizedReceiverMat, 0.04);
  addBox(magGroup, 0.023, 0.076, 0.058, 0, -0.095, -0.012, anodizedReceiverMat, 0.22);
  addBox(magGroup, 0.025, 0.01, 0.062, 0, -0.132, -0.022, mattePolymerMat, 0.22);
  root.add(magGroup);

  // --- 9. Bolt Carrier & Rear T-Latch Charging Handle ("BoltGroup") ---
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltGroup';
  addBox(boltGroup, 0.016, 0.022, 0.088, 0.012, 0.092, -0.056, boltCarrierMat);
  addBox(boltGroup, 0.038, 0.009, 0.018, 0, 0.114, 0.04, anodizedReceiverMat);
  root.add(boltGroup);

  // --- 10. Rigging Anchors ---
  const gripPivot = new THREE.Object3D();
  gripPivot.name = 'RightHandPrimaryGrip';
  gripPivot.position.set(0, 0, 0);
  root.add(gripPivot);

  const buttstockShoulderAnchor = new THREE.Object3D();
  buttstockShoulderAnchor.name = 'ButtstockShoulderAnchor';
  buttstockShoulderAnchor.position.set(
    M4A1_CARBINE_DIMENSIONS.buttstockShoulderAnchor.x,
    M4A1_CARBINE_DIMENSIONS.buttstockShoulderAnchor.y,
    M4A1_CARBINE_DIMENSIONS.buttstockShoulderAnchor.z
  );
  root.add(buttstockShoulderAnchor);

  const leftHandSupportGrip = new THREE.Object3D();
  leftHandSupportGrip.name = 'LeftHandSupportGrip';
  leftHandSupportGrip.position.set(
    M4A1_CARBINE_DIMENSIONS.leftHandSupportGrip.x,
    M4A1_CARBINE_DIMENSIONS.leftHandSupportGrip.y,
    M4A1_CARBINE_DIMENSIONS.leftHandSupportGrip.z
  );
  root.add(leftHandSupportGrip);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'muzzlePoint';
  muzzlePoint.position.set(
    M4A1_CARBINE_DIMENSIONS.muzzlePoint.x,
    M4A1_CARBINE_DIMENSIONS.muzzlePoint.y,
    M4A1_CARBINE_DIMENSIONS.muzzlePoint.z
  );
  root.add(muzzlePoint);

  const ejectionPoint = new THREE.Object3D();
  ejectionPoint.name = 'ejectionPoint';
  ejectionPoint.position.set(
    M4A1_CARBINE_DIMENSIONS.ejectionPoint.x,
    M4A1_CARBINE_DIMENSIONS.ejectionPoint.y,
    M4A1_CARBINE_DIMENSIONS.ejectionPoint.z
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
  };

  return {
    root,
    gripPivot,
    buttstockShoulderAnchor,
    leftHandSupportGrip,
    muzzlePoint,
    ejectionPoint,
    carryHandleGroup,
    magGroup,
    boltGroup,
    topRailY: M4A1_CARBINE_DIMENSIONS.railTopY,
    topRailZ: -0.055,
    dispose,
  };
}
