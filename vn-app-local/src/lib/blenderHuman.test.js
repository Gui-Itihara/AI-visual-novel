import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { buildBody, decode, faceAnchors, faceShaper, garmentRegions, outfitOf, usesBlenderMesh } from "./blenderHuman.js";
import { normalizeCustomization } from "./avatarCustomization.js";

const load = (sex) => { const b = fs.readFileSync(new URL(`../../public/models/blender-human/${sex}.bin`, import.meta.url)); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const female = load("female"), male = load("male");
const joints = Object.fromEntries(Object.entries(female.joints).map(([k, v]) => [k, new THREE.Vector3(...v)]));
for (const [side, x] of [["Left", .03], ["Right", -.03]]) joints[`${side}Eye`] = new THREE.Vector3(x, 1.52, .09);
const finite = (a) => a.every(Number.isFinite);

test("os dois corpos têm a mesma topologia e pesos válidos", () => {
  assert.equal(male.positions.length, female.positions.length);
  assert.ok(male.index0.length < male.index1.length);
  for (let i = 0; i < male.skinWeight.length; i += 4) assert.ok(Math.abs(male.skinWeight.slice(i, i + 4).reduce((a, b) => a + b) - 255) <= 2);
});

test("ajuste ao esqueleto produz geometria finita nos dois níveis", () => {
  for (const lod of [0, 1]) {
    const body = buildBody(female, { params: { gender: 0, weight: .8, muscle: .2, age: .5 }, joints, lod });
    assert.ok(finite(body.positions) && finite(body.colors));
    assert.equal(body.positions.length / 3, body.source.length);
    assert.equal(new Set(body.source).size, lod ? female.positions.length / 3 : female.cageVertices);
    assert.equal(body.eyes.length, 2);
  }
});

test("há sempre roupa no tronco e no quadril, mesmo com opções vazias", () => {
  for (const params of [{}, { outfit: "none", top: "none", bottom: "none", jacket: "none" }, { top: "tank", bottom: "shorts" }]) {
    const regions = garmentRegions(female, outfitOf(params));
    for (let i = 0; i < regions.length; i++) {
      const y = female.positions[i * 3 + 1];
      const name = female.bones[female.skinIndex[i * 4]];
      if (/^(Hips|Spine|Spine1)$/.test(name) && y < female.joints.Spine2[1]) assert.ok(regions[i], `descoberto em y=${y}`);
    }
  }
});

test("controles faciais são simétricos e mudam a malha", () => {
  const anchors = faceAnchors(female);
  const shape = faceShaper(anchors, { "cheek/cheek-bones": 1, "eyes/eye-scale": .5 });
  const left = shape(new THREE.Vector3(.05, anchors.eye.y - .03, anchors.eye.z)), right = shape(new THREE.Vector3(-.05, anchors.eye.y - .03, anchors.eye.z));
  assert.ok(left.x > .052);
  assert.ok(Math.abs(left.x + right.x) < 1e-6 && Math.abs(left.z - right.z) < 1e-6);
});

test("a escolha persiste, e menores ficam na malha antiga", () => {
  const saved = (age) => normalizeCustomization(JSON.parse(JSON.stringify({ modelId: "ara3d-female", ara: { mesh: "blender", faceSeed: 1, params: { age } } })));
  assert.equal(saved(.5).ara.mesh, "blender");
  assert.ok(usesBlenderMesh(saved(.5)));
  assert.ok(!usesBlenderMesh(saved(.3)));
  assert.ok(!usesBlenderMesh(normalizeCustomization({ modelId: "ara3d-female" })));
});
