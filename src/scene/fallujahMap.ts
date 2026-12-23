import * as THREE from 'three';
import {
  Aabb3,
  DesertTruckState,
  SECONDARY_COOKOFF_DELAY_SEC,
  WalkableSlab,
  computeBlastDamage,
} from './desertOutpostMath';
import type { ClayHouseCollider, ClayHouseRayHit } from './clayHousesMath';
import type { DesertOutpostMapHandle, DesertTruckVisual } from './desertOutpostMap';
import {
  FALLUJAH_PLAYABLE_LIMIT,
  FALLUJAH_SIZE,
  FallujahBox3D,
  FallujahLayout,
  fallujahHeightAt,
  generateFallujahLayout,
} from './fallujahMapMath';
import { createHostedFoliageSystem } from './hostedFoliage';
import type { FoliagePlacement } from './squadFoliageLayout';
import { buildFallujahProceduralUrbanPack } from './fallujahProceduralDetails';
import { FALLUJAH_HEX } from './fallujahProceduralMath';

interface ColorBucket {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

function createBucket(): ColorBucket {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function pushFace(
  b: ColorBucket,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
  uSpan: number,
  vSpan: number,
  r: number,
  g: number,
  bl: number
) {
  const base = b.pos.length / 3;
  b.pos.push(...p0, ...p1, ...p2, ...p3);
  b.norm.push(...n, ...n, ...n, ...n);
  b.uv.push(0, 0, uSpan, 0, uSpan, vSpan, 0, vSpan);
  b.col.push(r, g, bl, r, g, bl, r, g, bl, r, g, bl);
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/**
 * Appends an axis-aligned solid box with baked subtle directional shading
 * (warm sunlit tops, cooler shaded flanks, grounded darker undersides)
 * so Fallujah buildings look crisp and volumetric with ZERO shadow-map cost.
 */
function appendBox(b: ColorBucket, box: FallujahBox3D, color: THREE.Color, uvScale = 0.25) {
  const { minX: x0, minY: y0, minZ: z0, maxX: x1, maxY: y1, maxZ: z1 } = box;
  const w = Math.max(0.01, x1 - x0);
  const h = Math.max(0.01, y1 - y0);
  const d = Math.max(0.01, z1 - z0);

  const cr = color.r;
  const cg = color.g;
  const cb = color.b;

  // Top (+Y) sunlit
  pushFace(b, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], w * uvScale, d * uvScale, Math.min(1, cr * 1.07), Math.min(1, cg * 1.05), Math.min(1, cb * 1.01));
  // Bottom (-Y) dark ambient
  pushFace(b, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], w * uvScale, d * uvScale, cr * 0.60, cg * 0.60, cb * 0.62);
  // Front (+Z) warm daylight
  pushFace(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], w * uvScale, h * uvScale, cr * 0.99, cg * 0.97, cb * 0.94);
  // Back (-Z) cool shadow tint
  pushFace(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], w * uvScale, h * uvScale, cr * 0.78, cg * 0.80, cb * 0.85);
  // Right (+X) sunlit side
  pushFace(b, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], d * uvScale, h * uvScale, cr * 1.03, cg * 1.0, cb * 0.96);
  // Left (-X) shaded side
  pushFace(b, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], d * uvScale, h * uvScale, cr * 0.82, cg * 0.84, cb * 0.88);
}

/**
 * Appends a quick decorative box without needing a full FallujahBox3D record.
 */
function appendRawBox(
  b: ColorBucket,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  color: THREE.Color,
  uvScale = 0.25
) {
  appendBox(
    b,
    { minX: x0, minY: y0, minZ: z0, maxX: x1, maxY: y1, maxZ: z1, kind: 'twall', solid: false, bulletSolid: false, colorHex: '#ffffff' },
    color,
    uvScale
  );
}

function finalizeBucket(b: ColorBucket): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}

function makeCanvasTex(
  w: number,
  h: number,
  maxAniso: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.max(1, Math.min(4, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createFallujahWallTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(4109);
    ctx.fillStyle = '#ece5d6';
    ctx.fillRect(0, 0, w, h);

    // Broad organic sun-bleached stucco plaster mottling (no dot grids)
    for (let i = 0; i < 65; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const rx = 28 + rand() * 58;
      const ry = 18 + rand() * 40;
      const alpha = 0.03 + rand() * 0.045;
      ctx.fillStyle = rand() > 0.45
        ? `rgba(164,142,110,${alpha.toFixed(3)})`
        : `rgba(255,250,240,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine organic limestone/stucco grain
    for (let i = 0; i < 9000; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const s = rand() > 0.8 ? 2 : 1;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(132,114,88,0.055)' : 'rgba(255,252,245,0.06)';
      ctx.fillRect(px, py, s, s);
    }

    // Very faint masonry course lines
    ctx.fillStyle = 'rgba(118,100,76,0.045)';
    for (let y = 0; y < h; y += 64) {
      ctx.fillRect(0, y, w, 1);
    }

    // Subtle peeling plaster exposing warm terracotta brick underlayer patches
    for (let i = 0; i < 18; i++) {
      const bx = rand() * w;
      const by = rand() * h;
      const bw = 18 + rand() * 34;
      const bh = 12 + rand() * 24;
      ctx.fillStyle = 'rgba(136,84,62,0.16)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(72,58,42,0.22)';
      ctx.lineWidth = 1;
      for (let ry = by + 4; ry < by + bh; ry += 6) {
        ctx.beginPath();
        ctx.moveTo(bx, ry);
        ctx.lineTo(bx + bw, ry);
        ctx.stroke();
      }
    }

    // Small bullet-impact pockmarks & shrapnel scars clustered organically
    for (let i = 0; i < 55; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const r = 1.4 + rand() * 2.4;
      ctx.fillStyle = 'rgba(54,48,40,0.26)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(218,204,182,0.22)';
      ctx.beginPath();
      ctx.arc(px - 0.6, py - 0.6, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle lower-wall dust splash & war grime
    const grad = ctx.createLinearGradient(0, h * 0.64, 0, h);
    grad.addColorStop(0, 'rgba(138,118,90,0)');
    grad.addColorStop(1, 'rgba(92,76,58,0.24)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.64, w, h * 0.36);
  });
}

function createFallujahBumpTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, false, (ctx, w, h) => {
    const rand = mulberry32(8213);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const v = 114 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 16 + rand() * 34, 12 + rand() * 26, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 5500; i++) {
      const v = 108 + Math.floor(rand() * 40);
      ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      ctx.fillRect(rand() * w, rand() * h, 1, 1);
    }
    ctx.fillStyle = 'rgba(72,72,72,0.16)';
    for (let y = 0; y < h; y += 64) {
      ctx.fillRect(0, y, w, 1);
    }
  });
}

function createFallujahGroundTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(9907);
    ctx.fillStyle = '#d3bc9a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(168,140,102,0.09)' : 'rgba(232,216,184,0.09)';
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 36 + rand() * 64, 16 + rand() * 34, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 10000; i++) {
      const sz = rand() > 0.85 ? 2 : 1;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(148,120,84,0.11)' : 'rgba(242,226,196,0.10)';
      ctx.fillRect(rand() * w, rand() * h, sz, sz);
    }
  });
}

function drawAsphaltBase(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, withSandEdges: boolean) {
  const rand = mulberry32(seed);
  ctx.fillStyle = FALLUJAH_HEX.asphalt;
  ctx.fillRect(0, 0, w, h);

  // Soft tonal variation across weathered sun-baked asphalt
  for (let i = 0; i < 48; i++) {
    const shade = 78 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgba(${shade + 4},${shade + 1},${shade - 4},0.16)`;
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 28 + rand() * 64, 34 + rand() * 88, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth fine aggregate noise (randomized, zero lattice dots!)
  for (let i = 0; i < 14000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(38,36,34,0.12)' : 'rgba(148,140,128,0.09)';
    ctx.fillRect(x, y, 1, 1);
  }

  // Subtle dark wheel-wear ruts in both driving lanes
  const rut1 = ctx.createLinearGradient(w * 0.2, 0, w * 0.42, 0);
  rut1.addColorStop(0, 'rgba(28,26,24,0)');
  rut1.addColorStop(0.5, 'rgba(28,26,24,0.12)');
  rut1.addColorStop(1, 'rgba(28,26,24,0)');
  ctx.fillStyle = rut1;
  ctx.fillRect(w * 0.2, 0, w * 0.22, h);

  const rut2 = ctx.createLinearGradient(w * 0.58, 0, w * 0.8, 0);
  rut2.addColorStop(0, 'rgba(28,26,24,0)');
  rut2.addColorStop(0.5, 'rgba(28,26,24,0.12)');
  rut2.addColorStop(1, 'rgba(28,26,24,0)');
  ctx.fillStyle = rut2;
  ctx.fillRect(w * 0.58, 0, w * 0.22, h);

  // Jagged branching asphalt war cracks & patched blast potholes
  ctx.strokeStyle = 'rgba(24,22,19,0.44)';
  ctx.lineWidth = 2;
  for (let c = 0; c < 11; c++) {
    let cx = rand() * w;
    let cy = rand() * h;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 48;
      cy += (rand() - 0.5) * 58;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  for (let p = 0; p < 8; p++) {
    ctx.fillStyle = p % 2 === 0 ? 'rgba(42,38,34,0.28)' : 'rgba(146,126,96,0.22)';
    ctx.beginPath();
    ctx.ellipse(rand() * w, rand() * h, 14 + rand() * 24, 10 + rand() * 18, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  if (withSandEdges) {
    const edgeL = ctx.createLinearGradient(0, 0, w * 0.16, 0);
    edgeL.addColorStop(0, 'rgba(201,178,139,0.62)');
    edgeL.addColorStop(1, 'rgba(201,178,139,0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(0, 0, w * 0.16, h);

    const edgeR = ctx.createLinearGradient(w, 0, w * 0.84, 0);
    edgeR.addColorStop(0, 'rgba(201,178,139,0.62)');
    edgeR.addColorStop(1, 'rgba(201,178,139,0)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(w * 0.84, 0, w * 0.16, h);
  }
}

function createFallujahAsphaltTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, maxAniso, true, (ctx, w, h) => {
    drawAsphaltBase(ctx, w, h, 2027, true);
    // Cracked scarred yellow lane line (worn from tank treads & rubble!)
    ctx.strokeStyle = 'rgba(28,25,22,0.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.31, 48);
    ctx.lineTo(w * 0.38, 138);
    ctx.lineTo(w * 0.33, 224);
    ctx.lineTo(w * 0.41, 312);
    ctx.stroke();

    // Crisp faded yellow center dashed line
    ctx.fillStyle = 'rgba(232,196,92,0.80)';
    for (let y = 20; y < h; y += 128) {
      ctx.fillRect(w * 0.5 - 4, y, 8, 64);
    }
    // Clean white shoulder lines
    ctx.fillStyle = 'rgba(232,226,214,0.48)';
    ctx.fillRect(w * 0.06, 0, 5, h);
    ctx.fillRect(w * 0.94 - 5, 0, 5, h);
  });
}

function createFallujahStreetTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, maxAniso, true, (ctx, w, h) => {
    drawAsphaltBase(ctx, w, h, 6199, true);
  });
}

function createIntersectionPatchTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    drawAsphaltBase(ctx, w, h, 7717, false);
    // Subtle dusty Iraqi crosswalk bars on west & east edges of junction
    ctx.fillStyle = 'rgba(232,226,214,0.34)';
    for (let y = 22; y < h - 20; y += 30) {
      ctx.fillRect(8, y, 22, 12);
      ctx.fillRect(w - 30, y, 22, 12);
    }
  });
}

function createMosqueTileTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    ctx.fillStyle = '#ddd2bc';
    ctx.fillRect(0, 0, w, h);
    const step = 32;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const checker = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = checker ? '#e2d7c2' : '#d2c5ad';
        ctx.fillRect(x, y, step, step);
        ctx.strokeStyle = 'rgba(130,115,92,0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);
      }
    }
  });
}

function createHescoTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, maxAniso, true, (ctx, w, h) => {
    ctx.fillStyle = '#b9a37b';
    ctx.fillRect(0, 0, w, h);
    // Burlap speckle
    for (let i = 0; i < 1200; i++) {
      const px = (i * 53) % w;
      const py = (i * 37) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92,76,52,0.12)' : 'rgba(235,220,185,0.10)';
      ctx.fillRect(px, py, 2, 2);
    }
    // Wire mesh cage lines
    ctx.strokeStyle = 'rgba(68,66,62,0.42)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });
}

function createParkGrassTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(5521);
    ctx.fillStyle = '#4f7c3e';
    ctx.fillRect(0, 0, w, h);
    // Subtle sunlit mowed stripes & warm soil variation
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(116,162,78,0.16)' : 'rgba(48,80,34,0.14)';
      ctx.fillRect(0, y, w, 32);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(130,174,82,0.14)' : 'rgba(68,104,48,0.14)';
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 18 + rand() * 34, 14 + rand() * 24, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(164,198,104,0.12)' : 'rgba(38,68,26,0.12)';
      ctx.fillRect(rand() * w, rand() * h, 1, 2);
    }
  });
}

function createTowerFacadeTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(8831);
    ctx.fillStyle = '#d9ccb6';
    ctx.fillRect(0, 0, w, h);
    // Subtle stucco mottling
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(148,128,98,0.08)' : 'rgba(255,250,238,0.09)';
      ctx.fillRect(rand() * w, rand() * h, 24 + rand() * 44, 12 + rand() * 28);
    }
    // 4 bays wide x 4 floors high repeatable tile
    const bays = 4;
    const floors = 4;
    const cellW = w / bays;
    const cellH = h / floors;
    for (let f = 0; f < floors; f++) {
      const fy = f * cellH;
      // Floor slab cornice band
      ctx.fillStyle = '#b9aa92';
      ctx.fillRect(0, fy, w, 6);
      ctx.fillStyle = 'rgba(72,62,48,0.22)';
      ctx.fillRect(0, fy + 6, w, 3);
      for (let b = 0; b < bays; b++) {
        const bx = b * cellW;
        const wx = bx + 11;
        const wy = fy + 16;
        const ww = cellW - 22;
        const wh = cellH - 26;
        // Recessed balcony shadow / window glass
        ctx.fillStyle = rand() > 0.25 ? '#263138' : '#3a464e';
        ctx.fillRect(wx, wy, ww, wh);
        // Window frame & center divider
        ctx.strokeStyle = '#6c5a44';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.fillStyle = '#6c5a44';
        ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        // Balcony concrete rail across lower third
        ctx.fillStyle = '#cfc2ac';
        ctx.fillRect(wx - 3, wy + wh * 0.66, ww + 6, wh * 0.34);
        ctx.fillStyle = 'rgba(60,50,38,0.28)';
        ctx.fillRect(wx - 3, wy + wh * 0.66, ww + 6, 3);
        // Occasional dark AC unit box under sill
        if (rand() > 0.4) {
          ctx.fillStyle = '#9c968d';
          ctx.fillRect(wx + 4, wy + wh - 11, 10, 8);
        }
      }
    }
  });
}

function createShopSignTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 64, maxAniso, true, (ctx, w, h) => {
    ctx.fillStyle = '#1b4f5c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e5b94c';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f8f2e2';
    ctx.fillRect(28, 22, 54, 8);
    ctx.fillRect(94, 18, 42, 16);
    ctx.fillRect(148, 22, 72, 8);
    ctx.fillStyle = '#e5b94c';
    ctx.fillRect(42, 38, 172, 6);
  });
}

function createCraterTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(5581);
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    // Wide outer scorched soot halo fading cleanly into asphalt
    const soot = ctx.createRadialGradient(cx, cy, w * 0.16, cx, cy, w * 0.49);
    soot.addColorStop(0, 'rgba(20,17,14,0.96)');
    soot.addColorStop(0.55, 'rgba(28,24,20,0.82)');
    soot.addColorStop(0.78, 'rgba(42,36,28,0.38)');
    soot.addColorStop(1, 'rgba(42,36,28,0)');
    ctx.fillStyle = soot;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.49, 0, Math.PI * 2);
    ctx.fill();

    // Jagged broken dirt/rubble pit inside blast core
    ctx.fillStyle = '#6c5640';
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = w * (0.24 + rand() * 0.08);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Deeper shadowed rubble depression center
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.22);
    core.addColorStop(0, '#2a221a');
    core.addColorStop(0.65, '#4b3b2c');
    core.addColorStop(1, 'rgba(92,74,56,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.22, 0, Math.PI * 2);
    ctx.fill();

    // Broken concrete pebbles & cracks radiating from blast rim
    ctx.strokeStyle = 'rgba(18,16,14,0.72)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rand() * 0.35;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * w * 0.22, cy + Math.sin(a) * w * 0.22);
      ctx.lineTo(cx + Math.cos(a) * w * (0.36 + rand() * 0.1), cy + Math.sin(a) * w * (0.36 + rand() * 0.1));
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * w * 0.31;
      ctx.fillStyle = rand() > 0.5 ? '#968771' : '#3a332b';
      ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3 + rand() * 5, 3 + rand() * 4);
    }
  });
}

function createRugTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    ctx.fillStyle = '#7e2a25';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4aa58';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#243a4d';
    ctx.lineWidth = 8;
    ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.fillStyle = '#243a4d';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 44);
    ctx.lineTo(w - 44, h * 0.5);
    ctx.lineTo(w * 0.5, h - 44);
    ctx.lineTo(44, h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d4aa58';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 84);
    ctx.lineTo(w - 84, h * 0.5);
    ctx.lineTo(w * 0.5, h - 84);
    ctx.lineTo(84, h * 0.5);
    ctx.closePath();
    ctx.fill();
  });
}

function createTWallTex(maxAniso: number): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, maxAniso, true, (ctx, w, h) => {
    const rand = mulberry32(3191);
    ctx.fillStyle = '#9e978b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(62,58,52,0.14)' : 'rgba(218,210,196,0.12)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    // Faded military hazard band along upper middle
    ctx.fillStyle = 'rgba(182,148,54,0.34)';
    ctx.fillRect(0, h * 0.24, w, 14);
    ctx.fillStyle = 'rgba(34,30,26,0.38)';
    for (let x = 0; x < w; x += 28) {
      ctx.fillRect(x, h * 0.24, 14, 14);
    }
    // Lower mud & shrapnel scuffing
    const grad = ctx.createLinearGradient(0, h * 0.72, 0, h);
    grad.addColorStop(0, 'rgba(72,62,50,0)');
    grad.addColorStop(1, 'rgba(62,52,40,0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  });
}

function buildTargetTruck(
  id: number,
  x: number,
  z: number,
  yaw: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): DesertTruckVisual {
  const y = fallujahHeightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;

  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x6f684e });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x4b473a });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x262421 });
  const glassMat = new THREE.MeshPhongMaterial({ color: 0x2b363d, specular: 0x708088, shininess: 40 });
  mats.push(bodyMat, trimMat, darkMat, glassMat);

  const chassisGeo = new THREE.BoxGeometry(2.3, 0.85, 5.2);
  const cabGeo = new THREE.BoxGeometry(2.2, 1.15, 1.85);
  const glassGeo = new THREE.BoxGeometry(2.02, 0.56, 0.08);
  const bumperGeo = new THREE.BoxGeometry(2.36, 0.34, 0.32);
  const rackGeo = new THREE.BoxGeometry(1.75, 0.72, 2.25);
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 12);
  wheelGeo.rotateZ(Math.PI * 0.5);
  geos.push(chassisGeo, cabGeo, glassGeo, bumperGeo, rackGeo, wheelGeo);

  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.set(0, 0.82, 0);
  const cab = new THREE.Mesh(cabGeo, bodyMat);
  cab.position.set(0, 1.8, 1.05);
  const windshield = new THREE.Mesh(glassGeo, glassMat);
  windshield.position.set(0, 1.92, 1.98);
  const bumperF = new THREE.Mesh(bumperGeo, trimMat);
  bumperF.position.set(0, 0.56, 2.66);
  const dronesRackGroup = new THREE.Group();
  const rack = new THREE.Mesh(rackGeo, darkMat);
  rack.position.set(0, 1.62, -1.25);
  dronesRackGroup.add(rack);

  for (const [wx, wz] of [[-1.12, 1.55], [1.12, 1.55], [-1.12, -1.55], [1.12, -1.55]] as const) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(wx, 0.46, wz);
    group.add(w);
  }
  group.add(chassis, cab, windshield, bumperF, dronesRackGroup);
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  const hx = 1.2 * cos + 2.65 * sin;
  const hz = 1.2 * sin + 2.65 * cos;
  const state: DesertTruckState = {
    id, x, y, z, yaw,
    hp: 100, maxHp: 100,
    destroyed: false, cookOffPending: false, cookOffTimer: 0, smokeActive: false,
  };
  return {
    state, group, bodyMeshes: [chassis, cab], dronesRackGroup,
    colliderAabb: { minX: x - hx, maxX: x + hx, minY: y, maxY: y + 2.5, minZ: z - hz, maxZ: z + hz },
  };
}

/**
 * Builds a multi-part crescent finial for Al-Rashid Mosque dome & minarets.
 */
function createCrescentFinial(
  goldMat: THREE.Material,
  scale: number,
  geos: THREE.BufferGeometry[]
): THREE.Group {
  const g = new THREE.Group();
  const rodGeo = new THREE.CylinderGeometry(0.05 * scale, 0.08 * scale, 1.45 * scale, 8);
  const orbGeo = new THREE.SphereGeometry(0.16 * scale, 8, 6);
  const arcGeo = new THREE.TorusGeometry(0.32 * scale, 0.065 * scale, 6, 16, Math.PI * 1.45);
  geos.push(rodGeo, orbGeo, arcGeo);

  const rod = new THREE.Mesh(rodGeo, goldMat);
  rod.position.y = 0.72 * scale;
  const orb = new THREE.Mesh(orbGeo, goldMat);
  orb.position.y = 0.45 * scale;
  const arc = new THREE.Mesh(arcGeo, goldMat);
  arc.position.y = 1.52 * scale;
  arc.rotation.z = Math.PI * 0.78;
  g.add(rod, orb, arc);
  return g;
}

/**
 * Builds Fallujah — Squad Edition (1000m x 1000m):
 * - Route Michigan 4-lane divided highway with curbs, sidewalks, Jersey barriers & power lines
 * - Iconic Al-Rashid Mosque (courtyard tiles, ablution fountain, arched colonnade, ribbed turquoise
 *   onion dome + brass crescent, twin tall cylindrical minarets with balconies & pointed caps)
 * - Elevated cylindrical Fallujah Water Tower with cross-bracing columns & catwalk ring
 * - Dense orthogonal Iraqi city neighborhoods where ALL houses are solid, enterable,
 *   have real open windows on all 4 sides, and stepped walkable staircases to rooftops
 * - Checkpoint Alpha & Bravo T-walls, wired HESCO bastions, burned sedan hulls, market crates & rubble
 * - Iraqi date palms lining Route Michigan & encircling outer palm groves
 */
export function buildFallujahMap(maxAniso = 2): DesertOutpostMapHandle {
  const safeAniso = Math.max(1, Math.min(4, Math.floor(maxAniso || 1)));
  const layout: FallujahLayout = generateFallujahLayout();
  const root = new THREE.Group();
  root.name = 'FallujahSquadMapRoot';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { texs.push(t); return t; };

  const wallTex = trackTex(createFallujahWallTex(safeAniso));
  const bumpTex = trackTex(createFallujahBumpTex(safeAniso));
  const groundTex = trackTex(createFallujahGroundTex(safeAniso));
  groundTex.repeat.set(64, 64);
  const asphaltTex = trackTex(createFallujahAsphaltTex(safeAniso));
  const streetTex = trackTex(createFallujahStreetTex(safeAniso));
  const intersectionTex = trackTex(createIntersectionPatchTex(safeAniso));
  const mosqueTileTex = trackTex(createMosqueTileTex(safeAniso));
  mosqueTileTex.repeat.set(5, 5);
  const hescoTex = trackTex(createHescoTex(safeAniso));
  const craterTex = trackTex(createCraterTex(safeAniso));
  const rugTex = trackTex(createRugTex(safeAniso));
  const tWallTex = trackTex(createTWallTex(safeAniso));

  // Shared materials (ultra-low draw calls)
  const houseWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: bumpTex,
      bumpScale: 0.02,
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.1,
    })
  );
  const alleyMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: new THREE.Color(FALLUJAH_HEX.dirtRoad),
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const highwayMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: asphaltTex,
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const streetMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: streetTex,
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const intersectionMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: intersectionTex,
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const domeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(FALLUJAH_HEX.blueMosqueDome),
      roughness: 0.30,
      metalness: 0.18,
      envMapIntensity: 0.30,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0b94f,
      roughness: 0.28,
      metalness: 0.26,
      envMapIntensity: 0.35,
    })
  );
  const plasterTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0xeae0cb,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa69c8d,
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3834,
      roughness: 0.72,
      metalness: 0.22,
    })
  );
  const charredMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x383430,
      roughness: 0.94,
      metalness: 0.08,
    })
  );
  const hescoMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hescoTex,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.04,
    })
  );

  const grassTex = trackTex(createParkGrassTex(safeAniso));
  const towerFacadeTex = trackTex(createTowerFacadeTex(safeAniso));
  const shopSignTex = trackTex(createShopSignTex(safeAniso));

  // Scale terrain sand texture tiling cleanly for 5km x 5km footprint
  groundTex.repeat.set(220, 220);

  // =========================================================================
  // 1. CONTINUOUS DRY 5KM x 5KM FALLUJAH TERRAIN (ZERO RIVERS, ZERO CANALS)
  // =========================================================================
  const groundGeo = trackGeo(new THREE.PlaneGeometry(FALLUJAH_SIZE, FALLUJAH_SIZE, 64, 64));
  groundGeo.rotateX(-Math.PI * 0.5);
  const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    gPos.setY(i, fallujahHeightAt(gPos.getX(i), gPos.getZ(i)));
  }
  groundGeo.computeVertexNormals();
  const groundMesh = new THREE.Mesh(
    groundGeo,
    trackMat(new THREE.MeshLambertMaterial({ map: groundTex, color: new THREE.Color(FALLUJAH_HEX.desertGround) }))
  );
  groundMesh.matrixAutoUpdate = false;
  groundMesh.updateMatrix();
  root.add(groundMesh);

  // Outer dust skirt extending seamlessly beyond 5km horizon
  const skirtGeo = trackGeo(new THREE.RingGeometry(FALLUJAH_SIZE * 0.5 - 24, 3600, 40));
  skirtGeo.rotateX(-Math.PI * 0.5);
  const skirtMesh = new THREE.Mesh(
    skirtGeo,
    trackMat(new THREE.MeshLambertMaterial({ color: new THREE.Color(FALLUJAH_HEX.desertGround) }))
  );
  skirtMesh.position.y = -0.25;
  skirtMesh.matrixAutoUpdate = false;
  skirtMesh.updateMatrix();
  root.add(skirtMesh);

  // =========================================================================
  // 2. ROUTE MICHIGAN HIGHWAY, SIDEWALKS & ORTHOGONAL STREET GRID
  // =========================================================================
  for (let i = 0; i < layout.roads.length; i++) {
    const r = layout.roads[i];
    const isEW =
      r.id.includes('_ew') ||
      r.id.startsWith('street_') ||
      r.id.startsWith('ring_n') ||
      r.id.startsWith('ring_s');
    const pGeo = trackGeo(new THREE.PlaneGeometry(r.width, r.length));
    pGeo.rotateX(-Math.PI * 0.5);
    const uvAttr = pGeo.attributes.uv as THREE.BufferAttribute;
    const repLen = Math.max(2, Math.round(r.length / 22));
    for (let u = 0; u < uvAttr.count; u++) {
      uvAttr.setY(u, uvAttr.getY(u) * repLen);
    }
    if (isEW) pGeo.rotateY(Math.PI * 0.5);
    const mat =
      r.kind === 'alley'
        ? alleyMat
        : r.kind === 'highway'
          ? highwayMat
          : streetMat;
    const mesh = new THREE.Mesh(pGeo, mat);
    mesh.position.set(
      r.x,
      r.kind === 'highway' ? 0.05 : r.kind === 'avenue' ? 0.036 : 0.024 + (i % 3) * 0.002,
      r.z
    );
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
  }

  // Clean asphalt junction patches where Route Michigan crosses north-south avenues
  const junctionXs = [-340, -230, -148, -74, 0, 74, 148, 230, 340];
  const jPatchGeo = trackGeo(new THREE.PlaneGeometry(16.2, 16.2));
  jPatchGeo.rotateX(-Math.PI * 0.5);
  for (const jx of junctionXs) {
    const jMesh = new THREE.Mesh(jPatchGeo, intersectionMat);
    jMesh.position.set(jx, 0.056, 0);
    jMesh.matrixAutoUpdate = false;
    jMesh.updateMatrix();
    root.add(jMesh);
  }

  // Concrete sidewalks flanking Route Michigan & Central Avenue (batched into propsBucket below)
  const propsBucket = createBucket();
  const sidewalkCol = new THREE.Color('#c4b9a6');
  for (const sz of [-9.4, 9.4]) {
    const curbRuns: Array<[number, number]> = [
      [-560, -347], [-333, -235], [-225, -153], [-143, -79], [-69, -7],
      [7, 69], [79, 143], [153, 225], [235, 333], [347, 560],
    ];
    for (const [x0, x1] of curbRuns) {
      appendRawBox(propsBucket, x0, 0, sz - 1.35, x1, 0.14, sz + 1.35, sidewalkCol, 0.3);
    }
  }
  for (const sx of [-7.4, 7.4]) {
    const curbRuns: Array<[number, number]> = [
      [-300, -215], [-205, -137], [-127, -69], [-59, -9.5],
      [9.5, 59], [69, 127], [137, 205], [215, 300],
    ];
    for (const [z0, z1] of curbRuns) {
      appendRawBox(propsBucket, sx - 1.25, 0, z0, sx + 1.25, 0.13, z1, sidewalkCol, 0.3);
    }
  }

  // =========================================================================
  // 3. ALL ENTERABLE FALLUJAH HOUSES (SPATIAL CHUNKS, VERTEX-COLORED)
  // =========================================================================
  const chunkBuckets = new Map<string, ColorBucket>();
  const chunkSize = 180;
  const awningColors = [
    new THREE.Color('#8F3E31'),
    new THREE.Color('#2E5F73'),
    new THREE.Color('#A98241'),
    new THREE.Color('#6F787E'),
  ];
  const colorCache = new Map<string, THREE.Color>();
  const getColor = (hex: string): THREE.Color => {
    let c = colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      colorCache.set(hex, c);
    }
    return c;
  };

  // Support poles for bazaar awnings & rooftop satellite dishes via InstancedMesh
  const awningPoleTransforms: THREE.Matrix4[] = [];
  const dishTransforms: THREE.Matrix4[] = [];
  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scl = new THREE.Vector3();
  const _euler = new THREE.Euler();

  for (let i = 0; i < layout.houses.length; i++) {
    const h = layout.houses[i];
    const ck = `${Math.floor(h.x / chunkSize)},${Math.floor(h.z / chunkSize)}`;
    let bucket = chunkBuckets.get(ck);
    if (!bucket) {
      bucket = createBucket();
      chunkBuckets.set(ck, bucket);
    }
    for (let j = 0; j < h.boxes.length; j++) {
      const bx = h.boxes[j];
      const col = bx.kind === 'awning'
        ? awningColors[(bx.awningColorIdx ?? 0) % awningColors.length]
        : getColor(bx.colorHex);
      const uvScale = bx.kind === 'wall_ext' || bx.kind === 'wall_int' || bx.kind === 'parapet' ? 0.22 : 0.35;
      appendBox(bucket, bx, col, uvScale);

      // Subtle vertical steel support poles holding front bazaar awnings
      if (bx.kind === 'awning') {
        const isWideX = (bx.maxX - bx.minX) > (bx.maxZ - bx.minZ);
        if (isWideX) {
          const zEdge = h.yawQuarter === 0 ? bx.maxZ - 0.14 : bx.minZ + 0.14;
          for (const px of [bx.minX + 0.25, bx.maxX - 0.25]) {
            _m4.makeTranslation(px, 1.38, zEdge);
            awningPoleTransforms.push(_m4.clone());
          }
        } else {
          const xEdge = h.yawQuarter === 1 ? bx.maxX - 0.14 : bx.minX + 0.14;
          for (const pz of [bx.minZ + 0.25, bx.maxZ - 0.25]) {
            _m4.makeTranslation(xEdge, 1.38, pz);
            awningPoleTransforms.push(_m4.clone());
          }
        }
      }
    }
  }

  for (const [ck, bucket] of chunkBuckets.entries()) {
    if (bucket.pos.length === 0) continue;
    const geo = trackGeo(finalizeBucket(bucket));
    const mesh = new THREE.Mesh(geo, houseWallMat);
    mesh.name = `FallujahHousesChunk_${ck}`;
    mesh.frustumCulled = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
  }

  if (awningPoleTransforms.length > 0) {
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 2.76, 6));
    const poleInst = new THREE.InstancedMesh(poleGeo, darkMetalMat, awningPoleTransforms.length);
    awningPoleTransforms.forEach((m, idx) => poleInst.setMatrixAt(idx, m));
    poleInst.instanceMatrix.needsUpdate = true;
    poleInst.frustumCulled = false;
    poleInst.matrixAutoUpdate = false;
    poleInst.updateMatrix();
    root.add(poleInst);
  }

  // Rooftop satellite dishes across all houses & skyline towers (from layout.details)
  for (const d of layout.details.satelliteDishes) {
    _pos.set(d.x, d.y, d.z);
    _euler.set(-0.52, d.yaw, 0);
    _quat.setFromEuler(_euler);
    _scl.setScalar(d.scale ?? 1);
    _m4.compose(_pos, _quat, _scl);
    dishTransforms.push(_m4.clone());
  }

  if (dishTransforms.length > 0) {
    const dishGeo = trackGeo(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.42));
    dishGeo.rotateX(Math.PI * 0.5);
    const dishMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide }));
    const dishInst = new THREE.InstancedMesh(dishGeo, dishMat, dishTransforms.length);
    dishTransforms.forEach((m, idx) => dishInst.setMatrixAt(idx, m));
    dishInst.instanceMatrix.needsUpdate = true;
    dishInst.frustumCulled = false;
    dishInst.matrixAutoUpdate = false;
    dishInst.updateMatrix();
    root.add(dishInst);
  }

  // =========================================================================
  // 3B. OUTER SKYLINE MULTI-STORY HIGH-RISE APARTMENT TOWERS (5KM HORIZON)
  // =========================================================================
  if (layout.skylineTowers.length > 0) {
    const towerFacadeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: towerFacadeTex,
        color: 0xf4ede0,
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    const towerBucket = createBucket();
    const towerStairBucket = createBucket();
    const penthouseTransforms: THREE.Matrix4[] = [];
    const antennaTransforms: THREE.Matrix4[] = [];
    const towerTints = [
      new THREE.Color('#e8dfd0'),
      new THREE.Color('#d8cab4'),
      new THREE.Color('#cfc6b8'),
      new THREE.Color('#d4b998'),
      new THREE.Color('#c7c0b4'),
    ];
    for (const t of layout.skylineTowers) {
      const y0 = fallujahHeightAt(t.x, t.z);
      const col = towerTints[t.colorIdx % towerTints.length];
      appendRawBox(
        towerBucket,
        t.x - t.width * 0.5, y0, t.z - t.depth * 0.5,
        t.x + t.width * 0.5, y0 + t.height, t.z + t.depth * 0.5,
        col,
        0.0625
      );
      // Concrete parapet crown rim
      appendRawBox(
        propsBucket,
        t.x - t.width * 0.5 - 0.15, y0 + t.height - 0.1, t.z - t.depth * 0.5 - 0.15,
        t.x + t.width * 0.5 + 0.15, y0 + t.height + 0.95, t.z + t.depth * 0.5 + 0.15,
        new THREE.Color('#b6aa98'),
        0.15
      );
      for (const b of t.stairBoxes) {
        appendBox(towerStairBucket, b, getColor(b.colorHex), 0.25);
      }
      if (t.hasPenthouse) {
        _pos.set(t.x, y0 + t.height + 1.5, t.z);
        _quat.identity();
        _scl.set(Math.min(5.2, t.width * 0.34), 3.0, Math.min(4.8, t.depth * 0.34));
        _m4.compose(_pos, _quat, _scl);
        penthouseTransforms.push(_m4.clone());
      }
      if (t.hasAntenna) {
        _m4.makeTranslation(t.x + t.width * 0.28, y0 + t.height + 4.4, t.z - t.depth * 0.24);
        antennaTransforms.push(_m4.clone());
      }
    }
    const towerGeo = trackGeo(finalizeBucket(towerBucket));
    const towerMesh = new THREE.Mesh(towerGeo, towerFacadeMat);
    towerMesh.name = 'FallujahSkylineTowers';
    towerMesh.matrixAutoUpdate = false;
    towerMesh.updateMatrix();
    root.add(towerMesh);

    if (towerStairBucket.pos.length > 0) {
      const stairGeo = trackGeo(finalizeBucket(towerStairBucket));
      const stairMesh = new THREE.Mesh(stairGeo, houseWallMat);
      stairMesh.name = 'FallujahSkylineStairs';
      stairMesh.matrixAutoUpdate = false;
      stairMesh.updateMatrix();
      root.add(stairMesh);
    }

    if (penthouseTransforms.length > 0) {
      const phGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
      const phInst = new THREE.InstancedMesh(phGeo, plasterTrimMat, penthouseTransforms.length);
      penthouseTransforms.forEach((m, i) => phInst.setMatrixAt(i, m));
      phInst.instanceMatrix.needsUpdate = true;
      phInst.matrixAutoUpdate = false;
      phInst.updateMatrix();
      root.add(phInst);
    }
    if (antennaTransforms.length > 0) {
      const antGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 7.6, 5));
      const antInst = new THREE.InstancedMesh(antGeo, darkMetalMat, antennaTransforms.length);
      antennaTransforms.forEach((m, i) => antInst.setMatrixAt(i, m));
      antInst.instanceMatrix.needsUpdate = true;
      antInst.matrixAutoUpdate = false;
      antInst.updateMatrix();
      root.add(antInst);
    }
  }

  // =========================================================================
  // 3C. SIX LANDSCAPED PUBLIC PARKS & GARDENS (GRASS, WALKWAYS & FOUNTAINS)
  // =========================================================================
  const parkGrassMat = trackMat(new THREE.MeshLambertMaterial({ map: grassTex }));
  const parkStoneMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xd9ceba }));
  for (const park of layout.parks) {
    const pg = new THREE.Group();
    pg.position.set(park.x, 0, park.z);

    // Grass lawn base
    const lawnGeo = trackGeo(new THREE.PlaneGeometry(park.width, park.depth));
    lawnGeo.rotateX(-Math.PI * 0.5);
    const lawn = new THREE.Mesh(lawnGeo, parkGrassMat);
    lawn.position.y = 0.045;
    pg.add(lawn);

    // Crossed stone pedestrian walkways
    const pathEWGeo = trackGeo(new THREE.PlaneGeometry(park.width, 3.6));
    pathEWGeo.rotateX(-Math.PI * 0.5);
    const pathEW = new THREE.Mesh(pathEWGeo, parkStoneMat);
    pathEW.position.y = 0.065;
    const pathNSGeo = trackGeo(new THREE.PlaneGeometry(3.6, park.depth));
    pathNSGeo.rotateX(-Math.PI * 0.5);
    const pathNS = new THREE.Mesh(pathNSGeo, parkStoneMat);
    pathNS.position.y = 0.066;
    const plazaGeo = trackGeo(new THREE.CylinderGeometry(5.6, 5.8, 0.06, 16));
    const plaza = new THREE.Mesh(plazaGeo, parkStoneMat);
    plaza.position.y = 0.045;
    pg.add(pathEW, pathNS, plaza);

    // Perimeter low stone edging curb
    const hw = park.width * 0.5;
    const hd = park.depth * 0.5;
    appendRawBox(propsBucket, park.x - hw, 0, park.z - hd, park.x + hw, 0.36, park.z - hd + 0.35, sidewalkCol, 0.3);
    appendRawBox(propsBucket, park.x - hw, 0, park.z + hd - 0.35, park.x + hw, 0.36, park.z + hd, sidewalkCol, 0.3);
    appendRawBox(propsBucket, park.x - hw, 0, park.z - hd + 0.35, park.x - hw + 0.35, 0.36, park.z + hd - 0.35, sidewalkCol, 0.3);
    appendRawBox(propsBucket, park.x + hw - 0.35, 0, park.z - hd + 0.35, park.x + hw, 0.36, park.z + hd - 0.35, sidewalkCol, 0.3);

    // Central octagonal turquoise fountain
    if (park.hasFountain) {
      const pRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.5, 2.75, 0.68, 8)), plasterTrimMat);
      pRim.position.y = 0.36;
      const pWat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.05, 2.05, 0.14, 8)), domeMat);
      pWat.position.y = 0.6;
      const pJet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.4, 1.4, 8)), plasterTrimMat);
      pJet.position.y = 1.18;
      pg.add(pRim, pWat, pJet);
    }

    pg.matrixAutoUpdate = false;
    pg.updateMatrix();
    root.add(pg);
  }

  // =========================================================================
  // 3D. STANDALONE BOMBED-OUT WAR RUINS (SKELETAL CONCRETE & REBAR SHELLS)
  // =========================================================================
  if (layout.ruins.length > 0) {
    const ruinBucket = createBucket();
    for (const ru of layout.ruins) {
      for (const b of ru.boxes) {
        appendBox(ruinBucket, b, getColor(b.colorHex), 0.25);
      }
    }
    const ruinGeo = trackGeo(finalizeBucket(ruinBucket));
    const ruinMesh = new THREE.Mesh(ruinGeo, houseWallMat);
    ruinMesh.name = 'FallujahDestroyedRuins';
    ruinMesh.matrixAutoUpdate = false;
    ruinMesh.updateMatrix();
    root.add(ruinMesh);
  }

  // =========================================================================
  // 4. PROPS, SCULPTED JERSEY BARRIERS, T-WALLS, HESCO & BURNED SEDANS
  // =========================================================================
  const jerseyTransforms: THREE.Matrix4[] = [];
  const tWallTransforms: THREE.Matrix4[] = [];
  const hescoTransforms: THREE.Matrix4[] = [];
  const carSpots: Array<{ x: number; z: number; yaw: number }> = [];

  for (let i = 0; i < layout.props.length; i++) {
    const p = layout.props[i];
    if (p.kind === 'jersey') {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      const len = p.maxX - p.minX;
      _pos.set(cx, 0, cz);
      _quat.identity();
      _scl.set(len, 1, 1);
      _m4.compose(_pos, _quat, _scl);
      jerseyTransforms.push(_m4.clone());
    } else if (p.kind === 'twall') {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      const len = p.maxX - p.minX;
      const h = p.maxY - p.minY;
      _pos.set(cx, 0, cz);
      _quat.identity();
      _scl.set(len, h / 3.15, 1);
      _m4.compose(_pos, _quat, _scl);
      tWallTransforms.push(_m4.clone());
    } else if (p.kind === 'hesco') {
      const cx = (p.minX + p.maxX) * 0.5;
      const cz = (p.minZ + p.maxZ) * 0.5;
      _pos.set(cx, (p.minY + p.maxY) * 0.5, cz);
      _quat.identity();
      _scl.set(p.maxX - p.minX, p.maxY - p.minY, p.maxZ - p.minZ);
      _m4.compose(_pos, _quat, _scl);
      hescoTransforms.push(_m4.clone());
    } else if (p.kind === 'car') {
      carSpots.push({
        x: (p.minX + p.maxX) * 0.5,
        z: (p.minZ + p.maxZ) * 0.5,
        yaw: (i % 2 === 0 ? 0.04 : Math.PI - 0.05),
      });
    } else if (p.kind === 'tower') {
      continue;
    } else {
      appendBox(propsBucket, p, getColor(p.colorHex), 0.28);
    }
  }

  // Sculpted tall concrete Iraqi T-walls (Bremer blast walls!)
  if (tWallTransforms.length > 0) {
    const tShape = new THREE.Shape();
    tShape.moveTo(-0.78, 0);
    tShape.lineTo(0.78, 0);
    tShape.lineTo(0.78, 0.28);
    tShape.lineTo(0.28, 0.52);
    tShape.lineTo(0.18, 3.15);
    tShape.lineTo(-0.18, 3.15);
    tShape.lineTo(-0.28, 0.52);
    tShape.lineTo(-0.78, 0.28);
    tShape.closePath();
    const twGeo = trackGeo(new THREE.ExtrudeGeometry(tShape, { depth: 1.0, bevelEnabled: false }));
    twGeo.translate(0, 0, -0.5);
    twGeo.rotateY(Math.PI * 0.5);
    const twMat = trackMat(new THREE.MeshStandardMaterial({ map: tWallTex, roughness: 0.94, metalness: 0.02 }));
    const twInst = new THREE.InstancedMesh(twGeo, twMat, tWallTransforms.length);
    tWallTransforms.forEach((m, idx) => twInst.setMatrixAt(idx, m));
    twInst.instanceMatrix.needsUpdate = true;
    twInst.frustumCulled = false;
    twInst.matrixAutoUpdate = false;
    twInst.updateMatrix();
    root.add(twInst);
  }

  // Sculpted trapezoidal Jersey barriers via ExtrudeGeometry + InstancedMesh
  if (jerseyTransforms.length > 0) {
    const jShape = new THREE.Shape();
    jShape.moveTo(-0.42, 0);
    jShape.lineTo(0.42, 0);
    jShape.lineTo(0.36, 0.24);
    jShape.lineTo(0.18, 0.62);
    jShape.lineTo(0.12, 1.05);
    jShape.lineTo(-0.12, 1.05);
    jShape.lineTo(-0.18, 0.62);
    jShape.lineTo(-0.36, 0.24);
    jShape.closePath();
    const jGeo = trackGeo(new THREE.ExtrudeGeometry(jShape, { depth: 1.0, bevelEnabled: false }));
    jGeo.translate(0, 0, -0.5);
    jGeo.rotateY(Math.PI * 0.5);
    const jInst = new THREE.InstancedMesh(jGeo, concreteMat, jerseyTransforms.length);
    jerseyTransforms.forEach((m, idx) => jInst.setMatrixAt(idx, m));
    jInst.instanceMatrix.needsUpdate = true;
    jInst.frustumCulled = false;
    jInst.matrixAutoUpdate = false;
    jInst.updateMatrix();
    root.add(jInst);
  }

  // Wired burlap HESCO bastions
  if (hescoTransforms.length > 0) {
    const hGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const hInst = new THREE.InstancedMesh(hGeo, hescoMat, hescoTransforms.length);
    hescoTransforms.forEach((m, idx) => hInst.setMatrixAt(idx, m));
    hInst.instanceMatrix.needsUpdate = true;
    hInst.frustumCulled = false;
    hInst.matrixAutoUpdate = false;
    hInst.updateMatrix();
    root.add(hInst);
  }

  // Multi-part burned/abandoned Iraqi sedans parked along Route Michigan curbs
  if (carSpots.length > 0) {
    const cBodyGeo = trackGeo(new THREE.BoxGeometry(4.35, 0.68, 1.82));
    const cCabGeo = trackGeo(new THREE.BoxGeometry(2.15, 0.62, 1.62));
    const cWheelGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10));
    cWheelGeo.rotateX(Math.PI * 0.5);
    const rustMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3e2e, roughness: 0.92, metalness: 0.1 }));

    for (let i = 0; i < carSpots.length; i++) {
      const c = carSpots[i];
      const cg = new THREE.Group();
      cg.position.set(c.x, 0, c.z);
      cg.rotation.y = c.yaw;
      const body = new THREE.Mesh(cBodyGeo, i % 2 === 0 ? charredMat : rustMat);
      body.position.y = 0.62;
      const cab = new THREE.Mesh(cCabGeo, i % 2 === 0 ? charredMat : rustMat);
      cab.position.set(-0.2, 1.24, 0);
      cg.add(body, cab);
      for (const [wx, wz] of [[-1.32, 0.9], [1.32, 0.9], [-1.32, -0.9], [1.32, -0.9]] as const) {
        const w = new THREE.Mesh(cWheelGeo, darkMetalMat);
        w.position.set(wx, 0.34, wz);
        cg.add(w);
      }
      cg.matrixAutoUpdate = false;
      cg.updateMatrix();
      root.add(cg);
    }
  }

  // Power poles & sagging catenary wires lining Route Michigan (iconic Squad Fallujah silhouette!)
  const poleXs = [-210, -162, -114, -66, -24, 24, 66, 114, 162, 210];
  const powerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 8.6, 8));
  const poleBaseGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 8));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.16, 2.4));
  const polesInst = new THREE.InstancedMesh(powerPoleGeo, concreteMat, poleXs.length * 2);
  const poleBasesInst = new THREE.InstancedMesh(poleBaseGeo, darkMetalMat, poleXs.length * 2);
  const armsInst = new THREE.InstancedMesh(crossArmGeo, darkMetalMat, poleXs.length * 2);
  let pIdx = 0;
  for (const px of poleXs) {
    for (const pz of [-9.0, 9.0]) {
      _m4.makeTranslation(px, 4.3, pz);
      polesInst.setMatrixAt(pIdx, _m4);
      _m4.makeTranslation(px, 0.21, pz);
      poleBasesInst.setMatrixAt(pIdx, _m4);
      _m4.makeTranslation(px, 8.2, pz);
      armsInst.setMatrixAt(pIdx, _m4);
      pIdx++;
    }
  }
  polesInst.instanceMatrix.needsUpdate = true;
  poleBasesInst.instanceMatrix.needsUpdate = true;
  armsInst.instanceMatrix.needsUpdate = true;
  polesInst.matrixAutoUpdate = false;
  poleBasesInst.matrixAutoUpdate = false;
  armsInst.matrixAutoUpdate = false;
  polesInst.updateMatrix();
  poleBasesInst.updateMatrix();
  armsInst.updateMatrix();
  root.add(polesInst, poleBasesInst, armsInst);

  // Sagging power lines merged into a single LineSegments draw call
  const wireVerts: number[] = [];
  for (const pz of [-9.0, 9.0]) {
    for (const wzOff of [-0.9, 0.9]) {
      for (let i = 0; i < poleXs.length - 1; i++) {
        const x0 = poleXs[i];
        const x1 = poleXs[i + 1];
        const segs = 6;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs;
          const t1 = (s + 1) / segs;
          const sag0 = Math.sin(t0 * Math.PI) * 1.15;
          const sag1 = Math.sin(t1 * Math.PI) * 1.15;
          wireVerts.push(
            x0 + (x1 - x0) * t0, 8.22 - sag0, pz + wzOff,
            x0 + (x1 - x0) * t1, 8.22 - sag1, pz + wzOff
          );
        }
      }
    }
  }
  const wireGeo = trackGeo(new THREE.BufferGeometry());
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  const wires = new THREE.LineSegments(
    wireGeo,
    trackMat(new THREE.LineBasicMaterial({ color: 0x2a2826 }))
  );
  root.add(wires);

  // =========================================================================
  // 4B. 2,800+ INSTANCED STREET, MARKET, PARK, ROOFTOP & WAR-TORN DETAILS
  // =========================================================================
  const det = layout.details;
  const addInstanced = (
    items: ReadonlyArray<{
      x: number;
      y: number;
      z: number;
      yaw: number;
      scale?: number;
      scaleX?: number;
      scaleZ?: number;
      tiltX?: number;
      tiltZ?: number;
      colorIdx?: number;
    }>,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    yOffset: number,
    scaleMul: [number, number, number] = [1, 1, 1],
    palette?: THREE.Color[]
  ) => {
    if (items.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sc = it.scale ?? 1;
      const sx = (it.scaleX ?? 1) * sc;
      const sz = (it.scaleZ ?? 1) * sc;
      _pos.set(it.x, it.y + yOffset * sc, it.z);
      _euler.set(it.tiltX ?? 0, it.yaw, it.tiltZ ?? 0);
      _quat.setFromEuler(_euler);
      _scl.set(scaleMul[0] * sx, scaleMul[1] * sc, scaleMul[2] * sz);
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
    root.add(inst);
  };

  const crateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f744f, roughness: 0.9 }));
  const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3627, roughness: 0.82, metalness: 0.18 }));
  const rubbleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97 }));
  const sandbagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbca884, roughness: 0.95 }));
  const bollardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd0c29e, roughness: 0.88 }));
  const binMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b5848, roughness: 0.85 }));
  const dumpsterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.25 }));
  const trashBagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.08 }));
  const cardboardMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa28359, roughness: 0.96 }));
  const asphaltChunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x45413c, roughness: 0.96 }));
  const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f4f32, roughness: 0.88 }));
  const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3e6b35, roughness: 0.9 }));
  const tankBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x28567e, roughness: 0.55, metalness: 0.1 }));
  const signMat = trackMat(new THREE.MeshStandardMaterial({ map: shopSignTex, roughness: 0.65, metalness: 0.08 }));
  const lampHeadMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const stallAwningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x994a36, roughness: 0.9 }));
  const wireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b6f73, roughness: 0.42, metalness: 0.78 }));
  const craterMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: craterTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const rubblePalette = [
    new THREE.Color('#b6a892'),
    new THREE.Color('#958a7a'),
    new THREE.Color('#a4856e'),
    new THREE.Color('#7a736a'),
  ];
  const dumpsterPalette = [
    new THREE.Color('#3e5745'),
    new THREE.Color('#6b4735'),
    new THREE.Color('#475561'),
  ];
  const trashBagPalette = [
    new THREE.Color('#1f2124'),
    new THREE.Color('#284b6b'),
    new THREE.Color('#c8c2b6'),
  ];

  addInstanced(det.crates, trackGeo(new THREE.BoxGeometry(0.95, 0.72, 0.78)), crateMat, 0.36);
  addInstanced(det.barrels, trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.88, 10)), barrelMat, 0.44);
  addInstanced(det.rubble, trackGeo(new THREE.DodecahedronGeometry(0.52, 0)), rubbleMat, 0.10, [1.45, 0.56, 1.2], rubblePalette);
  addInstanced(det.sandbags, trackGeo(new THREE.BoxGeometry(1.55, 0.52, 0.58)), sandbagMat, 0.26);
  addInstanced(det.bollards, trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 0.88, 8)), bollardMat, 0.44);
  addInstanced(det.trashBins, trackGeo(new THREE.BoxGeometry(0.68, 0.92, 0.54)), binMat, 0.46);
  addInstanced(det.dumpsters, trackGeo(new THREE.BoxGeometry(1.85, 1.18, 1.12)), dumpsterMat, 0.59, [1, 1, 1], dumpsterPalette);
  addInstanced(det.trashBags, trackGeo(new THREE.DodecahedronGeometry(0.32, 1)), trashBagMat, 0.14, [1.05, 0.72, 1.0], trashBagPalette);
  addInstanced(det.cardboard, trackGeo(new THREE.BoxGeometry(0.75, 0.08, 0.58)), cardboardMat, 0.04);
  addInstanced(det.asphaltChunks, trackGeo(new THREE.BoxGeometry(0.72, 0.2, 0.56)), asphaltChunkMat, 0.06);
  addInstanced(det.benches, trackGeo(new THREE.BoxGeometry(1.85, 0.46, 0.56)), benchMat, 0.23);
  addInstanced(det.bushes, trackGeo(new THREE.IcosahedronGeometry(0.68, 1)), bushMat, 0.42, [1.2, 0.82, 1.15]);

  // Bomb/IED Road Craters (high-contrast radial scorch + jagged rubble pit!)
  if (det.craters.length > 0) {
    const crGeo = trackGeo(new THREE.PlaneGeometry(4.4, 4.4));
    crGeo.rotateX(-Math.PI * 0.5);
    addInstanced(det.craters, crGeo, craterMat, 0);
  }

  // Coiled military concertina / barbed razor wire (multi-ring coils + grounded steel X-pickets!)
  if (det.razorWire.length > 0) {
    const coilGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.032, 5, 14));
    const picketGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.03, 1.15, 5));
    for (let k = -2; k <= 2; k++) {
      const ox = k * 0.58;
      const shifted = det.razorWire.map((w) => ({
        x: w.x + ox * Math.cos(w.yaw),
        y: w.y,
        z: w.z - ox * Math.sin(w.yaw),
        yaw: w.yaw + Math.PI * 0.5 + k * 0.18,
        tiltX: 0.14 * (k % 2 === 0 ? 1 : -1),
      }));
      addInstanced(shifted, coilGeo, wireMat, 0.46);
    }
    for (const ox of [-1.25, 1.25] as const) {
      for (const tilt of [-0.32, 0.32] as const) {
        const posts = det.razorWire.map((w) => ({
          x: w.x + ox * Math.cos(w.yaw),
          y: w.y,
          z: w.z - ox * Math.sin(w.yaw),
          yaw: w.yaw,
          tiltX: tilt,
        }));
        addInstanced(posts, picketGeo, darkMetalMat, 0.54);
      }
    }
  }

  // Blasted leaning/broken streetlamps for raw war storytelling
  if (det.brokenLamps.length > 0) {
    addInstanced(det.brokenLamps, trackGeo(new THREE.CylinderGeometry(0.065, 0.1, 5.2, 6)), darkMetalMat, 2.5);
  }
  // Bazaar shop signs with 2 grounded dark-metal mounting posts anchored at y = 0
  if (det.signs.length > 0) {
    addInstanced(det.signs, trackGeo(new THREE.BoxGeometry(2.6, 0.72, 0.12)), signMat, 0);
    const sPostGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 2.86, 6));
    for (const ox of [-1.05, 1.05] as const) {
      const shifted = det.signs.map((s) => ({
        x: s.x + ox * Math.cos(s.yaw),
        y: 0,
        z: s.z - ox * Math.sin(s.yaw),
        yaw: s.yaw,
      }));
      addInstanced(shifted, sPostGeo, darkMetalMat, 1.43);
    }
  }
  addInstanced(det.dragonsTeeth, trackGeo(new THREE.ConeGeometry(0.75, 1.25, 4)), concreteMat, 0.62);
  addInstanced(det.acBanks, trackGeo(new THREE.BoxGeometry(1.8, 0.95, 1.05)), concreteMat, 0);
  addInstanced(det.extraTanks, trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.55, 10)), tankBlueMat, 0);

  // Shaded park pergolas (4 posts + slatted timber roof!)
  if (det.pergolas.length > 0) {
    const pColGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.8, 6));
    const pRoofGeo = trackGeo(new THREE.BoxGeometry(4.4, 0.2, 3.6));
    addInstanced(det.pergolas, pRoofGeo, benchMat, 2.85);
    for (const [ox, oz] of [[-1.95, -1.55], [1.95, -1.55], [-1.95, 1.55], [1.95, 1.55]] as const) {
      const shifted = det.pergolas.map((p) => ({
        x: p.x + ox * Math.cos(p.yaw) + oz * Math.sin(p.yaw),
        y: p.y,
        z: p.z - ox * Math.sin(p.yaw) + oz * Math.cos(p.yaw),
        yaw: p.yaw,
      }));
      addInstanced(shifted, pColGeo, darkMetalMat, 1.4);
    }
  }

  // Iraqi bazaar market stalls (counter + 4 corner steel poles + shaded overhang canopy)
  if (det.marketStalls.length > 0) {
    addInstanced(det.marketStalls, trackGeo(new THREE.BoxGeometry(2.8, 0.92, 1.05)), crateMat, 0.46);
    addInstanced(det.marketStalls, trackGeo(new THREE.BoxGeometry(3.1, 0.16, 1.65)), stallAwningMat, 2.45);
    const mPoleGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.05, 2.44, 6));
    for (const [ox, oz] of [[-1.42, -0.7], [1.42, -0.7], [-1.42, 0.7], [1.42, 0.7]] as const) {
      const shifted = det.marketStalls.map((m) => ({
        x: m.x + ox * Math.cos(m.yaw) + oz * Math.sin(m.yaw),
        y: m.y,
        z: m.z - ox * Math.sin(m.yaw) + oz * Math.cos(m.yaw),
        yaw: m.yaw,
      }));
      addInstanced(shifted, mPoleGeo, darkMetalMat, 1.22);
    }
  }

  // Streetlamps (tall tapered pole + curved arm + bright lantern head)
  if (det.streetLamps.length > 0) {
    addInstanced(det.streetLamps, trackGeo(new THREE.CylinderGeometry(0.065, 0.1, 6.2, 6)), darkMetalMat, 3.1);
    const arms = det.streetLamps.map((l) => ({
      x: l.x + Math.sin(l.yaw) * 0.65,
      y: l.y,
      z: l.z + Math.cos(l.yaw) * 0.65,
      yaw: l.yaw,
    }));
    addInstanced(arms, trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.35)), darkMetalMat, 6.15);
    const heads = det.streetLamps.map((l) => ({
      x: l.x + Math.sin(l.yaw) * 1.18,
      y: l.y,
      z: l.z + Math.cos(l.yaw) * 1.18,
      yaw: l.yaw,
    }));
    addInstanced(heads, trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.44)), lampHeadMat, 6.08);
  }

  // =========================================================================
  // 4C. FULLY FURNISHED INTERIORS ACROSS EVERY ENTERABLE BUILDING & FLOOR
  // =========================================================================
  const furn = layout.furniture;
  const rugMat = trackMat(new THREE.MeshLambertMaterial({ map: rugTex }));
  const fabricMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.84 }));
  const woodDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c3422, roughness: 0.88 }));
  const mattressMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.94 }));
  const sofaPalette = [
    new THREE.Color('#6f2e2b'),
    new THREE.Color('#445242'),
    new THREE.Color('#7f6545'),
    new THREE.Color('#3b4a56'),
  ];
  const cabinetPalette = [
    new THREE.Color('#684931'),
    new THREE.Color('#4e3827'),
  ];

  // Woven Persian/Iraqi area rugs
  if (furn.rugs.length > 0) {
    const rugGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
    rugGeo.rotateX(-Math.PI * 0.5);
    addInstanced(furn.rugs, rugGeo, rugMat, 0);
  }
  // Upholstered sofas (seat cushion + backrest)
  if (furn.sofas.length > 0) {
    addInstanced(furn.sofas, trackGeo(new THREE.BoxGeometry(2.15, 0.44, 0.82)), fabricMat, 0.22, [1, 1, 1], sofaPalette);
    const backs = furn.sofas.map((s) => ({
      x: s.x - Math.sin(s.yaw) * 0.31,
      y: s.y,
      z: s.z - Math.cos(s.yaw) * 0.31,
      yaw: s.yaw,
      colorIdx: s.colorIdx,
    }));
    addInstanced(backs, trackGeo(new THREE.BoxGeometry(2.15, 0.48, 0.2)), fabricMat, 0.62, [1, 1, 1], sofaPalette);
  }
  // Wooden coffee & dining tables
  if (furn.tables.length > 0) {
    addInstanced(furn.tables, trackGeo(new THREE.BoxGeometry(1.35, 0.08, 0.82)), woodMat, 0.56);
    addInstanced(furn.tables, trackGeo(new THREE.BoxGeometry(1.1, 0.52, 0.58)), woodDarkMat, 0.26);
  }
  // Chairs (seat + upright backrest)
  if (furn.chairs.length > 0) {
    addInstanced(furn.chairs, trackGeo(new THREE.BoxGeometry(0.48, 0.46, 0.48)), woodMat, 0.23);
    const cBacks = furn.chairs.map((c) => ({
      x: c.x - Math.sin(c.yaw) * 0.2,
      y: c.y,
      z: c.z - Math.cos(c.yaw) * 0.2,
      yaw: c.yaw,
      tiltX: c.tiltX,
      tiltZ: c.tiltZ,
    }));
    addInstanced(cBacks, trackGeo(new THREE.BoxGeometry(0.48, 0.48, 0.08)), woodDarkMat, 0.68);
  }
  // Beds (wooden frame + mattress + blanket)
  if (furn.beds.length > 0) {
    addInstanced(furn.beds, trackGeo(new THREE.BoxGeometry(1.9, 0.34, 1.35)), woodDarkMat, 0.17);
    addInstanced(furn.beds, trackGeo(new THREE.BoxGeometry(1.8, 0.22, 1.25)), mattressMat, 0.44);
    addInstanced(furn.beds, trackGeo(new THREE.BoxGeometry(1.15, 0.24, 1.28)), fabricMat, 0.46, [1, 1, 1], sofaPalette);
  }
  // Wardrobes / tall cabinets & kitchen counters
  if (furn.cabinets.length > 0) {
    addInstanced(furn.cabinets, trackGeo(new THREE.BoxGeometry(1.45, 1.95, 0.56)), dumpsterMat, 0.975, [1, 1, 1], cabinetPalette);
  }
  // Bookshelves
  if (furn.shelves.length > 0) {
    addInstanced(furn.shelves, trackGeo(new THREE.BoxGeometry(1.25, 1.55, 0.36)), woodDarkMat, 0.775);
  }
  // War-torn indoor fallen ceiling plaster / debris chunks
  if (furn.indoorDebris.length > 0) {
    addInstanced(furn.indoorDebris, trackGeo(new THREE.DodecahedronGeometry(0.32, 0)), rubbleMat, 0.12, [1.2, 0.5, 1.1], rubblePalette);
  }

  // Flush static props & sidewalks
  if (propsBucket.pos.length > 0) {
    const propsGeo = trackGeo(finalizeBucket(propsBucket));
    const propsMesh = new THREE.Mesh(propsGeo, houseWallMat);
    propsMesh.name = 'FallujahLandmarksAndBarriers';
    propsMesh.matrixAutoUpdate = false;
    propsMesh.updateMatrix();
    root.add(propsMesh);
  }

  // =========================================================================
  // 5. HERO LANDMARK #1: AL-RASHID MOSQUE (HIGH-FIDELITY SQUAD SILHOUETTE)
  // =========================================================================
  const mq = layout.landmarks.mosque;
  const mosqueGroup = new THREE.Group();
  mosqueGroup.position.set(mq.x, 0, mq.z);

  // Patterned tiled courtyard floor (offset >= 0.04 on Y to avoid Z-fighting)
  const mqFloorGeo = trackGeo(new THREE.PlaneGeometry(mq.w - 1.0, mq.d - 1.0));
  mqFloorGeo.rotateX(-Math.PI * 0.5);
  const mqFloor = new THREE.Mesh(
    mqFloorGeo,
    trackMat(new THREE.MeshLambertMaterial({ map: mosqueTileTex }))
  );
  mqFloor.position.y = 0.06;
  mosqueGroup.add(mqFloor);

  // Central octagonal ablution fountain
  const fountainRimGeo = trackGeo(new THREE.CylinderGeometry(2.6, 2.85, 0.72, 8));
  const fountainWaterGeo = trackGeo(new THREE.CylinderGeometry(2.15, 2.15, 0.14, 8));
  const fountainSpireGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 1.5, 8));
  const fRim = new THREE.Mesh(fountainRimGeo, plasterTrimMat);
  fRim.position.set(0, 0.36, 6.2);
  const fWater = new THREE.Mesh(fountainWaterGeo, domeMat);
  fWater.position.set(0, 0.62, 6.2);
  const fSpire = new THREE.Mesh(fountainSpireGeo, plasterTrimMat);
  fSpire.position.set(0, 1.25, 6.2);
  mosqueGroup.add(fRim, fWater, fSpire);

  // Prayer hall octagonal drum + ribbed turquoise onion dome + gleaming crescent finial
  const drumGeo = trackGeo(new THREE.CylinderGeometry(4.95, 5.2, 2.6, 8));
  const drum = new THREE.Mesh(drumGeo, plasterTrimMat);
  drum.position.set(0, 9.8, -7.35);
  mosqueGroup.add(drum);

  // Arched dark clerestory windows around the drum
  const clereGeo = trackGeo(new THREE.BoxGeometry(1.15, 1.3, 0.25));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cw = new THREE.Mesh(clereGeo, darkMetalMat);
    cw.position.set(Math.sin(a) * 5.02, 9.85, -7.35 + Math.cos(a) * 5.02);
    cw.rotation.y = a;
    mosqueGroup.add(cw);
  }

  // Graceful pointed turquoise onion dome via LatheGeometry
  const domePts = [
    new THREE.Vector2(0.0, 6.2),
    new THREE.Vector2(0.7, 5.4),
    new THREE.Vector2(2.3, 4.3),
    new THREE.Vector2(4.0, 2.9),
    new THREE.Vector2(4.75, 1.45),
    new THREE.Vector2(4.55, 0.0),
  ];
  const mainDomeGeo = trackGeo(new THREE.LatheGeometry(domePts, 24));
  const mainDome = new THREE.Mesh(mainDomeGeo, domeMat);
  mainDome.position.set(0, 10.9, -7.35);
  mosqueGroup.add(mainDome);

  const mainCrescent = createCrescentFinial(goldMat, 1.45, geos);
  mainCrescent.position.set(0, 17.0, -7.35);
  mosqueGroup.add(mainCrescent);

  // Twin tall cylindrical Iraqi minarets reaching 38.0m height with Blue Mosque (#2B5B84) glazed tile bands & caps!
  const minShaftGeo = trackGeo(new THREE.CylinderGeometry(1.16, 1.56, 26.5, 16));
  const minBalcGeo = trackGeo(new THREE.CylinderGeometry(2.2, 1.48, 1.2, 16));
  const minRailGeo = trackGeo(new THREE.CylinderGeometry(2.25, 2.25, 0.9, 16, 1, true));
  const minBandGeo = trackGeo(new THREE.CylinderGeometry(1.38, 1.42, 1.2, 16));
  const minLanternGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.08, 4.4, 12));
  const minCapPts = [
    new THREE.Vector2(0.0, 4.2),
    new THREE.Vector2(0.45, 3.2),
    new THREE.Vector2(1.18, 1.8),
    new THREE.Vector2(1.32, 0.72),
    new THREE.Vector2(1.04, 0.0),
  ];
  const minCapGeo = trackGeo(new THREE.LatheGeometry(minCapPts, 16));

  for (const sx of [-13.5, 13.5]) {
    const mZ = 15 - 2.2;
    const shaft = new THREE.Mesh(minShaftGeo, plasterTrimMat);
    shaft.position.set(sx, 14.5, mZ);
    const tileBand = new THREE.Mesh(minBandGeo, domeMat);
    tileBand.position.set(sx, 21.8, mZ);
    const balc = new THREE.Mesh(minBalcGeo, plasterTrimMat);
    balc.position.set(sx, 27.6, mZ);
    const rail = new THREE.Mesh(minRailGeo, domeMat);
    rail.position.set(sx, 28.55, mZ);
    const lantern = new THREE.Mesh(minLanternGeo, plasterTrimMat);
    lantern.position.set(sx, 30.8, mZ);
    const cap = new THREE.Mesh(minCapGeo, domeMat);
    cap.position.set(sx, 33.0, mZ);
    const fin = createCrescentFinial(goldMat, 0.95, geos);
    fin.position.set(sx, 37.05, mZ);
    mosqueGroup.add(shaft, tileBand, balc, rail, lantern, cap, fin);
  }
  root.add(mosqueGroup);

  // =========================================================================
  // 6. HERO LANDMARK #2: ELEVATED CYLINDRICAL FALLUJAH WATER TOWER
  // =========================================================================
  const wt = layout.landmarks.waterTower;
  const towerGroup = new THREE.Group();
  towerGroup.position.set(wt.x, 0, wt.z);

  const legGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 17.0, 10));
  const braceGeo = trackGeo(new THREE.BoxGeometry(6.8, 0.36, 0.36));
  for (const lx of [-3.1, 3.1]) {
    for (const lz of [-3.1, 3.1]) {
      const leg = new THREE.Mesh(legGeo, concreteMat);
      leg.position.set(lx, 8.5, lz);
      towerGroup.add(leg);
    }
  }
  for (const by of [5.8, 11.4]) {
    for (const off of [-3.1, 3.1]) {
      const bx = new THREE.Mesh(braceGeo, concreteMat);
      bx.position.set(0, by, off);
      const bz = new THREE.Mesh(braceGeo, concreteMat);
      bz.position.set(off, by, 0);
      bz.rotation.y = Math.PI * 0.5;
      towerGroup.add(bx, bz);
    }
  }
  const wtBaseGeo = trackGeo(new THREE.CylinderGeometry(5.2, 4.4, 1.4, 18));
  const wtTankGeo = trackGeo(new THREE.CylinderGeometry(4.85, 4.85, 6.2, 20));
  const wtBandGeo = trackGeo(new THREE.TorusGeometry(4.92, 0.14, 6, 20));
  wtBandGeo.rotateX(Math.PI * 0.5);
  const wtRoofGeo = trackGeo(new THREE.ConeGeometry(5.25, 2.2, 20));
  const wtMastGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.1, 2.6, 6));

  const wtBase = new THREE.Mesh(wtBaseGeo, concreteMat);
  wtBase.position.y = 16.9;
  const wtTank = new THREE.Mesh(wtTankGeo, plasterTrimMat);
  wtTank.position.y = 20.6;
  const wtBand1 = new THREE.Mesh(wtBandGeo, darkMetalMat);
  wtBand1.position.y = 19.0;
  const wtBand2 = new THREE.Mesh(wtBandGeo, darkMetalMat);
  wtBand2.position.y = 22.4;
  const wtRoof = new THREE.Mesh(wtRoofGeo, concreteMat);
  wtRoof.position.y = 24.8;
  const wtMast = new THREE.Mesh(wtMastGeo, darkMetalMat);
  wtMast.position.y = 26.8;
  towerGroup.add(wtBase, wtTank, wtBand1, wtBand2, wtRoof, wtMast);
  root.add(towerGroup);

  // =========================================================================
  // 7. PROCEDURAL IRAQI DATE PALMS & DESERT TREES (ZERO GLBs, CORRECT TYPES)
  // =========================================================================
  const toPalmPlacement = (p: FallujahLayout['palms'][number]): FoliagePlacement => ({
    species: 'palm',
    zone: 'highway_boulevard',
    x: p.x,
    y: p.y,
    z: p.z,
    heightM: p.height,
    yaw: p.yaw,
    leanX: p.leanX,
    leanZ: p.leanZ,
    trunkRadius: p.trunkRadius,
    tintIndex: p.frondColorIndex,
  });
  const toTreePlacement = (t: FallujahLayout['trees'][number]): FoliagePlacement => ({
    species: t.species,
    zone: 'city_edge',
    x: t.x,
    y: t.y,
    z: t.z,
    heightM: t.height,
    yaw: t.yaw,
    leanX: t.leanX,
    leanZ: t.leanZ,
    trunkRadius: t.trunkRadius,
    tintIndex: t.tintIndex,
  });

  // Add 4 signature date palms inside Al-Rashid Mosque courtyard corners
  const mosquePalms: FoliagePlacement[] = [
    [mq.x - 11.5, mq.z + 2.5, 10.5],
    [mq.x + 11.5, mq.z + 2.5, 11.2],
    [mq.x - 11.5, mq.z + 9.2, 9.4],
    [mq.x + 11.5, mq.z + 9.2, 10.0],
  ].map(([x, z, h], idx) => ({
    species: 'palm',
    zone: 'mosque_plaza',
    x,
    y: 0.06,
    z,
    heightM: h,
    yaw: idx * 1.6,
    leanX: idx % 2 === 0 ? 0.04 : -0.04,
    leanZ: 0.03,
    trunkRadius: 0.34,
    tintIndex: idx % 2,
  }));

  const palmPlacements = [...mosquePalms, ...layout.palms.map(toPalmPlacement)];
  const realisticPlacements = layout.trees.filter((t) => t.species === 'realisticTree').map(toTreePlacement);
  const tree1Placements = layout.trees.filter((t) => t.species === 'tree1').map(toTreePlacement);
  const tree2Placements = layout.trees.filter((t) => t.species === 'tree2').map(toTreePlacement);

  const foliageLayout = {
    placements: [...palmPlacements, ...realisticPlacements, ...tree1Placements, ...tree2Placements],
    palms: palmPlacements,
    realisticTrees: realisticPlacements,
    tree1: tree1Placements,
    tree2: tree2Placements,
    ferns1: [] as FoliagePlacement[],
    ferns2: [] as FoliagePlacement[],
  };
  const foliageSystem = createHostedFoliageSystem(foliageLayout, {
    palmCullDistance: 560,
    treeCullDistance: 460,
    fernCullDistance: 120,
  });
  root.add(foliageSystem.root);

  // =========================================================================
  // 8. TARGET VEHICLES ALONG ROUTE MICHIGAN
  // =========================================================================
  const trucks: DesertTruckVisual[] = [];
  const truckSpots: Array<[number, number, number]> = [
    [62, -3.5, Math.PI * 0.5],
    [122, 3.6, -Math.PI * 0.5],
    [-92, -3.6, Math.PI * 0.5],
  ];
  for (let i = 0; i < truckSpots.length; i++) {
    const [tx, tz, yaw] = truckSpots[i];
    const tv = buildTargetTruck(i + 1, tx, tz, yaw, geos, mats);
    root.add(tv.group);
    trucks.push(tv);
  }

  // Compatibility views matching DesertOutpostMapHandle
  const houseColliders: ClayHouseCollider[] = layout.houses.map((h) => ({
    x: h.x,
    y: 0,
    z: h.z,
    halfW: (h.bound.maxX - h.bound.minX) * 0.5,
    halfD: (h.bound.maxZ - h.bound.minZ) * 0.5,
    height: h.roofCenter.y + 0.95,
    cos: 1,
    sin: 0,
  }));

  // =========================================================================
  // 8B. PROCEDURAL URBAN DETAIL PACK (mergeGeometries + InstancedMesh, <30 DC)
  //     Shopfronts, iron shutters, 0.4x0.4 sniper holes, covered 3m bazaar alleys,
  //     secret 2.5x2.4m sewer network + 1.2m shafts every 60m, West Euphrates River
  //     + bridges + palm groves, exact T-walls/Jersey/Wire/Rubble/Dumpsters/Wrecks!
  // =========================================================================
  const urbanPack = buildFallujahProceduralUrbanPack(layout, safeAniso);
  root.add(urbanPack.group);

  const urbanAabbs: Aabb3[] = urbanPack.colliders.map((b) => ({
    minX: b.min.x, minY: b.min.y, minZ: b.min.z,
    maxX: b.max.x, maxY: b.max.y, maxZ: b.max.z,
  }));

  const walkableSlabs: WalkableSlab[] = [...layout.walkableSlabs, ...urbanPack.walkableSlabs];
  const truckColliders: Aabb3[] = trucks.map((t) => t.colliderAabb);
  const dynamicColliders: Aabb3[] = [...truckColliders, ...urbanAabbs];

  const queryColliders = (x: number, z: number, range: number): Aabb3[] => {
    const out: Aabb3[] = [];
    for (let i = 0; i < dynamicColliders.length; i++) {
      const b = dynamicColliders[i];
      if (b.maxX >= x - range && b.minX <= x + range && b.maxZ >= z - range && b.minZ <= z + range) {
        out.push(b);
      }
    }
    return out;
  };

  const queryClayHouses = (x: number, z: number, range = 100): ClayHouseCollider[] =>
    layout.spatialGrid.queryBoxes(x, z, range).map((b) => ({
      x: (b.minX + b.maxX) * 0.5,
      y: b.minY,
      z: (b.minZ + b.maxZ) * 0.5,
      halfW: (b.maxX - b.minX) * 0.5,
      halfD: (b.maxZ - b.minZ) * 0.5,
      height: b.maxY - b.minY,
      cos: 1,
      sin: 0,
    }));

  const slidePlayerClayHouses = (x: number, z: number, footY: number, radius = 0.44) =>
    layout.spatialGrid.slideCircle(x, z, footY, radius, 1.78);

  const raycastClayHouses = (
    p0x: number, p0y: number, p0z: number,
    p1x: number, p1y: number, p1z: number
  ): ClayHouseRayHit | null =>
    layout.spatialGrid.raycastSegment(p0x, p0y, p0z, p1x, p1y, p1z);

  const resetTargets = () => {
    for (const tv of trucks) {
      tv.state.hp = tv.state.maxHp;
      tv.state.destroyed = false;
      tv.state.cookOffPending = false;
      tv.state.cookOffTimer = 0;
      tv.state.smokeActive = false;
      tv.dronesRackGroup.visible = true;
      for (const m of tv.bodyMeshes) {
        (m.material as THREE.MeshLambertMaterial).color.setHex(0x6f684e);
      }
    }
  };

  const applyBlastDamage = (ox: number, oy: number, oz: number) => {
    const destroyedTruckIds: number[] = [];
    const damagedTruckIds: number[] = [];
    for (const tv of trucks) {
      if (tv.state.destroyed) continue;
      const dist = Math.hypot(tv.state.x - ox, tv.state.y + 1.0 - oy, tv.state.z - oz);
      const dmg = computeBlastDamage(dist);
      if (dmg <= 0) continue;
      tv.state.hp = Math.max(0, tv.state.hp - dmg);
      damagedTruckIds.push(tv.state.id);
      if (tv.state.hp <= 0) {
        tv.state.destroyed = true;
        tv.state.cookOffPending = true;
        tv.state.cookOffTimer = SECONDARY_COOKOFF_DELAY_SEC;
        tv.state.smokeActive = true;
        tv.dronesRackGroup.visible = false;
        for (const m of tv.bodyMeshes) {
          (m.material as THREE.MeshLambertMaterial).color.setHex(0x2a2724);
        }
        destroyedTruckIds.push(tv.state.id);
      }
    }
    return { destroyedTruckIds, damagedTruckIds };
  };

  let elapsedTotal = 0;
  const update = (
    delta: number,
    onSecondaryExplosion: (x: number, y: number, z: number, truckId: number) => void,
    onSpawnSmoke: (x: number, y: number, z: number) => void,
    camX?: number,
    camZ?: number
  ) => {
    elapsedTotal += delta;
    foliageSystem.update(elapsedTotal, 0.55, camX, camZ);
    for (const tv of trucks) {
      if (tv.state.cookOffPending) {
        tv.state.cookOffTimer -= delta;
        if (tv.state.cookOffTimer <= 0) {
          tv.state.cookOffPending = false;
          onSecondaryExplosion(tv.state.x, tv.state.y + 1.4, tv.state.z, tv.state.id);
        }
      }
      if (tv.state.smokeActive && Math.random() < delta * 2.2) {
        onSpawnSmoke(tv.state.x, tv.state.y + 1.7, tv.state.z);
      }
    }
  };

  const dispose = () => {
    urbanPack.dispose();
    foliageSystem.dispose();
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  void FALLUJAH_PLAYABLE_LIMIT;

  return {
    root,
    colliders: [],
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
