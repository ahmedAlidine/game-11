export interface SpatialChunkBounds {
  cx: number;
  cz: number;
  radius: number;
}

/**
 * Pure spatial chunking helpers for instanced foliage and static village geometry.
 * Keeps off-screen and beyond-fog chunks out of the GPU pipeline.
 */
export function computeGridChunkKey(
  x: number,
  z: number,
  worldHalf = 500,
  gridSize = 4
): number {
  const safeHalf = Math.max(1, worldHalf);
  const safeGrid = Math.max(1, Math.floor(gridSize));
  const cellSpan = (safeHalf * 2) / safeGrid;
  const ix = Math.max(0, Math.min(safeGrid - 1, Math.floor((x + safeHalf) / cellSpan)));
  const iz = Math.max(0, Math.min(safeGrid - 1, Math.floor((z + safeHalf) / cellSpan)));
  return iz * safeGrid + ix;
}

export function groupItemsByGridChunk<T extends { x: number; z: number }>(
  items: readonly T[],
  worldHalf = 500,
  gridSize = 4
): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const key = computeGridChunkKey(item.x, item.z, worldHalf, gridSize);
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = [];
      groups.set(key, bucket);
    }
    bucket.push(item);
  }
  return groups;
}

export function computeChunkBoundsXZ<T extends { x: number; z: number }>(
  items: readonly T[]
): SpatialChunkBounds {
  if (items.length === 0) return { cx: 0, cz: 0, radius: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const hx = (maxX - minX) * 0.5;
  const hz = (maxZ - minZ) * 0.5;
  return { cx, cz, radius: Math.hypot(hx, hz) };
}

export function isChunkWithinCullDistance(
  bounds: SpatialChunkBounds,
  camX: number,
  camZ: number,
  maxDistance: number
): boolean {
  const dx = bounds.cx - camX;
  const dz = bounds.cz - camZ;
  const limit = Math.max(0, maxDistance) + bounds.radius;
  return dx * dx + dz * dz <= limit * limit;
}
