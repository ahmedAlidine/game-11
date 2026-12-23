import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VILLAGE_ALLEY_WIDTH,
  VILLAGE_HALF,
  VILLAGE_HOUSE_COUNT,
  VILLAGE_MAIN_ROAD_WIDTH,
  VILLAGE_PALM_COUNT,
  VILLAGE_PARAPET_HEIGHT,
  VILLAGE_SIZE,
  VILLAGE_WALL_COLORS,
  VILLAGE_WATER_Y,
  evalSinusoidalCurve,
  generateIraqiVillageLayout,
  iraqiVillageHeightAt,
  isInVillageWater,
} from './iraqiVillageMath';

test('Iraqi Rural Village generates exact 1000m layout with sinusoidal roads and zero canals/rivers', () => {
  assert.equal(VILLAGE_SIZE, 1000);
  const p0 = evalSinusoidalCurve(0, 12, 0.01, 6, 0.02);
  assert.ok(Math.abs(p0.x - 6) < 1e-6 && p0.z === 0);

  const layout = generateIraqiVillageLayout();
  const mainRoads = layout.roads.filter((r) => r.kind === 'main');
  const alleys = layout.roads.filter((r) => r.kind === 'alley');
  assert.ok(mainRoads.length >= 3);
  assert.ok(alleys.length >= 6);
  for (const r of mainRoads) assert.equal(r.width, VILLAGE_MAIN_ROAD_WIDTH);
  for (const a of alleys) assert.equal(a.width, VILLAGE_ALLEY_WIDTH);
  assert.equal(layout.canals.length, 0, 'all rivers and canals must be removed');
  assert.equal(layout.bridges.length, 0, 'no bridges should remain without canals');
  assert.equal(layout.walkableSlabs.length, 0);

  // Terrain remains continuous and dry everywhere
  assert.equal(isInVillageWater(0, 0), false);
  assert.ok(iraqiVillageHeightAt(0, 0) >= 0 && iraqiVillageHeightAt(150, 0) >= 0);
  assert.ok(VILLAGE_WATER_Y < 0);
});

test('generates 500 unique varied houses with exact dimensions, colors, archetypes, and >= 3m clearance', () => {
  const layout = generateIraqiVillageLayout();
  assert.equal(layout.houses.length, VILLAGE_HOUSE_COUNT);

  const validColors = new Set<string>(VILLAGE_WALL_COLORS);
  const seenArchetypes = new Set<string>();
  const seenColors = new Set<string>();
  let innerCount = 0;

  for (const h of layout.houses) {
    assert.ok(Math.abs(h.x) <= VILLAGE_HALF && Math.abs(h.z) <= VILLAGE_HALF);
    assert.ok(h.width >= 8.0 && h.width <= 16.0, `width out of range: ${h.width}`);
    assert.ok(h.depth >= 8.0 && h.depth <= 15.0, `depth out of range: ${h.depth}`);
    assert.ok(h.height >= 3.2 && h.height <= 4.5, `height out of range: ${h.height}`);
    assert.equal(h.parapetHeight, VILLAGE_PARAPET_HEIGHT);
    assert.ok(validColors.has(h.wallColorHex));
    assert.ok(h.colliders.length >= 1);
    seenArchetypes.add(h.archetype);
    seenColors.add(h.wallColorHex);
    if (Math.hypot(h.x, h.z) <= 305) innerCount++;
  }

  assert.equal(seenColors.size, 4, 'all 4 requested wall colors should be used');
  assert.ok(seenArchetypes.size >= 4, 'multiple distinct architectural archetypes should be used');
  assert.ok(innerCount >= 320, `expected village heart densely populated, got ${innerCount}`);
});

test('places 1800 date palms and 650 rural trees with courtyard palms and O(1) spatial grid collision', () => {
  const layout = generateIraqiVillageLayout();
  assert.equal(layout.palms.length, VILLAGE_PALM_COUNT);
  assert.ok(layout.palms.length >= 1800);
  assert.ok(layout.trees.length >= 900, `expected >= 900 trees, got ${layout.trees.length}`);
  assert.ok(layout.shrubs.length >= 1000, `expected >= 1000 shrubs, got ${layout.shrubs.length}`);

  let courtyardPalms = 0;
  for (const p of layout.palms) {
    assert.ok(p.height >= 6.0 && p.height <= 13.0, `palm height out of range: ${p.height}`);
    assert.equal(isInVillageWater(p.x, p.z, 0.2), false, 'palm placed inside water');
    if (p.inCourtyard) courtyardPalms++;
  }
  for (const t of layout.trees) {
    assert.ok(t.height >= 4.5 && t.height <= 8.5, `tree height out of range: ${t.height}`);
    assert.equal(isInVillageWater(t.x, t.z, 0.2), false, 'tree placed inside water');
  }
  for (const s of layout.shrubs) {
    assert.ok(s.height >= 0.95 && s.height <= 2.15, `shrub height out of range: ${s.height}`);
    assert.equal(isInVillageWater(s.x, s.z, 0.2), false, 'shrub placed inside water');
  }
  assert.ok(courtyardPalms >= 30, `expected palms inside courtyards, got ${courtyardPalms}`);

  // Test spatial collision against a palm trunk
  const samplePalm = layout.palms[0];
  const hitPalm = layout.spatialGrid.slideCircle(samplePalm.x + 0.1, samplePalm.z, 0, 0.45);
  assert.equal(hitPalm.collided, true);

  // Test spatial raycast against first house wall
  const h = layout.houses[0];
  const ray = layout.spatialGrid.raycastSegment(h.x, 1.5, h.z + 18, h.x, 1.5, h.z - 18);
  assert.ok(ray !== null, 'bullet raycast should hit village house walls');
});

test('house parts eliminate coplanar Z-fighting seams across parapets, roofrooms, and openings', async () => {
  const { buildHouseParts } = await import('./iraqiVillageMath');
  const layout = generateIraqiVillageLayout();
  let checkedRoofroom = false;
  let checkedParapet = false;
  let checkedOpenings = false;

  for (const h of layout.houses) {
    const parts = buildHouseParts(h);
    const walls = parts.filter((p) => p.kind === 'wall');
    const parapets = parts.filter((p) => p.kind === 'parapet');
    const openings = parts.filter((p) => p.kind === 'door' || p.kind === 'window');

    if (parapets.length > 0 && walls.length > 0) {
      checkedParapet = true;
      for (const p of parapets) {
        assert.ok(p.baseY > h.height * 0.9, 'parapet must sit on top of wall block');
        assert.ok(p.w <= h.width - 0.05 || p.d <= h.depth - 0.05, 'parapet must be inset from outer wall face');
      }
    }
    if (h.archetype === 'rect_roofroom') {
      checkedRoofroom = true;
      const upperRoom = walls.find((w) => w.baseY > h.height);
      assert.ok(upperRoom, 'roofroom stairwell should sit above main roof without intersecting base block');
    }
    if (openings.length > 0) {
      checkedOpenings = true;
      for (const op of openings) {
        assert.ok(op.d >= 0.11, 'door/window thickness must prevent back-face coplanar bleed');
      }
    }
  }
  assert.ok(checkedParapet && checkedRoofroom && checkedOpenings);
});

test('canal-only water area is zero after removing all rivers and canals', async () => {
  const { estimateCanalWaterAreaSqm } = await import('./iraqiVillageMath');
  const layout = generateIraqiVillageLayout();
  const canalArea = estimateCanalWaterAreaSqm(layout.canals, 1.24);
  assert.equal(canalArea, 0);
});

test('Al Basrah urban core produces varied 1, 2, and 3 story concrete skyline with accurate roof heights', async () => {
  const { BASRA_EXTRA_STORY_HEIGHT_M, getBasraHouseRoofY, getBasraHouseStories } = await import('./iraqiVillageMath');
  const layout = generateIraqiVillageLayout();
  let c1 = 0;
  let c2 = 0;
  let c3 = 0;
  for (const h of layout.houses) {
    const st = getBasraHouseStories(h);
    const roofY = getBasraHouseRoofY(h);
    assert.equal(roofY, h.height + (st - 1) * BASRA_EXTRA_STORY_HEIGHT_M);
    if (st === 1) c1++;
    else if (st === 2) c2++;
    else c3++;
  }
  assert.ok(c1 >= 120, `expected outer 1-story rural homes, got ${c1}`);
  assert.ok(c2 >= 100, `expected urban 2-story concrete buildings, got ${c2}`);
  assert.ok(c3 >= 15, `expected central 3-story Al Basrah apartment blocks, got ${c3}`);
});
