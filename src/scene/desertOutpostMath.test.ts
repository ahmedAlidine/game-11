import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESERT_AUTO_STEP_MAX_M,
  DESERT_BRIDGES,
  DESERT_CANALS,
  DESERT_CANAL_BERM_HEIGHT_M,
  DESERT_DOOR_HEIGHT,
  DESERT_DOOR_WIDTH,
  DESERT_OUTPOST_SIZE,
  DESERT_RIVER_WIDTH,
  DESERT_WATER_SURFACE_Y,
  DESERT_WINDOW_HEIGHT,
  DESERT_WINDOW_SILL_Y,
  DESERT_WINDOW_WIDTH,
  QUAD_DRONE_RADIUS_M,
  Aabb3,
  WalkableSlab,
  buildSpatialColliderGrid,
  computeBlastDamage,
  computeDroneSignalPct,
  computeExplosionAudioGain,
  computeSignalStaticLevel,
  computeSoundDelaySec,
  desertOutpostHeightAt,
  legacyDesertOutpostHeightAt,
  desertRiverCenterX,
  distanceToDesertWaterEdge,
  isInDesertWater,
  resolveSoldierWallSlide,
  sampleDesertWalkableY,
  sphereIntersectsAabb,
} from './desertOutpostMath';

test('1000m Basra rural terrain has 35m river near X=150, 3 canals (-1.8m) with +0.6m berms, and 5 bridges', () => {
  assert.equal(DESERT_OUTPOST_SIZE, 1000);
  assert.equal(DESERT_RIVER_WIDTH, 35);
  assert.equal(DESERT_CANALS.length, 3);
  assert.equal(DESERT_BRIDGES.length, 5);

  const riverBridge = DESERT_BRIDGES.find((b) => b.kind === 'river');
  const canalBridges = DESERT_BRIDGES.filter((b) => b.kind === 'canal');
  assert.ok(riverBridge && riverBridge.spanLength === 40 && riverBridge.deckWidth === 10);
  assert.equal(canalBridges.length, 4);
  for (const cb of canalBridges) {
    assert.equal(cb.spanLength, 12);
    assert.equal(cb.deckWidth, 6);
  }

  // Main river meanders gently around X = 150
  const rx0 = desertRiverCenterX(0);
  assert.ok(Math.abs(rx0 - 150) < 35, `expected river near X=150, got ${rx0}`);
  const riverBed = legacyDesertOutpostHeightAt(rx0, 0);
  assert.ok(riverBed < DESERT_WATER_SURFACE_Y - 1.5, `expected river bed below water, got ${riverBed}`);
  assert.equal(isInDesertWater(rx0, 0), true);

  // Irrigation canal depth (-1.8m) and raised +0.6m berm on bank (away from bridges)
  const canalBed = legacyDesertOutpostHeightAt(-140, -135);
  assert.ok(canalBed <= -1.65, `expected canal bed near -1.8m, got ${canalBed}`);
  const bankBerm = legacyDesertOutpostHeightAt(-140, -135 + 6.8);
  assert.ok(
    bankBerm >= DESERT_CANAL_BERM_HEIGHT_M * 0.55,
    `expected raised defensive berm (+0.6m), got ${bankBerm}`
  );
  assert.equal(typeof desertOutpostHeightAt(0, 0), 'number');
  assert.equal(isInDesertWater(0, -8), false);
  assert.ok(distanceToDesertWaterEdge(rx0 + 20, 0) > 1.5);
});

test('spatial collider grid returns only nearby colliders in O(1) buckets', () => {
  const boxes: Aabb3[] = [
    { minX: 0, maxX: 4, minY: 0, maxY: 3, minZ: 0, maxZ: 4 },
    { minX: 120, maxX: 125, minY: 0, maxY: 3, minZ: 120, maxZ: 125 },
  ];
  const grid = buildSpatialColliderGrid(boxes, 24);
  const nearOrigin = grid.query(2, 2, 15);
  assert.equal(nearOrigin.length, 1);
  assert.equal(nearOrigin[0], boxes[0]);
});

test('blast damage is 100 within 4m, falls linearly 4..12m, and is 0 beyond 12m', () => {
  assert.equal(computeBlastDamage(0), 100);
  assert.equal(computeBlastDamage(3.9), 100);
  assert.equal(computeBlastDamage(4), 100);
  assert.equal(computeBlastDamage(8), 50);
  assert.equal(computeBlastDamage(12), 0);
  assert.equal(computeBlastDamage(15), 0);
});

test('signal strength decays with distance and activates static below 25%', () => {
  assert.equal(computeDroneSignalPct(0, 280), 100);
  assert.equal(computeDroneSignalPct(140, 280), 50);
  assert.equal(computeDroneSignalPct(280, 280), 0);
  assert.equal(computeSignalStaticLevel(50), 0);
  assert.equal(computeSignalStaticLevel(25), 0);
  assert.ok(computeSignalStaticLevel(12.5) > 0.45);
  assert.equal(computeSignalStaticLevel(0), 1);
});

test('speed of sound delay matches distance / 343 and explosion gain attenuates', () => {
  assert.ok(Math.abs(computeSoundDelaySec(343) - 1.0) < 0.001);
  assert.equal(computeSoundDelaySec(0), 0);
  assert.ok(computeExplosionAudioGain(5) > computeExplosionAudioGain(80));
});

test('soldier wall sliding resolves X and Z independently without sticking', () => {
  const wall: Aabb3 = { minX: 2, maxX: 3, minY: 0, maxY: 3.5, minZ: -5, maxZ: 5 };
  const res = resolveSoldierWallSlide(1.5, 0, 2.1, 1.2, 0, 0.35, 1.75, [wall], 15, DESERT_AUTO_STEP_MAX_M);
  assert.equal(res.x, 1.5);
  assert.ok(Math.abs(res.z - 1.2) < 0.001);
});

test('soldier auto-steps sidewalks and climbs internal staircase smoothly', () => {
  const sidewalk: WalkableSlab = { minX: -5, maxX: 5, minZ: -2, maxZ: 2, yStart: 0.15, yEnd: 0.15, slopeAxis: 'none' };
  const stairs: WalkableSlab = { minX: 10, maxX: 11.1, minZ: 0, maxZ: 5, yStart: 0, yEnd: 3.5, slopeAxis: 'z' };
  assert.equal(sampleDesertWalkableY(0, 0, 0, [sidewalk, stairs]), 0.15);
  const midStair = sampleDesertWalkableY(10.5, 2.5, 1.7, [sidewalk, stairs]);
  assert.ok(Math.abs(midStair - 1.75) < 0.01, `expected mid-stair 1.75m, got ${midStair}`);
});

test('quadcopter drone sphere (0.35m) fits cleanly through doorways and windows', () => {
  const halfDoor = DESERT_DOOR_WIDTH * 0.5;
  const leftJamb: Aabb3 = { minX: -3, maxX: -halfDoor, minY: 0, maxY: 3.5, minZ: -0.125, maxZ: 0.125 };
  const rightJamb: Aabb3 = { minX: halfDoor, maxX: 3, minY: 0, maxY: 3.5, minZ: -0.125, maxZ: 0.125 };
  const lintel: Aabb3 = { minX: -halfDoor, maxX: halfDoor, minY: DESERT_DOOR_HEIGHT, maxY: 3.5, minZ: -0.125, maxZ: 0.125 };

  assert.equal(sphereIntersectsAabb(0, 1.2, 0, QUAD_DRONE_RADIUS_M, leftJamb), false);
  assert.equal(sphereIntersectsAabb(0, 1.2, 0, QUAD_DRONE_RADIUS_M, rightJamb), false);
  assert.equal(sphereIntersectsAabb(0, 1.2, 0, QUAD_DRONE_RADIUS_M, lintel), false);
  assert.equal(sphereIntersectsAabb(halfDoor + 0.2, 1.2, 0, QUAD_DRONE_RADIUS_M, rightJamb), true);

  const halfWin = DESERT_WINDOW_WIDTH * 0.5;
  const winTop = DESERT_WINDOW_SILL_Y + DESERT_WINDOW_HEIGHT;
  const sill: Aabb3 = { minX: -halfWin, maxX: halfWin, minY: 0, maxY: DESERT_WINDOW_SILL_Y, minZ: -0.125, maxZ: 0.125 };
  const header: Aabb3 = { minX: -halfWin, maxX: halfWin, minY: winTop, maxY: 3.5, minZ: -0.125, maxZ: 0.125 };
  assert.equal(sphereIntersectsAabb(0, 1.6, 0, QUAD_DRONE_RADIUS_M, sill), false);
  assert.equal(sphereIntersectsAabb(0, 1.6, 0, QUAD_DRONE_RADIUS_M, header), false);
});
