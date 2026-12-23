import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeChunkBoundsXZ,
  computeGridChunkKey,
  groupItemsByGridChunk,
  isChunkWithinCullDistance,
} from './foliageChunkMath';

test('computeGridChunkKey maps world coordinates cleanly into clamped grid cells', () => {
  assert.equal(computeGridChunkKey(-500, -500, 500, 4), 0);
  assert.equal(computeGridChunkKey(499, -500, 500, 4), 3);
  assert.equal(computeGridChunkKey(-500, 499, 500, 4), 12);
  assert.equal(computeGridChunkKey(499, 499, 500, 4), 15);
  // Clamping outside world bounds
  assert.equal(computeGridChunkKey(-999, -999, 500, 4), 0);
  assert.equal(computeGridChunkKey(999, 999, 500, 4), 15);
});

test('groupItemsByGridChunk partitions items without losing or duplicating elements', () => {
  const pts = [
    { x: -300, z: -300, id: 1 },
    { x: -280, z: -290, id: 2 },
    { x: 300, z: 300, id: 3 },
    { x: 50, z: -50, id: 4 },
  ];
  const groups = groupItemsByGridChunk(pts, 500, 4);
  let total = 0;
  groups.forEach((arr) => {
    total += arr.length;
  });
  assert.equal(total, pts.length);
  assert.equal(groups.get(computeGridChunkKey(-300, -300, 500, 4))?.length, 2);
});

test('isChunkWithinCullDistance respects chunk center and bounding radius', () => {
  const bounds = computeChunkBoundsXZ([
    { x: 100, z: 100 },
    { x: 200, z: 200 },
  ]);
  assert.equal(bounds.cx, 150);
  assert.equal(bounds.cz, 150);
  assert.ok(bounds.radius > 70 && bounds.radius < 72);

  assert.equal(isChunkWithinCullDistance(bounds, 0, 0, 200), true);
  assert.equal(isChunkWithinCullDistance(bounds, -400, -400, 200), false);
});
