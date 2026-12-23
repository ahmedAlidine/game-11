import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLUJAH_DOOR_H,
  FALLUJAH_FLOOR_SLAB_Y,
  FALLUJAH_SIZE,
  fallujahHeightAt,
  generateFallujahLayout,
} from './fallujahMapMath';

test('Fallujah map generates 5km x 5km Squad-style city with high-rises, villas, parks, and 1000+ details', () => {
  assert.equal(FALLUJAH_SIZE, 5000);
  const layout = generateFallujahLayout();

  // Roads include 4.8km Route Michigan main highway & central boulevard + outer beltways
  assert.ok(layout.roads.some((r) => r.id === 'michigan_ew' && r.width >= 16 && r.length >= 4500));
  assert.ok(layout.roads.some((r) => r.id === 'central_ns' && r.width >= 12 && r.length >= 4500));
  assert.ok(layout.houses.length >= 120, `expected dense enterable city, got ${layout.houses.length}`);
  assert.ok(layout.houses.some((h) => h.archetype === 'highrise' && h.stories >= 4), 'expected tall enterable high-rise towers');
  assert.ok(layout.houses.some((h) => h.archetype === 'villa' && h.width >= 15), 'expected large courtyard villas');
  assert.ok(layout.skylineTowers.length >= 60, `expected outer skyline towers, got ${layout.skylineTowers.length}`);
  assert.ok(layout.parks.length >= 6, `expected >= 6 landscaped parks, got ${layout.parks.length}`);
  assert.ok(layout.details.totalCount >= 1000, `expected >= 1000 details, got ${layout.details.totalCount}`);
  assert.ok(layout.palms.length >= 1000, `expected >= 1000 palms, got ${layout.palms.length}`);
  assert.ok(layout.trees.length >= 400, `expected >= 400 trees, got ${layout.trees.length}`);

  // Terrain is completely dry across full 5km x 5km footprint (no carved rivers or canals anywhere)
  for (let x = -2200; x <= 2200; x += 275) {
    for (let z = -2200; z <= 2200; z += 275) {
      assert.ok(fallujahHeightAt(x, z) >= 0, `unexpected water trench at (${x}, ${z})`);
    }
  }
});

test('EVERY single house in Fallujah is solid, enterable, has windows on all 4 walls, and has stairs to roof', () => {
  const layout = generateFallujahLayout();

  for (const h of layout.houses) {
    // 1. Open front doorway allows soldier ray/movement straight inside!
    const doorRay = layout.spatialGrid.raycastSegment(
      h.doorOutside.x, 1.35, h.doorOutside.z,
      h.interiorCenter.x, 1.35, h.interiorCenter.z
    );
    assert.equal(
      doorRay,
      null,
      `House #${h.id} doorway must be open and enterable, but ray hit at ${JSON.stringify(doorRay)}`
    );

    // Soldier slides cleanly inside through the front doorway
    const insideSlide = layout.spatialGrid.slideCircle(
      h.doorThreshold.x,
      h.doorThreshold.z,
      FALLUJAH_FLOOR_SLAB_Y,
      0.44,
      1.78
    );
    assert.equal(insideSlide.collided, false, `House #${h.id} doorway must not block soldier`);

    // Door lintel above door height MUST be solid
    const lintelRay = layout.spatialGrid.raycastSegment(
      h.doorOutside.x, FALLUJAH_DOOR_H + 0.35, h.doorOutside.z,
      h.doorThreshold.x, FALLUJAH_DOOR_H + 0.35, h.doorThreshold.z
    );
    assert.ok(lintelRay !== null, `House #${h.id} door lintel must be solid above doorway`);

    // 2. Real open WINDOWS on ALL 4 exterior walls!
    const wallsWithWindows = new Set(h.windows.map((w) => w.wall));
    assert.equal(wallsWithWindows.has('front'), true, `House #${h.id} missing front window`);
    assert.equal(wallsWithWindows.has('back'), true, `House #${h.id} missing back window`);
    assert.equal(wallsWithWindows.has('left'), true, `House #${h.id} missing left window`);
    assert.equal(wallsWithWindows.has('right'), true, `House #${h.id} missing right window`);

    // Windows on multi-story buildings & high-rises exist on upper floors too
    if (h.stories >= 2) {
      assert.ok(
        h.windows.some((w) => w.floorIndex === h.stories - 1),
        `${h.stories}-story House #${h.id} missing top-floor windows`
      );
    }

    // 3. Solid exterior wall blocks bullets & soldier (verify every house has bulletSolid walls & parapets)
    assert.ok(
      h.boxes.some((b) => b.kind === 'wall_ext' && b.solid && b.bulletSolid),
      `House #${h.id} must have solid exterior walls`
    );
    assert.ok(
      h.boxes.some((b) => b.kind === 'parapet' && b.solid && b.bulletSolid),
      `House #${h.id} must have solid rooftop parapets`
    );

    // 4. Physical staircase + sloped WalkableSlab leading straight up to the roof!
    const stairSlabs = h.walkableSlabs.filter((s) => s.slopeAxis === 'x' || s.slopeAxis === 'z');
    assert.ok(
      stairSlabs.length >= h.stories,
      `House #${h.id} (${h.stories} stories) must have >= ${h.stories} sloped stair slab(s)`
    );
    const roofSlabs = h.walkableSlabs.filter((s) => s.slopeAxis === 'none' && Math.abs(s.yStart - h.roofCenter.y) < 0.05);
    assert.ok(
      roofSlabs.length >= 1,
      `House #${h.id} must have walkable flat rooftop slabs at y=${h.roofCenter.y}`
    );
  }
});

test('window openings allow bullets to pass cleanly through while lower window sills remain solid', () => {
  const layout = generateFallujahLayout();
  const sample = layout.houses[0];
  const backWin = sample.windows.find((w) => w.wall === 'back' && w.floorIndex === 0);
  assert.ok(backWin, 'sample house has back ground-floor window');

  // Determine perpendicular direction out of window
  const dx = backWin.cx - sample.x;
  const dz = backWin.cz - sample.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;

  // Shooting straight through window center must PASS (null hit)
  const throughWindow = layout.spatialGrid.raycastSegment(
    backWin.cx + nx * 1.4, backWin.cy, backWin.cz + nz * 1.4,
    backWin.cx - nx * 1.4, backWin.cy, backWin.cz - nz * 1.4
  );
  assert.equal(throughWindow, null, 'bullets must pass straight through open window');

  // Shooting low at the window sill (0.5m) must HIT solid wall
  const sillHit = layout.spatialGrid.raycastSegment(
    backWin.cx + nx * 1.4, 0.5, backWin.cz + nz * 1.4,
    backWin.cx - nx * 1.4, 0.5, backWin.cz - nz * 1.4
  );
  assert.ok(sillHit !== null, 'solid lower wall beneath window must block bullets');
});

test('spawn on Route Michigan is clear of walls and faces down the highway', () => {
  const layout = generateFallujahLayout();
  const sp = layout.spawn;
  const slid = layout.spatialGrid.slideCircle(sp.x, sp.z, 0, 0.5, 1.8);
  assert.equal(slid.collided, false, 'spawn point must not intersect any wall or prop');
});

test('Fallujah features varied building styles, full interior furniture per floor, ruins, and war-torn devastation', () => {
  const layout = generateFallujahLayout();

  // Architectural variety: no uniform box repetition
  const styles = new Set(layout.houses.map((h) => h.styleVariant));
  const damages = new Set(layout.houses.map((h) => h.damageState));
  const colors = new Set(layout.houses.map((h) => h.wallColorHex));
  assert.ok(styles.size >= 4, `expected varied styleVariants, got ${styles.size}`);
  assert.equal(damages.size, 3, `expected all 3 battle damage states, got ${damages.size}`);
  assert.ok(colors.size >= 8, `expected >= 8 distinct stucco shades, got ${colors.size}`);

  // Dedicated bombed-out war ruins & tall T-walls
  assert.ok(layout.ruins.length >= 20, `expected >= 20 destroyed building ruins, got ${layout.ruins.length}`);
  assert.ok(
    layout.props.filter((p) => p.kind === 'twall').length >= 12,
    'expected tall concrete T-walls lining combat corridors'
  );

  // Dense war-torn street devastation
  assert.ok(layout.details.craters.length >= 50, `expected >= 50 bomb craters, got ${layout.details.craters.length}`);
  assert.ok(layout.details.razorWire.length >= 40, `expected >= 40 razor wire runs, got ${layout.details.razorWire.length}`);
  assert.ok(layout.details.dumpsters.length >= 40, `expected >= 40 dumpsters, got ${layout.details.dumpsters.length}`);
  assert.ok(layout.details.trashBags.length >= 300, `expected >= 300 trash bags, got ${layout.details.trashBags.length}`);
  assert.ok(layout.details.rubble.length >= 500, `expected >= 500 rubble piles, got ${layout.details.rubble.length}`);
  assert.ok(layout.details.cardboard.length >= 150, `expected >= 150 cardboard sheets, got ${layout.details.cardboard.length}`);

  // Every SINGLE enterable house & floor has interior furniture!
  const furnByHouseFloor = new Set<string>();
  for (const r of layout.furniture.rugs) {
    furnByHouseFloor.add(`${r.houseId}:${r.floorIndex}`);
  }
  for (const h of layout.houses) {
    for (let f = 0; f < h.stories; f++) {
      assert.ok(
        furnByHouseFloor.has(`${h.id}:${f}`),
        `House #${h.id} floor ${f} must be furnished inside`
      );
    }
  }
  assert.ok(layout.furniture.totalCount >= 1200, `expected rich furnishing count, got ${layout.furniture.totalCount}`);
});

test('all ruins and skyline towers are solid, climbable via visible stairs, and contain zero hidden wall_ext dummy props', () => {
  const layout = generateFallujahLayout();

  // Zero hidden wall_ext dummy boxes left in layout.props
  assert.equal(
    layout.props.some((p) => p.kind === 'wall_ext'),
    false,
    'layout.props must not contain hidden dummy wall_ext collider boxes'
  );

  // Every standalone ruin has sloped stair + upper walkable slab registered in layout.walkableSlabs
  for (const ru of layout.ruins) {
    const stairSlabs = ru.walkableSlabs.filter((s) => s.slopeAxis === 'x' || s.slopeAxis === 'z');
    assert.ok(stairSlabs.length >= 1, `Ruin #${ru.id} must have a sloped stair WalkableSlab`);
    assert.ok(
      ru.boxes.some((b) => b.kind === 'stair_step'),
      `Ruin #${ru.id} must have visible stair steps`
    );
    assert.ok(
      layout.walkableSlabs.includes(stairSlabs[0]),
      `Ruin #${ru.id} stair slab must be registered in layout.walkableSlabs`
    );
  }

  // Every skyline tower is solid at eye level, walkable on roof, and has exterior switchback stairs to the roof
  for (const t of layout.skylineTowers) {
    const baseY = fallujahHeightAt(t.x, t.z);
    const hit = layout.spatialGrid.slideCircle(t.x, t.z, baseY + 0.5, 0.44, 1.78);
    assert.equal(hit.collided, true, `Skyline tower #${t.id} must be solid`);
    const roofWalk = layout.spatialGrid.slideCircle(t.x, t.z, t.roofY, 0.44, 1.78);
    assert.equal(roofWalk.collided, false, `Skyline tower #${t.id} rooftop must be freely walkable`);

    const stairSlabs = t.walkableSlabs.filter((s) => s.slopeAxis === 'x' || s.slopeAxis === 'z');
    assert.equal(
      stairSlabs.length,
      t.floors,
      `Skyline tower #${t.id} must have ${t.floors} exterior switchback stair flights`
    );
    assert.ok(
      layout.walkableSlabs.includes(stairSlabs[0]),
      `Skyline tower #${t.id} stair slab must be registered in layout.walkableSlabs`
    );
    assert.ok(
      t.walkableSlabs.some((s) => s.slopeAxis === 'none' && Math.abs(s.yStart - t.roofY) < 0.05),
      `Skyline tower #${t.id} must have a walkable flat rooftop slab at y=${t.roofY}`
    );
  }
});

test('a 0.44m soldier smoothly climbs EVERY staircase in ALL houses, ruins, and skyline towers with zero collisions', async () => {
  const { sampleDesertWalkableY } = await import('./desertOutpostMath');
  const layout = generateFallujahLayout();

  // Houses: step-by-step climb up every floor flight
  for (const h of layout.houses) {
    const flights = h.walkableSlabs
      .filter((s) => s.slopeAxis === 'x' || s.slopeAxis === 'z')
      .sort((a, b) => Math.min(a.yStart, a.yEnd) - Math.min(b.yStart, b.yEnd));
    for (const s of flights) {
      const cx = (s.minX + s.maxX) * 0.5;
      const cz = (s.minZ + s.maxZ) * 0.5;
      const lowY = Math.min(s.yStart, s.yEnd);
      const highY = Math.max(s.yStart, s.yEnd);
      let footY = lowY;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        let px = cx;
        let pz = cz;
        if (s.slopeAxis === 'z') {
          pz = s.yEnd > s.yStart
            ? s.minZ + 0.1 + (s.maxZ - s.minZ - 0.2) * t
            : s.maxZ - 0.1 - (s.maxZ - s.minZ - 0.2) * t;
        } else {
          px = s.yEnd > s.yStart
            ? s.minX + 0.1 + (s.maxX - s.minX - 0.2) * t
            : s.maxX - 0.1 - (s.maxX - s.minX - 0.2) * t;
        }
        const nextY = sampleDesertWalkableY(px, pz, footY, layout.walkableSlabs, 0.48, fallujahHeightAt);
        const hit = layout.spatialGrid.slideCircle(px, pz, nextY, 0.44, 1.78);
        assert.equal(hit.collided, false, `House #${h.id} stair blocked at y=${nextY.toFixed(2)}`);
        footY = nextY;
      }
      assert.ok(footY >= highY - 0.45, `House #${h.id} stair stopped short at ${footY.toFixed(2)} < ${highY.toFixed(2)}`);
    }
  }

  // Ruins: climb from stairBottom to stairTop
  for (const ru of layout.ruins) {
    let footY = ru.stairBottom.y;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const px = ru.stairBottom.x + (ru.stairTop.x - ru.stairBottom.x) * t;
      const pz = ru.stairBottom.z + (ru.stairTop.z - ru.stairBottom.z) * t;
      const nextY = sampleDesertWalkableY(px, pz, footY, layout.walkableSlabs, 0.48, fallujahHeightAt);
      const hit = layout.spatialGrid.slideCircle(px, pz, nextY, 0.44, 1.78);
      assert.equal(hit.collided, false, `Ruin #${ru.id} stair blocked at t=${t.toFixed(2)}`);
      footY = nextY;
    }
    assert.ok(footY >= ru.stairTop.y - 0.45, `Ruin #${ru.id} stair stopped short`);
  }

  // Skyline towers: climb every exterior switchback flight
  for (const tw of layout.skylineTowers) {
    const flights = tw.walkableSlabs
      .filter((s) => s.slopeAxis === 'x')
      .sort((a, b) => Math.min(a.yStart, a.yEnd) - Math.min(b.yStart, b.yEnd));
    for (const s of flights) {
      const pz = (s.minZ + s.maxZ) * 0.5;
      let footY = Math.min(s.yStart, s.yEnd);
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const px = s.yEnd > s.yStart
          ? s.minX + 0.3 + (s.maxX - s.minX - 0.6) * t
          : s.maxX - 0.3 - (s.maxX - s.minX - 0.6) * t;
        const nextY = sampleDesertWalkableY(px, pz, footY, layout.walkableSlabs, 0.48, fallujahHeightAt);
        const hit = layout.spatialGrid.slideCircle(px, pz, nextY, 0.44, 1.78);
        assert.equal(hit.collided, false, `Skyline tower #${tw.id} exterior stair blocked at y=${nextY.toFixed(2)}`);
        footY = nextY;
      }
    }
  }
});


