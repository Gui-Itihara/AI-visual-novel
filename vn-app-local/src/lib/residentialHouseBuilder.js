import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { getResidentialNavigationBlockedCells } from "./residentialHouseCatalog.js";

const COMPONENT_URL = "/assets/world/residential/architecture-components.glb";
const POLYHAVEN_ROOT = "/assets/world/furniture/polyhaven";
const MATERIAL_ROOT = "/assets/world/materials/polyhaven";
let componentLibraryPromise;
const furniturePromises = new Map();
const pbrMaps = new Map();
const textureLoader = new THREE.TextureLoader();

export function componentLibrary() {
  componentLibraryPromise ||= new GLTFLoader().loadAsync(COMPONENT_URL).then((gltf) => gltf.scene);
  return componentLibraryPromise;
}

export function furnitureTemplate(asset) {
  if (!furniturePromises.has(asset)) {
    furniturePromises.set(asset, new GLTFLoader().loadAsync(`${POLYHAVEN_ROOT}/${asset}/${asset}_1k.gltf`).then((gltf) => gltf.scene));
  }
  return furniturePromises.get(asset);
}

export function loadPbr(surface, repeat = 2) {
  if (!pbrMaps.has(surface)) {
    const base = `${MATERIAL_ROOT}/${surface}/${surface}`;
    pbrMaps.set(surface, Promise.all([
      textureLoader.loadAsync(`${base}_${surface === "brick_wall_001" ? "diffuse" : "diff"}_1k.jpg`),
      textureLoader.loadAsync(`${base}_nor_gl_1k.jpg`),
      textureLoader.loadAsync(`${base}_rough_1k.jpg`),
    ]).then(([map, normalMap, roughnessMap]) => {
      map.colorSpace = THREE.SRGBColorSpace;
      for (const texture of [map, normalMap, roughnessMap]) {
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeat, repeat);
      }
      return { map, normalMap, roughnessMap };
    }));
  }
  return pbrMaps.get(surface);
}

function wallShape(wall, height) {
  const dx = wall.to[0] - wall.from[0], dz = wall.to[1] - wall.from[1];
  const length = Math.hypot(dx, dz);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(length, 0); shape.lineTo(length, height); shape.lineTo(0, height); shape.closePath();
  for (const opening of wall.openings || []) {
    const left = opening.along - opening.width / 2, right = opening.along + opening.width / 2;
    const hole = new THREE.Path();
    hole.moveTo(left, opening.bottom); hole.lineTo(left, opening.bottom + opening.height);
    hole.lineTo(right, opening.bottom + opening.height); hole.lineTo(right, opening.bottom); hole.closePath();
    shape.holes.push(hole);
  }
  return { shape, length, yaw: -Math.atan2(dz, dx) };
}

export function isHousePositionBlocked(definition, doors, x, z, radius = 0.36) {
  const lx = x - definition.origin.x, lz = z - definition.origin.z;
  for (const wall of definition.walls) {
    const dx = wall.to[0] - wall.from[0], dz = wall.to[1] - wall.from[1];
    const length = Math.hypot(dx, dz);
    const along = ((lx - wall.from[0]) * dx + (lz - wall.from[1]) * dz) / length;
    if (along < -radius || along > length + radius) continue;
    const perpendicular = Math.abs((lx - wall.from[0]) * dz - (lz - wall.from[1]) * dx) / length;
    if (perpendicular > definition.wallThickness / 2 + radius) continue;
    const opening = (wall.openings || []).find((candidate) => Math.abs(along - candidate.along) <= candidate.width / 2 + radius);
    if (!opening) return true;
    if (opening.kind === "window") return true;
    const door = doors.find((candidate) => candidate.id === opening.id);
    if (!door?.open) return true;
  }
  for (const item of definition.furniture) {
    const fx = definition.origin.x + item.position[0], fz = definition.origin.z + item.position[2];
    if (item.collision.type === "circle" && Math.hypot(x - fx, z - fz) <= item.collision.radius + radius) return true;
    if (item.collision.type === "box" && Math.abs(x - fx) <= item.collision.width / 2 + radius && Math.abs(z - fz) <= item.collision.depth / 2 + radius) return true;
  }
  for (const item of definition.colliders || []) {
    const [fx, fz] = item.position;
    if (Math.abs(lx - fx) <= item.width / 2 + radius && Math.abs(lz - fz) <= item.depth / 2 + radius) return true;
  }
  return false;
}

function transformedComponent(source, name, parent) {
  const object = source?.getObjectByName(name);
  if (!object) throw new Error(`Residential component is missing from the GLB: ${name}`);
  const clone = object.clone(true);
  clone.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
  parent.add(clone);
  return clone;
}

function box(parent, name, size, position, material, bevel = 0.035) {
  const minDimension = Math.min(...size);
  const geometry = bevel > 0 && minDimension > bevel * 2
    ? new RoundedBoxGeometry(...size, 3, Math.min(bevel, minDimension * 0.2))
    : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Ajusta um modelo de móvel às medidas do item, apoiado no chão.
export function placeFurniture(template, item) {
  const instance = template.clone(true); instance.name = `Furniture ${item.id}`;
  instance.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(instance), size = bounds.getSize(new THREE.Vector3());
  const scale = Math.min(item.size[0] / (size.x || 1), item.size[1] / (size.y || 1), item.size[2] / (size.z || 1));
  instance.scale.setScalar(scale);
  instance.position.set(item.position[0], -bounds.min.y * scale, item.position[2]);
  instance.rotation.y = item.rotation || 0;
  instance.traverse((object) => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
  return instance;
}

export function addKitchen(group, plan) {
  const wood = new THREE.MeshStandardMaterial({ color: "#654431", roughness: 0.42 });
  const front = new THREE.MeshStandardMaterial({ color: "#d6d4ca", roughness: 0.5 });
  const stone = new THREE.MeshStandardMaterial({ color: "#c5c6bf", roughness: 0.28, metalness: 0.025 });
  const black = new THREE.MeshStandardMaterial({ color: "#20272a", roughness: 0.19, metalness: 0.12 });
  const chrome = new THREE.MeshStandardMaterial({ color: "#a9afb0", roughness: 0.22, metalness: 0.78 });
  const [startX, z] = plan.kitchen.runStart, length = plan.kitchen.runLength;
  box(group, "Kitchen recessed plinth", [length, 0.12, 0.52], [startX + length / 2, 0.32, z], wood);
  box(group, "Kitchen cabinet carcass", [length, 0.66, 0.62], [startX + length / 2, 0.71, z], front);
  for (let index = 0; index < 6; index++) {
    const width = length / 6 - 0.04, x = startX + (index + 0.5) * length / 6;
    box(group, index === 0 ? "Kitchen drawer front" : "Kitchen inset cabinet door", [width, index < 2 ? 0.26 : 0.57, 0.045], [x, index < 2 ? 0.84 : 0.69, z + 0.326], front, 0.025);
    box(group, "Brushed cabinet pull", [0.025, index < 2 ? 0.12 : 0.16, 0.025], [x + width * 0.32, index < 2 ? 0.84 : 0.69, z + 0.363], chrome, 0.01);
  }
  box(group, "Quartz countertop with eased edge", [length + 0.08, 0.075, 0.78], [startX + length / 2, 1.075, z], stone);
  const sinkX = plan.kitchen.sinkX, cooktopX = plan.kitchen.cooktopX;
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.055, 0.48, 1, 1, 1), black); sink.name = "Inset stainless sink"; sink.position.set(sinkX, 1.116, z - 0.015); group.add(sink);
  const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 8, 20, Math.PI), chrome); faucet.name = "Arched kitchen faucet"; faucet.rotation.z = Math.PI / 2; faucet.position.set(sinkX, 1.28, z + 0.29); group.add(faucet);
  box(group, "Kitchen faucet spout", [0.26, 0.025, 0.025], [sinkX + 0.12, 1.39, z + 0.28], chrome, 0.012);
  box(group, "Induction cooktop", [0.78, 0.035, 0.54], [cooktopX, 1.124, z], black, 0.035);
  for (const [x, zz, r] of [[cooktopX - 0.18, z - 0.12, 0.115], [cooktopX + 0.18, z - 0.12, 0.115], [cooktopX - 0.18, z + 0.13, 0.09], [cooktopX + 0.18, z + 0.13, 0.09]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 6, 24), chrome); ring.rotation.x = Math.PI / 2; ring.position.set(x, 1.147, zz); group.add(ring);
  }
  // Wall cabinets, a concealed warm task light and a full-height appliance bank.
  for (let index = 0; index < 5; index++) {
    const x = startX + 0.52 + index * (length - 1.04) / 4;
    box(group, "Upper kitchen cabinet", [1.05, 0.78, 0.35], [x, 2.12, z + 0.34], front, 0.035);
    box(group, "Upper cabinet reveal", [0.88, 0.018, 0.02], [x, 2.12, z + 0.527], chrome, 0.006);
  }
  const taskLight = new THREE.Mesh(new THREE.BoxGeometry(length - 0.4, 0.035, 0.04), new THREE.MeshStandardMaterial({ color: "#ffe5b5", emissive: "#ffca7a", emissiveIntensity: 1.25, roughness: 0.5 }));
  taskLight.name = "Warm under-cabinet light"; taskLight.position.set(startX + length / 2, 1.66, z + 0.29); group.add(taskLight);
  const fridgeX = plan.kitchen.refrigeratorX;
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.94, 2.12, 0.88), new THREE.MeshStandardMaterial({ color: "#b9c0c1", metalness: 0.52, roughness: 0.26 }));
  fridge.name = "Integrated brushed-steel refrigerator"; fridge.position.set(fridgeX, 1.06, z - 1.48); group.add(fridge);
  box(group, "Refrigerator door seam", [0.012, 1.95, 0.02], [fridgeX, 1.07, z - 1.024], black, 0.004);
  box(group, "Refrigerator handle", [0.028, 0.5, 0.035], [fridgeX + 0.36, 1.22, z - 1.0], chrome, 0.012);
  const [ix, iz] = plan.kitchen.island;
  box(group, "Kitchen island fluted timber base", [1.94, 0.86, 0.96], [ix, 0.65, iz], wood, 0.07);
  for (let index = 0; index < 13; index++) box(group, "Island vertical timber flute", [0.025, 0.71, 0.022], [ix - 0.82 + index * 0.137, 0.65, iz + 0.49], new THREE.MeshStandardMaterial({ color: index % 2 ? "#78543b" : "#8a6244", roughness: 0.62 }), 0.007);
  box(group, "Kitchen island waterfall stone top", [2.16, 0.075, 1.1], [ix, 1.105, iz], stone, 0.035);
  for (const x of [ix - 0.58, ix, ix + 0.58]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.24, 0.07, 24), wood); stool.name = "Island counter stool seat"; stool.position.set(x, 0.72, iz - 0.76); group.add(stool);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 10), chrome); leg.position.set(x, 0.36, iz - 0.76); group.add(leg);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 18), chrome); foot.rotation.x = Math.PI / 2; foot.position.set(x, 0.22, iz - 0.76); group.add(foot);
  }
}

export function addBathroom(group, plan, masonry, roomLights) {
  const porcelain = new THREE.MeshStandardMaterial({ color: "#e8e8e2", roughness: 0.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: "#a9b1b2", metalness: 0.86, roughness: 0.2 });
  const stone = new THREE.MeshStandardMaterial({ color: "#9ea29d", roughness: 0.35 });
  const [vx, vz] = plan.bathroomFixtures.vanity;
  box(group, "Bathroom floating vanity", [1.35, 0.62, 0.48], [vx, 0.72, vz], new THREE.MeshStandardMaterial({ color: "#6e4b35", roughness: 0.4 }));
  const basin = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), porcelain);
  basin.name = "Porcelain inset vanity basin"; basin.scale.set(1.18, 0.42, 0.63); basin.position.set(vx, 1.04, vz); group.add(basin);
  box(group, "Vanity mirror warm-metal surround", [1.28, 1.23, 0.075], [vx, 1.91, vz + 0.31], chrome, 0.025);
  box(group, "Polished bathroom mirror glass", [1.12, 1.07, 0.026], [vx, 1.91, vz + 0.266], new THREE.MeshPhysicalMaterial({ color: "#dbe5e6", metalness: 0.72, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.08 }), 0.008);
  const [sx, sz] = plan.bathroomFixtures.shower;
  const showerTile = box(group, "Shower full-height stone-look tile field", [0.08, 2.45, 1.52], [13.84, 1.25, sz + 0.55], masonry, 0.01);
  showerTile.receiveShadow = true;
  const [tx, tz] = plan.bathroomFixtures.toilet;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.44, 22, 14), porcelain); bowl.name = "Toilet ceramic bowl"; bowl.scale.set(0.78, 0.46, 1.2); bowl.position.set(tx, 0.43, tz); group.add(bowl);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.82, 0.27), porcelain); tank.name = "Toilet cistern"; tank.position.set(tx, 0.93, tz + 0.47); group.add(tank);
  box(group, "Shower tray", [1.55, 0.12, 1.65], [sx, 0.3, sz], porcelain);
  box(group, "Shower fixed glass screen", [0.055, 2.16, 1.62], [sx - 0.74, 1.39, sz], new THREE.MeshPhysicalMaterial({ color: "#b8d1d1", roughness: 0.13, transparent: true, opacity: 0.3, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  for (const x of [sx - 0.78, sx - 0.7]) box(group, "Shower glass brushed channel", [0.045, 2.18, 0.045], [x, 1.39, sz], chrome, 0.012);
  box(group, "Shower overhead rain head", [0.32, 0.055, 0.32], [sx + 0.42, 2.63, sz + 0.58], chrome, 0.025);
  box(group, "Shower mixer", [0.12, 0.12, 0.12], [sx - 0.2, 1.15, sz - 0.67], chrome, 0.04);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), chrome); head.name = "Shower head"; head.position.set(sx + 0.42, 2.45, sz + 0.58); group.add(head);
  box(group, "Shower riser", [0.035, 1.1, 0.035], [sx + 0.42, 1.96, sz + 0.58], chrome, 0.012);
  const mirrorLight = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.045, 0.055), new THREE.MeshStandardMaterial({ color: "#ffefd2", emissive: "#ffe0a7", emissiveIntensity: 1.4, roughness: 0.38 })); mirrorLight.name = "Bathroom mirror linear light"; mirrorLight.position.set(vx, 2.56, vz + 0.34); group.add(mirrorLight);
  const bathLight = new THREE.PointLight("#e5f0ff", 0.38, 3.4, 2); bathLight.position.set(vx, 2.42, vz + 0.55); bathLight.visible = false; group.add(bathLight); roomLights.push(bathLight);
}

function addCurtain(group, { axis = "x", center, length, y = 1.7, x = 0, z = 0, color = "#d8d0c2" }) {
  const widthSegments = 24, heightSegments = 12, vertices = [], indices = [];
  for (let row = 0; row <= heightSegments; row++) for (let col = 0; col <= widthSegments; col++) {
    const u = col / widthSegments, v = row / heightSegments;
    const fold = Math.sin(u * Math.PI * 10) * 0.035;
    vertices.push((u - 0.5) * length, (v - 0.5) * 2.1, fold);
    if (row < heightSegments && col < widthSegments) {
      const a = row * (widthSegments + 1) + col, b = a + widthSegments + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3)); geometry.setIndex(indices); geometry.computeVertexNormals();
  const curtain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.96, side: THREE.DoubleSide }));
  curtain.name = "Tailored ripple-fold curtain"; curtain.position.set(axis === "x" ? center : x, y, axis === "z" ? center : z); if (axis === "z") curtain.rotation.y = Math.PI / 2; group.add(curtain);
  for (let index = 0; index < 7; index++) {
    const pleat = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 5, 8), new THREE.MeshStandardMaterial({ color: "#b6ac9e", roughness: 0.7 }));
    pleat.rotation.x = Math.PI / 2; pleat.position.set(axis === "x" ? center - length / 2 + index * length / 6 : x, 2.75, axis === "z" ? center - length / 2 + index * length / 6 : z); group.add(pleat);
  }
}

export function addPlant(group, x, z, scale = 1) {
  const potMat = new THREE.MeshStandardMaterial({ color: "#77736b", roughness: 0.72 });
  const soil = new THREE.MeshStandardMaterial({ color: "#35281e", roughness: 1 });
  const foliage = ["#45684e", "#557858", "#6d875e"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide }));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.15 * scale, 0.34 * scale, 24), potMat); pot.name = "Hand-finished ceramic planter"; pot.position.set(x, 0.17 * scale, z); group.add(pot);
  const dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.18 * scale, 0.035 * scale, 20), soil); dirt.position.set(x, 0.345 * scale, z); group.add(dirt);
  for (let index = 0; index < 9; index++) {
    const angle = index * 2.399, height = (0.48 + (index % 3) * 0.12) * scale;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 12, 8), foliage[index % foliage.length]);
    leaf.name = "Sculpted broad-leaf foliage"; leaf.scale.set(0.58, 1.7, 0.78); leaf.position.set(x + Math.cos(angle) * 0.16 * scale, 0.42 * scale + height * 0.42, z + Math.sin(angle) * 0.16 * scale); leaf.rotation.z = Math.cos(angle) * -0.5; group.add(leaf);
  }
}

export function addInteriorDetails(group, plan, roomLights) {
  const wood = new THREE.MeshStandardMaterial({ color: "#684932", roughness: 0.56 });
  const woodLight = new THREE.MeshStandardMaterial({ color: "#94704f", roughness: 0.62 });
  const screen = new THREE.MeshStandardMaterial({ color: "#101719", metalness: 0.08, roughness: 0.14 });
  const upholstery = new THREE.MeshStandardMaterial({ color: "#e8dfd0", roughness: 0.91 });
  const linen = new THREE.MeshStandardMaterial({ color: "#ded8cd", roughness: 0.95 });
  const chrome = new THREE.MeshStandardMaterial({ color: "#a9a9a1", metalness: 0.72, roughness: 0.27 });

  // Layered TV joinery and a wool rug anchor the conversation group.
  box(group, "Living room handwoven wool rug", [4.25, 0.035, 3.45], [5.18, 0.102, 3.45], new THREE.MeshStandardMaterial({ color: "#b7a894", roughness: 0.99 }), 0.09);
  box(group, "Rug woven border", [4.05, 0.012, 3.25], [5.18, 0.126, 3.45], new THREE.MeshStandardMaterial({ color: "#7e7162", roughness: 0.98 }), 0.06);
  box(group, "Floating TV wall walnut backing", [0.09, 2.05, 2.8], [8.07, 1.63, 3.45], wood, 0.025);
  for (let index = 0; index < 15; index++) box(group, "Media wall vertical oak slat", [0.055, 1.96, 0.075], [8.005, 1.64, 2.17 + index * 0.183], woodLight, 0.018);
  box(group, "Ultra-thin television bezel", [0.07, 1.22, 2.12], [7.95, 1.74, 3.45], screen, 0.045);
  box(group, "Television glass panel", [0.018, 1.12, 2.02], [7.909, 1.74, 3.45], new THREE.MeshPhysicalMaterial({ color: "#182023", roughness: 0.12, metalness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.14 }), 0.028);
  box(group, "Floating media console carcass", [0.42, 0.42, 2.65], [7.78, 0.53, 3.45], wood, 0.055);
  for (const z of [2.92, 3.7, 4.1]) box(group, "Media console drawer reveal", [0.022, 0.018, 0.54], [7.558, 0.54, z], chrome, 0.006);
  for (const x of [4.25, 6.05]) {
    const side = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.055, 24), woodLight); side.name = "Living room side table"; side.position.set(x, 0.48, 4.8); group.add(side);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 12), wood); stem.position.set(x, 0.26, 4.8); group.add(stem);
  }
  // Two abstract framed canvases sit between openings on the entry wall.
  for (const [z, tint] of [[6.45, "#b78e68"], [11.95, "#6c887c"]]) {
    box(group, "Gallery artwork oak frame", [0.1, 1.05, 1.35], [0.16, 1.86, z], wood, 0.035);
    box(group, "Gallery artwork canvas", [0.035, 0.91, 1.21], [0.103, 1.86, z], linen, 0.005);
    const abstract = new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 })); abstract.name = "Gallery abstract color field"; abstract.rotation.y = Math.PI / 2; abstract.scale.set(0.62, 1.0, 0.7); abstract.position.set(0.075, 1.9, z); group.add(abstract);
    box(group, "Gallery artwork accent", [0.025, 0.08, 0.6], [0.075, 1.5, z], woodLight, 0.006);
  }
  addPlant(group, 1.3, 7.45, 1.0); addPlant(group, 6.9, 1.05, 0.78);

  // Island pendants and a quiet floor lamp give the social space warm pools.
  for (const x of [3.25, 4.05, 4.85]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), chrome); cord.position.set(x, 3.15, 9.15); group.add(cord);
    const shade = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.07, 0), new THREE.Vector2(0.13, 0.08), new THREE.Vector2(0.22, 0.2), new THREE.Vector2(0.24, 0.24), new THREE.Vector2(0.15, 0.26)], 28), new THREE.MeshStandardMaterial({ color: "#d9d1c1", roughness: 0.52, metalness: 0.08, side: THREE.DoubleSide }));
    shade.name = "Opal glass island pendant"; shade.position.set(x, 2.84, 9.15); group.add(shade);
    const light = new THREE.PointLight("#ffdeb0", 0.68, 4.5, 2); light.position.set(x, 2.66, 9.15); light.visible = false; group.add(light); roomLights.push(light);
  }
  const floorLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 24), chrome); floorLampBase.position.set(1.65, 0.13, 5.0); group.add(floorLampBase);
  const floorLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 1.65, 10), chrome); floorLampStem.position.set(1.65, 0.97, 5.0); group.add(floorLampStem);
  const floorLampShade = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.14, 0), new THREE.Vector2(0.28, 0.28), new THREE.Vector2(0.24, 0.34)], 24), upholstery); floorLampShade.position.set(1.65, 1.75, 5.0); group.add(floorLampShade);
  const floorLight = new THREE.PointLight("#ffe2b8", 0.5, 5.5, 2); floorLight.position.set(1.65, 1.73, 5.0); floorLight.visible = false; group.add(floorLight); roomLights.push(floorLight);

  // Bedroom gets a padded headboard, layered bedding, nightstands and wardrobe.
  const [bedX, , bedZ] = plan.furniture.find((item) => item.id === "bed-frame").position;
  box(group, "Upholstered bedroom headboard", [2.48, 1.3, 0.14], [bedX, 1.08, bedZ + 1.27], upholstery, 0.11);
  for (let index = 0; index < 5; index++) box(group, "Headboard stitched channel", [0.025, 1.02, 0.018], [bedX - 0.96 + index * 0.48, 1.08, bedZ + 1.19], new THREE.MeshStandardMaterial({ color: "#d6cbb9", roughness: 0.9 }), 0.008);
  box(group, "Mattress with tailored edge", [1.92, 0.3, 2.25], [bedX, 0.43, bedZ - 0.05], new THREE.MeshStandardMaterial({ color: "#f2efe8", roughness: 0.94 }), 0.12);
  box(group, "Layered linen duvet", [1.94, 0.14, 1.55], [bedX, 0.62, bedZ - 0.39], linen, 0.1);
  for (const x of [bedX - 0.49, bedX + 0.49]) box(group, "Bedroom sleeping pillow", [0.82, 0.16, 0.49], [x, 0.68, bedZ + 0.72], new THREE.MeshStandardMaterial({ color: "#f7f3ec", roughness: 0.97 }), 0.12);
  for (const x of [9.32, 12.9]) {
    const nightstandZ = bedZ + 1.35;
    box(group, "Floating bedside table", [0.72, 0.48, 0.58], [x, 0.51, nightstandZ], wood, 0.045);
    box(group, "Bedside drawer pull", [0.035, 0.035, 0.15], [x, 0.55, nightstandZ - 0.305], chrome, 0.012);
    const tableLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.06, 20), chrome); tableLamp.position.set(x, 0.79, nightstandZ); group.add(tableLamp);
    const lampShade = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.08, 0), new THREE.Vector2(0.2, 0.25), new THREE.Vector2(0.17, 0.28)], 20), upholstery); lampShade.position.set(x, 0.94, nightstandZ); group.add(lampShade);
    const nightLight = new THREE.PointLight("#ffddb0", 0.28, 3.2, 2); nightLight.position.set(x, 1.12, nightstandZ); nightLight.visible = false; group.add(nightLight); roomLights.push(nightLight);
  }
  box(group, "Wardrobe carcass | smoked oak", [1.12, 2.42, 1.85], [13.0, 1.21, 10.25], wood, 0.04);
  for (const x of [12.73, 13.27]) {
    box(group, "Wardrobe recessed door", [0.52, 2.28, 0.05], [x, 1.21, 10.25], woodLight, 0.025);
    box(group, "Wardrobe brushed pull", [0.025, 0.31, 0.03], [x + (x < 13 ? 0.19 : -0.19), 1.21, 9.98], chrome, 0.012);
  }
  addCurtain(group, { axis: "x", center: 4.35, length: 3.0, y: 1.72, z: 0.14, color: "#cec6b8" });
  addCurtain(group, { axis: "z", center: 10.4, length: 2.5, y: 1.72, x: 13.82, color: "#d4ccbf" });
}

function addLandscape(group, plan, masonry) {
  const planterMat = new THREE.MeshStandardMaterial({ color: "#76736c", roughness: 0.77 });
  const soilMat = new THREE.MeshStandardMaterial({ color: "#30251d", roughness: 1 });
  for (const [x, z, width, depth] of plan.exteriorDetails.landscapeBeds) {
    const planter = box(group, "Low architectural garden planter", [width, 0.42, depth], [x, 0.21, z], planterMat, 0.055);
    planter.receiveShadow = true;
    box(group, "Dark planting soil", [width - 0.1, 0.045, depth - 0.1], [x, 0.435, z], soilMat, 0.01);
    for (let index = 0; index < 4; index++) addPlant(group, x, z - depth * 0.35 + index * depth * 0.23, 0.65 + (index % 2) * 0.1);
    for (let index = 0; index < 5; index++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.62 + (index % 2) * 0.18, 7), new THREE.MeshStandardMaterial({ color: index % 2 ? "#71836a" : "#85906e", roughness: 0.94 }));
      blade.name = "Ornamental grass in the entry landscape"; blade.position.set(x + (index - 2) * width * 0.13, 0.7, z + (index % 2 ? 0.25 : -0.22)); blade.rotation.z = (index - 2) * 0.11; group.add(blade);
    }
  }
  for (let index = 0; index < 3; index++) {
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), masonry.clone());
    stone.name = "Split-face stone portal veneer"; stone.material.color.set(index % 2 ? "#a9a49a" : "#8c8b84");
    stone.scale.set(0.8, 0.55, 0.24); stone.position.set(-0.34, 0.48 + index * 0.4, plan.exteriorDetails.entryDoorAlong + 0.65); stone.rotation.y = index * 0.36; group.add(stone);
  }
}

function addPbrMaterials(definition, group) {
  const mats = {};
  const surfaces = new Set(Object.values(definition.materials).filter((surface) => typeof surface === "string" && !["graphite", "oak", "stone"].includes(surface)));
  return Promise.all([...surfaces].map(async (surface) => {
    const maps = await loadPbr(surface, surface === "brown_planks_03" ? 1.6 : surface === "brick_wall_001" ? 3.8 : 2.7);
    mats[surface] = new THREE.MeshStandardMaterial({ ...maps, roughness: surface === "brown_planks_03" ? 0.72 : surface === "brick_wall_001" ? 0.9 : 0.82, side: THREE.DoubleSide });
  })).then(() => mats);
}

export async function createResidentialHouse(definition, scene, isActive = () => true) {
  const group = new THREE.Group(); group.name = `residential-${definition.id}`;
  group.position.set(definition.origin.x, 0, definition.origin.z); scene.add(group);
  const libraryPromise = componentLibrary();
  const matsPromise = addPbrMaterials(definition, group);
  const doors = [];
  const colliders = [];
  const wallDraws = [];
  const trim = new THREE.MeshStandardMaterial({ color: "#eee9df", roughness: 0.58 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: "#3e4648", metalness: 0.18, roughness: 0.42 });
  const foundationMaterial = new THREE.MeshStandardMaterial({ color: "#8e918d", roughness: 0.92 });
  const timberMaterial = new THREE.MeshStandardMaterial({ color: "#8a6143", roughness: 0.68 });
  const floors = [];
  const roomLights = [];
  const cutaway = new THREE.Group(); cutaway.name = "house-flat-roof-and-parapet"; group.add(cutaway);
  const library = await libraryPromise;
  const pbr = await matsPromise;
  if (!isActive()) { scene.remove(group); return null; }
  const insidePaint = pbr[definition.materials.interior].clone();
  insidePaint.color.set("#e1ddd3"); insidePaint.roughness = 0.86; insidePaint.side = THREE.DoubleSide;

  box(group, "Reinforced concrete perimeter foundation", [definition.width + 0.38, definition.floorThickness, definition.depth + 0.38], [definition.width / 2, -definition.floorThickness / 2, definition.depth / 2], foundationMaterial);
  // Close the visible ground seam with one continuous slab from the terrain
  // elevation. Individual room finishes sit over this structural floor.
  box(group, "Continuous ground-contact house slab", [definition.width, 0.055, definition.depth], [definition.width / 2, 0.0275, definition.depth / 2], foundationMaterial, 0);
  for (const room of definition.rooms) {
    const [x0, z0, x1, z1] = room.bounds;
    const floorSurface = room.floor === "stone" ? definition.materials.wetFloor : definition.materials.floor;
    const floorMat = pbr[floorSurface].clone();
    floorMat.color.set(room.floor === "stone" ? "#aaa9a2" : "#e0d4c2"); floorMat.roughness = room.floor === "stone" ? 0.8 : 0.68;
    const floor = box(group, `Floor ${room.name}`, [x1 - x0, 0.055, z1 - z0], [(x0 + x1) / 2, 0.055, (z0 + z1) / 2], floorMat, 0);
    floor.userData.roomId = room.id; floors.push(floor);
    if (room.floor === "stone") {
      const tileSize = 0.56, gap = 0.035, columns = Math.floor((x1 - x0) / (tileSize + gap)), rows = Math.floor((z1 - z0) / (tileSize + gap));
      const tileGeometry = new THREE.BoxGeometry(tileSize, 0.018, tileSize);
      const tileMaterial = new THREE.MeshStandardMaterial({ map: pbr[floorSurface].map, normalMap: pbr[floorSurface].normalMap, roughnessMap: pbr[floorSurface].roughnessMap, color: "#a5aaa4", roughness: 0.52 });
      const tiles = new THREE.InstancedMesh(tileGeometry, tileMaterial, columns * rows); tiles.name = "Bathroom large-format stone tile grid";
      const tile = new THREE.Object3D(); let index = 0;
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
        tile.position.set(x0 + tileSize / 2 + column * (tileSize + gap), 0.094, z0 + tileSize / 2 + row * (tileSize + gap)); tile.updateMatrix(); tiles.setMatrixAt(index++, tile.matrix);
      }
      tiles.instanceMatrix.needsUpdate = true; tiles.castShadow = false; tiles.receiveShadow = true; group.add(tiles);
    }
    const light = new THREE.PointLight(room.light.color, room.light.intensity, 12, 2);
    light.name = `Interior light ${room.id}`; light.position.set(...room.light.position); light.visible = false; group.add(light); roomLights.push(light);
  }

  for (const wall of definition.walls) {
    const dx = wall.to[0] - wall.from[0], dz = wall.to[1] - wall.from[1];
    const { shape, length, yaw } = wallShape(wall, wall.height || definition.wallHeight);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: definition.wallThickness, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.008, bevelThickness: 0.008, curveSegments: 1 });
    // The foundation top is world Y=0. Starting the wall extrusion above it
    // left a visible 24 cm gap to the terrain and detached every opening.
    geometry.translate(0, 0, -definition.wallThickness / 2);
    const surface = wall.surface || (wall.finish === "exterior" ? definition.materials.exterior : definition.materials.interior);
    const material = wall.finish === "exterior" ? pbr[surface] : insidePaint;
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `Wall with real openings ${wall.id}`; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.position.set(wall.from[0], 0, wall.from[1]); mesh.rotation.y = yaw; group.add(mesh);
    wallDraws.push({ wall, length, yaw });
    for (const opening of wall.openings || []) {
      const alongStart = opening.along - opening.width / 2;
      const px = wall.from[0] + (wall.to[0] - wall.from[0]) * alongStart / length;
      const pz = wall.from[1] + (wall.to[1] - wall.from[1]) * alongStart / length;
      if (opening.kind === "door") {
        const pivot = transformedComponent(library, opening.component, group);
        pivot.name = `Hinge pivot ${opening.id}`;
        pivot.position.set(px, opening.bottom, pz);
        pivot.rotation.y = yaw;
        const frameName = `${opening.component}_Frame`;
        const frame = library.getObjectByName(frameName);
        if (frame) {
          const frameClone = frame.clone(true); frameClone.name = `Door frame ${opening.id}`;
          frameClone.position.set(px, opening.bottom, pz); frameClone.rotation.y = yaw; group.add(frameClone);
        }
        const record = { id: opening.id, opening, wall, pivot, closedYaw: yaw, open: false };
        doors.push(record);
      } else {
        const window = transformedComponent(library, opening.component, group);
        window.name = `Window module ${opening.id}`;
        const componentSize = new THREE.Box3().setFromObject(window).getSize(new THREE.Vector3());
        // Window modules include a 110 mm sill and head trim outside the wall
        // aperture. Scale their clear frame to the exact plan opening.
        window.scale.x = opening.width / Math.max(0.1, componentSize.x - 0.22);
        window.scale.y = opening.height / Math.max(0.1, componentSize.y - 0.22);
        window.position.set(wall.from[0] + (wall.to[0] - wall.from[0]) * opening.along / length, opening.bottom, wall.from[1] + (wall.to[1] - wall.from[1]) * opening.along / length);
        window.rotation.y = yaw;
      }
    }
    const doorGaps = (wall.openings || []).filter((opening) => opening.kind === "door").map((opening) => [opening.along - opening.width / 2, opening.along + opening.width / 2]).sort((a, b) => a[0] - b[0]);
    const boardSpans = []; let boardCursor = 0;
    for (const [left, right] of doorGaps) { if (left > boardCursor) boardSpans.push([boardCursor, left]); boardCursor = Math.max(boardCursor, right); }
    if (boardCursor < length) boardSpans.push([boardCursor, length]);
    for (const [start, end] of boardSpans) for (const side of [-1, 1]) {
      const along = (start + end) / 2, nx = -dz / length, nz = dx / length, offset = definition.wallThickness / 2 + 0.024;
      const baseboard = box(group, `Architectural oak skirting ${wall.id}`, [end - start, 0.11, 0.045], [wall.from[0] + dx * along / length + nx * side * offset, 0.135, wall.from[1] + dz * along / length + nz * side * offset], trim, 0.012);
      baseboard.rotation.y = yaw;
    }
  }

  // Two roof datums establish a taller social pavilion and a lower private wing.
  for (const volume of definition.roofVolumes) {
    const { x, z, width, depth, height } = volume, top = height + definition.roofThickness;
    const pitched = definition.id !== "contemporary-pilot-01" && ["gable", "cross-gable", "deep-gable", "terracotta-pavilion"].includes(definition.exteriorDetails.roofStyle);
    if (pitched) {
      const pitch = definition.exteriorDetails.roofStyle === "deep-gable" ? 0.52 : 0.38, half = width / 2;
      const panelMaterial = new THREE.MeshStandardMaterial({ color: definition.palette?.roof || "#765842", roughness: 0.78, side: THREE.DoubleSide });
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(half * 1.12, 0.2, depth + 0.62), panelMaterial);
        panel.name = `Pitched roof plane ${volume.id}`; panel.position.set(x + width / 2 + side * half / 2, height + Math.tan(pitch) * half / 2, z + depth / 2); panel.rotation.z = -side * pitch; panel.castShadow = true; panel.receiveShadow = true; cutaway.add(panel);
      }
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, depth + 0.58, 10), panelMaterial); ridge.name = `Roof ridge ${volume.id}`; ridge.rotation.x = Math.PI / 2; ridge.position.set(x + width / 2, height + Math.tan(pitch) * half, z + depth / 2); cutaway.add(ridge);
    } else {
      box(cutaway, `Roof slab ${volume.id}`, [width + 0.42, definition.roofThickness, depth + 0.42], [x + width / 2, height + definition.roofThickness / 2, z + depth / 2], roofMaterial);
    }
    const parapet = (label, size, position) => box(cutaway, `${label} ${volume.id}`, size, position, roofMaterial);
    parapet("Aluminum roof fascia", [width + 0.4, 0.14, 0.18], [x + width / 2, top + 0.05, z]);
    parapet("Aluminum roof fascia", [width + 0.4, 0.14, 0.18], [x + width / 2, top + 0.05, z + depth]);
    parapet("Roof parapet", [0.18, 0.42, depth], [x, height + 0.21, z + depth / 2]);
    parapet("Roof parapet", [0.18, 0.42, depth], [x + width, height + 0.21, z + depth / 2]);
    // Deep shadow gaps under each roof edge make the separate masses legible.
    box(group, `Shadow reveal below roof ${volume.id}`, [width + 0.3, 0.075, 0.09], [x + width / 2, height - 0.12, z - 0.08], timberMaterial, 0.01);
  }

  const masonry = pbr[definition.materials.masonry];
  const timber = pbr[definition.materials.accent];
  const entryZ = definition.exteriorDetails.entryDoorAlong;
  // Deep stone portal, separate jambs, floating canopy and slender supports.
  for (const z of [entryZ - 0.64, entryZ + 0.64]) box(group, "Entry portal stone pier", [0.34, 2.48, 0.2], [-0.12, 1.24, z], masonry, 0.018);
  box(group, "Entry portal stone lintel", [0.34, 0.2, 1.48], [-0.12, 2.56, entryZ], masonry, 0.018);
  box(group, "Floating entry canopy | concrete soffit", [1.95, 0.19, 2.15], [-0.94, 2.76, entryZ], roofMaterial, 0.025);
  for (const dz of [-0.88, 0.88]) {
    box(group, "Entry canopy steel post", [0.085, 2.68, 0.085], [-1.72, 1.34, entryZ + dz], timberMaterial, 0.018);
    box(group, "Entry post shoe", [0.18, 0.08, 0.18], [-1.72, 0.04, entryZ + dz], masonry, 0.02);
  }
  // A low timber landing and two broad steps bridge the exterior path.
  box(group, "Entry terrace | thermowood deck", [1.95, 0.12, 2.75], [-1.3, 0.04, entryZ], timberMaterial, 0.018);
  for (let index = 0; index < 13; index++) box(group, "Entry deck board", [1.82, 0.028, 0.13], [-1.3, 0.115, entryZ - 0.79 + index * 0.132], new THREE.MeshStandardMaterial({ color: index % 2 ? "#856046" : "#98704e", roughness: 0.65 }), 0.008);
  for (let step = 0; step < 2; step++) box(group, "Entry terrace broad step", [0.42, 0.075, 1.9], [-2.45 + step * 0.35, 0.04 + step * 0.075, entryZ], masonry, 0.025);

  // Continuous masonry plinth and a deep, slatted timber screen on the wing.
  const screenZ = definition.exteriorDetails.timberStart, screenDepth = 5.65;
  box(group, "Timber rainscreen backing panel", [0.14, 2.7, screenDepth], [definition.width + 0.055, 1.57, screenZ + screenDepth / 2], timber, 0.015);
  for (let index = 0; index < definition.exteriorDetails.timberCount; index++) {
    const z = screenZ + index * 0.34;
    box(group, "Deep vertical timber rainscreen batten", [0.11, 2.72, 0.16], [definition.width + 0.16, 1.57, z], timber, 0.025);
  }
  const livingWindowX = definition.exteriorDetails.livingWindowAlong;
  box(group, "Living window projecting concrete brow", [3.35, 0.16, 0.62], [livingWindowX, 2.64, -0.28], roofMaterial, 0.025);
  for (const x of [livingWindowX - 1.38, livingWindowX + 1.38]) box(group, "Window-brow steel tie", [0.045, 0.55, 0.045], [x, 2.33, -0.53], timberMaterial, 0.01);

  // Break the stone base at actual door openings, using their plan dimensions.
  for (const wall of definition.walls.filter((item) => item.finish === "exterior")) {
    const dx = wall.to[0] - wall.from[0], dz = wall.to[1] - wall.from[1], length = Math.hypot(dx, dz), yaw = -Math.atan2(dz, dx);
    const gaps = (wall.openings || []).filter((item) => item.kind === "door").map((item) => [item.along - item.width / 2, item.along + item.width / 2]).sort((a, b) => a[0] - b[0]);
    const spans = []; let cursor = 0;
    for (const [left, right] of gaps) { if (left > cursor) spans.push([cursor, left]); cursor = Math.max(cursor, right); }
    if (cursor < length) spans.push([cursor, length]);
    for (const [fromAlong, toAlong] of spans) {
      const centerAlong = (fromAlong + toAlong) / 2, centerX = wall.from[0] + dx * centerAlong / length, centerZ = wall.from[1] + dz * centerAlong / length;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(toAlong - fromAlong, 0.24, 0.24), masonry);
      plinth.name = `Stone plinth ${wall.id}`; plinth.position.set(centerX, 0.12, centerZ); plinth.rotation.y = yaw; plinth.castShadow = true; plinth.receiveShadow = true; group.add(plinth);
    }
  }

  if (definition.id !== "contemporary-pilot-01") {
    // Other residences derive their visible furnishings from their own room
    // and furniture schedule; the approved pilot keeps its authored interior.
    const colors = definition.palette || { wood: "#806047", fabric: "#9b8d7a", metal: "#454b4c", tile: "#a8aaa4" };
    const woodMat = new THREE.MeshStandardMaterial({ color: colors.wood, roughness: 0.76 });
    const fabricMat = new THREE.MeshStandardMaterial({ color: colors.fabric, roughness: 0.95 });
    const metalMat = new THREE.MeshStandardMaterial({ color: colors.metal, metalness: 0.52, roughness: 0.38 });
    const facadeAccent = new THREE.MeshStandardMaterial({ color: colors.wood, roughness: 0.7 });
    if (definition.exteriorDetails.roofStyle === "gable" || definition.exteriorDetails.roofStyle === "deep-gable") {
      const chimney = box(group, "Masonry chimney stack", [0.72, 1.4, 0.68], [definition.width - 1.4, definition.wallHeight + 0.42, definition.depth - 1.5], masonry, 0.035);
      box(group, "Chimney crown cap", [0.88, 0.12, 0.82], [chimney.position.x, chimney.position.y + 0.76, chimney.position.z], new THREE.MeshStandardMaterial({ color: "#55483e", roughness: 0.85 }), 0.025);
    }
    if (definition.exteriorDetails.roofStyle === "cross-gable" || definition.exteriorDetails.roofStyle === "terracotta-pavilion") {
      for (let index = 0; index < 12; index++) box(group, "Timber pergola rafters", [0.12, 0.12, 2.4], [2.0 + index * 0.46, definition.wallHeight - 0.12, -1.25], facadeAccent, 0.025);
      for (const x of [1.7, 7.2]) box(group, "Pergola timber post", [0.12, 2.7, 0.12], [x, 1.35, -1.95], facadeAccent, 0.025);
    }
    if (definition.id === "urban-townhouse") {
      for (let index = 0; index < 14; index++) box(group, "Vertical townhouse facade fin", [0.08, 2.8, 0.16], [0.5 + index * 0.42, 1.58, -0.11], facadeAccent, 0.018);
      box(group, "Townhouse entry lintel canopy", [3.0, 0.16, 0.9], [1.5, 2.78, -0.5], roofMaterial, 0.025);
    }
    for (const item of definition.bespoke || []) {
      const { size, position, type = "box", color } = item;
      const material = color ? new THREE.MeshStandardMaterial({ color, roughness: 0.8 }) : type === "seat" ? fabricMat : type === "metal" ? metalMat : woodMat;
      const mesh = type === "round" ? new THREE.Mesh(new THREE.CylinderGeometry(size[0] / 2, size[0] / 2, size[1], 24), material) : box(group, item.id, size, position, material, 0.035);
      if (type === "round") { mesh.name = item.id; mesh.position.set(...position); mesh.castShadow = true; group.add(mesh); }
      if (item.rotation) mesh.rotation.y = item.rotation;
    }
    const kitchenPlan = definition.kitchen;
    const kitchenZ = kitchenPlan.runStart[1], kitchenX = kitchenPlan.runStart[0] + kitchenPlan.runLength / 2;
    box(group, "Kitchen lower cabinet run", [kitchenPlan.runLength, 0.82, kitchenPlan.depth], [kitchenX, 0.43, kitchenZ], woodMat, 0.035);
    box(group, "Kitchen stone worktop", [kitchenPlan.runLength + 0.06, 0.08, kitchenPlan.depth + 0.08], [kitchenX, 0.88, kitchenZ], new THREE.MeshStandardMaterial({ color: "#c8c3b7", roughness: 0.38 }), 0.025);
    box(group, "Kitchen upper cabinets", [kitchenPlan.runLength * 0.72, 0.78, 0.34], [kitchenX, 2.02, kitchenZ + 0.22], woodMat, 0.025);
    box(group, "Kitchen sink basin", [0.72, 0.035, 0.48], [kitchenPlan.sinkX, 0.94, kitchenZ], metalMat, 0.015);
    box(group, "Kitchen cooktop", [0.62, 0.04, 0.5], [kitchenPlan.cooktopX, 0.94, kitchenZ], metalMat, 0.012);
    box(group, "Kitchen refrigerator", [0.82, 1.95, 0.78], [kitchenPlan.refrigeratorX, 0.98, kitchenZ - 0.82], new THREE.MeshStandardMaterial({ color: "#b9c0bf", metalness: 0.18, roughness: 0.35 }), 0.045);
    const bath = definition.bathroomFixtures;
    box(group, "Bathroom vanity cabinet", [1.4, 0.78, 0.62], [bath.vanity[0], 0.39, bath.vanity[1]], woodMat, 0.04);
    box(group, "Bathroom porcelain basin", [1.43, 0.12, 0.66], [bath.vanity[0], 0.83, bath.vanity[1]], new THREE.MeshStandardMaterial({ color: "#e4e4df", roughness: 0.25 }), 0.09);
    const toilet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 20), new THREE.MeshStandardMaterial({ color: "#e6e6e0", roughness: 0.25 })); toilet.name = "Bathroom toilet bowl"; toilet.position.set(bath.toilet[0], 0.21, bath.toilet[1]); group.add(toilet);
    box(group, "Glass shower enclosure", [1.55, 2.0, 0.035], [bath.shower[0], 1.0, bath.shower[1]], new THREE.MeshPhysicalMaterial({ color: "#b9d3d1", roughness: 0.12, transparent: true, opacity: 0.28, side: THREE.DoubleSide }), 0.012);
    box(group, "Shower floor tray", [1.6, 0.09, 1.6], [bath.shower[0], 0.08, bath.shower[1]], new THREE.MeshStandardMaterial({ color: colors.tile || "#a8aaa4", roughness: 0.55 }), 0.035);
    for (const [x, z, width, depth] of definition.exteriorDetails.landscapeBeds || []) {
      box(group, "House-specific landscape planter", [width, 0.38, depth], [x, 0.19, z], masonry, 0.035);
      for (let index = 0; index < 3; index++) addPlant(group, x, z - depth * 0.3 + index * depth * 0.3, 0.58 + (index % 2) * 0.14);
    }
    for (const room of definition.rooms) {
      const [x0, z0, x1, z1] = room.bounds;
      const lamp = new THREE.PointLight(room.light?.color || "#ffe4c2", room.light?.intensity ?? 0.48, 8, 2);
      lamp.position.set(...(room.light?.position || [(x0 + x1) / 2, 2.65, (z0 + z1) / 2])); lamp.visible = false; group.add(lamp); roomLights.push(lamp);
      // A restrained ceiling pendant gives each room a real light source and
      // visible fixture without imposing the pilot's furniture layout.
      const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 0.12, 20), new THREE.MeshStandardMaterial({ color: "#e5ddca", emissive: room.light?.color || "#ffe4c2", emissiveIntensity: 0.65, roughness: 0.45 }));
      fixture.name = `Pendant ${room.id}`; fixture.position.set((x0 + x1) / 2, Math.min(definition.wallHeight - 0.18, 2.82), (z0 + z1) / 2); group.add(fixture);
    }
  } else {
  const kitchen = definition.kitchen;
  const kitchenWall = box(group, "Kitchen slab backsplash", [kitchen.runLength - 0.12, 0.72, 0.065], [kitchen.runStart[0] + kitchen.runLength / 2, 1.68, kitchen.runStart[1] - 0.34], masonry, 0.018);
  addKitchen(group, definition);
  addBathroom(group, definition, masonry, roomLights);
  addInteriorDetails(group, definition, roomLights);
  addLandscape(group, definition, masonry);
  }

  const furnitureLoads = definition.furniture.map(async (item) => {
    try {
      const template = await furnitureTemplate(item.asset);
      if (!isActive()) return;
      const instance = placeFurniture(template, item);
      group.add(instance);
    } catch (error) {
      console.warn(`Could not load residential furniture ${item.asset}`, error);
    }
  });

  const house = {
    id: definition.id,
    definition,
    group,
    doors,
    async ready() { await Promise.all(furnitureLoads); },
    getDoorAt(x, z, reach) {
      return doors.map((door) => ({ door, position: this.doorPosition(door) }))
        .map((item) => ({ ...item, distance: Math.hypot(x - item.position.x, z - item.position.z) }))
        .filter((item) => item.distance <= reach).sort((a, b) => a.distance - b.distance)[0]?.door || null;
    },
    doorPosition(door) {
      const { wall, opening } = door, length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]);
      const along = opening.along;
      return { x: definition.origin.x + wall.from[0] + (wall.to[0] - wall.from[0]) * along / length, z: definition.origin.z + wall.from[1] + (wall.to[1] - wall.from[1]) * along / length };
    },
    getExteriorSafeSpawn() {
      const door = doors.find((candidate) => candidate.opening.id === "front-door") || doors.find((candidate) => candidate.wall.finish === "exterior");
      if (!door) return { x: definition.origin.x - 1.4, z: definition.origin.z + definition.depth / 2 };
      const point = this.doorPosition(door), side = door.wall.side;
      return side === "west" ? { x: point.x - 1.4, z: point.z }
        : side === "east" ? { x: point.x + 1.4, z: point.z }
          : side === "north" ? { x: point.x, z: point.z - 1.4 }
            : { x: point.x, z: point.z + 1.4 };
    },
    toggleDoor(id) {
      const door = doors.find((candidate) => candidate.id === id);
      if (!door) return false;
      door.open = !door.open;
      door.pivot.rotation.y = door.closedYaw + (door.open ? -Math.PI / 2 : 0);
      return door.open;
    },
    toggleDoorAt(x, z, reach) {
      const door = this.getDoorAt(x, z, reach);
      return door ? { door, open: this.toggleDoor(door.id) } : null;
    },
    isInside(x, z) {
      const lx = x - definition.origin.x, lz = z - definition.origin.z;
      return lx > 0 && lx < definition.width && lz > 0 && lz < definition.depth;
    },
    roomAt(x, z) {
      const lx = x - definition.origin.x, lz = z - definition.origin.z;
      return definition.rooms.find((room) => lx >= room.bounds[0] && lx <= room.bounds[2] && lz >= room.bounds[1] && lz <= room.bounds[3])?.name || definition.name;
    },
    setInteriorVisible(visible) {
      cutaway.visible = !visible;
      roomLights.forEach((light) => { light.visible = visible; });
    },
    setAppearance({ exteriorColor, timberColor, roofColor, interiorColor } = {}) {
      if (exteriorColor) pbr[definition.materials.exterior].color.set(exteriorColor);
      if (timberColor) pbr[definition.materials.accent].color.set(timberColor);
      if (roofColor) roofMaterial.color.set(roofColor);
      if (interiorColor) insidePaint.color.set(interiorColor);
    },
    isBlocked(x, z, radius = 0.36) {
      return isHousePositionBlocked(definition, doors, x, z, radius);
    },
    getNavigationBlockedCells(cellSize) {
      return getResidentialNavigationBlockedCells(cellSize);
    },
  };
  return house;
}

