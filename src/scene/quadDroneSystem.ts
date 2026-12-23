import * as THREE from 'three';
import {
  AttackDroneCloneHandle,
  cloneAttackDroneInstance,
  loadAttackDroneTemplate,
} from './hostedAirAssets';

export interface QuadcopterMeshHandle {
  root: THREE.Group;
  rotors: THREE.Object3D[];
  rpgNoseMount: THREE.Group;
  getFpvCameraOffset: () => { forward: number; up: number };
  spinRotors: (delta: number, throttleNorm: number) => void;
  dispose: () => void;
}

/**
 * Composite 4-rotor tactical FPV quadcopter drone with mounted dark olive-green RPG warhead nosecone.
 */
export function createQuadcopterDroneMesh(): QuadcopterMeshHandle {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = 'quadcopter_fpv_drone';

  // Procedural fallback stays visible only until the hosted GLB quadcopter finishes loading
  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = 'quadcopter_fallback_procedural';
  root.add(fallbackGroup);

  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.52,
      metalness: 0.45,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4238,
      roughness: 0.72,
      metalness: 0.15,
    })
  );
  const propMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15181c,
      roughness: 0.45,
      metalness: 0.25,
    })
  );
  const rpgOliveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3d4a2f,
      roughness: 0.62,
      metalness: 0.28,
    })
  );
  const rpgTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x72786a,
      roughness: 0.38,
      metalness: 0.55,
    })
  );
  const ledMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00ff66,
    })
  );

  // Central carbon chassis deck
  const body = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.3)),
    frameMat
  );
  fallbackGroup.add(body);

  // Battery pack strapped on top
  const battery = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.065, 0.2)),
    accentMat
  );
  battery.position.set(0, 0.072, 0.01);
  fallbackGroup.add(battery);

  // Front green FPV status LED
  const led = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.018, 6, 6)),
    ledMat
  );
  led.position.set(0, 0.02, -0.16);
  fallbackGroup.add(led);

  // 4 diagonal arms + motor bells + spinning dual-blade rotors
  const rotors: THREE.Object3D[] = [];
  const armGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.024, 0.42));
  const motorGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.048, 10));
  const bladeGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.008, 0.032));

  const corners: Array<[number, number]> = [
    [-0.22, -0.22],
    [0.22, -0.22],
    [-0.22, 0.22],
    [0.22, 0.22],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz] = corners[i];
    const arm = new THREE.Mesh(armGeo, frameMat);
    arm.position.set(cx * 0.5, 0.0, cz * 0.5);
    arm.rotation.y = Math.atan2(cx, cz);
    fallbackGroup.add(arm);

    const motor = new THREE.Mesh(motorGeo, accentMat);
    motor.position.set(cx, 0.03, cz);
    fallbackGroup.add(motor);

    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(cx, 0.062, cz);
    const b1 = new THREE.Mesh(bladeGeo, propMat);
    const b2 = new THREE.Mesh(bladeGeo, propMat);
    b2.rotation.y = Math.PI * 0.5;
    rotorPivot.add(b1, b2);
    fallbackGroup.add(rotorPivot);
    rotors.push(rotorPivot);
  }

  // Dark olive-green RPG warhead slung underneath the fuselage
  const rpgGroup = new THREE.Group();
  rpgGroup.position.set(0, -0.09, -0.04);
  const warheadBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.052, 0.04, 0.28, 12)),
    rpgOliveMat
  );
  warheadBody.rotation.x = Math.PI * 0.5;
  const warheadCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.052, 0.16, 12)),
    rpgOliveMat
  );
  warheadCone.rotation.x = -Math.PI * 0.5;
  warheadCone.position.set(0, 0, -0.22);
  const fuse = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.08, 8)),
    rpgTipMat
  );
  fuse.rotation.x = Math.PI * 0.5;
  fuse.position.set(0, 0, -0.32);
  rpgGroup.add(warheadBody, warheadCone, fuse);
  fallbackGroup.add(rpgGroup);

  // Camera-mounted RPG nosecone overlay (attached to camera bottom-center while in FPV!)
  const rpgNoseMount = new THREE.Group();
  rpgNoseMount.name = 'quad_drone_fpv_rpg_nose';
  rpgNoseMount.visible = false;
  const fpvCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.095, 0.42, 14)),
    rpgOliveMat
  );
  fpvCone.rotation.x = -Math.PI * 0.46;
  fpvCone.position.set(0, -0.27, -0.58);
  const fpvBand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.096, 0.098, 0.06, 14)),
    accentMat
  );
  fpvBand.rotation.x = -Math.PI * 0.46;
  fpvBand.position.set(0, -0.30, -0.44);
  const fpvTip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.022, 0.09, 8)),
    rpgTipMat
  );
  fpvTip.rotation.x = -Math.PI * 0.46;
  fpvTip.position.set(0, -0.24, -0.78);
  rpgNoseMount.add(fpvCone, fpvBand, fpvTip);

  // Swap in the hosted realistic GLB quadcopter drone (درون هجومي .glb) from shared cache
  const HOSTED_DRONE_SCALE = 0.55;
  let hostedHandle: AttackDroneCloneHandle | null = null;
  let disposed = false;
  let fpvForwardOffset = 0.36;
  let fpvHeightOffset = 0.08;

  loadAttackDroneTemplate()
    .then((tpl) => {
      if (disposed || !tpl) return;
      const cloned = cloneAttackDroneInstance(tpl);
      cloned.group.scale.setScalar(HOSTED_DRONE_SCALE);
      hostedHandle = cloned;
      root.add(cloned.group);
      fallbackGroup.visible = false;
      fpvForwardOffset = Math.max(0.45, -cloned.fpvMountPos.z * HOSTED_DRONE_SCALE + 0.08);
      fpvHeightOffset = Math.max(0.06, cloned.fpvMountPos.y * HOSTED_DRONE_SCALE + 0.04);
    })
    .catch(() => {
      // Keep procedural fallback visible on offline/network error
    });

  const spinRotors = (delta: number, throttleNorm: number) => {
    const speedRadSec = 28 + throttleNorm * 40;
    if (hostedHandle) {
      hostedHandle.spinRotors(delta, speedRadSec);
      return;
    }
    const speed = speedRadSec * delta;
    for (let i = 0; i < rotors.length; i++) {
      rotors[i].rotation.y += i % 2 === 0 ? speed : -speed;
    }
  };

  return {
    root,
    rotors,
    rpgNoseMount,
    getFpvCameraOffset: () => ({ forward: fpvForwardOffset, up: fpvHeightOffset }),
    spinRotors,
    dispose: () => {
      disposed = true;
      if (hostedHandle) {
        root.remove(hostedHandle.group);
        hostedHandle.dispose();
        hostedHandle = null;
      }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Small tactical drone controller tablet held in the soldier's hand when isDroneActive === true.
 */
export function createDroneTabletMesh(): { group: THREE.Group; dispose: () => void } {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const group = new THREE.Group();
  group.name = 'soldier_drone_controller_tablet';

  const bodyGeo = new THREE.BoxGeometry(0.24, 0.16, 0.024);
  const screenGeo = new THREE.PlaneGeometry(0.19, 0.12);
  const antGeo = new THREE.CylinderGeometry(0.004, 0.005, 0.12, 6);
  geos.push(bodyGeo, screenGeo, antGeo);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x202428,
    roughness: 0.55,
    metalness: 0.3,
  });
  const screenMat = new THREE.MeshBasicMaterial({
    color: 0x0b3a22,
  });
  mats.push(bodyMat, screenMat);

  const chassis = new THREE.Mesh(bodyGeo, bodyMat);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.013;
  const antL = new THREE.Mesh(antGeo, bodyMat);
  antL.position.set(-0.07, 0.13, 0);
  const antR = new THREE.Mesh(antGeo, bodyMat);
  antR.position.set(0.07, 0.13, 0);
  group.add(chassis, screen, antL, antR);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

interface DebrisParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  scale: number;
}

/**
 * Zero-GC pooled explosion FX system:
 * - #FF6600 expanding flash sphere + PointLight pulse
 * - 30 shrapnel & dust debris cubes with gravity & bounce
 * - Rising black smoke plume puffs for destroyed drone-launcher trucks
 */
export class QuadExplosionFxPool {
  public readonly root = new THREE.Group();
  private readonly flashMesh: THREE.Mesh;
  private readonly flashMat: THREE.MeshBasicMaterial;
  private readonly flashLight: THREE.PointLight;
  private flashTimer = 0;

  private readonly debrisInst: THREE.InstancedMesh;
  private readonly debrisPool: DebrisParticle[] = [];
  private debrisCursor = 0;
  private readonly MAX_DEBRIS = 90; // Supports 3 simultaneous 30-piece explosions

  private readonly smokeInst: THREE.InstancedMesh;
  private readonly smokePool: SmokePuff[] = [];
  private smokeCursor = 0;
  private readonly MAX_SMOKE = 80;

  private readonly _dummy = new THREE.Object3D();

  constructor() {
    this.root.name = 'quad_drone_explosion_fx';

    const flashGeo = new THREE.SphereGeometry(1, 14, 10);
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.flashMesh = new THREE.Mesh(flashGeo, this.flashMat);
    this.flashMesh.visible = false;
    this.root.add(this.flashMesh);

    this.flashLight = new THREE.PointLight(0xff6600, 0, 42, 2);
    this.flashLight.castShadow = false;
    this.root.add(this.flashLight);

    const debrisGeo = new THREE.BoxGeometry(0.24, 0.18, 0.28);
    const debrisMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, this.MAX_DEBRIS);
    this.debrisInst.frustumCulled = false;
    const tint = new THREE.Color();
    for (let i = 0; i < this.MAX_DEBRIS; i++) {
      this.debrisPool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      this.debrisInst.setMatrixAt(i, this._dummy.matrix);
      // Mix of charred metal & desert dust debris
      tint.setHex(i % 3 === 0 ? 0xff7722 : i % 2 === 0 ? 0x2b2926 : 0xa89272);
      this.debrisInst.setColorAt(i, tint);
    }
    this.debrisInst.instanceMatrix.needsUpdate = true;
    if (this.debrisInst.instanceColor) this.debrisInst.instanceColor.needsUpdate = true;
    this.root.add(this.debrisInst);

    const smokeGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const smokeMat = new THREE.MeshLambertMaterial({
      color: 0x1c1b19,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, this.MAX_SMOKE);
    this.smokeInst.frustumCulled = false;
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      this.smokePool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      this.smokeInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.smokeInst.instanceMatrix.needsUpdate = true;
    this.root.add(this.smokeInst);
  }

  public spawnExplosion(x: number, y: number, z: number, scale = 1): void {
    this.flashMesh.position.set(x, y, z);
    this.flashMesh.scale.setScalar(1.2 * scale);
    this.flashMesh.visible = true;
    this.flashMat.opacity = 0.95;
    this.flashLight.position.set(x, y + 0.8, z);
    this.flashLight.intensity = 18 * scale;
    this.flashTimer = 0.34;

    // 30 flying shrapnel & dust pieces with gravity
    for (let n = 0; n < 30; n++) {
      const p = this.debrisPool[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % this.MAX_DEBRIS;
      const angle = Math.random() * Math.PI * 2;
      const speed = (6 + Math.random() * 14) * scale;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.5;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = Math.cos(angle) * speed;
      p.vy = (6 + Math.random() * 12) * scale;
      p.vz = Math.sin(angle) * speed;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 12;
      p.vry = (Math.random() - 0.5) * 12;
      p.life = 0;
      p.maxLife = 1.1 + Math.random() * 0.9;
      p.scale = (0.6 + Math.random() * 1.1) * scale;
    }

    // Immediate dark smoke cloud burst
    for (let s = 0; s < 5; s++) {
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 1.4,
        y + 0.5 + s * 0.4,
        z + (Math.random() - 0.5) * 1.4
      );
    }
  }

  public spawnSmoke(x: number, y: number, z: number): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.MAX_SMOKE;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.85;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.85;
    p.vy = 2.6 + Math.random() * 1.8;
    p.life = 0;
    p.maxLife = 2.8 + Math.random() * 1.4;
    p.scale = 0.7 + Math.random() * 0.6;
  }

  public update(delta: number, sampleGroundY: (x: number, z: number) => number): void {
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - delta);
      const t = this.flashTimer / 0.34;
      this.flashMesh.scale.setScalar(1.2 + (1 - t) * 8.5);
      this.flashMat.opacity = t * 0.95;
      this.flashLight.intensity = t * t * 18;
      if (this.flashTimer <= 0) {
        this.flashMesh.visible = false;
      }
    }

    let debrisDirty = false;
    for (let i = 0; i < this.MAX_DEBRIS; i++) {
      const p = this.debrisPool[i];
      if (!p.active) continue;
      debrisDirty = true;
      p.life += delta;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.position.set(0, -999, 0);
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.debrisInst.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vy -= 21 * delta;
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      p.z += p.vz * delta;
      const gy = sampleGroundY(p.x, p.z) + 0.1;
      if (p.y < gy) {
        p.y = gy;
        p.vy = Math.abs(p.vy) * 0.34;
        p.vx *= 0.62;
        p.vz *= 0.62;
      }
      p.rx += p.vrx * delta;
      p.ry += p.vry * delta;
      const shrink = Math.max(0.05, 1 - p.life / p.maxLife);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.rx, p.ry, 0);
      this._dummy.scale.setScalar(p.scale * shrink);
      this._dummy.updateMatrix();
      this.debrisInst.setMatrixAt(i, this._dummy.matrix);
    }
    if (debrisDirty) {
      this.debrisInst.instanceMatrix.needsUpdate = true;
    }

    let smokeDirty = false;
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      smokeDirty = true;
      p.life += delta;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.position.set(0, -999, 0);
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.smokeInst.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.y += p.vy * delta;
      p.x += Math.sin(p.life * 2 + i) * 0.35 * delta;
      const progress = p.life / p.maxLife;
      const sc = p.scale * (0.8 + progress * 2.8) * (progress > 0.78 ? (1 - progress) / 0.22 : 1);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(0, i * 0.7 + p.life * 0.4, 0);
      this._dummy.scale.setScalar(Math.max(0.001, sc));
      this._dummy.updateMatrix();
      this.smokeInst.setMatrixAt(i, this._dummy.matrix);
    }
    if (smokeDirty) {
      this.smokeInst.instanceMatrix.needsUpdate = true;
    }
  }

  public clearAll(): void {
    this.flashTimer = 0;
    this.flashMesh.visible = false;
    this.flashLight.intensity = 0;
    for (let i = 0; i < this.MAX_DEBRIS; i++) {
      this.debrisPool[i].active = false;
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      this.debrisInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.debrisInst.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.MAX_SMOKE; i++) {
      this.smokePool[i].active = false;
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      this.smokeInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.smokeInst.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.flashMesh.geometry.dispose();
    this.flashMat.dispose();
    this.debrisInst.geometry.dispose();
    (this.debrisInst.material as THREE.Material).dispose();
    this.smokeInst.geometry.dispose();
    (this.smokeInst.material as THREE.Material).dispose();
  }
}
