import test from "node:test";
import assert from "node:assert/strict";
import { createNavigation } from "./navigation.js";
import { MAX_RECOVERIES, setPath, stepAgent } from "./steering.js";
import { buildDestinations, personalityBias, shouldAbandon } from "./behavior.js";
import { availableForSocial, endSocial, priorityLevel, startSocial } from "./brain.js";
import { BUILDINGS, CELL, LAYOUT } from "../mapLayout.js";
import { RESIDENTIAL_HOUSES } from "../residentialHouseCatalog.js";
import { isHousePositionBlocked } from "../residentialHouseBuilder.js";
import { BENCHES, FOUNTAIN, outdoorObstacles } from "../worldProps.js";
import { houseSolids, frontDoorSpot } from "../worldNavigation.js";

const flat = (rows, extra = {}) => createNavigation({ layout: rows, ...extra });
const open = Array(8).fill("g".repeat(10));
function walk(agent, nav, goal, { cruise = 1.3, neighbors = [], seconds = 400 } = {}) {
  const log = [];
  setPath(agent, nav.findPath(agent.pos, goal));
  for (let t = 0; t < seconds * 20; t++) {
    const before = { heading: agent.heading || 0, speed: agent.moveSpeed || 0 };
    const result = stepAgent(agent, .05, { nav, neighbors, cruise });
    log.push({ result, turn: Math.abs(Math.atan2(Math.sin(agent.heading - before.heading), Math.cos(agent.heading - before.heading))), dv: agent.moveSpeed - before.speed, free: nav.isFree(agent.pos.x, agent.pos.z) });
    if (result === "repath") setPath(agent, nav.findPath(agent.pos, goal), { recovering: true });
    if (result === "arrived" || result === "failed" || result === "idle") return { result, log };
  }
  return { result: "timeout", log };
}

const real = createNavigation({ layout: LAYOUT, tile: CELL, ...outdoorObstacles(), solids: houseSolids(RESIDENTIAL_HOUSES, isHousePositionBlocked) });

test("sidewalk and grass are one continuous surface", () => {
  const nav = flat(["ssssssssss", "ssssssssss", "gggggggggg", "gggggggggg"]);
  const agent = { pos: { x: 2, z: 1 }, heading: 0 };
  const { result } = walk(agent, nav, { x: 18, z: 7 });
  assert.equal(result, "arrived");
  assert.ok(Math.hypot(agent.pos.x - 18, agent.pos.z - 7) < .5);
});

test("routes go around obstacles without ever entering them, turning and accelerating gradually", () => {
  const nav = flat(open, { boxes: [{ x: 10, z: 8, w: 2, d: 12 }] });
  const agent = { pos: { x: 3, z: 8 }, heading: -Math.PI / 2 };
  const { result, log } = walk(agent, nav, { x: 17, z: 8 });
  assert.equal(result, "arrived");
  assert.ok(log.every((s) => s.free));
  assert.ok(log.every((s) => s.turn <= .5), "no instant turns");
  assert.ok(log.every((s) => s.result !== "moving" || s.dv <= .09), "no instant acceleration");
});

test("narrow passages are usable, gaps smaller than the body are not", () => {
  const walls = (gap) => [{ x: 10, z: (8 - gap / 2) / 2, w: 1, d: 8 - gap / 2 }, { x: 10, z: 16 - (8 - gap / 2) / 2, w: 1, d: 8 - gap / 2 }];
  const narrow = flat(open, { boxes: walls(1.6) });
  assert.equal(walk({ pos: { x: 3, z: 3 } }, narrow, { x: 17, z: 13 }).result, "arrived");
  assert.deepEqual(flat(open, { boxes: walls(.4) }).findPath({ x: 3, z: 8 }, { x: 17, z: 8 }), []);
});

test("unreachable and blocked destinations are reported, not chased", () => {
  const nav = flat(["ggg#ggg", "ggg#ggg", "ggg#ggg"]);
  assert.equal(nav.canReach({ x: 2, z: 2 }, { x: 12, z: 2 }), false);
  assert.deepEqual(nav.findPath({ x: 2, z: 2 }, { x: 12, z: 2 }), []);
  assert.ok(nav.findPath({ x: 2, z: 2 }, { x: 6.5, z: 2 }).length, "goal inside a wall snaps to its free side");
});

test("a stuck character recovers a bounded number of times and then gives up", () => {
  const nav = flat(open);
  const ring = Array.from({ length: 24 }, (_, i) => ({ x: 5 + Math.sin(i / 24 * 6.283) * .56, z: 5 + Math.cos(i / 24 * 6.283) * .56 }));
  const agent = { pos: { x: 5, z: 5 } };
  setPath(agent, nav.findPath(agent.pos, { x: 15, z: 5 }));
  const results = [];
  const frozen = { ...nav, isFree: (x, z) => Math.hypot(x - 5, z - 5) < .05, nearestFree: () => ({ x: 5, z: 5 }), lineClear: () => true };
  for (let t = 0; t < 2000; t++) {
    const result = stepAgent(agent, .05, { nav: frozen, neighbors: ring });
    if (result === "repath") setPath(agent, [{ x: 15, z: 5 }], { recovering: true });
    if (result !== "moving") results.push(result);
    if (result === "failed") break;
  }
  assert.deepEqual(results, [...Array(MAX_RECOVERIES).fill("repath"), "failed"]);
});

test("two people walking head-on get past each other", () => {
  const nav = flat(open);
  const a = { pos: { x: 3, z: 8 }, heading: Math.PI / 2 }, b = { pos: { x: 17, z: 8 }, heading: -Math.PI / 2 };
  setPath(a, nav.findPath(a.pos, b.pos)); setPath(b, nav.findPath(b.pos, { x: 3, z: 8 }));
  for (let t = 0; t < 600; t++) { stepAgent(a, .05, { nav, neighbors: [b.pos] }); stepAgent(b, .05, { nav, neighbors: [a.pos] }); }
  assert.ok(a.pos.x > 15 && b.pos.x < 5);
});

test("real map: every destination is reachable from the spawn and walkable on foot", () => {
  const houses = RESIDENTIAL_HOUSES.map((h) => ({ id: h.id, ...frontDoorSpot(h) }));
  const list = buildDestinations({ nav: real, buildings: BUILDINGS, benches: BENCHES, fountain: FOUNTAIN, houses });
  const spawn = { x: 5, z: 29 };
  assert.deepEqual(list.filter((d) => !real.canReach(spawn, d)).map((d) => d.slotId || d.buildingId), []);
  assert.equal(list.filter((d) => d.kind === "home").length, RESIDENTIAL_HOUSES.length);
  assert.equal(list.filter((d) => d.kind === "park").length, BENCHES.length);
  let at = { pos: { x: 5, z: 29 } };
  for (const d of list.filter((_, i) => i % 7 === 0)) {
    const { result, log } = walk(at, real, d);
    assert.equal(result, "arrived", `${d.kind} ${d.buildingId}`);
    assert.ok(log.every((s) => s.free), `left walkable area going to ${d.buildingId}`);
  }
});

test("personality changes what looks attractive", () => {
  const person = (traits) => ({ personality: traits, needs: { hunger: 80, energy: 80 }, visits: {} });
  const spot = { slotId: "s" };
  const score = (traits, id, crowd = 0) => personalityBias(person(traits), { id }, spot, crowd, 12);
  assert.ok(score({ curiosity: 90 }, "explore") > score({ curiosity: 20 }, "explore"));
  assert.ok(score({ activity: 90 }, "wander") > score({ activity: 20 }, "wander"));
  assert.ok(score({ sociability: 90 }, "social", 2) > score({ sociability: 20, solitude: 90 }, "social", 2));
  assert.ok(personalityBias({ ...person({}), visits: { s: 5 } }, { id: "explore" }, spot, 0, 12) < score({}, "explore"));
});

test("night ends a stroll but never a player order; social pauses resume", () => {
  const p = { needs: { hunger: 80, energy: 80 }, interaction: { action: "wander" } };
  assert.ok(shouldAbandon(p, 23));
  assert.ok(!shouldAbandon({ ...p, command: { type: "go_to" } }, 23));
  assert.ok(!availableForSocial({ ...p, command: { type: "follow" }, activity: "idle" }));
  assert.equal(priorityLevel({ ...p, command: { type: "follow" }, playerConversationActive: true }), 1);
  const a = { character: { id: "a" }, activity: "interacting", interaction: { action: "read" } }, b = { character: { id: "b" }, activity: "idle" };
  startSocial(a, b, 5, "chat"); endSocial(a);
  assert.equal(a.interaction.action, "read");
});

test("following a player who stands where NPCs cannot go leads to the closest reachable spot", () => {
  const nav = flat(["gg......", "gg......", "gg......"]);
  const from = { x: 1, z: 1 }, inside = { x: 13, z: 3 };
  assert.deepEqual(nav.findPath(from, inside), []);
  const route = nav.findPath(from, inside, { reach: 30 });
  assert.ok(route.length && route.at(-1).x > 3 && route.at(-1).x < 4);
});

test("laboratório mobiliado: peças não se sobrepõem e os ambientes se conectam", async () => {
  const { LAB_OBJECTS, LAB_DECOR, labNavigationOptions } = await import("../labWorld.js");
  const solid = [...LAB_OBJECTS, ...LAB_DECOR.filter((p) => p.w && p.model)];
  for (const [i, a] of solid.entries()) for (const b of solid.slice(i + 1))
    assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - .05 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 - .05, `${a.name || a.model} x ${b.name || b.model}`);
  const nav = createNavigation(labNavigationOptions());
  for (const o of LAB_OBJECTS) assert.ok(nav.isFree(o.use.approach.x, o.use.approach.z), o.name);
  // quarto → sala → área externa → convivência
  for (const [from, to] of [[{ x: 4.65, z: 2.6 }, { x: 3, z: 11.25 }], [{ x: 3, z: 11.25 }, { x: 12, z: 2.1 }], [{ x: 12, z: 2.1 }, { x: 29.85, z: 11.1 }]]) assert.ok(nav.findPath(from, to).length);
});
