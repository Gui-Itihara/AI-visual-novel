import assert from "node:assert/strict";
import { BUILDINGS, CELL, LAYOUT, RESIDENTIAL_PARCELS, findNpcPath } from "../../src/lib/mapLayout.js";
import { RESIDENTIAL_HOUSES } from "../../src/lib/residentialHouseCatalog.js";

const shops = BUILDINGS.filter((building) => building.kind !== "apartments");
assert.equal(shops.length, 7, "All seven commercial lots must have replacement plans");
assert.equal(BUILDINGS.filter((building) => building.kind === "apartments").length, 2, "Both apartment buildings must be preserved");
assert.deepEqual(new Set(shops.map((building) => building.kind)), new Set(["cafe", "restaurant", "bookshop", "pharmacy", "gym", "market"]));
for (const building of shops) {
  const vertical = building.doorSide === "west" || building.doorSide === "east";
  const column = vertical ? (building.doorSide === "west" ? building.x : building.x + building.w - 1) : building.x + Math.floor(building.w / 2);
  const row = vertical ? building.z + Math.floor(building.d / 2) : building.doorSide === "north" ? building.z : building.z + building.d - 1;
  assert.equal(LAYOUT[row]?.[column], "h", `${building.id} entrance must align with the walkable map opening`);
}
assert.equal(RESIDENTIAL_HOUSES.length, RESIDENTIAL_PARCELS.length, "Every residential parcel must have exactly one house plan");
assert.equal(new Set(RESIDENTIAL_HOUSES.map((house) => house.parcelId)).size, RESIDENTIAL_HOUSES.length, "Each residence must occupy a different parcel");
for (let index = 0; index < 8; index++) {
  const spawn = { x: (2 + index * 2 + 0.5) * CELL, z: 14.5 * CELL };
  assert.ok(["s", "r", "g"].includes(LAYOUT[Math.floor(spawn.z / CELL)]?.[Math.floor(spawn.x / CELL)]), `NPC spawn ${index} must be on exterior walkable ground`);
  assert.ok(findNpcPath(spawn, { x: 45, z: 15 }).length > 0, `NPC spawn ${index} must reach the street graph`);
}

const layoutFingerprints = new Set();
for (const house of RESIDENTIAL_HOUSES) {
  const parcel = RESIDENTIAL_PARCELS.find((item) => item.id === house.parcelId);
  assert.ok(parcel, `${house.id} references a missing parcel`);
  assert.ok(house.origin.x >= parcel.x * CELL && house.origin.z >= parcel.z * CELL, `${house.id} starts outside its lot`);
  assert.ok(house.origin.x + house.width <= (parcel.x + parcel.w) * CELL, `${house.id} exceeds lot width`);
  assert.ok(house.origin.z + house.depth <= (parcel.z + parcel.d) * CELL, `${house.id} exceeds lot depth`);
  assert.ok(house.rooms.length >= 4 && house.walls.length >= 7, `${house.id} needs a complete interior plan`);
  assert.ok(house.furniture.length > 0 && (house.id === "contemporary-pilot-01" || house.bespoke?.length > 0), `${house.id} is missing its furniture schedule`);
  for (const room of house.rooms) {
    const [x0, z0, x1, z1] = room.bounds;
    assert.ok(x0 >= 0 && z0 >= 0 && x1 <= house.width && z1 <= house.depth && x1 > x0 && z1 > z0, `${house.id}/${room.id} is outside its plan`);
  }
  for (const wall of house.walls) {
    const length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]);
    for (const opening of wall.openings || []) assert.ok(opening.along - opening.width / 2 >= 0 && opening.along + opening.width / 2 <= length, `${house.id}/${opening.id} exceeds its wall segment`);
  }
  const fingerprint = JSON.stringify({ rooms: house.rooms.map((room) => room.bounds), walls: house.walls.map((wall) => [wall.from, wall.to]) });
  layoutFingerprints.add(fingerprint);
}
assert.ok(layoutFingerprints.size >= 5, "Residential layouts need meaningful differences");
console.log(JSON.stringify({ shops: shops.map(({ id, kind }) => ({ id, kind })), apartmentsPreserved: 2, residences: RESIDENTIAL_HOUSES.map(({ id, parcelId }) => ({ id, parcelId })), distinctLayoutFingerprints: layoutFingerprints.size }));
