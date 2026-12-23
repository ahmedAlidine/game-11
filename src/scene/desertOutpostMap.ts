import * as THREE from 'three';
import {
  Aabb3,
  DesertTruckState,
  SECONDARY_COOKOFF_DELAY_SEC,
  WalkableSlab,
  computeBlastDamage,
} from './desertOutpostMath';
import {
  ClayHouseCollider,
  ClayHouseRayHit,
} from './clayHousesMath';
import { buildIraqiVillageMap } from './iraqiVillageMap';
import { iraqiVillageHeightAt } from './iraqiVillageMath';

export interface DesertTruckVisual {
  state: DesertTruckState;
  group: THREE.Group;
  bodyMeshes: THREE.Mesh[];
  dronesRackGroup: THREE.Group;
  colliderAabb: Aabb3;
}

export interface DesertOutpostMapHandle {
  root: THREE.Group;
  colliders: Aabb3[];
  houseColliders: ClayHouseCollider[];
  walkableSlabs: WalkableSlab[];
  trucks: DesertTruckVisual[];
  queryColliders: (x: number, z: number, range: number) => Aabb3[];
  queryClayHouses: (x: number, z: number, range?: number) => ClayHouseCollider[];
  slidePlayerClayHouses: (
    x: number,
    z: number,
    footY: number,
    radius?: number
  ) => { x: number; z: number; collided: boolean };
  raycastClayHouses: (
    p0x: number,
    p0y: number,
    p0z: number,
    p1x: number,
    p1y: number,
    p1z: number
  ) => ClayHouseRayHit | null;
  resetTargets: () => void;
  applyBlastDamage: (
    originX: number,
    originY: number,
    originZ: number
  ) => { destroyedTruckIds: number[]; damagedTruckIds: number[] };
  update: (
    delta: number,
    onSecondaryExplosion: (x: number, y: number, z: number, truckId: number) => void,
    onSpawnSmoke: (x: number, y: number, z: number) => void,
    camX?: number,
    camZ?: number
  ) => void;
  dispose: () => void;
}

/**
 * Builds a lightweight target pickup/drone truck (castShadow=false, matte military olive).
 */
function buildTargetTruck(
  id: number,
  x: number,
  z: number,
  yaw: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): DesertTruckVisual {
  const y = Math.max(0, iraqiVillageHeightAt(x, z));
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x6e6a4f,
    roughness: 0.9,
    metalness: 0.08,
    envMapIntensity: 0.05,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a28,
    roughness: 0.92,
    metalness: 0.05,
    envMapIntensity: 0.0,
  });
  mats.push(bodyMat, darkMat);

  const chassisGeo = new THREE.BoxGeometry(2.3, 1.0, 5.2);
  const cabGeo = new THREE.BoxGeometry(2.2, 1.15, 1.85);
  const rackGeo = new THREE.BoxGeometry(1.6, 0.75, 2.0);
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 10);
  wheelGeo.rotateZ(Math.PI * 0.5);
  geos.push(chassisGeo, cabGeo, rackGeo, wheelGeo);

  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.set(0, 0.85, 0);
  const cab = new THREE.Mesh(cabGeo, bodyMat);
  cab.position.set(0, 1.85, 1.1);
  chassis.castShadow = false;
  chassis.receiveShadow = false;
  cab.castShadow = false;
  cab.receiveShadow = false;

  const dronesRackGroup = new THREE.Group();
  const rack = new THREE.Mesh(rackGeo, darkMat);
  rack.position.set(0, 1.65, -1.25);
  rack.castShadow = false;
  rack.receiveShadow = false;
  dronesRackGroup.add(rack);

  const wheelOffsets: Array<[number, number]> = [
    [-1.12, 1.55],
    [1.12, 1.55],
    [-1.12, -1.55],
    [1.12, -1.55],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.46, wz);
    w.castShadow = false;
    w.receiveShadow = false;
    group.add(w);
  }

  group.add(chassis, cab, dronesRackGroup);
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  const hx = 1.2 * cos + 2.65 * sin;
  const hz = 1.2 * sin + 2.65 * cos;

  const state: DesertTruckState = {
    id,
    x,
    y,
    z,
    yaw,
    hp: 100,
    maxHp: 100,
    destroyed: false,
    cookOffPending: false,
    cookOffTimer: 0,
    smokeActive: false,
  };

  const colliderAabb: Aabb3 = {
    minX: x - hx,
    maxX: x + hx,
    minY: y,
    maxY: y + 2.5,
    minZ: z - hz,
    maxZ: z + hz,
  };

  return {
    state,
    group,
    bodyMeshes: [chassis, cab],
    dronesRackGroup,
    colliderAabb,
  };
}

/**
 * Builds Map 2: Complete 1000m x 1000m Iraqi Rural Village
 * - Sinusoidal winding dirt roads (8m main / 4.5m alleys) & parallel canals with bridges
 * - 500 unique procedural village houses (L, U, courtyard walls, parapets, tin sheds, doors, windows)
 * - 1,200 date palms rendered in 2 InstancedMesh draw calls
 * - O(1) spatial hash grid collision covering all 500 houses, courtyards & 1,200 palm trunks
 */
export function buildDesertOutpostMap(maxAniso?: number): DesertOutpostMapHandle {
  const village = buildIraqiVillageMap(undefined, maxAniso);
  const root = village.root;
  const { layout } = village;
  const { spatialGrid } = layout;

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  // Place 3 target drone trucks cleanly on the main winding dirt roads
  const trucks: DesertTruckVisual[] = [];
  const mainRoads = layout.roads.filter((r) => r.kind === 'main');
  const truckAnchors = [
    { roadIdx: 0, frac: 0.62 },
    { roadIdx: 1, frac: 0.72 },
    { roadIdx: 2, frac: 0.35 },
  ];
  for (let i = 0; i < truckAnchors.length; i++) {
    const a = truckAnchors[i];
    const r = mainRoads[a.roadIdx % mainRoads.length];
    if (!r || r.samples.length === 0) continue;
    const s = r.samples[Math.floor(r.samples.length * a.frac)];
    const tv = buildTargetTruck(i + 1, s.x, s.z, Math.atan2(s.tx, s.tz), extraGeos, extraMats);
    root.add(tv.group);
    trucks.push(tv);
  }

  // Compatibility view of all 500 house colliders (reports exact count 500 on dataset.clayHouses)
  const houseColliders: ClayHouseCollider[] = layout.houses.map((h) => ({
    x: h.x,
    y: Math.max(0, iraqiVillageHeightAt(h.x, h.z)),
    z: h.z,
    halfW: h.width * 0.5,
    halfD: h.depth * 0.5,
    height: h.height + h.parapetHeight,
    cos: Math.cos(-h.yaw),
    sin: Math.sin(-h.yaw),
  }));

  const walkableSlabs: WalkableSlab[] = layout.walkableSlabs.map((s) => ({
    minX: s.minX,
    maxX: s.maxX,
    minZ: s.minZ,
    maxZ: s.maxZ,
    yStart: s.yStart,
    yEnd: s.yEnd,
    slopeAxis: s.slopeAxis,
  }));

  const truckColliders: Aabb3[] = trucks.map((t) => t.colliderAabb);

  const queryColliders = (x: number, z: number, range: number): Aabb3[] => {
    const out = spatialGrid.queryAabbs(x, z, range);
    for (let i = 0; i < truckColliders.length; i++) {
      const b = truckColliders[i];
      if (b.maxX >= x - range && b.minX <= x + range && b.maxZ >= z - range && b.minZ <= z + range) {
        out.push(b);
      }
    }
    return out;
  };

  const queryClayHouses = (x: number, z: number, range = 100): ClayHouseCollider[] =>
    spatialGrid.queryObbs(x, z, range).map((o) => ({
      x: o.x,
      y: o.minY,
      z: o.z,
      halfW: o.halfW,
      halfD: o.halfD,
      height: o.maxY - o.minY,
      cos: o.cos,
      sin: o.sin,
    }));

  // O(1) sliding collision against ALL 500 houses (incl. L/U wings & courtyard walls) AND ALL 1,200 palm trunks
  const slidePlayerClayHouses = (x: number, z: number, footY: number, radius = 0.45) =>
    spatialGrid.slideCircle(x, z, footY, radius, 1.78);

  const raycastClayHouses = (
    p0x: number,
    p0y: number,
    p0z: number,
    p1x: number,
    p1y: number,
    p1z: number
  ): ClayHouseRayHit | null => {
    const hit = spatialGrid.raycastSegment(p0x, p0y, p0z, p1x, p1y, p1z);
    if (!hit) return null;
    return {
      t: hit.t,
      x: hit.x,
      y: hit.y,
      z: hit.z,
      house: {
        x: hit.x,
        y: 0,
        z: hit.z,
        halfW: 0.5,
        halfD: 0.5,
        height: 4.0,
        cos: 1,
        sin: 0,
      },
    };
  };

  const charColor = new THREE.Color('#242220');
  const origArmorColor = new THREE.Color(0x6e6a4f);
  let smokeEmitTimer = 0;

  const resetTargets = () => {
    for (let i = 0; i < trucks.length; i++) {
      const tv = trucks[i];
      tv.state.hp = tv.state.maxHp;
      tv.state.destroyed = false;
      tv.state.cookOffPending = false;
      tv.state.cookOffTimer = 0;
      tv.state.smokeActive = false;
      tv.dronesRackGroup.visible = true;
      for (let m = 0; m < tv.bodyMeshes.length; m++) {
        const mat = tv.bodyMeshes[m].material as THREE.MeshStandardMaterial;
        mat.color.copy(origArmorColor);
        mat.roughness = 0.9;
      }
    }
  };

  const applyBlastDamage = (originX: number, originY: number, originZ: number) => {
    const destroyedTruckIds: number[] = [];
    const damagedTruckIds: number[] = [];
    for (let i = 0; i < trucks.length; i++) {
      const tv = trucks[i];
      if (tv.state.destroyed) continue;
      const dist = Math.hypot(tv.state.x - originX, tv.state.y + 1.5 - originY, tv.state.z - originZ);
      const dmg = computeBlastDamage(dist);
      if (dmg <= 0) continue;
      tv.state.hp = Math.max(0, tv.state.hp - dmg);
      damagedTruckIds.push(tv.state.id);
      if (tv.state.hp <= 0) {
        tv.state.destroyed = true;
        tv.state.smokeActive = true;
        tv.state.cookOffPending = true;
        tv.state.cookOffTimer = SECONDARY_COOKOFF_DELAY_SEC;
        tv.dronesRackGroup.visible = false;
        for (let m = 0; m < tv.bodyMeshes.length; m++) {
          const mat = tv.bodyMeshes[m].material as THREE.MeshStandardMaterial;
          mat.color.copy(charColor);
          mat.roughness = 0.98;
        }
        destroyedTruckIds.push(tv.state.id);
      }
    }
    return { destroyedTruckIds, damagedTruckIds };
  };

  let foliageElapsed = 0;
  const update = (
    delta: number,
    onSecondaryExplosion: (x: number, y: number, z: number, truckId: number) => void,
    onSpawnSmoke: (x: number, y: number, z: number) => void,
    camX?: number,
    camZ?: number
  ) => {
    foliageElapsed += delta;
    village.update(foliageElapsed, camX, camZ);

    smokeEmitTimer += delta;
    const emitSmokeNow = smokeEmitTimer >= 0.16;
    if (emitSmokeNow) smokeEmitTimer = 0;

    for (let i = 0; i < trucks.length; i++) {
      const tv = trucks[i];
      if (tv.state.cookOffPending) {
        tv.state.cookOffTimer -= delta;
        if (tv.state.cookOffTimer <= 0) {
          tv.state.cookOffPending = false;
          onSecondaryExplosion(tv.state.x, tv.state.y + 2.0, tv.state.z, tv.state.id);
        }
      }
      if (tv.state.smokeActive && emitSmokeNow) {
        onSpawnSmoke(tv.state.x, tv.state.y + 1.9, tv.state.z);
      }
    }
  };

  const dispose = () => {
    village.dispose();
    extraGeos.forEach((g) => g.dispose());
    extraMats.forEach((m) => m.dispose());
  };

  return {
    root,
    colliders: truckColliders,
    houseColliders,
    walkableSlabs,
    trucks,
    queryColliders,
    queryClayHouses,
    slidePlayerClayHouses,
    raycastClayHouses,
    resetTargets,
    applyBlastDamage,
    update,
    dispose,
  };
}
