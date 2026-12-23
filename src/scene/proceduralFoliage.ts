import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * 100% Procedural Iraqi Date Palms & Desert/Urban Trees.
 * Replaces all external palm & tree GLB downloads (`palm_tree_realistic.glb`,
 * `realistic_tree.glb`, `tree_low_poly_lowpoly.glb`) with lightweight,
 * mobile-friendly, photorealistic procedural assets normalized to:
 *   - Total height: 1.0 unit (scaled by `placement.heightM` at instancing time)
 *   - Grounded base: y = 0
 *   - Trunk center: (x = 0, z = 0)
 *
 * All textures are crisp procedural CanvasTextures with opaque bark (`isBark: true`)
 * and alpha-cutout foliage (`alphaTest: 0.45`, zero transparent overdraw).
 */

export interface ProceduralSpeciesPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  isBark: boolean;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createPalmBarkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rand = makeSeededRand(40411);

  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, w, h);

  // Horizontal fibrous rings + classic Iraqi date-palm diamond leaf-scar pattern
  const rows = 16;
  const cols = 10;
  const cellH = h / rows;
  const cellW = w / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = r * cellH;
    const offset = (r % 2) * cellW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const cx = col * cellW + offset;
      const shade = 0.78 + rand() * 0.36;
      const dr = Math.round(98 * shade);
      const dg = Math.round(74 * shade);
      const db = Math.round(52 * shade);
      ctx.fillStyle = `rgb(${dr},${dg},${db})`;
      ctx.beginPath();
      ctx.moveTo(cx, y0 + 2);
      ctx.lineTo(cx + cellW * 0.48, y0 + cellH * 0.52);
      ctx.lineTo(cx, y0 + cellH - 1);
      ctx.lineTo(cx - cellW * 0.48, y0 + cellH * 0.52);
      ctx.closePath();
      ctx.fill();

      // Sun-bleached upper ridge of each leaf scar
      ctx.strokeStyle = `rgba(176, 146, 108, ${0.28 + rand() * 0.2})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - cellW * 0.44, y0 + cellH * 0.52);
      ctx.lineTo(cx, y0 + 2.5);
      ctx.lineTo(cx + cellW * 0.44, y0 + cellH * 0.52);
      ctx.stroke();

      // Dark fibrous crease below scar
      ctx.strokeStyle = 'rgba(34, 24, 16, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - cellW * 0.45, y0 + cellH * 0.56);
      ctx.lineTo(cx, y0 + cellH - 1);
      ctx.lineTo(cx + cellW * 0.45, y0 + cellH * 0.56);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.needsUpdate = true;
  return tex;
}

function createPalmFrondTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  const rand = makeSeededRand(99107);

  // Central woody rachis spine tapering toward tip (v = 0 at base -> bottom of canvas, v = 1 at tip -> top)
  ctx.strokeStyle = '#736c3e';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 18);
  ctx.stroke();

  // Crisp feathered pinnate leaflets radiating left & right along rachis
  const pairs = 28;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0=base, 1=tip
    const y = h - 18 - t * (h - 46);
    // Natural frond envelope: narrow near base, wide mid-frond, pointed tip
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const bladeLen = 22 + env * 96;
    const bladeW = 6.5 + env * 5.2;

    for (const side of [-1, 1]) {
      const shade = 0.76 + rand() * 0.34 + t * 0.14;
      const r = Math.min(255, Math.round(74 * shade));
      const g = Math.min(255, Math.round(108 * shade));
      const b = Math.min(255, Math.round(48 * shade));
      const tipR = Math.min(255, Math.round(122 * shade));
      const tipG = Math.min(255, Math.round(146 * shade));
      const tipB = Math.min(255, Math.round(66 * shade));

      const angleOffset = (rand() - 0.5) * 8;
      const tx = w * 0.5 + side * bladeLen;
      const ty = y - 24 - bladeLen * 0.28 + angleOffset;
      const mx = w * 0.5 + side * bladeLen * 0.55;
      const my = y - 10 - bladeLen * 0.12;

      if (typeof ctx.createLinearGradient === 'function') {
        const grad = ctx.createLinearGradient(w * 0.5, y, tx, ty);
        grad.addColorStop(0, `rgb(${Math.round(r * 0.78)},${Math.round(g * 0.8)},${Math.round(b * 0.75)})`);
        grad.addColorStop(0.55, `rgb(${r},${g},${b})`);
        grad.addColorStop(1, `rgb(${tipR},${tipG},${tipB})`);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y + bladeW * 0.45);
      ctx.quadraticCurveTo(mx, my + bladeW * 0.65, tx, ty);
      ctx.quadraticCurveTo(mx, my - bladeW * 0.45, w * 0.5, y - bladeW * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Terminal spear leaflet
  ctx.fillStyle = '#7ea04a';
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 5, 34);
  ctx.lineTo(w * 0.5, 2);
  ctx.lineTo(w * 0.5 + 5, 34);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTreeBarkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rand = makeSeededRand(77213);

  ctx.fillStyle = '#5a4a3a';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const lw = 2 + rand() * 5;
    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(42, 32, 24, ${0.3 + rand() * 0.35})`
        : `rgba(128, 110, 88, ${0.18 + rand() * 0.25})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 24) {
      ctx.lineTo(x + Math.sin(y * 0.04 + i) * 6, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.needsUpdate = true;
  return tex;
}

function createLeafSprayTexture(seed: number, hueShift: 'olive' | 'lush' | 'sage'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  const rand = makeSeededRand(seed);

  // Subtle interior twigs connecting leaf clusters
  ctx.strokeStyle = 'rgba(72, 56, 40, 0.85)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    ctx.beginPath();
    ctx.moveTo(128, 148);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang) * 40,
      132 + Math.sin(ang) * 35,
      128 + Math.cos(ang) * 86,
      124 + Math.sin(ang) * 76
    );
    ctx.stroke();
  }

  // Dense airy oval leaf spray with sunlit tops and sky gaps around edges
  const baseRGB =
    hueShift === 'olive'
      ? [78, 102, 50]
      : hueShift === 'sage'
        ? [88, 108, 66]
        : [64, 104, 44];

  for (let i = 0; i < 180; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.65) * 98;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad * 0.92;
    const light = Math.max(0.58, Math.min(1.22, 1.12 - (ly - 40) / 240));
    const r = Math.min(255, Math.round((baseRGB[0] + rand() * 34) * light));
    const g = Math.min(255, Math.round((baseRGB[1] + rand() * 40) * light));
    const b = Math.min(255, Math.round((baseRGB[2] + rand() * 24) * light));
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12 + rand() * 11, 6 + rand() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function toNonIndexedClean(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  // Ensure uv attribute exists on all merged parts
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Remove extraneous attributes that could block mergeGeometries
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map(toNonIndexedClean);
  const merged = mergeGeometries(clean, false);
  clean.forEach((c) => c.dispose());
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('Procedural foliage mergeGeometries failed');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function normalizePartsToUnitHeight(parts: ProceduralSpeciesPart[]): ProceduralSpeciesPart[] {
  const combined = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    if (p.geometry.boundingBox) combined.union(p.geometry.boundingBox);
  }
  const h = Math.max(0.001, combined.max.y - combined.min.y);
  const invH = 1 / h;
  const shiftY = -combined.min.y;
  for (const p of parts) {
    p.geometry.translate(0, shiftY, 0);
    p.geometry.scale(invH, invH, invH);
    p.geometry.computeBoundingBox();
    p.geometry.computeBoundingSphere();
  }
  return parts;
}

function addBranchCyl(
  parts: THREE.BufferGeometry[],
  start: THREE.Vector3,
  end: THREE.Vector3,
  rBottom: number,
  rTop: number,
  segs = 6
) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(rTop, rBottom, len, segs, 1, false);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  parts.push(g);
}

function addCanopyCluster(
  parts: THREE.BufferGeometry[],
  center: THREE.Vector3,
  radius: number,
  heightScale: number,
  planes: number,
  rand: () => number
) {
  for (let i = 0; i < planes; i++) {
    const w = radius * 2.0 * (0.9 + rand() * 0.2);
    const h = radius * 2.0 * heightScale * (0.9 + rand() * 0.2);
    const p = new THREE.PlaneGeometry(w, h, 2, 2);
    // Gentle dome camber so cards look volumetric from any angle including top-down
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      const dist = Math.hypot(px / Math.max(0.01, w * 0.5), py / Math.max(0.01, h * 0.5));
      pos.setZ(v, -dist * dist * radius * 0.28);
    }
    p.rotateX((rand() - 0.5) * 0.55);
    p.rotateY((i / planes) * Math.PI + (rand() - 0.5) * 0.35);
    p.translate(
      center.x + (rand() - 0.5) * radius * 0.22,
      center.y + (rand() - 0.5) * radius * 0.16,
      center.z + (rand() - 0.5) * radius * 0.22
    );
    p.computeVertexNormals();
    parts.push(p);
  }
}

/**
 * Builds an authentic Iraqi Date Palm (2 parts: opaque ringed curved trunk + hanging
 * golden date stalks, and alpha-cutout multi-tier feathered frond crown).
 */
export function buildProceduralPalmParts(): ProceduralSpeciesPart[] {
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];

  // 1) Ringed curved tapered palm trunk (base y=0 -> crown heart y=0.79)
  const trunkGeo = new THREE.CylinderGeometry(0.021, 0.036, 0.80, 9, 10, false);
  trunkGeo.translate(0, 0.40, 0);
  const pos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / 0.80;
    const bendX = Math.sin(t * Math.PI * 0.72) * 0.026;
    const bendZ = Math.sin(t * Math.PI * 0.5) * 0.012;
    const flare = t < 0.09 ? 1 + (0.09 - t) * 4.5 : 1;
    const ring = 1 + Math.sin(t * 58) * 0.075;
    pos.setX(i, pos.getX(i) * ring * flare + bendX);
    pos.setZ(i, pos.getZ(i) * ring * flare + bendZ);
  }
  trunkGeo.computeVertexNormals();
  trunkParts.push(trunkGeo);

  // Crown heart bulb (where fronds emerge at top of curved trunk)
  const topX = Math.sin(Math.PI * 0.72) * 0.026;
  const topZ = Math.sin(Math.PI * 0.5) * 0.012;
  const heart = new THREE.SphereGeometry(0.036, 8, 6);
  heart.scale(1.0, 1.35, 1.0);
  heart.translate(topX, 0.79, topZ);
  trunkParts.push(heart);

  // 4 hanging golden-amber date bunches tucked beneath the crown
  for (let d = 0; d < 4; d++) {
    const ang = (d / 4) * Math.PI * 2 + 0.4;
    const bx = topX + Math.cos(ang) * 0.044;
    const bz = topZ + Math.sin(ang) * 0.044;
    const bunch = new THREE.ConeGeometry(0.024, 0.088, 6);
    bunch.rotateX(Math.PI);
    bunch.translate(bx, 0.715, bz);
    trunkParts.push(bunch);
  }

  // 2) Multi-tier arched feathered frond crown (22 lush Iraqi date-palm fronds)
  const tiers = [
    { count: 6, pitch: 0.78, droop: 0.21, len: 0.24, w: 0.125, yOff: 0.815 }, // upright new crown
    { count: 9, pitch: 0.32, droop: 0.30, len: 0.34, w: 0.155, yOff: 0.795 }, // sweeping main canopy
    { count: 7, pitch: -0.14, droop: 0.34, len: 0.31, w: 0.14, yOff: 0.77 },  // lower drooping skirt
  ];
  const segs = 5;
  tiers.forEach((tier, ti) => {
    for (let f = 0; f < tier.count; f++) {
      const yaw = (f / tier.count) * Math.PI * 2 + ti * 0.48;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const rx = -sy;
      const rz = cy;

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let s = 0; s <= segs; s++) {
        const u = s / segs; // 0=base -> 1=tip
        const reach = u * tier.len;
        const y = tier.yOff + Math.sin(tier.pitch) * reach - u * u * tier.droop;
        const halfW = tier.w * 0.52;
        const vFold = -0.012 * (1 - u * 0.35);
        const cx = topX + cy * reach;
        const cz = topZ + sy * reach;

        // 3 vertices per cross-section for authentic V-folded leaflet arch
        positions.push(cx - rx * halfW, y + vFold, cz - rz * halfW);
        positions.push(cx, y + 0.008, cz);
        positions.push(cx + rx * halfW, y + vFold, cz + rz * halfW);
        uvs.push(0, u, 0.5, u, 1, u);
      }
      for (let s = 0; s < segs; s++) {
        const a = s * 3;
        const b = (s + 1) * 3;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
        indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
      }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      fg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      fg.setIndex(indices);
      fg.computeVertexNormals();
      crownParts.push(fg);
    }
  });

  const barkTex = createPalmBarkTexture();
  const frondTex = createPalmFrondTexture();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex ?? undefined,
    color: new THREE.Color('#d8c4a8'),
    roughness: 0.92,
    metalness: 0.02,
  });
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex ?? undefined,
    color: new THREE.Color('#ffffff'),
    roughness: 0.78,
    metalness: 0.02,
  });

  return normalizePartsToUnitHeight([
    { geometry: safeMerge(trunkParts), material: trunkMat, isBark: true },
    { geometry: safeMerge(crownParts), material: frondMat, isBark: false },
  ]);
}

/**
 * Builds a realistic multi-mesh broadleaf riverside tree matching `realistic_tree.glb`
 * (branching bark trunk + roots + airy layered alpha-cutout leaf-spray clusters).
 */
export function buildProceduralRealisticTreeParts(): ProceduralSpeciesPart[] {
  const barkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const rand = makeSeededRand(55021);

  // Main curved bole
  const base = new THREE.Vector3(0, 0, 0);
  const mid = new THREE.Vector3(0.015, 0.24, -0.01);
  const fork = new THREE.Vector3(-0.008, 0.42, 0.012);
  addBranchCyl(barkParts, base, mid, 0.056, 0.04, 7);
  addBranchCyl(barkParts, mid, fork, 0.04, 0.03, 7);

  // 4 flared surface roots
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + 0.35;
    addBranchCyl(
      barkParts,
      new THREE.Vector3(Math.cos(ang) * 0.095, -0.01, Math.sin(ang) * 0.095),
      new THREE.Vector3(Math.cos(ang) * 0.022, 0.12, Math.sin(ang) * 0.022),
      0.026,
      0.018,
      5
    );
  }

  // 5 spreading primary limbs + airy leaf-spray clusters at tips
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + rand() * 0.28;
    const reach = 0.16 + rand() * 0.06;
    const limbEnd = new THREE.Vector3(
      fork.x + Math.cos(ang) * reach,
      0.66 + rand() * 0.11,
      fork.z + Math.sin(ang) * reach
    );
    addBranchCyl(barkParts, fork, limbEnd, 0.024, 0.012, 6);
    addCanopyCluster(leafParts, limbEnd, 0.19 + rand() * 0.04, 0.85, 3, rand);

    // Secondary twig branching slightly higher & outward
    const ang2 = ang + (rand() > 0.5 ? 0.5 : -0.5);
    const twigEnd = new THREE.Vector3(
      limbEnd.x + Math.cos(ang2) * 0.09,
      limbEnd.y + 0.11 + rand() * 0.05,
      limbEnd.z + Math.sin(ang2) * 0.09
    );
    addBranchCyl(barkParts, limbEnd, twigEnd, 0.012, 0.006, 5);
    addCanopyCluster(leafParts, twigEnd, 0.16 + rand() * 0.03, 0.82, 3, rand);
  }

  // High central leader crown
  const apex = new THREE.Vector3(0.0, 0.82, 0.0);
  addBranchCyl(barkParts, fork, apex, 0.022, 0.008, 6);
  addCanopyCluster(leafParts, apex, 0.21, 0.85, 4, rand);

  const barkTex = createTreeBarkTexture();
  const leafTex = createLeafSprayTexture(31337, 'lush');

  return normalizePartsToUnitHeight([
    {
      geometry: safeMerge(barkParts),
      material: new THREE.MeshStandardMaterial({
        map: barkTex ?? undefined,
        color: new THREE.Color('#c8b8a2'),
        roughness: 0.94,
        metalness: 0.0,
      }),
      isBark: true,
    },
    {
      geometry: safeMerge(leafParts),
      material: new THREE.MeshStandardMaterial({
        map: leafTex ?? undefined,
        color: new THREE.Color('#ffffff'),
        roughness: 0.82,
        metalness: 0.0,
      }),
      isBark: false,
    },
  ]);
}

/**
 * Builds compact rounded Iraqi olive / citrus desert tree (replaces Tree 1 from `tree_low_poly_lowpoly.glb`).
 */
export function buildProceduralTree1Parts(): ProceduralSpeciesPart[] {
  const barkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const rand = makeSeededRand(18181);

  const fork = new THREE.Vector3(0, 0.34, 0);
  addBranchCyl(barkParts, new THREE.Vector3(0, 0, 0), fork, 0.062, 0.04, 7);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.2;
    const tip = new THREE.Vector3(
      Math.cos(ang) * 0.14,
      0.58 + rand() * 0.08,
      Math.sin(ang) * 0.14
    );
    addBranchCyl(barkParts, fork, tip, 0.028, 0.014, 5);
    addCanopyCluster(leafParts, tip, 0.22, 0.82, 3, rand);
  }
  addCanopyCluster(leafParts, new THREE.Vector3(0, 0.72, 0), 0.25, 0.85, 4, rand);

  const barkTex = createTreeBarkTexture();
  const leafTex = createLeafSprayTexture(80809, 'olive');

  return normalizePartsToUnitHeight([
    {
      geometry: safeMerge(barkParts),
      material: new THREE.MeshStandardMaterial({
        map: barkTex ?? undefined,
        color: new THREE.Color('#bba990'),
        roughness: 0.94,
        metalness: 0.0,
      }),
      isBark: true,
    },
    {
      geometry: safeMerge(leafParts),
      material: new THREE.MeshStandardMaterial({
        map: leafTex ?? undefined,
        color: new THREE.Color('#ffffff'),
        roughness: 0.84,
        metalness: 0.0,
      }),
      isBark: false,
    },
  ]);
}

/**
 * Builds taller narrow columnar riverside poplar/cypress tree (replaces Tree 2 from `tree_low_poly_lowpoly.glb`).
 */
export function buildProceduralTree2Parts(): ProceduralSpeciesPart[] {
  const barkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const rand = makeSeededRand(29293);

  addBranchCyl(barkParts, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.78, 0), 0.044, 0.014, 6);

  const tiers = [
    { y: 0.36, r: 0.17 },
    { y: 0.50, r: 0.19 },
    { y: 0.64, r: 0.165 },
    { y: 0.78, r: 0.135 },
    { y: 0.89, r: 0.095 },
  ];
  for (const t of tiers) {
    addCanopyCluster(leafParts, new THREE.Vector3(0, t.y, 0), t.r, 1.05, 3, rand);
  }

  const barkTex = createTreeBarkTexture();
  const leafTex = createLeafSprayTexture(61613, 'sage');

  return normalizePartsToUnitHeight([
    {
      geometry: safeMerge(barkParts),
      material: new THREE.MeshStandardMaterial({
        map: barkTex ?? undefined,
        color: new THREE.Color('#bfa98f'),
        roughness: 0.94,
        metalness: 0.0,
      }),
      isBark: true,
    },
    {
      geometry: safeMerge(leafParts),
      material: new THREE.MeshStandardMaterial({
        map: leafTex ?? undefined,
        color: new THREE.Color('#ffffff'),
        roughness: 0.84,
        metalness: 0.0,
      }),
      isBark: false,
    },
  ]);
}
