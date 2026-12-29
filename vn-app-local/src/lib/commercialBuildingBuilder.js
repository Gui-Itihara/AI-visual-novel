import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CELL } from "./mapLayout.js";

const MATERIAL_ROOT = "/assets/world/materials/polyhaven";
let libraryPromise;
const materialPromises = new Map();
const textureLoader = new THREE.TextureLoader();
const componentLoader = new GLTFLoader();

function materials(surface) {
  if (!materialPromises.has(surface)) {
    const base = `${MATERIAL_ROOT}/${surface}/${surface}`;
    materialPromises.set(surface, Promise.all([
      textureLoader.loadAsync(`${base}_${surface === "brick_wall_001" ? "diffuse" : "diff"}_1k.jpg`),
      textureLoader.loadAsync(`${base}_nor_gl_1k.jpg`),
      textureLoader.loadAsync(`${base}_rough_1k.jpg`),
    ]).then(([map, normalMap, roughnessMap]) => {
      map.colorSpace = THREE.SRGBColorSpace;
      for (const texture of [map, normalMap, roughnessMap]) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2.5, 1.5); }
      return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: surface === "brown_planks_03" ? 0.75 : 0.88, side: THREE.DoubleSide });
    }));
  }
  return materialPromises.get(surface);
}

function openingShape(length, height, openings) {
  const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(length, 0); shape.lineTo(length, height); shape.lineTo(0, height); shape.closePath();
  for (const opening of openings) {
    const x0 = opening.along - opening.width / 2, x1 = opening.along + opening.width / 2;
    const hole = new THREE.Path(); hole.moveTo(x0, opening.bottom); hole.lineTo(x0, opening.bottom + opening.height); hole.lineTo(x1, opening.bottom + opening.height); hole.lineTo(x1, opening.bottom); hole.closePath(); shape.holes.push(hole);
  }
  return shape;
}

function shopPlan(data) {
  const width = data.w * CELL, depth = data.d * CELL, side = data.doorSide || "west";
  // Center the opening on the exact grid cell that mapLayout marks as the
  // entrance. A half-cell offset leaves a neighboring wall in the player's
  // collision samples and makes the interior feel sealed.
  const entryAlong = side === "west" || side === "east"
    ? (Math.floor(data.d / 2) + 0.5) * CELL
    : (Math.floor(data.w / 2) + 0.5) * CELL;
  const vertical = side === "west" || side === "east";
  const profile = {
    cafe: { name: "Café Aurora", finish: "beige_wall_001", accent: "#a96c42", trim: "#243538", roof: "flat", wallHeight: 3.55, glass: "#83b8bc", counter: "#75503a" },
    restaurant: data.id === "bistro-praca"
      ? { name: "Bistrô da Praça", finish: "brick_wall_001", accent: "#a35837", trim: "#2f3433", roof: "pitched", wallHeight: 3.75, glass: "#d6b884", counter: "#69442f" }
      : { name: "Restaurante Ipê", finish: "brown_planks_03", accent: "#bf7a35", trim: "#343b38", roof: "flat", wallHeight: 4.0, glass: "#8eb7ad", counter: "#594737" },
    bookshop: { name: "Livraria Páginas", finish: "brick_wall_001", accent: "#bd8754", trim: "#343230", roof: "pitched", wallHeight: 4.1, glass: "#8fb5bd", counter: "#65442f" },
    pharmacy: { name: "Farmácia Central", finish: "beige_wall_001", accent: "#4c8770", trim: "#f2eee2", roof: "flat", wallHeight: 3.55, glass: "#b2d4d5", counter: "#f0eee8" },
    gym: { name: "Academia Movimento", finish: "brown_planks_03", accent: "#5a6c6d", trim: "#262e30", roof: "sawtooth", wallHeight: 4.5, glass: "#86a9ad", counter: "#3d4548" },
    market: { name: "Mercado Estação", finish: "brick_wall_001", accent: "#ba6738", trim: "#efe8dc", roof: "flat", wallHeight: 3.8, glass: "#a8c4c2", counter: "#d6d4cb" },
  }[data.kind];
  return { width, depth, side, vertical, entryAlong, ...profile };
}

function box(parent, name, size, position, material, bevel = 0.035) {
  const min = Math.min(...size), geometry = bevel > 0 && min > bevel * 2 ? new RoundedBoxGeometry(...size, 3, Math.min(bevel, min * 0.2)) : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}

function canvasSign(text, color, trim) {
  const canvas = document.createElement("canvas"); canvas.width = 768; canvas.height = 192;
  const context = canvas.getContext("2d"); context.fillStyle = trim; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = color; context.fillRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = "#f5efe1"; context.font = "700 56px Georgia,serif"; context.textAlign = "center"; context.textBaseline = "middle"; context.fillText(text, 384, 96, 720);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
}

function orientPoint(plan, along, depthOffset = 0) {
  const { width, depth, side } = plan;
  return side === "west" ? [depthOffset, along] : side === "east" ? [width - depthOffset, along] : side === "north" ? [along, depthOffset] : [along, depth - depthOffset];
}

export function buildShopInterior(plan, data, interior, solid, collision) {
  const { width: w, depth: d } = plan, { kind } = data;
  const dark = new THREE.MeshStandardMaterial({ color: "#303234", metalness: 0.38, roughness: 0.46 });
  const wood = new THREE.MeshStandardMaterial({ color: plan.counter, roughness: 0.62 });
  const top = new THREE.MeshStandardMaterial({ color: "#c6c3b8", roughness: 0.32 });
  const upholstery = new THREE.MeshStandardMaterial({ color: plan.accent, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: "#e7e4dc", roughness: 0.76 });
  const boxW = (name, size, position, material, radius) => box(interior, name, size, position, material, radius);
  const block = (name, x, z, sx, sz, y = 0.6) => collision.push({ name, x, z, hx: sx / 2, hz: sz / 2 });
  // Keep the service counter on the far side from the entry so the player
  // steps into a clear circulation bay instead of spawning against cabinetry.
  const counterX = plan.side === "east" ? 2.2 : w - 2.2, counterZ = d / 2;
  boxW(`${kind} service counter`, [0.82, 1.04, kind === "market" ? 5.2 : 4.2], [counterX, 0.52, counterZ], wood, 0.055);
  boxW(`${kind} stone counter surface`, [0.96, 0.09, kind === "market" ? 5.35 : 4.35], [counterX, 1.08, counterZ], top, 0.035);
  block("service-counter", counterX, counterZ, 0.98, kind === "market" ? 5.35 : 4.35);

  if (kind === "cafe") {
    boxW("Café back bar", [1.15, 2.05, 5.1], [w - 0.58, 1.02, counterZ], wood, 0.04);
    boxW("Coffee grinder base", [0.44, 0.35, 0.5], [w - 1.15, 1.27, counterZ - 1.25], dark, 0.04);
    boxW("Two-group espresso machine", [0.62, 0.52, 0.72], [w - 1.17, 1.52, counterZ - 0.12], dark, 0.05);
    for (let index = 0; index < 3; index++) boxW("Pastry display glass", [0.75, 0.48, 0.7], [w - 1.17, 1.35, counterZ + 1.1 + index * 0.82], new THREE.MeshPhysicalMaterial({ color: "#d6e7e5", roughness: 0.14, transparent: true, opacity: 0.36, side: THREE.DoubleSide }), 0.02);
    for (const [x, z] of [[4.2, 3.1], [8.6, 4.1], [4.2, d - 3.1], [8.6, d - 3.1]]) {
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.56, 0.075, 28), wood); table.name = "Round café bistro table"; table.position.set(x, 0.78, z); interior.add(table);
      for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const chair = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.06, 20), upholstery); chair.name = "Upholstered café chair"; chair.position.set(x + Math.cos(angle) * 0.93, 0.48, z + Math.sin(angle) * 0.93); interior.add(chair);
        const back = boxW("Café chair curved back", [0.1, 0.55, 0.46], [x + Math.cos(angle) * 1.13, 0.78, z + Math.sin(angle) * 1.13], upholstery, 0.045); back.rotation.y = -angle;
      }
    }
    boxW("Café lounge banquette", [0.8, 0.86, 3.8], [2.0, 0.43, d - 3.0], upholstery, 0.14);
  } else if (kind === "restaurant") {
    const tablePositions = data.id === "bistro-praca" ? [[3.8, 3.0], [7.6, 3.0], [3.8, d - 3], [7.6, d - 3]] : [[3.5, 3.3], [7.2, 3.3], [10.2, 3.3], [3.5, d - 3.3], [7.2, d - 3.3], [10.2, d - 3.3]];
    for (const [x, z] of tablePositions) {
      boxW("Restaurant walnut dining table", [1.45, 0.08, 1.05], [x, 0.78, z], wood, 0.09);
      for (const dx of [-0.48, 0.48]) for (const dz of [-0.34, 0.34]) {
        boxW("Restaurant dining chair seat", [0.46, 0.08, 0.44], [x + dx, 0.47, z + dz], upholstery, 0.07);
        boxW("Restaurant dining chair back", [0.44, 0.58, 0.08], [x + dx, 0.76, z + dz + 0.19], upholstery, 0.05);
      }
    }
    const kitchenZ = d - 2.0;
    boxW("Restaurant pass counter", [w - 5.4, 0.95, 0.85], [(w - 5.4) / 2 + 1.2, 0.48, kitchenZ], dark, 0.035);
    boxW("Commercial range", [1.25, 0.95, 0.72], [w - 4.0, 0.48, kitchenZ], dark, 0.025);
    boxW("Stainless extraction hood", [1.8, 0.6, 0.95], [w - 4.0, 2.55, kitchenZ], dark, 0.04);
    for (let index = 0; index < 4; index++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 7, 20), dark); ring.rotation.x = Math.PI / 2; ring.position.set(w - 4.35 + (index % 2) * 0.65, 0.99, kitchenZ - 0.18 + Math.floor(index / 2) * 0.36); interior.add(ring); }
    for (let index = 0; index < 4; index++) boxW("Kitchen prep station", [1.2, 0.91, 0.72], [3.0 + index * 1.45, 0.45, d - 0.62], index % 2 ? top : white, 0.025);
  } else if (kind === "bookshop") {
    for (const x of [3.6, 6.2, 8.8, 11.4]) {
      boxW("Bookshop double-sided bookcase", [0.42, 2.15, d - 5.2], [x, 1.075, d / 2], wood, 0.035);
      for (let level = 0; level < 5; level++) {
        boxW("Bookcase oak shelf", [0.58, 0.065, d - 5.1], [x, 0.35 + level * 0.4, d / 2], top, 0.012);
        for (let item = 0; item < 13; item++) {
          const book = boxW("Individually bound book", [0.14, 0.29, 0.035], [x - 0.06, 0.53 + level * 0.4, 2.8 + item * 0.78], new THREE.MeshStandardMaterial({ color: ["#815847", "#566d68", "#b18a5b", "#5d6178"][item % 4], roughness: 0.88 }), 0.008);
          book.rotation.z = (item % 3 - 1) * 0.035;
        }
      }
    }
    boxW("Bookshop display table", [2.2, 0.82, 1.45], [4.4, 0.41, 3.0], wood, 0.06);
    boxW("Reading nook seat", [1.0, 0.72, 2.4], [2.0, 0.36, d - 2.0], upholstery, 0.13);
    const lamp = new THREE.PointLight("#ffe4b9", 0.55, 8, 2); lamp.position.set(2.5, 2.1, d - 2.0); lamp.userData.shopLight = true; interior.add(lamp);
    block("bookcase-1", 3.6, d / 2, 0.6, d - 5.1); block("bookcase-2", 6.2, d / 2, 0.6, d - 5.1); block("bookcase-3", 8.8, d / 2, 0.6, d - 5.1); block("bookcase-4", 11.4, d / 2, 0.6, d - 5.1);
  } else if (kind === "market" || kind === "pharmacy") {
    const shelfCount = kind === "market" ? 4 : 3, baseX = kind === "market" ? 3.6 : 4.2;
    for (let aisle = 0; aisle < shelfCount; aisle++) {
      const x = baseX + aisle * 2.25;
      boxW(`${kind} gondola base`, [0.88, 1.42, d - 5.0], [x, 0.71, d / 2], kind === "market" ? dark : white, 0.035);
      for (let level = 0; level < 4; level++) boxW(`${kind} shelf edge`, [0.96, 0.05, d - 4.85], [x, 0.34 + level * 0.34, d / 2], top, 0.015);
      const productColor = kind === "market" ? ["#bd7353", "#89a56a", "#c5a35e", "#738b9c"] : ["#e3dfd5", "#8ca8a2", "#d2ad68", "#7893a0"];
      for (let side = -1; side <= 1; side += 2) for (let item = 0; item < 7; item++) {
        const product = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10), new THREE.MeshStandardMaterial({ color: productColor[item % productColor.length], roughness: 0.76 }));
        product.name = kind === "market" ? "Packaged grocery item" : "Pharmacy product carton"; product.position.set(x + side * 0.17, 0.5 + (item % 4) * 0.34, 3.3 + item * 1.35); interior.add(product);
      }
      block(`${kind}-aisle-${aisle}`, x, d / 2, 1.0, d - 4.9);
    }
    const cooler = boxW(kind === "market" ? "Refrigerated grocery cases" : "Pharmacy vaccine refrigerator", [1.0, 2.05, d - 5.0], [w - 1.25, 1.03, d / 2], new THREE.MeshPhysicalMaterial({ color: "#d8e5e4", roughness: 0.18, metalness: 0.08, transparent: true, opacity: 0.64, side: THREE.DoubleSide }), 0.04);
    cooler.material.depthWrite = false;
    for (let z = 3.2; z < d - 2.5; z += 1.2) boxW("Cooler vertical door stile", [0.07, 2.0, 0.07], [w - 1.25, 1.02, z], dark, 0.018);
    if (kind === "market") {
      for (let index = 0; index < 3; index++) { const basket = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: ["#b86c4d", "#7d955c", "#d1a04f"][index], roughness: 0.84 })); basket.name = "Fresh produce display"; basket.scale.set(1, 0.55, 0.72); basket.position.set(2.4 + index * 1.0, 0.86, d - 2.25); interior.add(basket); }
      boxW("Twin grocery checkout", [1.0, 1.08, 3.0], [w - 3.4, 0.54, 3.1], white, 0.04);
    } else {
      boxW("Pharmacy consultation privacy screen", [0.08, 1.8, 1.5], [w - 3.35, 0.9, d - 3.0], white, 0.025);
      boxW("Pharmacy illuminated cross", [0.12, 0.72, 0.72], [w - 0.16, 2.8, d / 2], new THREE.MeshStandardMaterial({ color: "#d8f0df", emissive: "#4dbb79", emissiveIntensity: 0.75 }), 0.025);
    }
  } else if (kind === "gym") {
    // Mirrors are uninterrupted polished panels along one long side.
    for (let index = 0; index < 4; index++) {
      boxW("Gym wall mirror", [0.045, 2.25, 3.0], [1.0, 1.55, 2.25 + index * 3.1], new THREE.MeshPhysicalMaterial({ color: "#c5d1d0", roughness: 0.12, metalness: 0.52, clearcoat: 1, side: THREE.DoubleSide }), 0.01);
      boxW("Gym mirror slim mullion", [0.07, 2.3, 0.045], [1.0, 1.55, 3.77 + index * 3.1], dark, 0.01);
    }
    for (let index = 0; index < 4; index++) {
      const x = 3.5 + (index % 2) * 2.5, z = 3.4 + Math.floor(index / 2) * 4.2;
      boxW("Strength bench padded seat", [0.6, 0.16, 1.7], [x, 0.69, z], upholstery, 0.06);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 12), dark); bar.rotation.z = Math.PI / 2; bar.position.set(x, 1.72, z); interior.add(bar);
      for (const dx of [-0.82, 0.82]) { const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 20), dark); plate.rotation.z = Math.PI / 2; plate.position.set(x + dx, 1.72, z); interior.add(plate); }
      block(`strength bench ${index}`, x, z, 1.2, 2.0);
    }
    for (let index = 0; index < 3; index++) {
      const x = 8.8 + index * 2.0, z = d - 3.6;
      boxW("Treadmill running deck", [0.78, 0.14, 2.3], [x, 0.68, z], dark, 0.06);
      boxW("Treadmill console", [0.72, 0.52, 0.08], [x, 1.42, z - 1.05], dark, 0.035);
      for (const dx of [-0.34, 0.34]) { const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.0, 10), dark); rail.position.set(x + dx, 1.12, z - 0.75); interior.add(rail); }
      block(`treadmill ${index}`, x, z, 0.9, 2.5);
    }
    for (let index = 0; index < 8; index++) { const dumbbell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.52, 12), index % 2 ? dark : new THREE.MeshStandardMaterial({ color: "#53595a", metalness: 0.72, roughness: 0.28 })); dumbbell.rotation.z = Math.PI / 2; dumbbell.position.set(w - 2.0, 0.36 + Math.floor(index / 4) * 0.42, 3.8 + (index % 4) * 0.9); interior.add(dumbbell); }
  }

  // Ceiling fixtures are type-specific and kept inside the cutaway shell.
  const lightCount = kind === "gym" ? 5 : kind === "market" ? 4 : 3;
  for (let index = 0; index < lightCount; index++) {
    const x = 3 + (index % 3) * 4, z = 3 + Math.floor(index / 3) * (d - 6);
    const light = new THREE.PointLight(kind === "cafe" || kind === "restaurant" ? "#ffdfb4" : "#edf3ed", kind === "gym" ? 0.72 : 0.55, 9, 2);
    light.name = `${kind} interior fixture`; light.position.set(x, plan.wallHeight - 0.45, z); light.userData.shopLight = true; light.visible = false; interior.add(light);
    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.14, 20), new THREE.MeshStandardMaterial({ color: "#e9e2d4", emissive: kind === "cafe" || kind === "restaurant" ? "#ffcf91" : "#dfe9e2", emissiveIntensity: 0.9, roughness: 0.42 }));
    fixture.name = `${kind} architectural ceiling light`; fixture.position.set(x, plan.wallHeight - 0.16, z); interior.add(fixture);
  }
}

export async function createCommercialBuilding(data, scene) {
  const plan = shopPlan(data), origin = { x: data.x * CELL, z: data.z * CELL };
  const group = new THREE.Group(); group.name = `commercial-building-${data.id}`; group.position.set(origin.x, 0, origin.z); scene.add(group);
  const exterior = new THREE.Group(); exterior.name = `commercial-exterior-${data.id}`; group.add(exterior);
  const roof = new THREE.Group(); roof.name = `commercial-roof-${data.id}`; group.add(roof);
  const interior = new THREE.Group(); interior.name = `commercial-interior-${data.id}`; interior.visible = false; group.add(interior);
  const exteriorMaterial = await materials(plan.finish);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(plan.width - 0.4, 0.12, plan.depth - 0.4), new THREE.MeshStandardMaterial({ color: data.kind === "gym" ? "#636966" : data.kind === "pharmacy" ? "#dddcd5" : data.kind === "restaurant" ? "#937a61" : "#a28b70", roughness: 0.75 }));
  floor.name = `${data.kind} finished concrete floor`; floor.position.set(plan.width / 2, 0.02, plan.depth / 2); floor.receiveShadow = true; interior.add(floor);
  const wallHeight = plan.wallHeight, wallThickness = 0.22, doorWidth = 1.08, doorHeight = 2.2;
  const openingsBySide = { west: [], east: [], north: [], south: [] };
  openingsBySide[plan.side].push({ id: "main-entry", kind: "door", along: plan.entryAlong, width: doorWidth, bottom: 0, height: doorHeight });
  const storefront = plan.side;
  const frontageLength = plan.vertical ? plan.depth : plan.width;
  const windowBottom = data.kind === "pharmacy" ? 0.55 : 0.62, windowHeight = data.kind === "gym" ? 2.55 : 2.0;
  for (const side of ["west", "east", "north", "south"]) {
    const vertical = side === "west" || side === "east", length = vertical ? plan.depth : plan.width;
    const sideOpenings = openingsBySide[side];
    const windowSize = data.kind === "gym" ? 2.7 : data.kind === "market" ? 2.7 : 2.45;
    const windows = side === storefront ? [length * 0.23, length * 0.77] : side === "north" || side === "south" ? [length * 0.28, length * 0.72] : [length * 0.5];
    for (const along of windows) {
      if (side === storefront && Math.abs(along - plan.entryAlong) < doorWidth / 2 + windowSize / 2 + 0.5) continue;
      sideOpenings.push({ id: `${side}-display-${Math.round(along)}`, kind: "window", along, width: windowSize, bottom: windowBottom, height: windowHeight });
    }
    const from = side === "west" ? [0, 0] : side === "east" ? [plan.width, 0] : side === "north" ? [0, plan.depth] : [0, 0];
    const to = side === "west" ? [0, plan.depth] : side === "east" ? [plan.width, plan.depth] : side === "north" ? [plan.width, plan.depth] : [plan.width, 0];
    const dx = to[0] - from[0], dz = to[1] - from[1], yaw = -Math.atan2(dz, dx);
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(openingShape(length, wallHeight, sideOpenings), { depth: wallThickness, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.01, bevelThickness: 0.01 }), exteriorMaterial);
    mesh.name = `${data.kind} structural wall ${side}`; mesh.geometry.translate(0, 0, -wallThickness / 2); mesh.position.set(from[0], 0, from[1]); mesh.rotation.y = yaw; mesh.castShadow = true; mesh.receiveShadow = true; exterior.add(mesh);
    for (const opening of sideOpenings.filter((item) => item.kind === "window")) {
      const alongStart = opening.along - opening.width / 2, px = from[0] + dx * alongStart / length, pz = from[1] + dz * alongStart / length;
      const centerX = from[0] + dx * opening.along / length, centerZ = from[1] + dz * opening.along / length;
      const trim = new THREE.MeshStandardMaterial({ color: plan.trim, roughness: 0.4, metalness: 0.34 });
      box(exterior, "Anodized storefront window jamb", [0.085, opening.height + 0.12, 0.24], [px, opening.bottom + opening.height / 2, pz], trim, 0.018).rotation.y = yaw;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(opening.width - 0.18, opening.height - 0.12), new THREE.MeshPhysicalMaterial({ color: plan.glass, roughness: 0.15, metalness: 0.12, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }));
      glass.name = `${data.kind} display glazing`; glass.position.set(centerX, opening.bottom + opening.height / 2, centerZ); glass.rotation.y = yaw; exterior.add(glass);
    }
  }

  const library = libraryPromise ||= componentLoader.loadAsync("/assets/world/residential/architecture-components.glb").then((gltf) => gltf.scene);
  const doorSource = (await library).getObjectByName("Door_Exterior_Contemporary_01");
  const entryWall = openingsBySide[plan.side].find((opening) => opening.kind === "door");
  const entryPoint = orientPoint(plan, entryWall.along, 0);
  const doorGroup = new THREE.Group(); doorGroup.name = `Hinge pivot ${data.id}`; doorGroup.position.set(entryPoint[0] + (plan.side === "west" ? 0.02 : plan.side === "east" ? -0.02 : 0), 0, entryPoint[1] + (plan.side === "north" ? 0.02 : plan.side === "south" ? -0.02 : 0));
  const door = doorSource.clone(true); doorGroup.add(door); doorGroup.rotation.y = plan.side === "west" ? -Math.PI / 2 : plan.side === "east" ? Math.PI / 2 : plan.side === "north" ? 0 : Math.PI; exterior.add(doorGroup);
  const doorFrame = (await library).getObjectByName("Door_Exterior_Contemporary_01_Frame");
  if (doorFrame) { const frame = doorFrame.clone(true); frame.position.copy(doorGroup.position); frame.rotation.y = doorGroup.rotation.y; exterior.add(frame); }

  const extName = data.sign || plan.name;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(plan.width * 0.72, 9.5), 0.8), canvasSign(extName, plan.accent, plan.trim));
  const signPosition = orientPoint(plan, plan.entryAlong, 0.18); sign.position.set(signPosition[0], wallHeight - 0.72, signPosition[1]); sign.rotation.y = plan.side === "west" ? Math.PI / 2 : plan.side === "east" ? -Math.PI / 2 : plan.side === "north" ? Math.PI : 0; exterior.add(sign);
  const awningMat = new THREE.MeshStandardMaterial({ color: plan.accent, roughness: 0.7 });
  if (["cafe", "pharmacy", "market"].includes(data.kind)) {
    const p = orientPoint(plan, plan.entryAlong, 0.95);
    const awning = box(exterior, `${data.kind} bespoke entrance canopy`, plan.vertical ? [1.9, 0.16, 2.8] : [2.8, 0.16, 1.9], [p[0] + (plan.vertical ? (plan.side === "west" ? -0.55 : 0.55) : 0), wallHeight - 0.18, p[1] + (plan.vertical ? 0 : (plan.side === "north" ? -0.55 : 0.55))], awningMat, 0.04);
    awning.castShadow = true;
  }
  if (data.kind === "gym") {
    for (let index = 0; index < 14; index++) box(exterior, "Gym ventilated metal louver", [0.12, 0.07, plan.depth * 0.62], [plan.width - 0.08, 1.2 + index * 0.14, plan.depth / 2], new THREE.MeshStandardMaterial({ color: index % 2 ? "#374244" : "#697273", metalness: 0.52, roughness: 0.5 }), 0.02);
  }
  if (data.kind === "bookshop") {
    for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, wallHeight, 12), new THREE.MeshStandardMaterial({ color: "#b7a48b", roughness: 0.8 }));
      column.name = "Bookshop carved entrance pier"; column.position.set(plan.vertical ? 0.12 : plan.width / 2 + (sideIndex ? 1 : -1) * 2.9, wallHeight / 2, plan.vertical ? plan.entryAlong + (sideIndex ? 1 : -1) * 2.9 : 0.12); exterior.add(column);
    }
  }

  const colliders = [];
  buildShopInterior(plan, data, interior, wallHeight, colliders);
  const roofMat = new THREE.MeshStandardMaterial({ color: data.kind === "gym" ? "#394447" : data.kind === "restaurant" ? "#4a4640" : "#4c5554", roughness: 0.62, metalness: 0.12 });
  if (plan.roof === "pitched") {
    const span = plan.width / 2, pitch = 0.34;
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(span * 1.1, 0.22, plan.depth + 0.5), roofMat); panel.position.set(plan.width / 2 + side * span / 2, wallHeight + Math.tan(pitch) * span / 2, plan.depth / 2); panel.rotation.z = -side * pitch; roof.add(panel);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, plan.depth + 0.4, 12), new THREE.MeshStandardMaterial({ color: plan.trim, metalness: 0.42, roughness: 0.34 })); ridge.rotation.x = Math.PI / 2; ridge.position.set(plan.width / 2, wallHeight + Math.tan(pitch) * span, plan.depth / 2); roof.add(ridge);
  } else {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(plan.width + 0.42, 0.28, plan.depth + 0.42), roofMat); slab.name = `${data.kind} roof slab`; slab.position.set(plan.width / 2, wallHeight + 0.14, plan.depth / 2); roof.add(slab);
    for (const [size, pos] of [[[plan.width + 0.4, 0.42, 0.17], [plan.width / 2, wallHeight + 0.43, 0]], [[plan.width + 0.4, 0.42, 0.17], [plan.width / 2, wallHeight + 0.43, plan.depth]], [[0.17, 0.42, plan.depth], [0, wallHeight + 0.43, plan.depth / 2]], [[0.17, 0.42, plan.depth], [plan.width, wallHeight + 0.43, plan.depth / 2]]]) box(roof, `${data.kind} parapet`, size, pos, roofMat, 0.025);
  }

  const blockStart = doorGroup.position;
  return {
    id: data.id, data, plan, group, exterior, roof, interior, doorGroup, colliders,
    doorPosition: { x: origin.x + blockStart.x, z: origin.z + blockStart.z, side: plan.side },
    toggleDoor(open = !doorGroup.userData.open) { doorGroup.userData.open = open; doorGroup.rotation.y += open ? -Math.PI / 2 : Math.PI / 2; return open; },
    getDistance(x, z) { return Math.hypot(x - origin.x - blockStart.x, z - origin.z - blockStart.z); },
    isInside(x, z) { const lx = x - origin.x, lz = z - origin.z; return lx > 0 && lx < plan.width && lz > 0 && lz < plan.depth; },
    enter() { this.toggleDoor(true); },
    exit() { this.toggleDoor(false); interior.visible = false; roof.visible = true; },
    isBlocked(x, z, radius = 0.35) {
      const lx = x - origin.x, lz = z - origin.z;
      const boundaries = [
        { side: "west", distance: Math.abs(lx), along: lz, length: plan.depth },
        { side: "east", distance: Math.abs(lx - plan.width), along: lz, length: plan.depth },
        { side: "north", distance: Math.abs(lz - plan.depth), along: lx, length: plan.width },
        { side: "south", distance: Math.abs(lz), along: lx, length: plan.width },
      ];
      for (const wall of boundaries) {
        if (wall.along < -radius || wall.along > wall.length + radius || wall.distance > 0.11 + radius) continue;
        const opening = wall.side === plan.side && Math.abs(wall.along - entryWall.along) < doorWidth / 2 + radius;
        if (!opening || !doorGroup.userData.open) return true;
      }
      return colliders.some((item) => Math.abs(lx - item.x) < item.hx + radius && Math.abs(lz - item.z) < item.hz + radius);
    },
  };
}
