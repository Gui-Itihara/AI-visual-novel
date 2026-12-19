import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Texture, TextureLoader } from 'three';
// Headless Node has no DOM image decoder. Stub decoded pixels while preserving
// GLTFLoader's real geometry, material, skin and morph-target parsing path.
globalThis.self = globalThis;
TextureLoader.prototype.load = function (url, onLoad) {
  const texture = new Texture({ width: 1, height: 1, data: new Uint8Array([128, 128, 128, 255]) });
  texture.userData.sourceURI = url;
  queueMicrotask(() => onLoad?.(texture));
  return texture;
};
const bytes=readFileSync(resolve(process.argv[2] ?? './einar_experimental.glb'));
const arrayBuffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const gltf=await new GLTFLoader().parseAsync(arrayBuffer,'');
let meshes=0,triangles=0,skinned=0,bones=0,morphs=0,materials=new Set(),textures=new Set();
gltf.scene.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3;if(o.isSkinnedMesh)skinned++;morphs+=Object.keys(o.morphTargetDictionary??{}).length;for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const v of Object.values(m??{}))if(v?.isTexture)textures.add(v)}}if(o.isBone)bones++});
console.log(JSON.stringify({sceneMeshes:meshes,triangles:Math.round(triangles),skinnedMeshes:skinned,bones,morphTargets:morphs,materials:materials.size,textures:textures.size,animations:gltf.animations.length,sceneChildren:gltf.scene.children.length},null,2));
