import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerSafeGlbTexturePlugin } from './gltfTexturePlugin';
import { fetchAssetBufferSmart } from '../utils/offlineAssetCache';
import { FoliagePlacement, SquadFoliageLayout } from './squadFoliageLayout';
import {
  SpatialChunkBounds,
  computeChunkBoundsXZ,
  groupItemsByGridChunk,
  isChunkWithinCullDistance,
} from './foliageChunkMath';
import {
  buildProceduralPalmParts,
  buildProceduralRealisticTreeParts,
  buildProceduralTree1Parts,
  buildProceduralTree2Parts,
} from './proceduralFoliage';

export const PALM_GLB_PRIMARY_URL =
  'https://cdn.jsdelivr.net/gh/ahmedAlidine/game-assets@main/palm_tree_realistic.glb';
export const PALM_GLB_FALLBACK_URL =
  'https://raw.githubusercontent.com/ahmedAlidine/game-assets/main/palm_tree_realistic.glb';

export const REALISTIC_TREE_GLB_PRIMARY_URL =
  'https://cdn.jsdelivr.net/gh/ahmedAlidine/game-assets@main/realistic_tree.glb';
export const REALISTIC_TREE_GLB_FALLBACK_URL =
  'https://raw.githubusercontent.com/ahmedAlidine/game-assets/main/realistic_tree.glb';

export const TREE_LOWPOLY_GLB_PRIMARY_URL =
  'https://cdn.jsdelivr.net/gh/ahmedAlidine/game-assets@main/tree_low_poly_lowpoly.glb';
export const TREE_LOWPOLY_GLB_FALLBACK_URL =
  'https://raw.githubusercontent.com/ahmedAlidine/game-assets/main/tree_low_poly_lowpoly.glb';

export const FERN1_GLB_PRIMARY_URL =
  'https://cdn.jsdelivr.net/gh/ahmedAlidine/game-assets@main/realistic_hd_common_polypody_fern_2555.glb';
export const FERN1_GLB_FALLBACK_URL =
  'https://raw.githubusercontent.com/ahmedAlidine/game-assets/main/realistic_hd_common_polypody_fern_2555.glb';

export const FERN2_GLB_PRIMARY_URL =
  'https://cdn.jsdelivr.net/gh/ahmedAlidine/game-assets@main/realistic_hd_common_polypody_fern_4355.glb';
export const FERN2_GLB_FALLBACK_URL =
  'https://raw.githubusercontent.com/ahmedAlidine/game-assets/main/realistic_hd_common_polypody_fern_4355.glb';

const PALM_LOCAL_PATH = './assets/models/palm_tree_realistic.glb';
const REALISTIC_TREE_LOCAL_PATH = './assets/models/realistic_tree.glb';
const TREE_LOWPOLY_LOCAL_PATH = './assets/models/tree_low_poly_lowpoly.glb';
const FERN1_LOCAL_PATH = './assets/models/realistic_hd_common_polypody_fern_2555.glb';
const FERN2_LOCAL_PATH = './assets/models/realistic_hd_common_polypody_fern_4355.glb';

interface ExtractedSpeciesAsset {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  isBark?: boolean;
}

const PALM_TINTS = [
  new THREE.Color('#c8d4b0'),
  new THREE.Color('#bdd0a4'),
  new THREE.Color('#b4c89b'),
  new THREE.Color('#cdd3ad'),
] as const;

const TREE_TINTS = [
  new THREE.Color('#c6d6a6'),
  new THREE.Color('#b2c791'),
  new THREE.Color('#a4ba84'),
  new THREE.Color('#cad4a2'),
] as const;

const REALISTIC_LEAF_TINTS = [
  new THREE.Color('#ffffff'),
  new THREE.Color('#eaf3dc'),
  new THREE.Color('#dfeaca'),
  new THREE.Color('#f4f2dd'),
] as const;

const GRASS_TINTS = [
  new THREE.Color('#6f9645'),
  new THREE.Color('#5e8539'),
  new THREE.Color('#7ca34e'),
  new THREE.Color('#4f7332'),
  new THREE.Color('#84a652'),
] as const;

const BUSH_TINTS = [
  new THREE.Color('#4f7035'),
  new THREE.Color('#5c7e3d'),
  new THREE.Color('#44612d'),
  new THREE.Color('#688a45'),
] as const;

const FERN_TINTS = [
  new THREE.Color('#c8d8ae'),
  new THREE.Color('#b6cc9a'),
  new THREE.Color('#d2dcba'),
  new THREE.Color('#a6be8c'),
] as const;

const _dummy = new THREE.Object3D();

let cachedProceduralPalmParts: ExtractedSpeciesAsset[] | null = null;
let cachedProceduralRealisticParts: ExtractedSpeciesAsset[] | null = null;
let cachedProceduralTree1Parts: ExtractedSpeciesAsset[] | null = null;
let cachedProceduralTree2Parts: ExtractedSpeciesAsset[] | null = null;
let cachedFern1Promise: Promise<ExtractedSpeciesAsset[] | null> | null = null;
let cachedFern2Promise: Promise<ExtractedSpeciesAsset[] | null> | null = null;

function ensureProceduralPalms(): ExtractedSpeciesAsset[] {
  if (!cachedProceduralPalmParts) {
    cachedProceduralPalmParts = buildProceduralPalmParts();
  }
  return cachedProceduralPalmParts;
}

function ensureProceduralRealisticTree(): ExtractedSpeciesAsset[] {
  if (!cachedProceduralRealisticParts) {
    cachedProceduralRealisticParts = buildProceduralRealisticTreeParts();
  }
  return cachedProceduralRealisticParts;
}

function ensureProceduralTree1(): ExtractedSpeciesAsset[] {
  if (!cachedProceduralTree1Parts) {
    cachedProceduralTree1Parts = buildProceduralTree1Parts();
  }
  return cachedProceduralTree1Parts;
}

function ensureProceduralTree2(): ExtractedSpeciesAsset[] {
  if (!cachedProceduralTree2Parts) {
    cachedProceduralTree2Parts = buildProceduralTree2Parts();
  }
  return cachedProceduralTree2Parts;
}

function parseGlbNoDraco(buffer: ArrayBuffer): Promise<THREE.Group | null> {
  return new Promise((resolve) => {
    try {
      const loader = registerSafeGlbTexturePlugin(new GLTFLoader());
      loader.parse(
        buffer,
        '',
        (gltf) => resolve(gltf?.scene ?? null),
        () => resolve(null)
      );
    } catch {
      resolve(null);
    }
  });
}

/**
 * Extracts a mesh's BufferGeometry in root-space, normalizes uniform scale so
 * total height == 1.0, grounds min.y == 0, and centers X/Z on the lower trunk
 * (bottom 15% of vertices) so asymmetrical palm crowns never drift off the trunk.
 */
function normalizeTreeGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry.clone();
  g.applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox();

  const box = g.boundingBox!;
  const height = Math.max(0.001, box.max.y - box.min.y);
  const trunkTopY = box.min.y + height * 0.15;

  const pos = g.getAttribute('position');
  let sumX = 0;
  let sumZ = 0;
  let trunkCount = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y <= trunkTopY) {
      sumX += pos.getX(i);
      sumZ += pos.getZ(i);
      trunkCount++;
    }
  }
  const centerX = trunkCount > 0 ? sumX / trunkCount : (box.min.x + box.max.x) * 0.5;
  const centerZ = trunkCount > 0 ? sumZ / trunkCount : (box.min.z + box.max.z) * 0.5;

  const invH = 1 / height;
  g.translate(-centerX, -box.min.y, -centerZ);
  g.scale(invH, invH, invH);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Normalizes a multi-mesh tree GLB (e.g. bark trunk + leaf canopy) using ONE shared
 * bounding box & trunk center so parts stay locked together with zero seam drift.
 */
function normalizeMultiMeshTree(root: THREE.Group): ExtractedSpeciesAsset[] {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
  });
  if (meshes.length === 0) return [];

  const combinedBox = new THREE.Box3();
  const cloned: Array<{ geo: THREE.BufferGeometry; srcMat: THREE.Material | undefined; name: string }> = [];

  for (const m of meshes) {
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    g.computeBoundingBox();
    if (g.boundingBox) combinedBox.union(g.boundingBox);
    const srcMat = Array.isArray(m.material) ? m.material[0] : m.material;
    cloned.push({ geo: g, srcMat, name: `${m.name} ${srcMat?.name ?? ''}`.toLowerCase() });
  }

  const height = Math.max(0.001, combinedBox.max.y - combinedBox.min.y);
  const trunkTopY = combinedBox.min.y + height * 0.14;
  let sumX = 0;
  let sumZ = 0;
  let count = 0;
  for (const c of cloned) {
    const pos = c.geo.getAttribute('position');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) <= trunkTopY) {
        sumX += pos.getX(i);
        sumZ += pos.getZ(i);
        count++;
      }
    }
  }
  const centerX = count > 0 ? sumX / count : (combinedBox.min.x + combinedBox.max.x) * 0.5;
  const centerZ = count > 0 ? sumZ / count : (combinedBox.min.z + combinedBox.max.z) * 0.5;
  const invH = 1 / height;

  return cloned.map(({ geo, srcMat, name }) => {
    geo.translate(-centerX, -combinedBox.min.y, -centerZ);
    geo.scale(invH, invH, invH);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const std = srcMat as THREE.MeshStandardMaterial | undefined;
    const isBark = /bark|trunk|wood|stem|branch|root/i.test(name) && !/leaf|leaves|foliage|canopy|crown|01[abc]/i.test(name);
    const map = std?.map ?? null;
    const color = std?.color ? std.color.clone() : new THREE.Color(0xffffff);
    const tempMat = new THREE.MeshStandardMaterial({
      map,
      color,
      alphaMap: std?.alphaMap ?? null,
    });
    return { geometry: geo, material: tempMat, isBark };
  });
}

function buildMatteFoliageMaterial(
  srcMat: THREE.Material | undefined,
  opts: {
    cacheKey: string;
    alphaTest: number;
    roughness?: number;
    envMapIntensity?: number;
    dustLift?: number;
    swayAmp: number;
    swayStartY: number;
    preserveColor?: boolean;
    windUniforms: {
      uFoliageTime: { value: number };
      uFoliageWind: { value: number };
    };
  }
): THREE.MeshLambertMaterial {
  const srcStd = srcMat as THREE.MeshStandardMaterial | undefined;
  const map = srcStd?.map ?? null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 1;
    map.needsUpdate = true;
  }

  const mat = new THREE.MeshLambertMaterial({
    map,
    alphaMap: srcStd?.alphaMap ?? null,
    color: opts.preserveColor && srcStd?.color ? srcStd.color.clone() : new THREE.Color(0xffffff),
    opacity: 1.0,
    transparent: false,
    alphaTest: opts.alphaTest,
    depthWrite: true,
    side: opts.alphaTest > 0 ? THREE.DoubleSide : THREE.FrontSide,
    emissive: new THREE.Color('#232e1a'),
    emissiveIntensity: opts.dustLift ?? 0.0,
  });

  if (opts.swayAmp > 0) {
    mat.customProgramCacheKey = () => opts.cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = opts.windUniforms.uFoliageTime;
      shader.uniforms.uFoliageWind = opts.windUniforms.uFoliageWind;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uFoliageTime;
uniform float uFoliageWind;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float fSway = smoothstep(${opts.swayStartY.toFixed(2)}, 0.96, position.y);
float fPhase = uFoliageTime * 1.35 + position.x * 2.2 + position.z * 1.9;
#ifdef USE_INSTANCING
  fPhase += instanceMatrix[3][0] * 0.14 + instanceMatrix[3][2] * 0.11;
#endif
transformed.x += sin(fPhase) * ${opts.swayAmp.toFixed(4)} * uFoliageWind * fSway;
transformed.z += cos(fPhase * 0.81) * ${(opts.swayAmp * 0.65).toFixed(4)} * uFoliageWind * fSway;`
        );
    };
  }

  return mat;
}

export function getSharedPalmAsset(): Promise<ExtractedSpeciesAsset | null> {
  const parts = ensureProceduralPalms();
  return Promise.resolve(parts[1] ?? parts[0] ?? null);
}

function getSharedFernAsset(kind: 'fern1' | 'fern2'): Promise<ExtractedSpeciesAsset[] | null> {
  const existing = kind === 'fern1' ? cachedFern1Promise : cachedFern2Promise;
  if (existing) return existing;
  const promise = (async () => {
    if (typeof window === 'undefined') return null;
    const buffer = await fetchAssetBufferSmart(
      kind === 'fern1' ? FERN1_LOCAL_PATH : FERN2_LOCAL_PATH,
      kind === 'fern1' ? FERN1_GLB_PRIMARY_URL : FERN2_GLB_PRIMARY_URL,
      {
        fallbackUrls: [kind === 'fern1' ? FERN1_GLB_FALLBACK_URL : FERN2_GLB_FALLBACK_URL],
        kind: 'glb',
        mimeType: 'model/gltf-binary',
        timeoutMs: 32000,
      }
    );
    if (!buffer) return null;
    const root = await parseGlbNoDraco(buffer);
    if (!root) return null;
    const parts = normalizeMultiMeshTree(root);
    return parts.length > 0 ? parts : null;
  })();
  if (kind === 'fern1') cachedFern1Promise = promise;
  else cachedFern2Promise = promise;
  return promise;
}

function buildInstancedLayer(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  list: readonly FoliagePlacement[],
  tints: readonly THREE.Color[] | null,
  sinkY = 0.22
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geometry, material, list.length);
  inst.name = name;
  inst.castShadow = false;
  inst.receiveShadow = false;

  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    _dummy.position.set(p.x, p.y - sinkY, p.z);
    _dummy.rotation.set(p.leanX, p.yaw, p.leanZ);
    _dummy.scale.setScalar(p.heightM);
    _dummy.updateMatrix();
    inst.setMatrixAt(i, _dummy.matrix);
    if (tints) {
      inst.setColorAt(i, tints[p.tintIndex % tints.length]);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.frustumCulled = true;
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  return inst;
}

export interface GroundVegetationSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  tintIndex: number;
}

function createGrassBladeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 192);

  let s = 133791;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Rich dense clump of 36 curved rye/meadow grass blades with sunlit tips
  for (let i = 0; i < 36; i++) {
    const bx = 26 + rand() * 204;
    const h = 76 + rand() * 102;
    const lean = (bx - 128) * 0.42 + (rand() - 0.5) * 44;
    const bw = 5 + rand() * 7;

    const grad = ctx.createLinearGradient(bx, 192, bx + lean, 192 - h);
    const shade = 0.78 + rand() * 0.36;
    grad.addColorStop(0, `rgb(${Math.round(52 * shade)}, ${Math.round(74 * shade)}, ${Math.round(32 * shade)})`);
    grad.addColorStop(0.55, `rgb(${Math.round(98 * shade)}, ${Math.round(138 * shade)}, ${Math.round(58 * shade)})`);
    grad.addColorStop(1, `rgb(${Math.round(142 * shade)}, ${Math.round(176 * shade)}, ${Math.round(80 * shade)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.5, 192);
    ctx.quadraticCurveTo(bx + lean * 0.38, 192 - h * 0.56, bx + lean, 192 - h);
    ctx.quadraticCurveTo(bx + lean * 0.48 + bw * 0.2, 192 - h * 0.52, bx + bw * 0.5, 192);
    ctx.closePath();
    ctx.fill();
  }

  // Tiny wild meadow flecks (subtle warm cream/yellow tips)
  for (let i = 0; i < 12; i++) {
    const fx = 42 + rand() * 172;
    const fy = 40 + rand() * 90;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(218, 224, 152, 0.85)' : 'rgba(235, 228, 196, 0.8)';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLeafyShrubTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);

  let s = 884217;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Branching stems from root
  ctx.strokeStyle = 'rgb(74, 62, 42)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(128, 252);
    ctx.quadraticCurveTo(128 + (rand() - 0.5) * 90, 175, 48 + rand() * 160, 72 + rand() * 110);
    ctx.stroke();
  }

  // Dense layered oval leaves forming natural Mediterranean/rural shrub silhouette
  for (let i = 0; i < 165; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * 96;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 148 + Math.sin(ang) * rad * 0.78;
    if (ly > 246) continue;
    const light = Math.max(0.55, Math.min(1.18, 1.15 - (ly - 50) / 260));
    const r = Math.round((68 + rand() * 34) * light);
    const g = Math.round((102 + rand() * 42) * light);
    const b = Math.round((42 + rand() * 24) * light);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 + rand() * 10, 5 + rand() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCrossedBillboardGeo(width: number, height: number, planes: 3 | 4): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < planes; i++) {
    const p = new THREE.PlaneGeometry(width, height, 1, 2);
    const nonIdx = p.index ? p.toNonIndexed() : p;
    nonIdx.translate(0, height * 0.5, 0);
    nonIdx.rotateY((i / planes) * Math.PI);
    parts.push(nonIdx);
    if (p !== nonIdx) p.dispose();
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to build crossed vegetation card geometry');
  merged.computeVertexNormals();
  return merged;
}

export interface GroundVegetationLayer {
  root: THREE.Group;
  update: (elapsed: number, windStrength: number) => void;
  dispose: () => void;
}

/**
 * Builds ultra-fast instanced realistic grass tufts (ثيل) and small leafy rural plants/shrubs
 * with alpha-cutout crossed billboards and gentle breeze sway (only 2 draw calls total!).
 */
export function createLushGrassAndPlantsLayer(
  grassSpots: readonly GroundVegetationSpot[],
  bushSpots: readonly GroundVegetationSpot[]
): GroundVegetationLayer {
  const root = new THREE.Group();
  root.name = 'RuralGrassAndPlantsLayer';

  const windUniforms = {
    uFoliageTime: { value: 0 },
    uFoliageWind: { value: 0.55 },
  };
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const insts: THREE.InstancedMesh[] = [];

  if (grassSpots.length > 0) {
    const grassTex = createGrassBladeTexture();
    if (grassTex) texs.push(grassTex);
    const grassGeo = createCrossedBillboardGeo(1.15, 0.72, 3);
    geos.push(grassGeo);

    const grassMat = new THREE.MeshLambertMaterial({
      map: grassTex ?? undefined,
      color: 0xffffff,
      alphaTest: 0.5,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    grassMat.customProgramCacheKey = () => 'rural-grass-tuft-sway-v2';
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = windUniforms.uFoliageTime;
      shader.uniforms.uFoliageWind = windUniforms.uFoliageWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uFoliageTime;\nuniform float uFoliageWind;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float gSway = clamp(position.y / 0.72, 0.0, 1.0);
gSway *= gSway;
float gPhase = uFoliageTime * 2.1 + position.x * 1.4;
#ifdef USE_INSTANCING
  gPhase += instanceMatrix[3][0] * 0.23 + instanceMatrix[3][2] * 0.19;
#endif
transformed.x += sin(gPhase) * 0.095 * uFoliageWind * gSway;
transformed.z += cos(gPhase * 0.85) * 0.065 * uFoliageWind * gSway;`
        );
    };
    mats.push(grassMat);

    const inst = new THREE.InstancedMesh(grassGeo, grassMat, grassSpots.length);
    inst.name = 'RuralGrassTuftsInstanced';
    inst.castShadow = false;
    inst.receiveShadow = false;
    for (let i = 0; i < grassSpots.length; i++) {
      const s = grassSpots[i];
      _dummy.position.set(s.x, s.y - 0.04, s.z);
      _dummy.rotation.set(0, s.yaw, 0);
      _dummy.scale.set(s.scale * 1.12, s.scale * 0.9, s.scale * 1.12);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
      inst.setColorAt(i, GRASS_TINTS[s.tintIndex % GRASS_TINTS.length]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    insts.push(inst);
    root.add(inst);
  }

  if (bushSpots.length > 0) {
    const bushTex = createLeafyShrubTexture();
    if (bushTex) texs.push(bushTex);
    const bushGeo = createCrossedBillboardGeo(1.7, 1.35, 4);
    geos.push(bushGeo);

    const bushMat = new THREE.MeshLambertMaterial({
      map: bushTex ?? undefined,
      color: 0xffffff,
      alphaTest: 0.5,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    bushMat.customProgramCacheKey = () => 'rural-bush-sway-v2';
    bushMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFoliageTime = windUniforms.uFoliageTime;
      shader.uniforms.uFoliageWind = windUniforms.uFoliageWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uFoliageTime;\nuniform float uFoliageWind;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float bSway = smoothstep(0.18, 1.25, position.y);
float bPhase = uFoliageTime * 1.65;
#ifdef USE_INSTANCING
  bPhase += instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.15;
#endif
transformed.x += sin(bPhase) * 0.055 * uFoliageWind * bSway;
transformed.z += cos(bPhase * 0.88) * 0.04 * uFoliageWind * bSway;`
        );
    };
    mats.push(bushMat);

    const inst = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
    inst.name = 'RuralBushesInstanced';
    inst.castShadow = false;
    inst.receiveShadow = false;
    for (let i = 0; i < bushSpots.length; i++) {
      const s = bushSpots[i];
      _dummy.position.set(s.x, s.y - 0.08, s.z);
      _dummy.rotation.set(0, s.yaw, 0);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
      inst.setColorAt(i, BUSH_TINTS[s.tintIndex % BUSH_TINTS.length]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    insts.push(inst);
    root.add(inst);
  }

  return {
    root,
    update: (elapsed: number, windStrength: number) => {
      windUniforms.uFoliageTime.value = elapsed;
      windUniforms.uFoliageWind.value = 0.55 + Math.max(0, windStrength) * 0.85;
    },
    dispose: () => {
      for (const inst of insts) {
        root.remove(inst);
        inst.dispose();
      }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

export interface HostedFoliageSystem {
  root: THREE.Group;
  update: (elapsed: number, windStrength: number, camX?: number, camZ?: number) => void;
  dispose: () => void;
}

interface FoliageChunkEntry {
  mesh: THREE.InstancedMesh;
  bounds: SpatialChunkBounds;
  maxDistance: number;
}

export function createHostedFoliageSystem(
  layout: SquadFoliageLayout,
  callbacks?: {
    onPalmsLoaded?: () => void;
    onTreesLoaded?: () => void;
    palmCastShadow?: boolean;
    chunkGridSize?: number;
    palmCullDistance?: number;
    treeCullDistance?: number;
    fernCullDistance?: number;
  }
): HostedFoliageSystem {
  const root = new THREE.Group();
  root.name = 'HostedSquadFoliage';

  const windUniforms = {
    uFoliageTime: { value: 0 },
    uFoliageWind: { value: 0.55 },
  };

  const ownedMaterials: THREE.Material[] = [];
  const ownedInstanced: THREE.InstancedMesh[] = [];
  const chunkEntries: FoliageChunkEntry[] = [];
  let disposed = false;
  let lastCullCamX = NaN;
  let lastCullCamZ = NaN;

  const chunkGrid = Math.max(1, Math.floor(callbacks?.chunkGridSize ?? 4));
  const palmCullDist = callbacks?.palmCullDistance ?? 480;
  const treeCullDist = callbacks?.treeCullDistance ?? 380;
  const fernCullDist = callbacks?.fernCullDistance ?? 220;

  const applyChunkCulling = (camX: number, camZ: number) => {
    for (let i = 0; i < chunkEntries.length; i++) {
      const entry = chunkEntries[i];
      entry.mesh.visible = isChunkWithinCullDistance(entry.bounds, camX, camZ, entry.maxDistance);
    }
  };

  const addChunkedLayer = (
    baseName: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    list: readonly FoliagePlacement[],
    tints: readonly THREE.Color[] | null,
    sinkY: number,
    maxDistance: number
  ) => {
    if (list.length === 0) return;
    if (chunkGrid <= 1 || list.length <= 64) {
      const inst = buildInstancedLayer(baseName, geometry, material, list, tints, sinkY);
      ownedInstanced.push(inst);
      chunkEntries.push({ mesh: inst, bounds: computeChunkBoundsXZ(list), maxDistance });
      root.add(inst);
      return;
    }
    const groups = groupItemsByGridChunk(list, 500, chunkGrid);
    groups.forEach((items, key) => {
      if (items.length === 0) return;
      const inst = buildInstancedLayer(
        `${baseName}_c${key}`,
        geometry,
        material,
        items,
        tints,
        sinkY
      );
      ownedInstanced.push(inst);
      chunkEntries.push({ mesh: inst, bounds: computeChunkBoundsXZ(items), maxDistance });
      root.add(inst);
    });
    if (Number.isFinite(lastCullCamX) && Number.isFinite(lastCullCamZ)) {
      applyChunkCulling(lastCullCamX, lastCullCamZ);
    }
  };

  // 1. Spawn brand-new procedural Iraqi Date Palms immediately (0 external GLBs!)
  if (layout.palms.length > 0) {
    const palmParts = ensureProceduralPalms();
    palmParts.forEach((part, idx) => {
      const isBark = Boolean(part.isBark);
      const palmMat = buildMatteFoliageMaterial(part.material, {
        cacheKey: isBark ? 'proc-palm-bark-lambert-v1' : 'proc-palm-frond-sway-lambert-v1',
        alphaTest: isBark ? 0.0 : 0.45,
        dustLift: isBark ? 0.0 : 0.05,
        swayAmp: isBark ? 0.0 : 0.018,
        swayStartY: isBark ? 0.95 : 0.62,
        preserveColor: isBark,
        windUniforms,
      });
      ownedMaterials.push(palmMat);
      addChunkedLayer(
        `ProceduralPalmPart_${idx}`,
        part.geometry,
        palmMat,
        layout.palms,
        isBark ? null : PALM_TINTS,
        0.22,
        palmCullDist
      );
    });
    callbacks?.onPalmsLoaded?.();
  }

  // 2. Spawn brand-new procedural broadleaf riverside trees immediately
  const realisticList = layout.realisticTrees ?? [];
  if (realisticList.length > 0) {
    const parts = ensureProceduralRealisticTree();
    parts.forEach((part, idx) => {
      const isBark = Boolean(part.isBark);
      const mat = buildMatteFoliageMaterial(part.material, {
        cacheKey: isBark ? 'proc-real-tree-bark-lambert-v1' : 'proc-real-tree-leaf-lambert-v1',
        alphaTest: isBark ? 0.0 : 0.45,
        dustLift: isBark ? 0.0 : 0.08,
        swayAmp: isBark ? 0.0 : 0.014,
        swayStartY: isBark ? 0.5 : 0.28,
        preserveColor: true,
        windUniforms,
      });
      ownedMaterials.push(mat);
      addChunkedLayer(
        `ProceduralRealisticTreePart_${idx}`,
        part.geometry,
        mat,
        realisticList,
        isBark ? null : REALISTIC_LEAF_TINTS,
        0.22,
        treeCullDist
      );
    });
    callbacks?.onTreesLoaded?.();
  }

  // 3. Spawn brand-new procedural urban/desert Tree 1 & Tree 2 immediately
  if (layout.tree1.length > 0 || layout.tree2.length > 0) {
    if (layout.tree1.length > 0) {
      ensureProceduralTree1().forEach((part, idx) => {
        const isBark = Boolean(part.isBark);
        const mat1 = buildMatteFoliageMaterial(part.material, {
          cacheKey: isBark ? 'proc-tree1-bark-lambert-v1' : 'proc-tree1-leaf-lambert-v1',
          alphaTest: isBark ? 0.0 : 0.45,
          dustLift: isBark ? 0.0 : 0.08,
          swayAmp: isBark ? 0.0 : 0.013,
          swayStartY: isBark ? 0.5 : 0.35,
          preserveColor: isBark,
          windUniforms,
        });
        ownedMaterials.push(mat1);
        addChunkedLayer(
          `ProceduralTree1Part_${idx}`,
          part.geometry,
          mat1,
          layout.tree1,
          isBark ? null : TREE_TINTS,
          0.22,
          treeCullDist
        );
      });
    }
    if (layout.tree2.length > 0) {
      ensureProceduralTree2().forEach((part, idx) => {
        const isBark = Boolean(part.isBark);
        const mat2 = buildMatteFoliageMaterial(part.material, {
          cacheKey: isBark ? 'proc-tree2-bark-lambert-v1' : 'proc-tree2-leaf-lambert-v1',
          alphaTest: isBark ? 0.0 : 0.45,
          dustLift: isBark ? 0.0 : 0.08,
          swayAmp: isBark ? 0.0 : 0.013,
          swayStartY: isBark ? 0.5 : 0.35,
          preserveColor: isBark,
          windUniforms,
        });
        ownedMaterials.push(mat2);
        addChunkedLayer(
          `ProceduralTree2Part_${idx}`,
          part.geometry,
          mat2,
          layout.tree2,
          isBark ? null : TREE_TINTS,
          0.22,
          treeCullDist
        );
      });
    }
    callbacks?.onTreesLoaded?.();
  }

  // 4. Load hosted HD polypody fern/shrub GLBs only if explicitly provided
  const fernEntries: Array<{ kind: 'fern1' | 'fern2'; list: readonly FoliagePlacement[] }> = [
    { kind: 'fern1', list: layout.ferns1 ?? [] },
    { kind: 'fern2', list: layout.ferns2 ?? [] },
  ];
  for (const { kind, list } of fernEntries) {
    if (list.length === 0) continue;
    getSharedFernAsset(kind)
      .then((parts) => {
        if (disposed || !parts) return;
        parts.forEach((part, idx) => {
          const isRoot = Boolean(part.isBark);
          const mat = buildMatteFoliageMaterial(part.material, {
            cacheKey: isRoot ? `hosted-${kind}-root-lambert-v3` : `hosted-${kind}-frond-lambert-v3`,
            alphaTest: isRoot ? 0.0 : 0.52,
            dustLift: isRoot ? 0.0 : 0.05,
            swayAmp: isRoot ? 0.0 : 0.02,
            swayStartY: isRoot ? 0.8 : 0.14,
            preserveColor: true,
            windUniforms,
          });
          ownedMaterials.push(mat);
          addChunkedLayer(
            `Hosted${kind}Part_${idx}`,
            part.geometry,
            mat,
            list,
            isRoot ? null : FERN_TINTS,
            0.05,
            fernCullDist
          );
        });
      })
      .catch(() => {
        // Non-fatal on network failure
      });
  }

  const update = (elapsed: number, windStrength: number, camX?: number, camZ?: number) => {
    windUniforms.uFoliageTime.value = elapsed;
    windUniforms.uFoliageWind.value = 0.5 + Math.max(0, windStrength) * 0.85;
    if (typeof camX === 'number' && typeof camZ === 'number' && Number.isFinite(camX) && Number.isFinite(camZ)) {
      if (
        !Number.isFinite(lastCullCamX) ||
        Math.abs(camX - lastCullCamX) > 12 ||
        Math.abs(camZ - lastCullCamZ) > 12
      ) {
        lastCullCamX = camX;
        lastCullCamZ = camZ;
        applyChunkCulling(camX, camZ);
      }
    }
  };

  const dispose = () => {
    disposed = true;
    for (const inst of ownedInstanced) {
      root.remove(inst);
      inst.dispose();
    }
    for (const mat of ownedMaterials) {
      mat.dispose();
    }
    chunkEntries.length = 0;
    ownedInstanced.length = 0;
    ownedMaterials.length = 0;
  };

  return { root, update, dispose };
}
