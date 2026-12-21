import { RESIDENTIAL_PARCELS, CELL } from "../../../src/lib/mapLayout.js";
import { RESIDENTIAL_HOUSES as plans } from "../../../src/lib/residentialHouseCatalog.js";
import { isHousePositionBlocked } from "../../../src/lib/residentialHouseBuilder.js";
import fs from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as THREE from "three";

globalThis.self ??= globalThis;
globalThis.ProgressEvent ??= class extends Event { constructor(type, init = {}) { super(type); Object.assign(this, init); } };

function assert(value, message) { if (!value) throw new Error(message); }
function canReach(plan, start, goal, doors, step = 0.25) {
  const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const queue = [start], visited = new Set([key(...start)]);
  for (let index = 0; index < queue.length; index++) {
    const [x, z] = queue[index];
    if (Math.hypot(x - goal[0], z - goal[1]) < step * 1.25) return true;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const next = [x + dx, z + dz], nextKey = key(...next);
      if (visited.has(nextKey) || next[0] < 0.55 || next[0] > plan.width - 0.55 || next[1] < 0.55 || next[1] > plan.depth - 0.55) continue;
      if (isHousePositionBlocked(plan, doors, plan.origin.x + next[0], plan.origin.z + next[1], 0.12)) continue;
      visited.add(nextKey); queue.push(next);
    }
  }
  return false;
}
function canReachRoom(plan, start, room, doors, step = 0.35) {
  const [x0, z0, x1, z1] = room.bounds, queue = [start], key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`, visited = new Set([key(...start)]);
  for (let index = 0; index < queue.length; index++) {
    const [x, z] = queue[index];
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const next = [x + dx, z + dz], nextKey = key(...next);
      if (visited.has(nextKey) || next[0] < 0.55 || next[0] > plan.width - 0.55 || next[1] < 0.55 || next[1] > plan.depth - 0.55) continue;
      if (isHousePositionBlocked(plan, doors, plan.origin.x + next[0], plan.origin.z + next[1], 0.12)) continue;
      visited.add(nextKey); queue.push(next);
    }
  }
  return false;
}

assert(plans.length === RESIDENTIAL_PARCELS.length, "Every reserved parcel needs a residence plan");
for (const plan of plans) {
  const assignedParcel = RESIDENTIAL_PARCELS.find((item) => item.id === plan.parcelId);
  assert(assignedParcel, `${plan.id} must reference a reserved residential parcel`);
  assert(plan.origin.x >= assignedParcel.x * CELL && plan.origin.z >= assignedParcel.z * CELL, `${plan.id} starts outside its lot`);
  assert(plan.origin.x + plan.width <= (assignedParcel.x + assignedParcel.w) * CELL, `${plan.id} is wider than its lot`);
  assert(plan.origin.z + plan.depth <= (assignedParcel.z + assignedParcel.d) * CELL, `${plan.id} is deeper than its lot`);
  for (const wall of plan.walls) {
    const wallLength = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]);
    for (const opening of wall.openings || []) assert(opening.along - opening.width / 2 >= 0 && opening.along + opening.width / 2 <= wallLength, `${plan.id} opening is outside wall: ${opening.id}`);
  }
  const doorsForRoute = plan.walls.flatMap((wall) => (wall.openings || []).filter((opening) => opening.kind === "door").map((opening) => ({ id: opening.id, open: true })));
  for (const room of plan.rooms) assert(canReachRoom(plan, [0.8, 3.55], room, doorsForRoute), `${plan.id}/${room.id} cannot be reached from its entrance`);
}
const house = plans[0], parcel = RESIDENTIAL_PARCELS.find((item) => item.id === house.parcelId);
assert(parcel, "Pilot house must reference a reserved residential parcel");
assert(house.origin.x >= parcel.x * CELL && house.origin.z >= parcel.z * CELL, "Pilot footprint starts outside its lot");
assert(house.origin.x + house.width <= (parcel.x + parcel.w) * CELL, "Pilot is wider than its lot");
assert(house.origin.z + house.depth <= (parcel.z + parcel.d) * CELL, "Pilot is deeper than its lot");
assert(["living-kitchen", "bathroom", "circulation", "bedroom"].every((id) => house.rooms.some((room) => room.id === id)), "Pilot rooms are incomplete");
for (const room of house.rooms) {
  const [x0, z0, x1, z1] = room.bounds;
  assert(x0 >= 0 && z0 >= 0 && x1 <= house.width && z1 <= house.depth, `Room outside house footprint: ${room.id}`);
}
for (const wall of house.walls) {
  const length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]);
  const openings = [...(wall.openings || [])].sort((a, b) => a.along - b.along);
  for (const opening of openings) assert(opening.along - opening.width / 2 >= 0 && opening.along + opening.width / 2 <= length, `Opening outside wall: ${opening.id}`);
  for (let i = 1; i < openings.length; i++) assert(openings[i - 1].along + openings[i - 1].width / 2 <= openings[i].along - openings[i].width / 2, `Overlapping openings: ${wall.id}`);
}
const componentPath = new URL("../../../public/assets/world/residential/architecture-components.glb", import.meta.url);
const componentBytes = await fs.readFile(componentPath), componentScene = (await new GLTFLoader().parseAsync(componentBytes.buffer.slice(componentBytes.byteOffset, componentBytes.byteOffset + componentBytes.byteLength), "")).scene;
for (const wall of house.walls) for (const opening of wall.openings || []) {
  const component = componentScene.getObjectByName(opening.component);
  assert(component, `Opening component missing from GLB: ${opening.component}`);
  const size = new THREE.Box3().setFromObject(component).getSize(new THREE.Vector3());
  const trimAllowance = opening.kind === "window" ? 0.22 : 0;
  const componentWidth = size.x - trimAllowance, componentHeight = size.y - trimAllowance;
  assert(Math.abs(componentWidth - opening.width) < 0.025, `Opening width disagrees with component clear frame for ${opening.id}: ${opening.width} vs ${componentWidth.toFixed(3)}`);
  assert(Math.abs(componentHeight - opening.height) < 0.025, `Opening height disagrees with component clear frame for ${opening.id}: ${opening.height} vs ${componentHeight.toFixed(3)}`);
}
const doorStates = house.walls.flatMap((wall) => (wall.openings || []).filter((opening) => opening.kind === "door").map((opening) => ({ id: opening.id, open: false })));
const front = house.walls.flatMap((wall) => wall.openings || []).find((opening) => opening.id === "front-door");
const frontWall = house.walls.find((wall) => wall.openings?.includes(front));
const frontX = house.origin.x + frontWall.from[0], frontZ = house.origin.z + front.along;
assert(isHousePositionBlocked(house, doorStates, frontX, frontZ, 0.1), "Closed front door should block movement");
doorStates.find((door) => door.id === front.id).open = true;
assert(!isHousePositionBlocked(house, doorStates, frontX, frontZ, 0.1), "Open front door should permit movement");
const windowWall = house.walls.find((wall) => wall.openings?.some((opening) => opening.kind === "window"));
const window = windowWall.openings.find((opening) => opening.kind === "window");
const windowX = house.origin.x + windowWall.from[0] + (windowWall.to[0] - windowWall.from[0]) * window.along / Math.hypot(windowWall.to[0] - windowWall.from[0], windowWall.to[1] - windowWall.from[1]);
const windowZ = house.origin.z + windowWall.from[1] + (windowWall.to[1] - windowWall.from[1]) * window.along / Math.hypot(windowWall.to[0] - windowWall.from[0], windowWall.to[1] - windowWall.from[1]);
assert(isHousePositionBlocked(house, doorStates, windowX, windowZ, 0.1), "Window aperture should not be traversable");
const openDoors = doorStates.map((door) => ({ ...door, open: true }));
const routeChecks = [
  ["living-kitchen", [5.1, 6.15]],
  ["bathroom", [11.0, 2.8]],
  ["circulation", [11.0, 6.75]],
  ["bedroom", [9.45, 10.55]],
];
for (const [room, target] of routeChecks) assert(canReach(house, [0.8, front.along], target, openDoors), `${room} is unreachable`);
const table = house.furniture.find((item) => item.id === "living-table");
assert(isHousePositionBlocked(house, openDoors, house.origin.x + table.position[0], house.origin.z + table.position[2], 0.1), "Furniture collision must match the living room table");
const entranceAlong = front.along, entranceWall = frontWall;
const outsideX = house.origin.x + entranceWall.from[0] - 1.4, outsideZ = house.origin.z + entranceAlong;
assert(!isHousePositionBlocked(house, openDoors, outsideX, outsideZ, 0.36), "Exterior entry landing should remain walkable");
console.log(JSON.stringify({ pilot: house.id, rooms: house.rooms.length, walls: house.walls.length, doors: doorStates.length, windows: house.walls.flatMap((wall) => wall.openings || []).filter((opening) => opening.kind === "window").length, routeChecks: routeChecks.map(([id]) => id), apertures: "matched to GLB components", furnitureCollision: "passed" }));
