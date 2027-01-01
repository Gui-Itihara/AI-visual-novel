import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { HEIGHT, cameraFor, fitToHeight, modelStats } from "./humanLab.js";

test("normaliza altura e apoia os pes no chao", () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 72, 10));
  mesh.position.set(5, 36, 0);
  const box = new THREE.Box3().setFromObject(fitToHeight(mesh));
  assert.ok(Math.abs(box.min.y) < 1e-6 && Math.abs(box.max.y - HEIGHT) < 1e-6);
  assert.ok(Math.abs(box.getCenter(new THREE.Vector3()).x) < 1e-6);
});

test("cameras e contagem", () => {
  assert.ok(cameraFor("perfil").position.x > 1);
  assert.equal(modelStats(new THREE.Mesh(new THREE.BoxGeometry())).triangles, 12);
});
