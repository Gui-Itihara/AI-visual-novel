import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createPoser } from "../labPoses.js";
import { createNavigation } from "./navigation.js";
import { setPath, stepAgent } from "./steering.js";
import { cancelInteraction, requestInteraction, tickInteraction } from "./interactionFlow.js";
import { labNavigationOptions, labDestinations, LAB_SPAWN } from "../labWorld.js";

const nav = createNavigation(labNavigationOptions());
const list = labDestinations(nav);
const setup = (pos = LAB_SPAWN) => ({ ctx: { nav, reservations: new Map() }, p: { character: { id: "a" }, pos: { ...pos }, heading: 0, path: [], needs: { energy: 20 }, visits: {} } });
function run(p, ctx, until, limit = 30000) {
  for (let n = 0; n < limit && !until(); n++) {
    if (!p.interaction?.phase || p.interaction.phase === "approach") stepAgent(p, 1 / 30, { nav });
    tickInteraction(p, 1 / 30, .5, ctx);
  }
  assert.ok(until());
}

for (const d of list) for (const action of d.actions || []) test(`${d.name}: ${action} do início ao fim`, () => {
  const { p, ctx } = setup();
  assert.ok(requestInteraction(p, d, action, ctx).ok);
  run(p, ctx, () => p.interaction?.phase === "active");
  assert.equal(p.interaction.blend, 1);
  assert.deepEqual(p.pos, d.use.anchor);
  run(p, ctx, () => !p.interaction);
  assert.equal(ctx.reservations.size, 0);
  assert.deepEqual(p.pos, d.use.approach);
  setPath(p, nav.findPath(p.pos, LAB_SPAWN));
  run(p, ctx, () => Math.hypot(p.pos.x - LAB_SPAWN.x, p.pos.z - LAB_SPAWN.z) < .3);
});

test("levanta antes de andar e não recebe o efeito se interrompido", () => {
  const { p, ctx } = setup();
  requestInteraction(p, list[0], "sleep", ctx);
  run(p, ctx, () => p.interaction?.phase === "active");
  let started = false;
  cancelInteraction(p, ctx, () => { started = true; });
  assert.equal(started, false);
  run(p, ctx, () => started);
  assert.equal(p.needs.energy, 20);
});

test("falhas distintas", () => {
  const { p, ctx } = setup();
  assert.equal(requestInteraction(p, list[0], "eat", ctx).reason, "incompatible");
  ctx.reservations.set("lab-0", "outro");
  assert.equal(requestInteraction(p, list[0], "sleep", ctx).reason, "occupied");
  assert.equal(requestInteraction(p, { ...list[1], use: { ...list[1].use, approach: { x: 8, z: 1.5 } } }, "shower", ctx).reason, "invalid");
});

// Vãos da residência (inclusive o de 1 m) e corredor estreito, ida e volta.
for (const [name, a, b] of [["vão de 1 m", [5, 5.5], [5, 8.5]], ["porta principal", [8.5, 15], [8.5, 12]], ["porta interna", [8, 7.8], [11, 7.8]], ["corredor estreito", [1, 23.55], [6.5, 23.55]]])
  for (const [from, to] of [[a, b], [b, a]]) test(`${name}: atravessa de ${from} até ${to}`, () => {
    const p = { pos: { x: from[0], z: from[1] }, heading: 0, path: [] };
    const goal = { x: to[0], z: to[1] };
    setPath(p, nav.findPath(p.pos, goal));
    let result, travelled = 0;
    for (let n = 0; n < 900 && result !== "arrived"; n++) {
      const before = { ...p.pos };
      result = stepAgent(p, 1 / 30, { nav });
      travelled += Math.hypot(p.pos.x - before.x, p.pos.z - before.z);
      assert.notEqual(result, "failed");
      assert.ok(nav.isFree(p.pos.x, p.pos.z));
    }
    assert.equal(result, "arrived");
    assert.ok(travelled < Math.hypot(a[0] - b[0], a[1] - b[1]) + 1, "passou pelo vão, sem contornar");
  });

test("passagem bloqueada: contorna; destino cercado é informado", () => {
  const options = labNavigationOptions();
  const blocked = createNavigation({ ...options, boxes: [...options.boxes, { x: 5, z: 7, w: 1.2, d: .6 }] });
  const route = blocked.findPath({ x: 5, z: 5.5 }, { x: 5, z: 8.5 });
  assert.ok(route.length > 1);
  const sealed = createNavigation({ ...options, boxes: [...options.boxes, { x: 4.6, z: 2.6, w: 1, d: 1 }] });
  const { p } = setup();
  assert.equal(requestInteraction(p, list[0], "sleep", { nav: sealed, reservations: new Map() }).reason, "invalid");
});

test("poses reconhecem o rig Ara e dobram as pernas ao sentar", () => {
  const root = new THREE.Group();
  for (const side of ["Left", "Right"]) for (const chain of [["UpLeg", "Leg", "Foot"], ["Arm", "ForeArm", "Hand"]]) {
    let parent = root;
    for (const part of chain) { const bone = new THREE.Bone(); bone.name = side + part; bone.position.y = parent === root ? 1 : -.4; parent.add(bone); parent = bone; }
  }
  const poser = createPoser(root);
  assert.ok(poser.complete);
  poser.apply("sit", null, 1, 0, 0);
  root.updateMatrixWorld(true);
  const at = (name) => root.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  assert.ok(at("LeftLeg").z - at("LeftUpLeg").z > .35);
  poser.restore();
  root.updateMatrixWorld(true);
  assert.ok(Math.abs(at("LeftLeg").z) < 1e-6);
});
