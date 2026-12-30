import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAraRig, solveTwoBone } from "./araRig.js";
import { createRigScheduler } from "./araRigScheduler.js";

// Posições do rig masculino gerado pelo ara3d 0.30 (lado esquerdo; o direito é espelhado).
const CENTER = [["Hips", null, 0, 1.019, .006], ["Spine", "Hips", 0, 1.108, -.027], ["Spine2", "Spine", 0, 1.24, -.027], ["Neck", "Spine2", 0, 1.599, .014]];
const LIMBS = [["Shoulder", "Spine2", .024, 1.521, .028], ["Arm", "Shoulder", .208, 1.491, .02], ["ForeArm", "Arm", .382, 1.29, .021], ["Hand", "ForeArm", .522, 1.157, .22],
  ["UpLeg", "Hips", .114, 1.01, -.005], ["Leg", "UpLeg", .155, .568, .031], ["Foot", "Leg", .205, .099, .015]];

function fakeCharacter() {
  const model = new THREE.Group(), bones = {}, world = {};
  const add = (name, parent, x, y, z) => {
    const bone = new THREE.Bone(); bone.name = name; world[name] = new THREE.Vector3(x, y, z);
    bone.position.copy(world[name]); if (parent) bone.position.sub(world[parent]);
    (parent ? bones[parent] : model).add(bone); bones[name] = bone;
  };
  CENTER.forEach((c) => add(...c));
  for (const [side, sign] of [["Left", 1], ["Right", -1]]) for (const [name, parent, x, y, z] of LIMBS) {
    add(side + name, parent === "Spine2" || parent === "Hips" ? parent : side + parent, x * sign, y, z);
  }
  model.updateMatrixWorld(true);
  // Vértices ao longo dos membros, com peso dividido nas articulações.
  const list = Object.values(bones), positions = [], indices = [], weights = [];
  for (const side of ["Left", "Right"]) for (const [a, b] of [["Arm", "ForeArm"], ["ForeArm", "Hand"], ["UpLeg", "Leg"], ["Leg", "Foot"]]) {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, p = world[side + a].clone().lerp(world[side + b], t);
      positions.push(p.x, p.y, p.z + .03);
      const next = t > .8 ? (t - .8) * 2.5 : 0;
      indices.push(list.indexOf(bones[side + a]), list.indexOf(bones[side + b]), 0, 0);
      weights.push(1 - next, next, 0, 0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  model.add(mesh); mesh.bind(new THREE.Skeleton(list));
  return { model, mesh, bones };
}

const at = (bone) => { bone.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld); };
const skinned = (mesh) => {
  mesh.parent.updateMatrixWorld(true); mesh.skeleton.update();
  return Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()));
};
const settle = (rig, options, frames = 90) => { for (let i = 0; i < frames; i++) rig.update(1 / 30, options); };
const snapshot = (bones) => Object.values(bones).map((b) => [...b.quaternion.toArray(), ...b.position.toArray()]);

test("esqueletos que não são do Ara ficam intocados", () => {
  const model = new THREE.Group(); const bone = new THREE.Bone(); bone.name = "thigh.L"; model.add(bone);
  assert.equal(createAraRig(model), null);
});

test("IK de dois ossos alcança o alvo e dobra o joelho para a frente mesmo partindo reto", () => {
  const space = new THREE.Group(), a = new THREE.Bone(), b = new THREE.Bone(), c = new THREE.Bone();
  space.add(a); a.add(b); b.add(c); a.position.y = 1; b.position.y = -.5; c.position.y = -.5;
  const target = new THREE.Vector3(0, .3, 0);
  assert.equal(solveTwoBone(a, b, c, target, space, new THREE.Vector3(0, 0, -1)), 0);
  assert.ok(at(c).distanceTo(target) < 1e-4);
  assert.ok(at(b).z > .1);
  assert.ok(solveTwoBone(a, b, c, new THREE.Vector3(0, -5, 0), space, new THREE.Vector3(0, 0, -1)) > 3, "alvo fora de alcance não estica o osso");
  assert.ok(Math.abs(at(a).distanceTo(at(b)) - .5) < 1e-6);
});

test("ossos auxiliares não mudam a pose de repouso e são reversíveis", () => {
  const { model, mesh } = fakeCharacter();
  const before = skinned(mesh), skeleton = mesh.skeleton, weights = mesh.geometry.attributes.skinWeight;
  const rig = createAraRig(model);
  assert.equal(rig.helperCount, 20);
  assert.ok(mesh.skeleton.bones.length === skeleton.bones.length + 20);
  rig.setHelpers(true);
  skinned(mesh).forEach((p, i) => assert.ok(p.distanceTo(before[i]) < 1e-5));
  const w = mesh.geometry.attributes.skinWeight;
  for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-5);
  rig.dispose();
  assert.equal(mesh.skeleton, skeleton);
  assert.equal(mesh.geometry.attributes.skinWeight, weights);
  assert.equal(model.getObjectByName("AraHelperLeftElbowHelper"), undefined);
});

test("auxiliar de cotovelo perde menos volume que a pele original ao dobrar", () => {
  const radius = (helpers) => {
    const { model, mesh, bones } = fakeCharacter();
    const rig = createAraRig(model, { helpers });
    const axis = new THREE.Vector3(1, 1, 0).normalize();
    bones.LeftForeArm.quaternion.setFromAxisAngle(axis, 2.2);
    rig.setHelpers(helpers);
    return skinned(mesh)[10].distanceTo(at(bones.LeftForeArm));
  };
  assert.ok(radius(true) > radius(false) * 1.2, `${radius(true)} vs ${radius(false)}`);
});

test("twist da mão se distribui pelo antebraço", () => {
  const { model, bones } = fakeCharacter();
  const rig = createAraRig(model);
  bones.LeftHand.quaternion.setFromAxisAngle(bones.LeftHand.position.clone().normalize(), 1.6);
  rig.update(1 / 30, { posture: false });
  const helper = model.getObjectByName("AraHelperLeftForeArmTwist1");
  assert.ok(Math.abs(2 * Math.acos(helper.quaternion.w) - 1.6 * .65) < 1e-3);
});

test("pés acompanham um degrau, o quadril desce e nada se acumula", () => {
  const { model, bones } = fakeCharacter();
  const rig = createAraRig(model), rest = snapshot(bones);
  const ground = (p) => ({ height: p.x > 0 ? 0 : -.12 });
  settle(rig, { ground, posture: false });
  assert.ok(Math.abs(at(bones.LeftFoot).y - .099) < .005, `esq ${at(bones.LeftFoot).y}`);
  assert.ok(Math.abs(at(bones.RightFoot).y - (.099 - .12)) < .005, `dir ${at(bones.RightFoot).y}`);
  assert.ok(at(bones.Hips).y < 1.019 - .11);
  const posed = snapshot(bones);
  settle(rig, { ground, posture: false }, 30);
  snapshot(bones).forEach((v, i) => v.forEach((n, j) => assert.ok(Math.abs(n - posed[i][j]) < 1e-5)));
  rig.restore();
  snapshot(bones).forEach((v, i) => v.forEach((n, j) => assert.ok(Math.abs(n - rest[i][j]) < 1e-9)));
});

test("IK respeita a escala e a posição do personagem no mundo", () => {
  const { model, bones } = fakeCharacter();
  const root = new THREE.Group(); root.add(model); root.scale.set(1.1, .9, 1); root.position.set(5, 0, -3); root.rotation.y = 2;
  const rig = createAraRig(model);
  settle(rig, { ground: () => ({ height: .1 }), posture: false });
  assert.ok(Math.abs(at(bones.LeftFoot).y - (.099 * .9 + .1)) < .006, `${at(bones.LeftFoot).y}`);
});

test("mão alcança o alvo no mundo e volta à animação quando o alvo some", () => {
  const { model, bones } = fakeCharacter();
  const rig = createAraRig(model), start = at(bones.RightHand);
  const goal = new THREE.Vector3(-.25, 1.3, .35);
  settle(rig, { hands: { right: goal }, posture: false });
  assert.ok(at(bones.RightHand).distanceTo(goal) < .005);
  settle(rig, { posture: false });
  assert.ok(at(bones.RightHand).distanceTo(start) < .005);
});

test("o mapa não calcula IK fora da tela e só sincroniza os auxiliares ao longe", () => {
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 200);
  camera.position.set(0, 1, 5);
  const calls = [];
  const rig = { update: () => calls.push("full"), sync: () => calls.push("helpers") };
  const scheduler = createRigScheduler(camera);
  assert.equal(scheduler.update(rig, .016, { x: 0, z: 0 }), "full");
  assert.equal(scheduler.update(rig, .016, { x: 0, z: -30 }), "helpers");
  assert.equal(scheduler.update(rig, .016, { x: 0, z: 30 }), "none");
  assert.deepEqual(calls, ["full", "helpers"]);
});

test("criar o rig não altera as dimensões medidas do modelo", () => {
  const { model } = fakeCharacter();
  const before = new THREE.Box3().setFromObject(model, true);
  createAraRig(model);
  const after = new THREE.Box3().setFromObject(model, true);
  assert.ok(before.min.distanceTo(after.min) < 1e-5 && before.max.distanceTo(after.max) < 1e-5);
});

test("torção forte da mão não afunda o meio do antebraço", () => {
  const { model, mesh, bones } = fakeCharacter();
  const rig = createAraRig(model);
  const axis = bones.LeftHand.position.clone().normalize();
  const radius = (points) => Math.min(...points.slice(11, 22).map((p) => {
    const d = p.clone().sub(at(bones.LeftForeArm));
    return d.addScaledVector(axis, -d.dot(axis)).length();
  }));
  const before = radius(skinned(mesh));
  bones.LeftHand.quaternion.setFromAxisAngle(axis, 2.2);
  rig.update(1 / 30, { posture: false });
  assert.ok(radius(skinned(mesh)) > before * 0.85, `${radius(skinned(mesh)) / before}`);
});
