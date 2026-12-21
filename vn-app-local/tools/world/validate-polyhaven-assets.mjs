import fs from "node:fs/promises";
import path from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const root = path.resolve("public/assets/world/furniture/polyhaven");
globalThis.self ??= globalThis;
globalThis.ProgressEvent ??= class extends Event { constructor(type, init = {}) { super(type); Object.assign(this, init); } };
const modelFiles = [];
for (const entry of await fs.readdir(root, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const directory = path.join(root, entry.name);
  for (const file of await fs.readdir(directory)) if (file.endsWith("_1k.gltf")) modelFiles.push(path.join(directory, file));
}

class DataTextureLoader {
  load(_url, onLoad) {
    const texture = new THREE.Texture();
    queueMicrotask(() => onLoad(texture));
    return texture;
  }
}

const manager = new THREE.LoadingManager();
manager.addHandler(/^data:image\//, new DataTextureLoader());
let totalMeshes = 0;
for (const file of modelFiles) {
  const document = JSON.parse(await fs.readFile(file, "utf8"));
  const base = path.dirname(file);
  for (const buffer of document.buffers || []) {
    const bytes = await fs.readFile(path.resolve(base, buffer.uri));
    buffer.uri = `data:application/octet-stream;base64,${bytes.toString("base64")}`;
  }
  for (const image of document.images || []) {
    const bytes = await fs.readFile(path.resolve(base, image.uri));
    const mime = path.extname(image.uri).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
    image.uri = `data:${mime};base64,${bytes.toString("base64")}`;
  }
  const loader = new GLTFLoader(manager);
  const gltf = await loader.parseAsync(JSON.stringify(document), "");
  let meshes = 0;
  gltf.scene.traverse((object) => { if (object.isMesh) meshes += 1; });
  if (!meshes) throw new Error(`No meshes loaded from ${path.basename(file)}`);
  totalMeshes += meshes;
  console.log(`${path.basename(path.dirname(file))}: GLTFLoader loaded ${meshes} mesh(es), ${gltf.scene.children.length} root child(ren).`);
}
if (modelFiles.length < 4) throw new Error(`Expected at least four selected models, found ${modelFiles.length}.`);
console.log(`Validated ${modelFiles.length} Poly Haven glTF models (${totalMeshes} meshes).`);
