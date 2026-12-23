import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFallujahLayout } from './fallujahMapMath';
import {
  FALLUJAH_HEX,
  FALLUJAH_SPEC,
  generateFallujahProceduralDetails,
} from './fallujahProceduralMath';

test('Fallujah procedural spec defines exact 4m metric grid, openings, street widths, and hex colors', () => {
  assert.equal(FALLUJAH_SPEC.gridUnit, 4.0);
  assert.deepEqual(FALLUJAH_SPEC.wall, { w: 4.0, h: 3.5, t: 0.30 });
  assert.deepEqual(FALLUJAH_SPEC.courtyardWall, { w: 4.0, h: 2.3, t: 0.35 });
  assert.deepEqual(FALLUJAH_SPEC.parapet, { w: 4.0, h: 1.1, t: 0.25 });
  assert.deepEqual(FALLUJAH_SPEC.openings.door, { w: 1.2, h: 2.2 });
  assert.deepEqual(FALLUJAH_SPEC.openings.shopGate, { w: 3.2, h: 2.8 });
  assert.deepEqual(FALLUJAH_SPEC.openings.window, { w: 1.2, h: 1.4, sillY: 1.0 });
  assert.deepEqual(FALLUJAH_SPEC.openings.sniperHole, { w: 0.4, h: 0.4 });
  assert.equal(FALLUJAH_SPEC.heights.mudHouse, 3.5);
  assert.equal(FALLUJAH_SPEC.heights.res2, 7.0);
  assert.equal(FALLUJAH_SPEC.heights.res3, 10.5);
  assert.equal(FALLUJAH_SPEC.heights.apt4, 14.0);
  assert.equal(FALLUJAH_SPEC.heights.blueMosqueMinaret, 38.0);
  assert.equal(FALLUJAH_SPEC.streets.highway, 20.0);
  assert.equal(FALLUJAH_SPEC.streets.mainStreet, 14.0);
  assert.equal(FALLUJAH_SPEC.streets.mainAsphalt, 10.0);
  assert.equal(FALLUJAH_SPEC.streets.mainSidewalk, 2.0);
  assert.equal(FALLUJAH_SPEC.streets.sidewalkHeight, 0.20);
  assert.equal(FALLUJAH_SPEC.streets.sideStreet, 8.0);
  assert.equal(FALLUJAH_SPEC.streets.bazaarAlley, 3.0);

  // Exact hex palette check
  assert.equal(FALLUJAH_HEX.desertGround, '#D8C39E');
  assert.equal(FALLUJAH_HEX.dirtRoad, '#C2A87E');
  assert.equal(FALLUJAH_HEX.asphalt, '#5A5856');
  assert.equal(FALLUJAH_HEX.sandEdge, '#C9B28B');
  assert.equal(FALLUJAH_HEX.concrete, '#9E9991');
  assert.equal(FALLUJAH_HEX.concreteWear, '#6E685F');
  assert.equal(FALLUJAH_HEX.mudWall, '#C6A67B');
  assert.equal(FALLUJAH_HEX.exposedBrick, '#9C7A54');
  assert.equal(FALLUJAH_HEX.shopYellow, '#D4B475');
  assert.equal(FALLUJAH_HEX.shopGreen, '#8FA382');
  assert.equal(FALLUJAH_HEX.shopBlue, '#7D98A1');
  assert.equal(FALLUJAH_HEX.shutterSteel, '#3B5366');
  assert.equal(FALLUJAH_HEX.shutterRust, '#7A3E1D');
  assert.equal(FALLUJAH_HEX.blueMosqueDome, '#2B5B84');
  assert.equal(FALLUJAH_HEX.river, '#4A707A');
  assert.equal(FALLUJAH_HEX.palmFrond, '#6E7F52');
  assert.equal(FALLUJAH_HEX.tWall, '#96938E');
  assert.equal(FALLUJAH_HEX.razorWire, '#A8AEB2');
  assert.equal(FALLUJAH_HEX.razorPicket, '#593520');
  assert.equal(FALLUJAH_HEX.rubbleConcrete, '#85827D');
  assert.equal(FALLUJAH_HEX.rubbleRebar, '#5E3219');
  assert.equal(FALLUJAH_HEX.rubbleGypsum, '#DED5C4');
  assert.equal(FALLUJAH_HEX.trashBlack, '#1F2124');
  assert.equal(FALLUJAH_HEX.trashBlue, '#29527A');
  assert.equal(FALLUJAH_HEX.dumpster, '#4A5D3F');
  assert.equal(FALLUJAH_HEX.cardboard, '#A68963');
  assert.equal(FALLUJAH_HEX.burnedTire, '#2B2B2B');
  assert.equal(FALLUJAH_HEX.metalBarrel, '#63696B');
  assert.equal(FALLUJAH_HEX.wreckBody, '#383635');
  assert.equal(FALLUJAH_HEX.wreckRust, '#6E351A');
  assert.equal(FALLUJAH_HEX.warmSun, '#FFF2DC');
  assert.equal(FALLUJAH_HEX.distanceFog, '#E6D5B8');
});

test('procedural Fallujah details generate sewer shafts every 60m, Euphrates bridges west of city, bazaar canopies, and dense war props clear of spawn', () => {
  const layout = generateFallujahLayout();
  const d = generateFallujahProceduralDetails(layout);

  // Sewer shafts along Route Michigan (z=0) spaced EXACTLY 60m apart, 1.2x1.2m
  const ewShafts = d.sewerShafts.filter((s) => s.z === 0).sort((a, b) => a.x - b.x);
  assert.ok(ewShafts.length >= 6, 'expected >= 6 east-west sewer manhole shafts');
  for (let i = 1; i < ewShafts.length; i++) {
    assert.equal(ewShafts[i].x - ewShafts[i - 1].x, 60);
    assert.equal(ewShafts[i].size, 1.2);
  }
  assert.equal(d.sewerSegments[0].width, 2.5);
  assert.equal(d.sewerSegments[0].height, 2.4);

  // West Euphrates River lies cleanly west of every enterable house with 3 bridges & palm groves
  const minHouseX = Math.min(...layout.houses.map((h) => h.bound.minX));
  const riverEastEdge = FALLUJAH_SPEC.euphrates.centerX + FALLUJAH_SPEC.euphrates.width * 0.5;
  assert.ok(riverEastEdge < minHouseX, `river east edge (${riverEastEdge}) must stay west of houses (${minHouseX})`);
  assert.equal(d.euphratesBridges.length, 3);
  assert.ok(d.riverPalmGroves.length >= 80);

  // Rich urban & war-torn prop counts
  assert.ok(d.shopfronts.length >= 25, `expected shopfronts, got ${d.shopfronts.length}`);
  assert.ok(d.sniperHoles.length >= 40, `expected sniper loopholes, got ${d.sniperHoles.length}`);
  assert.ok(d.bazaarCanopies.length >= 30, `expected covered 3m bazaar canopies, got ${d.bazaarCanopies.length}`);
  assert.ok(d.tWalls.length >= 16);
  assert.ok(d.jerseys.length >= 10);
  assert.ok(d.razorWires.length >= 10);
  assert.ok(d.rubbleMounds.length >= 40);
  assert.ok(d.trashBags.length >= 120);
  assert.ok(d.dumpsters.length >= 20);
  assert.ok(d.cardboard.length >= 80);
  assert.ok(d.burnedTires.length >= 60);
  assert.ok(d.barrels.length >= 50);
  assert.ok(d.carWrecks.length >= 10);

  // Spawn must remain completely unobstructed by any new collider!
  const sp = layout.spawn;
  for (const b of d.colliders) {
    const inside =
      sp.x >= b.minX - 0.6 && sp.x <= b.maxX + 0.6 &&
      sp.z >= b.minZ - 0.6 && sp.z <= b.maxZ + 0.6 &&
      b.maxY > 0.4 && b.minY < 1.8;
    assert.equal(inside, false, `spawn blocked by procedural collider ${JSON.stringify(b)}`);
  }
});
