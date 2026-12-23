import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAY_HOUSE_COLOR_PALETTE,
  CLAY_HOUSE_COUNT,
  CLAY_MIN_ROAD_CLEARANCE_M,
  CLAY_MIN_SPACING_M,
  CLAY_PLAYER_RADIUS_M,
  CLAY_SPATIAL_CELL_SIZE,
  CLAY_VARIANT_COUNT,
  CLAY_WORLD_HALF,
  ClayHouseCollider,
  buildClayHouseSpatialGrid,
  generateClayHouseLayout,
  intersectSegmentClayHouses,
  resolveClayHousePlayerSlide,
} from './clayHousesMath';

const TEST_ROADS = [
  { x0: -410, z0: -8, x1: 420, z1: -8, width: 5 },
  { x0: -210, z0: -320, x1: -210, z1: 310, width: 5 },
  { x0: 25, z0: -310, x1: 25, z1: 102, width: 5 },
  { x0: 235, z0: -270, x1: 235, z1: 260, width: 5 },
  { x0: -210, z0: 185, x1: 70, z1: 185, width: 5 },
  { x0: -210, z0: -205, x1: 95, z1: -205, width: 5 },
];

function distToSeg(px: number, pz: number, x0: number, z0: number, x1: number, z1: number): number {
  const vx = x1 - x0;
  const vz = z1 - z0;
  const lenSq = vx * vx + vz * vz;
  const t = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / lenSq));
  return Math.hypot(px - (x0 + vx * t), pz - (z0 + vz * t));
}

test('generates a centered 500-house city with 5 varied styles, 10 colors, and connected dirt streets', () => {
  const { houses, colliders, cityRoads } = generateClayHouseLayout(TEST_ROADS, []);
  assert.equal(houses.length, CLAY_HOUSE_COUNT);
  assert.equal(colliders.length, CLAY_HOUSE_COUNT);
  assert.ok(cityRoads.length >= 20, `expected city dirt streets, got ${cityRoads.length}`);
  assert.equal(CLAY_VARIANT_COUNT, 5);
  assert.ok(CLAY_HOUSE_COLOR_PALETTE.length >= 10);

  const validColors = new Set<string>(CLAY_HOUSE_COLOR_PALETTE);
  const variantCounts = new Array(CLAY_VARIANT_COUNT).fill(0);
  let sumAbsX = 0;
  let sumAbsZ = 0;
  let coreCount = 0;

  for (const h of houses) {
    assert.ok(Math.abs(h.x) <= CLAY_WORLD_HALF, `house x out of bounds: ${h.x}`);
    assert.ok(Math.abs(h.z) <= CLAY_WORLD_HALF, `house z out of bounds: ${h.z}`);
    assert.ok(h.sx >= 0.84 && h.sx <= 1.09, `sx out of range: ${h.sx}`);
    assert.ok(h.sy >= 0.88 && h.sy <= 1.17, `sy out of range: ${h.sy}`);
    assert.ok(h.sz >= 0.84 && h.sz <= 1.09, `sz out of range: ${h.sz}`);
    assert.ok(validColors.has(h.colorHex));
    assert.ok(h.variantIndex >= 0 && h.variantIndex < CLAY_VARIANT_COUNT);
    variantCounts[h.variantIndex]++;
    sumAbsX += Math.abs(h.x);
    sumAbsZ += Math.abs(h.z);
    if (Math.hypot(h.x, h.z) <= 150) coreCount++;
  }

  for (let v = 0; v < CLAY_VARIANT_COUNT; v++) {
    assert.ok(variantCounts[v] >= 50, `variant ${v} underused: ${variantCounts[v]}`);
  }
  assert.ok(sumAbsX / houses.length < 220, `city not centered on X: mean |x| = ${(sumAbsX / houses.length).toFixed(1)}`);
  assert.ok(sumAbsZ / houses.length < 220, `city not centered on Z: mean |z| = ${(sumAbsZ / houses.length).toFixed(1)}`);
  assert.ok(coreCount >= 100, `expected dense city center within 150m of (0,0), got ${coreCount}`);

  for (const r of cityRoads) {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    assert.ok(len >= 12, `short street segment: ${len}`);
    assert.ok(r.width >= 6.5, `narrow city street: ${r.width}`);
  }
});

test('enforces non-overlapping house spacing and main road clearance for all 500 houses', () => {
  const { houses } = generateClayHouseLayout(TEST_ROADS, []);
  for (let i = 0; i < houses.length; i++) {
    const a = houses[i];
    for (const r of TEST_ROADS) {
      const d = distToSeg(a.x, a.z, r.x0, r.z0, r.x1, r.z1);
      assert.ok(
        d >= CLAY_MIN_ROAD_CLEARANCE_M - 1e-6,
        `house ${i} too close to main road: ${d.toFixed(2)}m`
      );
    }
    for (let j = i + 1; j < houses.length; j++) {
      const b = houses[j];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      assert.ok(
        d > CLAY_MIN_SPACING_M,
        `houses ${i} and ${j} too close: ${d.toFixed(2)}m`
      );
    }
  }
});

test('OBB sliding collision pushes player cleanly out along rotated house walls (matches Three.js rotation.y)', () => {
  const rotY = Math.PI * 0.5;
  const house: ClayHouseCollider = {
    x: 0,
    y: 0,
    z: 0,
    halfW: 5,
    halfD: 2,
    height: 4,
    cos: Math.cos(-rotY),
    sin: Math.sin(-rotY),
  };

  const hit = resolveClayHousePlayerSlide(2.2, 1.0, 0, [house], CLAY_PLAYER_RADIUS_M);
  assert.equal(hit.collided, true);
  assert.ok(Math.abs(hit.x - 2.45) < 1e-5, `expected push to x=2.45, got ${hit.x}`);
  assert.ok(Math.abs(hit.z - 1.0) < 1e-5, `expected z preserved at 1.0, got ${hit.z}`);

  const above = resolveClayHousePlayerSlide(0.5, 0.5, 4.1, [house], CLAY_PLAYER_RADIUS_M);
  assert.equal(above.collided, false);

  const diagRot = 0.7;
  const diagHouse: ClayHouseCollider = {
    x: 100,
    y: 0,
    z: -50,
    halfW: 4,
    halfD: 3,
    height: 3.6,
    cos: Math.cos(-diagRot),
    sin: Math.sin(-diagRot),
  };
  const pushed = resolveClayHousePlayerSlide(101.2, -50.2, 0, [diagHouse], CLAY_PLAYER_RADIUS_M);
  assert.equal(pushed.collided, true);
  const verify = resolveClayHousePlayerSlide(pushed.x, pushed.z, 0, [diagHouse], CLAY_PLAYER_RADIUS_M);
  assert.equal(verify.collided, false);
});

test('100m spatial hash grid and bullet OBB raycast detect wall impact at exact surface point', () => {
  const rotY = 0.1;
  const house: ClayHouseCollider = {
    x: 150,
    y: 0,
    z: -80,
    halfW: 4.5,
    halfD: 3.5,
    height: 4.0,
    cos: Math.cos(-rotY),
    sin: Math.sin(-rotY),
  };
  const grid = buildClayHouseSpatialGrid([house], CLAY_SPATIAL_CELL_SIZE);
  assert.equal(grid.cellSize, 100);
  assert.equal(grid.query(155, -75, 10).length, 1);
  assert.equal(grid.query(-300, 400, 10).length, 0);

  const hit = intersectSegmentClayHouses(150, 1.8, -60, 150, 1.8, -100, grid);
  assert.ok(hit !== null);
  assert.ok(hit.t > 0.3 && hit.t < 0.5);
  assert.ok(Math.abs(hit.y - 1.8) < 1e-5);

  const miss = intersectSegmentClayHouses(150, 6.5, -60, 150, 6.5, -100, grid);
  assert.equal(miss, null);
});
