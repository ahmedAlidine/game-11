import * as THREE from 'three';
import {
  VILLAGE_BRIDGE_DECK_Y,
  VILLAGE_DOOR_COLOR,
  VILLAGE_GRASS_COLOR,
  VILLAGE_GROUND_COLOR,
  VILLAGE_HALF,
  VILLAGE_PALM_FROND_COLORS,
  VILLAGE_PALM_TRUNK_COLOR,
  VILLAGE_ROAD_COLOR,
  VILLAGE_ROOF_COLOR,
  VILLAGE_SIZE,
  VILLAGE_TIN_COLOR,
  VILLAGE_WALL_COLORS,
  VILLAGE_WINDOW_COLOR,
  BASRA_EXTRA_STORY_HEIGHT_M,
  IraqiVillageLayout,
  VillageHouseBox,
  VillageRoadSpec,
  buildHouseParts,
  buildVillageSpatialGrid,
  createVillageRng,
  generateIraqiVillageLayout,
  getBasraHouseStories,
  iraqiVillageHeightAt,
} from './iraqiVillageMath';
import { buildIraqiVillageDetails } from './iraqiVillageDetails';
import { createHostedFoliageSystem } from './hostedFoliage';
import { FoliagePlacement } from './squadFoliageLayout';
import {
  SpatialChunkBounds,
  computeChunkBoundsXZ,
  groupItemsByGridChunk,
  isChunkWithinCullDistance,
} from './foliageChunkMath';

export interface IraqiVillageMapHandle {
  root: THREE.Group;
  layout: IraqiVillageLayout;
  update: (elapsedSec: number, camX?: number, camZ?: number) => void;
  dispose: () => void;
}

interface TexPair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function finishColorTex(
  canvas: HTMLCanvasElement,
  rx = 1,
  ry = 1,
  aniso = 4,
  clampS = false
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = clampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.max(1, Math.min(8, Math.floor(aniso || 1)));
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function finishLinearTex(
  canvas: HTMLCanvasElement,
  rx = 1,
  ry = 1,
  aniso = 4,
  clampS = false
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = clampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.max(1, Math.min(8, Math.floor(aniso || 1)));
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * 512x512 clean Iraqi mud-plaster texture with gentle masonry courses & soft tonal variation.
 * Engineered free of harsh 1-2px grit speckles to prevent distance shimmering.
 */
function createWallPlasterTextures512(maxAniso = 4): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;

  ctx.fillStyle = '#f3eee7';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = createVillageRng(77123);

  // Subtle horizontal mud-brick course lines for architectural scale
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = `rgba(126, 108, 86, ${0.032 + rand() * 0.025})`;
    ctx.fillRect(0, y, size, 2);
    bctx.fillStyle = 'rgba(114, 114, 114, 0.24)';
    bctx.fillRect(0, y, size, 2);
  }

  // Soft wide sunlit plaster washes (no muddy blotches)
  for (let i = 0; i < 68; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 34 + rand() * 72;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const dark = rand() > 0.48;
    g.addColorStop(0, dark ? 'rgba(148, 132, 112, 0.075)' : 'rgba(255, 252, 246, 0.08)');
    g.addColorStop(1, 'rgba(243, 238, 231, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bg = bctx.createRadialGradient(x, y, 4, x, y, r);
    bg.addColorStop(0, dark ? 'rgba(112,112,112,0.12)' : 'rgba(144,144,144,0.12)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bg;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Subtle vertical rainwater streaks from roofline
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const w = 10 + rand() * 24;
    const h = 90 + rand() * 180;
    const vg = ctx.createLinearGradient(x, 0, x, h);
    vg.addColorStop(0, 'rgba(120, 102, 82, 0.08)');
    vg.addColorStop(1, 'rgba(120, 102, 82, 0)');
    ctx.fillStyle = vg;
    ctx.fillRect(x, 0, w, h);
  }

  // Delicate hairline plaster fissures (low contrast, shimmer-free)
  ctx.lineCap = 'round';
  bctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    let x = rand() * size;
    let y = rand() * size;
    let ang = rand() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(104, 86, 66, 0.11)';
    ctx.lineWidth = 1.0 + rand() * 0.7;
    bctx.strokeStyle = 'rgba(92, 92, 92, 0.28)';
    bctx.lineWidth = 1.4;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(x, y);
    bctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      ang += (rand() - 0.5) * 1.1;
      x += Math.cos(ang) * (10 + rand() * 18);
      y += Math.sin(ang) * (10 + rand() * 18);
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // Gentle sand-mineral flecks (broad enough to mipmap cleanly without sparkle)
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 2.0 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 110, 88, 0.06)' : 'rgba(255, 250, 240, 0.07)';
    ctx.fillRect(x, y, s, s);
    bctx.fillStyle = rand() > 0.5 ? 'rgba(144,144,144,0.12)' : 'rgba(112,112,112,0.12)';
    bctx.fillRect(x, y, s, s);
  }

  return {
    map: finishColorTex(cMap, 1, 1, maxAniso),
    bumpMap: finishLinearTex(cBump, 1, 1, maxAniso),
  };
}

/**
 * 512x512 clean earthen/concrete roof texture (#A89882).
 */
function createRoofTextures512(maxAniso = 4): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;
  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;

  ctx.fillStyle = VILLAGE_ROOF_COLOR;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = createVillageRng(88211);
  for (let i = 0; i < 72; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 28 + rand() * 64;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(136, 120, 102, 0.14)' : 'rgba(196, 182, 162, 0.12)');
    g.addColorStop(1, 'rgba(168, 152, 130, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 2.0 + rand() * 2.8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(122, 108, 92, 0.09)' : 'rgba(202, 190, 172, 0.08)';
    ctx.fillRect(x, y, s, s);
    bctx.fillStyle = rand() > 0.5 ? 'rgba(146,146,146,0.16)' : 'rgba(110,110,110,0.16)';
    bctx.fillRect(x, y, s, s);
  }
  return {
    map: finishColorTex(cMap, 1, 1, maxAniso),
    bumpMap: finishLinearTex(cBump, 1, 1, maxAniso),
  };
}

/**
 * 512x512 corrugated tin sheet texture ("چينكو" #7D868C) with clean low-moire ribs & mild dust.
 */
function createTinSheetTextures512(maxAniso = 4): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;
  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;

  ctx.fillStyle = VILLAGE_TIN_COLOR;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const ribPeriod = 24;
  for (let x = 0; x < size; x++) {
    const v = Math.sin((x / ribPeriod) * Math.PI * 2);
    const shade = Math.round(v * 13);
    const r = Math.min(255, Math.max(0, 125 + shade));
    const g = Math.min(255, Math.max(0, 134 + shade));
    const b = Math.min(255, Math.max(0, 140 + shade));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, 1, size);

    const bv = Math.round(128 + v * 52);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, 0, 1, size);
  }

  const rand = createVillageRng(91337);
  for (let i = 0; i < 36; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 16 + rand() * 38;
    const h = 48 + rand() * 140;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(176, 152, 124, 0.11)' : 'rgba(116, 82, 58, 0.11)';
    ctx.fillRect(x, y, w, h);
  }

  return {
    map: finishColorTex(cMap, 1, 1, maxAniso),
    bumpMap: finishLinearTex(cBump, 1, 1, maxAniso),
  };
}

/**
 * Seamless tileable 512x512 Unified Rural Earth + Soft Muted Grass Texture.
 * Palette harmonized directly with the dirt road so terrain & roads read as ONE continuous ground piece.
 * High mipmap clarity & subdued micro-bump to prevent grazing-angle smear or shimmering.
 */
function createDirtGrassGroundTextures512(rx: number, ry: number, maxAniso = 8): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;
  const imgMap = ctx.createImageData(size, size);
  const dMap = imgMap.data;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;
  const imgBump = bctx.createImageData(size, size);
  const dBump = imgBump.data;

  // Harmonized Iraqi earth palette shared with roads
  const baseR = 0xb8, baseG = 0x9b, baseB = 0x75; // #B89B75
  const darkR = 0x9e, darkG = 0x82, darkB = 0x5e; // compacted earth
  const lightR = 0xc6, lightG = 0xaa, lightB = 0x84; // sunlit dry soil
  const grassR = 0x6b, grassG = 0x7a, grassB = 0x4b; // muted rural sage-olive
  const dryGrassR = 0xaa, dryGrassG = 0x96, dryGrassB = 0x6a; // sun-dried straw

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmPeriodic(u, v, 3, 4, 211);
      const mid = fbmPeriodic(u, v, 8, 3, 617);
      const grassMask = fbmPeriodic(u, v, 4, 3, 883);
      const dryMask = fbmPeriodic(u, v, 5, 2, 439);
      const grain = hashPeriodic2D(x, y, size, 1031);

      const t = macro * 0.72 + mid * 0.28;
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.5) {
        const k = t * 2.0;
        r = darkR + (baseR - darkR) * k;
        g = darkG + (baseG - darkG) * k;
        b = darkB + (baseB - darkB) * k;
      } else {
        const k = (t - 0.5) * 2.0;
        r = baseR + (lightR - baseR) * k;
        g = baseG + (lightG - baseG) * k;
        b = baseB + (lightB - baseB) * k;
      }

      // Gentle cohesive olive & dry-grass undertone (no high-contrast blotches)
      const gAmt = smoothstep(0.51, 0.76, grassMask);
      const dAmt = smoothstep(0.56, 0.80, dryMask) * (1 - gAmt * 0.55);
      if (gAmt > 0) {
        const mix = gAmt * 0.34;
        r = r * (1 - mix) + grassR * mix;
        g = g * (1 - mix) + grassG * mix;
        b = b * (1 - mix) + grassB * mix;
      }
      if (dAmt > 0) {
        const mix = dAmt * 0.28;
        r = r * (1 - mix) + dryGrassR * mix;
        g = g * (1 - mix) + dryGrassG * mix;
        b = b * (1 - mix) + dryGrassB * mix;
      }

      const grit = (grain - 0.5) * 7;
      const idx = (y * size + x) * 4;
      dMap[idx] = Math.min(255, Math.max(0, Math.round(r + grit)));
      dMap[idx + 1] = Math.min(255, Math.max(0, Math.round(g + grit * 0.94)));
      dMap[idx + 2] = Math.min(255, Math.max(0, Math.round(b + grit * 0.84)));
      dMap[idx + 3] = 255;

      // Subtle low-shimmer bump relief
      const hVal = Math.min(
        255,
        Math.max(0, Math.round(128 + (t - 0.5) * 42 + gAmt * 14 + (grain - 0.5) * 18))
      );
      dBump[idx] = hVal;
      dBump[idx + 1] = hVal;
      dBump[idx + 2] = hVal;
      dBump[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgMap, 0, 0);
  bctx.putImageData(imgBump, 0, 0);

  const rand = createVillageRng(44199);

  const drawWrapped = (cx: number, cy: number, pad: number, fn: (ox: number, oy: number) => void) => {
    const oxList = cx < pad ? [0, size] : cx > size - pad ? [0, -size] : [0];
    const oyList = cy < pad ? [0, size] : cy > size - pad ? [0, -size] : [0];
    for (const ox of oxList) {
      for (const oy of oyList) {
        fn(ox, oy);
      }
    }
  };

  // Soft muted natural pebbles (low contrast, shimmer-free)
  for (let i = 0; i < 650; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const isLight = rand() > 0.5;
    const pr = 1.0 + Math.pow(rand(), 1.9) * 1.9;
    const py = pr * (0.72 + rand() * 0.38);
    const rot = rand() * Math.PI;
    const alpha = 0.14 + rand() * 0.16;

    drawWrapped(cx, cy, pr + 2, (ox, oy) => {
      ctx.fillStyle = isLight
        ? `rgba(208, 186, 152, ${alpha})`
        : `rgba(134, 112, 84, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, pr, py, rot, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = isLight ? 'rgba(154, 154, 154, 0.28)' : 'rgba(140, 140, 140, 0.22)';
      bctx.beginPath();
      bctx.ellipse(cx + ox, cy + oy, pr, py, rot, 0, Math.PI * 2);
      bctx.fill();
    });
  }

  // Subtle organic straw flecks & dried grass wisps
  ctx.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 5 + rand() * 10;
    const ex = Math.cos(ang) * len;
    const ey = Math.sin(ang) * len;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(170, 148, 106, 0.24)' : 'rgba(110, 120, 74, 0.24)';
    ctx.lineWidth = 1.0 + rand() * 0.6;
    drawWrapped(cx, cy, len + 2, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy);
      ctx.lineTo(cx + ox + ex, cy + oy + ey);
      ctx.stroke();
    });
  }

  // Soft low-contrast sage-olive & dry straw grass tufts (melt smoothly at distance)
  const drawTuftCluster = (cx: number, cy: number, radius: number, isDry: boolean, bladeCount: number) => {
    drawWrapped(cx, cy, radius + 5, (ox, oy) => {
      const tx = cx + ox;
      const ty = cy + oy;

      const grad = ctx.createRadialGradient(tx, ty, 1, tx, ty, radius * 0.9);
      grad.addColorStop(0, isDry ? 'rgba(146, 128, 88, 0.22)' : 'rgba(92, 108, 66, 0.22)');
      grad.addColorStop(1, 'rgba(146, 128, 88, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tx, ty, radius * 0.9, 0, Math.PI * 2);
      ctx.fill();

      for (let b = 0; b < bladeCount; b++) {
        const ang = (b / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.6;
        const innerR = rand() * radius * 0.25;
        const len = radius * (0.45 + rand() * 0.55);
        const curve = (rand() - 0.5) * radius * 0.3;

        const sx = tx + Math.cos(ang) * innerR;
        const sy = ty + Math.sin(ang) * innerR;
        const ex = tx + Math.cos(ang) * (innerR + len);
        const ey = ty + Math.sin(ang) * (innerR + len);
        const mx = (sx + ex) * 0.5 - Math.sin(ang) * curve;
        const my = (sy + ey) * 0.5 + Math.cos(ang) * curve;

        ctx.strokeStyle = isDry
          ? `rgba(164, 144, 100, ${0.26 + rand() * 0.16})`
          : `rgba(98, 118, 70, ${0.28 + rand() * 0.18})`;
        ctx.lineWidth = 1.1 + rand() * 0.9;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
      }
    });
  };

  for (let i = 0; i < 24; i++) {
    drawTuftCluster(rand() * size, rand() * size, 14 + rand() * 14, rand() < 0.35, 16 + Math.floor(rand() * 10));
  }
  for (let i = 0; i < 38; i++) {
    drawTuftCluster(rand() * size, rand() * size, 8 + rand() * 9, rand() < 0.4, 10 + Math.floor(rand() * 8));
  }

  return {
    map: finishColorTex(cMap, rx, ry, maxAniso),
    bumpMap: finishLinearTex(cBump, rx, ry, maxAniso),
  };
}

/**
 * Seamless tileable 2D periodic lattice hash (wraps modulo `period` in both X and Y).
 */
function hashPeriodic2D(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let h = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fadeQuintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoisePeriodic(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fadeQuintic(x - x0);
  const fy = fadeQuintic(y - y0);

  const a = hashPeriodic2D(x0, y0, period, seed);
  const b = hashPeriodic2D(x0 + 1, y0, period, seed);
  const c = hashPeriodic2D(x0, y0 + 1, period, seed);
  const d = hashPeriodic2D(x0 + 1, y0 + 1, period, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

/**
 * Multi-octave seamless Fractal Brownian Motion (FBM) returning [0, 1].
 */
function fbmPeriodic(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoisePeriodic(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/**
 * Seamless 512x512 Compacted Rural Dirt Road Texture with ORGANIC ALPHA-FEATHERED EDGES.
 * - Matches exact terrain soil palette (#B89B75 / #9F835F / #C5A982) so roads melt naturally into the ground
 * - Zero oversized polka-dot pebbles, zero hard ruler edges, zero parallel lines
 * - WrapS = ClampToEdgeWrapping (preserves alpha=0 outer borders), WrapT = RepeatWrapping
 */
function createDirtRoadTextures512(maxAniso = 8): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;
  const imgMap = ctx.createImageData(size, size);
  const dMap = imgMap.data;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;
  const imgBump = bctx.createImageData(size, size);
  const dBump = imgBump.data;

  // Harmonized Iraqi compacted earth palette (seamless match with terrain)
  const baseR = 0xb8, baseG = 0x9b, baseB = 0x75; // #B89B75
  const darkR = 0x9f, darkG = 0x83, darkB = 0x5f; // #9F835F
  const lightR = 0xc5, lightG = 0xa9, lightB = 0x82; // #C5A982
  const edgeR = 0xaf, edgeG = 0x93, edgeB = 0x6d; // subtle earthier edge blend

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Seamless periodic organic edge wander along the road length
    const edgeWanderL =
      (fbmPeriodic(0.21, v, 5, 3, 733) - 0.5) * 0.14 +
      (fbmPeriodic(0.67, v, 13, 2, 919) - 0.5) * 0.05;
    const edgeWanderR =
      (fbmPeriodic(0.43, v, 5, 3, 557) - 0.5) * 0.14 +
      (fbmPeriodic(0.89, v, 13, 2, 311) - 0.5) * 0.05;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmPeriodic(u, v, 4, 3, 131);
      const mid = fbmPeriodic(u, v, 10, 3, 547);
      const grain = hashPeriodic2D(x, y, size, 991);

      const t = macro * 0.68 + mid * 0.32;
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.5) {
        const k = t * 2.0;
        r = darkR + (baseR - darkR) * k;
        g = darkG + (baseG - darkG) * k;
        b = darkB + (baseB - darkB) * k;
      } else {
        const k = (t - 0.5) * 2.0;
        r = baseR + (lightR - baseR) * k;
        g = baseG + (lightG - baseG) * k;
        b = baseB + (lightB - baseB) * k;
      }

      // Soft organic center-to-margin fade with zero straight edges
      const sideFromCenter = (u - 0.5) * 2.0; // -1 (left) .. +1 (right)
      const dist = Math.abs(sideFromCenter);
      const wander = sideFromCenter < 0 ? edgeWanderL : edgeWanderR;
      const coreEnd = 0.42 + wander * 0.85;
      const featherEnd = 0.94 + wander * 0.45;
      const edgeMask = 1.0 - smoothstep(coreEnd, featherEnd, dist);
      // Slight dust-darkening near wheel-worn shoulders
      const edgeColorMix = smoothstep(0.32, 0.88, dist);
      r = r * (1 - edgeColorMix * 0.35) + edgeR * (edgeColorMix * 0.35);
      g = g * (1 - edgeColorMix * 0.35) + edgeG * (edgeColorMix * 0.35);
      b = b * (1 - edgeColorMix * 0.35) + edgeB * (edgeColorMix * 0.35);

      const grit = (grain - 0.5) * 6;
      const idx = (y * size + x) * 4;
      dMap[idx] = Math.min(255, Math.max(0, Math.round(r + grit)));
      dMap[idx + 1] = Math.min(255, Math.max(0, Math.round(g + grit * 0.92)));
      dMap[idx + 2] = Math.min(255, Math.max(0, Math.round(b + grit * 0.82)));
      // Fully opaque dirt road texture to eliminate transparent overdraw & alpha-test discard
      dMap[idx + 3] = 255;

      const hVal = Math.min(255, Math.max(0, Math.round(128 + (t - 0.5) * 38 + (grain - 0.5) * 16)));
      dBump[idx] = hVal;
      dBump[idx + 1] = hVal;
      dBump[idx + 2] = hVal;
      dBump[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgMap, 0, 0);
  bctx.putImageData(imgBump, 0, 0);

  const rand = createVillageRng(61803);

  // Subtle fine natural grit only inside the road core (NO polka-dot ovals, NO alpha overwrite!)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 480; i++) {
    const cx = (0.14 + rand() * 0.72) * size;
    const cy = rand() * size;
    const isLight = rand() > 0.5;
    const pr = 0.8 + Math.pow(rand(), 2.0) * 1.3;
    const py = pr * (0.72 + rand() * 0.4);
    const rot = rand() * Math.PI;
    ctx.fillStyle = isLight
      ? `rgba(210, 188, 154, ${0.12 + rand() * 0.12})`
      : `rgba(136, 114, 86, ${0.12 + rand() * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, pr, py, rot, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = isLight ? 'rgba(150, 150, 150, 0.24)' : 'rgba(112, 112, 112, 0.22)';
    bctx.beginPath();
    bctx.ellipse(cx, cy, pr, py, rot, 0, Math.PI * 2);
    bctx.fill();
  }
  ctx.restore();

  return {
    map: finishColorTex(cMap, 1, 1, maxAniso, true),
    bumpMap: finishLinearTex(cBump, 1, 1, maxAniso, true),
  };
}

/**
 * 512x512 Squad Al Basrah weathered dusty asphalt boulevard texture.
 * Fully opaque (zero alpha blending or discard), sun-bleached warm gray-charcoal tarmac,
 * faded cream-yellow dashed center line, subtle wheel tracks & blown desert sand shoulders.
 */
function createDustyAsphaltTextures512(maxAniso = 4): TexPair {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bctx = cBump.getContext('2d')!;

  const asphR = 114, asphG = 109, asphB = 100; // sun-bleached dusty tarmac
  const darkR = 92, darkG = 88, darkB = 82;    // tire wear lane
  const sandR = 200, sandG = 178, sandB = 144; // drifted Iraqi sand shoulder

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const isDash = v > 0.14 && v < 0.44 || v > 0.64 && v < 0.94;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sideDist = Math.abs((u - 0.5) * 2.0); // 0 center .. 1 outer curb
      const macro = fbmPeriodic(u, v, 5, 3, 277);
      const grain = hashPeriodic2D(x, y, size, 809);

      let r = asphR + (macro - 0.5) * 18;
      let g = asphG + (macro - 0.5) * 16;
      let b = asphB + (macro - 0.5) * 14;

      // Subtle worn wheel ruts on both lanes
      const rutL = Math.exp(-Math.pow((u - 0.31) / 0.085, 2));
      const rutR = Math.exp(-Math.pow((u - 0.69) / 0.085, 2));
      const rut = (rutL + rutR) * 0.48;
      r = r * (1 - rut) + darkR * rut;
      g = g * (1 - rut) + darkG * rut;
      b = b * (1 - rut) + darkB * rut;

      // Blown sand dust creeping along the outer road margins & light patches across center
      const dustEdge = smoothstep(0.62, 0.99, sideDist) * 0.88;
      const dustPatch = smoothstep(0.58, 0.88, macro) * 0.24;
      const dustMix = Math.min(0.92, dustEdge + dustPatch);
      r = r * (1 - dustMix) + sandR * dustMix;
      g = g * (1 - dustMix) + sandG * dustMix;
      b = b * (1 - dustMix) + sandB * dustMix;

      // Faded worn Al Basrah dashed yellow-cream center line
      if (isDash && sideDist < 0.026) {
        const paintWear = 0.68 - smoothstep(0.55, 0.9, macro) * 0.34;
        r = r * (1 - paintWear) + 214 * paintWear;
        g = g * (1 - paintWear) + 190 * paintWear;
        b = b * (1 - paintWear) + 128 * paintWear;
      }
      // Subtle faded white outer lane edge stripe
      if (sideDist > 0.72 && sideDist < 0.745) {
        const stripe = 0.42 - dustEdge * 0.22;
        if (stripe > 0) {
          r = r * (1 - stripe) + 218 * stripe;
          g = g * (1 - stripe) + 210 * stripe;
          b = b * (1 - stripe) + 192 * stripe;
        }
      }

      const grit = (grain - 0.5) * 11;
      const idx = (y * size + x) * 4;
      d[idx] = Math.min(255, Math.max(0, Math.round(r + grit)));
      d[idx + 1] = Math.min(255, Math.max(0, Math.round(g + grit * 0.96)));
      d[idx + 2] = Math.min(255, Math.max(0, Math.round(b + grit * 0.9)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  return {
    map: finishColorTex(cMap, 1, 1, maxAniso, true),
    bumpMap: finishLinearTex(cBump, 1, 1, maxAniso, true),
  };
}

/**
 * Simple indexed box builder pushing world-transformed vertices with optional vertex color
 * and bottom-to-top weathering darkening.
 */
interface MeshBucket {
  pos: number[];
  norm: number[];
  uv: number[];
  col?: number[];
  idx: number[];
}

function createBucket(withColor: boolean): MeshBucket {
  return { pos: [], norm: [], uv: [], col: withColor ? [] : undefined, idx: [] };
}

function appendOrientedBox(
  bucket: MeshBucket,
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  color?: THREE.Color,
  bottomWeatherFactor = 1.0
) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);

  const tx = (lx: number, lz: number) => cx + lx * cos + lz * sin;
  const tz = (lx: number, lz: number) => cz - lx * sin + lz * cos;
  const rnx = (lx: number, lz: number) => lx * cos + lz * sin;
  const rnz = (lx: number, lz: number) => -lx * sin + lz * cos;

  const faces: Array<{
    pts: Array<[number, number, number]>;
    n: [number, number, number];
    uLen: number;
    vLen: number;
  }> = [
    // +Z front
    { pts: [[-hw, 0, hd], [hw, 0, hd], [hw, h, hd], [-hw, h, hd]], n: [0, 0, 1], uLen: w / 5, vLen: h / 4 },
    // -Z back
    { pts: [[hw, 0, -hd], [-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd]], n: [0, 0, -1], uLen: w / 5, vLen: h / 4 },
    // +X right
    { pts: [[hw, 0, hd], [hw, 0, -hd], [hw, h, -hd], [hw, h, hd]], n: [1, 0, 0], uLen: d / 5, vLen: h / 4 },
    // -X left
    { pts: [[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd]], n: [-1, 0, 0], uLen: d / 5, vLen: h / 4 },
    // +Y top
    { pts: [[-hw, h, hd], [hw, h, hd], [hw, h, -hd], [-hw, h, -hd]], n: [0, 1, 0], uLen: w / 5, vLen: d / 5 },
  ];

  for (let f = 0; f < faces.length; f++) {
    const face = faces[f];
    const base = bucket.pos.length / 3;
    const wnx = rnx(face.n[0], face.n[2]);
    const wnz = rnz(face.n[0], face.n[2]);
    const wny = face.n[1];

    const uvs: Array<[number, number]> = [
      [0, 0],
      [face.uLen, 0],
      [face.uLen, face.vLen],
      [0, face.vLen],
    ];
    for (let v = 0; v < 4; v++) {
      const [lx, ly, lz] = face.pts[v];
      bucket.pos.push(tx(lx, lz), baseY + ly, tz(lx, lz));
      bucket.norm.push(wnx, wny, wnz);
      bucket.uv.push(uvs[v][0], uvs[v][1]);
      if (bucket.col && color) {
        const shade = ly === 0 && face.n[1] === 0 ? bottomWeatherFactor : face.n[1] > 0.5 ? 1.04 : 1.0;
        bucket.col.push(
          Math.min(1, color.r * shade),
          Math.min(1, color.g * shade),
          Math.min(1, color.b * shade)
        );
      }
    }
    bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function finalizeBucketGeometry(bucket: MeshBucket): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
  if (bucket.col) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
  }
  geo.setIndex(bucket.idx);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a widened 3-column ribbon following winding roads so alpha-feathered
 * outer margins melt seamlessly over the terrain without clipping or hard edges.
 */
function appendRoadRibbon(
  bucket: MeshBucket,
  road: VillageRoadSpec,
  yOffset = 0.034,
  widthScale = 0.94,
  allowWobble = true
) {
  const pts = road.points;
  const baseHalfW = road.width * 0.5 * widthScale;
  const tileLen = Math.max(9.5, road.width * 1.35);
  let accum = 0;
  const baseVert = bucket.pos.length / 3;
  // Exact match to terrain cRoadEarth (#cfb696) on outer shoulders; slightly brighter compacted center track
  const cEdge = new THREE.Color('#cfb696');
  const cCenter = new THREE.Color('#dbc6a8');

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) accum += Math.hypot(p.x - prev.x, p.z - prev.z);

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;

    // Gentle organic width wobble on rural dirt alleys; crisp straight edges on main asphalt boulevard
    const wobbleL = allowWobble ? Math.sin(accum * 0.17 + i * 0.41) * 0.35 : 0;
    const wobbleR = allowWobble ? Math.cos(accum * 0.15 + i * 0.53) * 0.35 : 0;
    const lx = p.x + nx * (baseHalfW + wobbleL);
    const lz = p.z + nz * (baseHalfW + wobbleL);
    const rx = p.x - nx * (baseHalfW + wobbleR);
    const rz = p.z - nz * (baseHalfW + wobbleR);
    const yL = Math.max(0, iraqiVillageHeightAt(lx, lz)) + yOffset;
    const yC = Math.max(0, iraqiVillageHeightAt(p.x, p.z)) + yOffset + 0.005;
    const yR = Math.max(0, iraqiVillageHeightAt(rx, rz)) + yOffset;
    const vCoord = accum / tileLen;

    bucket.pos.push(lx, yL, lz, p.x, yC, p.z, rx, yR, rz);
    bucket.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    bucket.uv.push(0, vCoord, 0.5, vCoord, 1, vCoord);
    if (bucket.col) {
      bucket.col.push(
        cEdge.r, cEdge.g, cEdge.b,
        cCenter.r, cCenter.g, cCenter.b,
        cEdge.r, cEdge.g, cEdge.b
      );
    }
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = baseVert + i * 3;
    const b = a + 3;
    bucket.idx.push(a, b, b + 1, a, b + 1, a + 1);
    bucket.idx.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
  }
}

/**
 * Builds the complete, ultra-fast 1000m x 1000m Iraqi Rural Village Map 2.
 */
export function buildIraqiVillageMap(
  existingLayout?: IraqiVillageLayout,
  maxAniso = 4
): IraqiVillageMapHandle {
  const safeAniso = Math.max(1, Math.min(4, Math.floor(maxAniso || 1)));
  const rawLayout = existingLayout ?? generateIraqiVillageLayout();
  const details = buildIraqiVillageDetails(rawLayout);
  const layout: IraqiVillageLayout =
    details.extraObbs.length > 0
      ? {
          ...rawLayout,
          walkableSlabs: [...rawLayout.walkableSlabs, ...details.extraWalkableSlabs],
          spatialGrid: buildVillageSpatialGrid(
            [...rawLayout.spatialGrid.obbs, ...details.extraObbs],
            rawLayout.spatialGrid.palms,
            24
          ),
        }
      : rawLayout;
  const root = new THREE.Group();
  root.name = 'IraqiVillageMap2';
  root.matrixAutoUpdate = false;
  root.updateMatrix();
  root.add(details.group);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = (p: TexPair) => {
    texs.push(p.map, p.bumpMap);
    return p;
  };

  // =========================================================================
  // 1. UNIFIED TERRAIN (1000m x 1000m) — EARTH + BAKED PLOTS & ROAD CORRIDORS
  //    Zero raised rectangular plot boxes; everything blends smoothly as ONE ground piece.
  // =========================================================================
  const groundTex = trackTex(createDirtGrassGroundTextures512(148, 148, safeAniso));
  const terrainSegs = 96;
  const terrainStride = terrainSegs + 1;
  const cellSize = VILLAGE_SIZE / terrainSegs;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(VILLAGE_SIZE, VILLAGE_SIZE, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI * 0.5);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colArr = new Float32Array(posAttr.count * 3);
  const landMask = new Uint8Array(posAttr.count);
  const cDryBase = new THREE.Color('#e2d4bc');
  const cRoadEarth = new THREE.Color('#d2ba98');
  const cLushTint = new THREE.Color('#8e9f6b');
  const cPlotTint = new THREE.Color('#6f824f');
  const cPlotAltTint = new THREE.Color('#84965f');
  const cSunWarm = new THREE.Color('#dccab0');
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = iraqiVillageHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const radial = Math.hypot(vx, vz);
    landMask[i] = 1;
    if (radial > 278) {
      const patch = (Math.sin(vx * 0.025) * Math.cos(vz * 0.022) + 1) * 0.5;
      cTmp.copy(cDryBase).lerp(cLushTint, 0.14 + patch * 0.44);
    } else {
      const micro = (Math.sin(vx * 0.037 + vz * 0.021) + Math.cos(vz * 0.043 - vx * 0.019)) * 0.25 + 0.5;
      cTmp.copy(cSunWarm).lerp(cDryBase, micro * 0.65).lerp(cLushTint, Math.max(0, micro - 0.56) * 0.28);
    }

    colArr[i * 3] = cTmp.r;
    colArr[i * 3 + 1] = cTmp.g;
    colArr[i * 3 + 2] = cTmp.b;
  }

  // Bake soft feathered agricultural green plots directly into terrain vertex colors (NO hard boxes!)
  for (let i = 0; i < layout.plots.length; i++) {
    const pl = layout.plots[i];
    const cos = Math.cos(pl.yaw);
    const sin = Math.sin(pl.yaw);
    const hw = pl.w * 0.5;
    const hd = pl.d * 0.5;
    const feather = 6.5;
    const bound = Math.hypot(hw + feather, hd + feather);
    const ix0 = Math.max(0, Math.floor((pl.cx - bound + VILLAGE_HALF) / cellSize));
    const ix1 = Math.min(terrainSegs, Math.ceil((pl.cx + bound + VILLAGE_HALF) / cellSize));
    const iz0 = Math.max(0, Math.floor((pl.cz - bound + VILLAGE_HALF) / cellSize));
    const iz1 = Math.min(terrainSegs, Math.ceil((pl.cz + bound + VILLAGE_HALF) / cellSize));
    cTmp.copy(cPlotTint).lerp(cPlotAltTint, pl.shade);

    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const idx = iz * terrainStride + ix;
        if (!landMask[idx]) continue;
        const dx = posAttr.getX(idx) - pl.cx;
        const dz = posAttr.getZ(idx) - pl.cz;
        const lx = Math.abs(dx * cos - dz * sin);
        const lz = Math.abs(dx * sin + dz * cos);
        const fx = 1 - smoothstep(hw - 3.5, hw + feather, lx);
        const fz = 1 - smoothstep(hd - 3.5, hd + feather, lz);
        const w = fx * fz * 0.55;
        if (w <= 0.004) continue;
        colArr[idx * 3] = colArr[idx * 3] * (1 - w) + cTmp.r * w;
        colArr[idx * 3 + 1] = colArr[idx * 3 + 1] * (1 - w) + cTmp.g * w;
        colArr[idx * 3 + 2] = colArr[idx * 3 + 2] * (1 - w) + cTmp.b * w;
      }
    }
  }

  // Smoothly warm & clear terrain vertices along road corridors so roads merge organically into ground
  const roadMargin = 6.2;
  for (let ri = 0; ri < layout.roads.length; ri++) {
    const road = layout.roads[ri];
    const pts = road.points;
    const halfW = road.width * 0.5;
    for (let si = 0; si < pts.length - 1; si++) {
      const a = pts[si];
      const b = pts[si + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz || 1;
      const pad = halfW + roadMargin;
      const ix0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad + VILLAGE_HALF) / cellSize));
      const ix1 = Math.min(terrainSegs, Math.ceil((Math.max(a.x, b.x) + pad + VILLAGE_HALF) / cellSize));
      const iz0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - pad + VILLAGE_HALF) / cellSize));
      const iz1 = Math.min(terrainSegs, Math.ceil((Math.max(a.z, b.z) + pad + VILLAGE_HALF) / cellSize));

      for (let iz = iz0; iz <= iz1; iz++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const idx = iz * terrainStride + ix;
          if (!landMask[idx]) continue;
          const vx = posAttr.getX(idx);
          const vz = posAttr.getZ(idx);
          const t = Math.max(0, Math.min(1, ((vx - a.x) * abx + (vz - a.z) * abz) / lenSq));
          const cx = a.x + abx * t;
          const cz = a.z + abz * t;
          const dist = Math.hypot(vx - cx, vz - cz);
          const w = (1 - smoothstep(halfW * 0.6, halfW + roadMargin, dist)) * 0.85;
          if (w <= 0.005) continue;
          colArr[idx * 3] = colArr[idx * 3] * (1 - w) + cRoadEarth.r * w;
          colArr[idx * 3 + 1] = colArr[idx * 3 + 1] * (1 - w) + cRoadEarth.g * w;
          colArr[idx * 3 + 2] = colArr[idx * 3 + 2] * (1 - w) + cRoadEarth.b * w;
        }
      }
    }
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  terrainGeo.computeVertexNormals();
  terrainGeo.computeBoundingSphere();

  const terrainMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: groundTex.map,
      vertexColors: true,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.castShadow = false;
  terrainMesh.receiveShadow = false;
  terrainMesh.frustumCulled = true;
  terrainMesh.matrixAutoUpdate = false;
  terrainMesh.updateMatrix();
  root.add(terrainMesh);

  // Seamless outer ground apron fitted cleanly inside 1,400m far plane & warm dusty fog
  const skirtGeo = trackGeo(new THREE.RingGeometry(VILLAGE_HALF - 4, 1380, 28));
  skirtGeo.rotateX(-Math.PI * 0.5);
  const skirtMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color('#a48c6b'),
    })
  );
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = -0.28;
  skirtMesh.castShadow = false;
  skirtMesh.receiveShadow = false;
  skirtMesh.matrixAutoUpdate = false;
  skirtMesh.updateMatrix();
  root.add(skirtMesh);

  // Rivers and canals removed — no water ribbon geometry generated.

  // =========================================================================
  // 3. SQUAD AL BASRAH ROADS: WEATHERED DUSTY ASPHALT BOULEVARD + DIRT ALLEYS
  //    Both are 100% opaque Early-Z friendly with zero transparent overdraw.
  // =========================================================================
  const roadTex = trackTex(createDirtRoadTextures512(safeAniso));
  const asphaltTex = trackTex(createDustyAsphaltTextures512(safeAniso));
  const mainRoadBucket = createBucket(true);
  const alleyRoadBucket = createBucket(true);
  for (let i = 0; i < layout.roads.length; i++) {
    const road = layout.roads[i];
    if (road.kind === 'main') {
      appendRoadRibbon(mainRoadBucket, road, 0.052 + (i % 3) * 0.004, 1.0, false);
    } else {
      appendRoadRibbon(alleyRoadBucket, road, 0.032 + (i % 3) * 0.004, 0.94, true);
    }
  }
  if (mainRoadBucket.pos.length > 0) {
    const asphaltGeo = trackGeo(finalizeBucketGeometry(mainRoadBucket));
    const asphaltMat = trackMat(
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
        map: asphaltTex.map,
        transparent: false,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
    asphaltMesh.name = 'BasraMainAsphaltRoads';
    asphaltMesh.castShadow = false;
    asphaltMesh.receiveShadow = false;
    asphaltMesh.frustumCulled = true;
    asphaltMesh.matrixAutoUpdate = false;
    asphaltMesh.updateMatrix();
    root.add(asphaltMesh);
  }
  if (alleyRoadBucket.pos.length > 0) {
    const roadGeo = trackGeo(finalizeBucketGeometry(alleyRoadBucket));
    const roadMat = trackMat(
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
        map: roadTex.map,
        vertexColors: true,
        transparent: false,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.name = 'BasraDirtAlleys';
    roadMesh.castShadow = false;
    roadMesh.receiveShadow = false;
    roadMesh.frustumCulled = true;
    roadMesh.matrixAutoUpdate = false;
    roadMesh.updateMatrix();
    root.add(roadMesh);
  }

  // Canal bridges omitted because all rivers and canals have been removed.

  // =========================================================================
  // 6. 500 UNIQUE PROCEDURAL IRAQI HOUSES (2x2 SPATIALLY CHUNKED FOR CULLING)
  // =========================================================================
  const wallTex = trackTex(createWallPlasterTextures512(safeAniso));
  const roofTex = trackTex(createRoofTextures512(safeAniso));
  const tinTex = trackTex(createTinSheetTextures512(safeAniso));

  // Sun-bleached Squad Al Basrah concrete & limestone plaster palette
  const BASRA_WALL_COLORS = ['#dcd1be', '#cec3b0', '#bbb3a6', '#cbb79c'];
  const wallPalette = BASRA_WALL_COLORS.map((hex) => new THREE.Color(hex));
  const cBalconyConcrete = new THREE.Color('#bfb6a7');
  const wallMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: wallTex.map,
      vertexColors: true,
    })
  );
  const roofMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: roofTex.map,
    })
  );
  const tinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tinTex.map,
      roughness: 0.65,
      metalness: 0.25,
      envMapIntensity: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const doorMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(VILLAGE_DOOR_COLOR),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const windowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(VILLAGE_WINDOW_COLOR),
      roughness: 0.42,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const gateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#343B40'),
      roughness: 0.72,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const quadBuckets = Array.from({ length: 4 }, () => ({
    walls: createBucket(true),
    roofs: createBucket(false),
    tin: createBucket(false),
    doors: createBucket(false),
    windows: createBucket(false),
    gates: createBucket(false),
  }));

  for (let i = 0; i < layout.houses.length; i++) {
    const h = layout.houses[i];
    const quadIdx = (h.x >= 0 ? 1 : 0) + (h.z >= 0 ? 2 : 0);
    const qb = quadBuckets[quadIdx];
    const parts: VillageHouseBox[] = buildHouseParts(h);
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    const baseGround = Math.max(0, iraqiVillageHeightAt(h.x, h.z));
    const stories = getBasraHouseStories(h);
    const extraH = (stories - 1) * BASRA_EXTRA_STORY_HEIGHT_M;
    const wallCol = wallPalette[h.wallColorIndex];

    // Raise solid wall OBB height in-place so bullets collide cleanly with 2-3 story concrete facades
    if (extraH > 0) {
      for (let ci = 0; ci < h.colliders.length; ci++) {
        const obb = h.colliders[ci];
        if (obb.maxY >= baseGround + h.height * 0.8) {
          obb.maxY += extraH;
        }
      }
    }

    // Track main wall block to stamp concrete balconies, cornice bands & upper-story windows
    let primaryWall: VillageHouseBox | null = null;
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j];
      if (p.kind === 'wall' && p.baseY < 0.1 && (!primaryWall || p.w * p.d > primaryWall.w * primaryWall.d)) {
        primaryWall = p;
      }
      const wx = h.x + p.lx * c + p.lz * s;
      const wz = h.z - p.lx * s + p.lz * c;
      let wy = baseGround + p.baseY;
      let ph = p.h;

      if (extraH > 0) {
        if (p.kind === 'wall' && p.baseY < 0.1) {
          ph += extraH;
        } else if (p.kind === 'wall' && p.baseY >= h.height * 0.9) {
          wy += extraH;
        } else if (p.kind === 'roof' || p.kind === 'parapet') {
          wy += extraH;
        } else if (p.kind === 'door' && p.baseY >= h.height * 0.9) {
          wy += extraH;
        }
      }

      if (p.kind === 'wall' || p.kind === 'parapet' || p.kind === 'courtyard_wall') {
        const col = wallPalette[p.colorIndex ?? h.wallColorIndex];
        appendOrientedBox(qb.walls, wx, wy, wz, p.w, ph, p.d, h.yaw, col, 0.78);
      } else if (p.kind === 'roof') {
        appendOrientedBox(qb.roofs, wx, wy, wz, p.w, ph, p.d, h.yaw);
      } else if (p.kind === 'tin') {
        appendOrientedBox(qb.tin, wx, wy, wz, p.w, ph, p.d, h.yaw);
      } else if (p.kind === 'door') {
        appendOrientedBox(qb.doors, wx, wy, wz, p.w, ph, p.d, h.yaw);
      } else if (p.kind === 'window') {
        appendOrientedBox(qb.windows, wx, wy, wz, p.w, ph, p.d, h.yaw);
      } else if (p.kind === 'gate') {
        appendOrientedBox(qb.gates, wx, wy, wz, p.w, ph, p.d, h.yaw);
      }
    }

    // Add unmistakable Squad Al Basrah multi-story facade details (floor bands, balconies, upper windows)
    if (stories > 1 && primaryWall) {
      const pw = primaryWall;
      const toW = (lx: number, lz: number) => ({
        x: h.x + lx * c + lz * s,
        z: h.z - lx * s + lz * c,
      });

      for (let fl = 1; fl < stories; fl++) {
        const floorY = baseGround + h.height + (fl - 1) * BASRA_EXTRA_STORY_HEIGHT_M;
        // Concrete floor-divider cornice ledge protruding cleanly from facade
        const bandP = toW(pw.lx, pw.lz);
        appendOrientedBox(qb.walls, bandP.x, floorY - 0.16, bandP.z, pw.w + 0.3, 0.24, pw.d + 0.3, h.yaw, cBalconyConcrete, 0.85);

        // Projecting concrete balcony + low parapet rail on front (+Z) face
        const balcW = Math.min(pw.w * 0.56, 4.8);
        const balcZ = pw.lz + pw.d * 0.5 + 0.58;
        const balcP = toW(pw.lx, balcZ);
        appendOrientedBox(qb.walls, balcP.x, floorY - 0.12, balcP.z, balcW, 0.22, 1.15, h.yaw, cBalconyConcrete, 0.84);
        const railP = toW(pw.lx, balcZ + 0.46);
        appendOrientedBox(qb.walls, railP.x, floorY + 0.1, railP.z, balcW, 0.88, 0.18, h.yaw, wallCol, 0.88);
        // Balcony dark doorway
        const bdP = toW(pw.lx, pw.lz + pw.d * 0.5 + 0.065);
        appendOrientedBox(qb.doors, bdP.x, floorY + 0.04, bdP.z, 1.05, 2.05, 0.11, h.yaw);

        // Upper-story dark recessed windows along front, back & side facades
        const winY = floorY + 0.95;
        const winOffsets = pw.w >= 9.5 ? [-pw.w * 0.34, pw.w * 0.34] : [pw.w * 0.28];
        for (const wxOff of winOffsets) {
          const wf = toW(pw.lx + wxOff, pw.lz + pw.d * 0.5 + 0.065);
          appendOrientedBox(qb.windows, wf.x, winY, wf.z, 1.25, 1.05, 0.11, h.yaw);
          const wb = toW(pw.lx - wxOff, pw.lz - pw.d * 0.5 - 0.065);
          appendOrientedBox(qb.windows, wb.x, winY, wb.z, 1.25, 1.05, 0.11, h.yaw);
        }
        if (pw.d >= 6.0) {
          const wsL = toW(pw.lx - pw.w * 0.5 - 0.065, pw.lz);
          appendOrientedBox(qb.windows, wsL.x, winY, wsL.z, 0.11, 1.05, 1.25, h.yaw);
          const wsR = toW(pw.lx + pw.w * 0.5 + 0.065, pw.lz);
          appendOrientedBox(qb.windows, wsR.x, winY, wsR.z, 0.11, 1.05, 1.25, h.yaw);
        }
      }

      // ~35% of 2-3 story Iraqi roofs feature exposed vertical concrete rebar columns waiting for another floor
      if (i % 3 === 0) {
        const roofTop = baseGround + h.height + extraH + 0.08;
        for (const cxOff of [-pw.w * 0.42, pw.w * 0.42]) {
          for (const czOff of [-pw.d * 0.4, pw.d * 0.4]) {
            const rp = toW(pw.lx + cxOff, pw.lz + czOff);
            appendOrientedBox(qb.walls, rp.x, roofTop, rp.z, 0.34, 1.65, 0.34, h.yaw, cBalconyConcrete, 0.85);
          }
        }
      }
    }
  }

  const addStaticMesh = (bucket: MeshBucket, mat: THREE.Material) => {
    if (bucket.pos.length === 0) return;
    const g = trackGeo(finalizeBucketGeometry(bucket));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    root.add(m);
  };

  for (let qi = 0; qi < quadBuckets.length; qi++) {
    const qb = quadBuckets[qi];
    addStaticMesh(qb.walls, wallMat);
    addStaticMesh(qb.roofs, roofMat);
    addStaticMesh(qb.tin, tinMat);
    addStaticMesh(qb.doors, doorMat);
    addStaticMesh(qb.windows, windowMat);
    addStaticMesh(qb.gates, gateMat);
  }

  // =========================================================================
  // 7. SPATIALLY CHUNKED LIGHTWEIGHT OPAQUE SHRUBS (ZERO ALPHA-DISCARD OVERDRAW)
  //    Replaces 1,200 heavy HD alpha-tested fern GLBs that stalled mobile TBDR GPUs.
  // =========================================================================
  const shrubChunkEntries: Array<{ mesh: THREE.InstancedMesh; bounds: SpatialChunkBounds }> = [];
  const shrubInsts: THREE.InstancedMesh[] = [];
  if (layout.shrubs.length > 0) {
    const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.58, 0));
    shrubGeo.scale(1.22, 0.72, 1.18);
    shrubGeo.translate(0, 0.34, 0);
    shrubGeo.computeVertexNormals();
    shrubGeo.computeBoundingSphere();

    const shrubMat = trackMat(
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
      })
    );
    const shrubPalette = [
      new THREE.Color('#465c30'),
      new THREE.Color('#526a36'),
      new THREE.Color('#3c5028'),
      new THREE.Color('#5e733d'),
    ];
    const dummy = new THREE.Object3D();
    const shrubGroups = groupItemsByGridChunk(layout.shrubs, VILLAGE_HALF, 6);
    shrubGroups.forEach((items, key) => {
      if (items.length === 0) return;
      const inst = new THREE.InstancedMesh(shrubGeo, shrubMat, items.length);
      inst.name = `BasraShrubs_c${key}`;
      inst.castShadow = false;
      inst.receiveShadow = false;
      for (let i = 0; i < items.length; i++) {
        const s = items[i];
        dummy.position.set(s.x, s.y - 0.06, s.z);
        dummy.rotation.set(s.leanX * 0.5, s.yaw, s.leanZ * 0.5);
        dummy.scale.set(s.height * 0.95, s.height * 0.72, s.height * 0.95);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, shrubPalette[s.tintIndex % shrubPalette.length]);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      shrubInsts.push(inst);
      shrubChunkEntries.push({ mesh: inst, bounds: computeChunkBoundsXZ(items) });
      root.add(inst);
    });
  }

  // =========================================================================
  // 8. HOSTED GLB PALMS (1,800) & TREES (950) — SPATIALLY CHUNKED & DISTANCE-CULLED
  // =========================================================================
  const palmPlacements: FoliagePlacement[] = layout.palms.map((p) => ({
    species: 'palm',
    zone: 'river_oasis',
    trunkRadius: p.trunkRadius,
    x: p.x,
    y: p.y,
    z: p.z,
    heightM: p.height,
    yaw: p.yaw,
    leanX: p.leanX,
    leanZ: p.leanZ,
    tintIndex: p.frondColorIndex,
  }));
  const realisticTrees: FoliagePlacement[] = [];
  const tree1: FoliagePlacement[] = [];
  const tree2: FoliagePlacement[] = [];
  for (let i = 0; i < layout.trees.length; i++) {
    const t = layout.trees[i];
    const fp: FoliagePlacement = {
      species: t.species,
      zone: 'river_oasis',
      trunkRadius: t.trunkRadius,
      x: t.x,
      y: t.y,
      z: t.z,
      heightM: t.height,
      yaw: t.yaw,
      leanX: t.leanX,
      leanZ: t.leanZ,
      tintIndex: t.tintIndex,
    };
    if (t.species === 'realisticTree') realisticTrees.push(fp);
    else if (t.species === 'tree1') tree1.push(fp);
    else tree2.push(fp);
  }

  const hostedFoliage = createHostedFoliageSystem(
    {
      placements: [...palmPlacements, ...realisticTrees, ...tree1, ...tree2],
      palms: palmPlacements,
      realisticTrees,
      tree1,
      tree2,
      ferns1: [],
      ferns2: [],
    },
    {
      palmCastShadow: false,
      chunkGridSize: 6,
      palmCullDistance: 360,
      treeCullDistance: 270,
    }
  );
  root.add(hostedFoliage.root);

  let lastShrubCamX = NaN;
  let lastShrubCamZ = NaN;

  const update = (elapsedSec: number, camX?: number, camZ?: number) => {
    hostedFoliage.update(elapsedSec, 0.42, camX, camZ);
    if (typeof camX === 'number' && typeof camZ === 'number' && Number.isFinite(camX) && Number.isFinite(camZ)) {
      if (
        !Number.isFinite(lastShrubCamX) ||
        Math.abs(camX - lastShrubCamX) > 12 ||
        Math.abs(camZ - lastShrubCamZ) > 12
      ) {
        lastShrubCamX = camX;
        lastShrubCamZ = camZ;
        for (let i = 0; i < shrubChunkEntries.length; i++) {
          const entry = shrubChunkEntries[i];
          entry.mesh.visible = isChunkWithinCullDistance(entry.bounds, camX, camZ, 190);
        }
      }
    }
  };

  const dispose = () => {
    details.dispose();
    hostedFoliage.dispose();
    shrubInsts.forEach((inst) => {
      root.remove(inst);
      inst.dispose();
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return { root, layout, update, dispose };
}
