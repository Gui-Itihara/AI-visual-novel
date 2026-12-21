import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

globalThis.self ??= globalThis;
globalThis.ProgressEvent ??= class extends Event { constructor(type, init = {}) { super(type); Object.assign(this, init); } };
const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, "../../../public/assets/world/residential/architecture-components.glb");
const data = await fs.readFile(file);
const gltf = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
const scene = gltf.scene;
const required = [
  "Door_Exterior_Contemporary_01", "Door_Interior_Contemporary_01",
  "Window_Fixed_Contemporary_01", "Window_Wide_Contemporary_01",
  "Stair_Interior_Straight_01", "Column_Concrete_Square_01",
  "Beam_Concrete_01", "Balcony_Railing_Modern_01",
];
for (const name of required) if (!scene.getObjectByName(name)) throw new Error(`Missing named component node: ${name}`);
for (const name of required.slice(0, 4)) {
  const root = scene.getObjectByName(name);
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.x < 0.5 || size.y < 1.2 || size.z < 0.04) throw new Error(`Invalid component scale: ${name}`);
}
let meshes = 0, materials = 0;
scene.traverse((object) => {
  if (!object.isMesh) return;
  meshes++;
  for (const item of (Array.isArray(object.material) ? object.material : [object.material])) if (item) materials++;
});
if (meshes < 60 || materials < 60) throw new Error(`Component geometry/material data incomplete (${meshes}/${materials})`);
console.log(JSON.stringify({ file, components: required.length, meshes, materials, format: "GLB/glTF 2.0", result: "passed" }));
