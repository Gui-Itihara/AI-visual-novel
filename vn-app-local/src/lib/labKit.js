// Peças do mundo do jogo montadas para o laboratório: os mesmos construtores e modelos.
import * as THREE from "three";
import { addBathroom, addKitchen, addInteriorDetails, addPlant, componentLibrary, furnitureTemplate, loadPbr, placeFurniture } from "./residentialHouseBuilder.js";
import { buildShopInterior } from "./commercialBuildingBuilder.js";
import { createParkBench } from "./parkBench.js";

const built = (fn) => { const g = new THREE.Group(); fn(g); return g; };
// Copia só as malhas escolhidas e recentraliza no chão do laboratório.
function pick(source, keep, [cx, cz] = [0, 0]) {
  const out = new THREE.Group();
  for (const child of [...source.children]) if (child.isMesh && keep(child, child.position)) {
    child.position.x -= cx; child.position.z -= cz; child.castShadow = true; child.receiveShadow = true; out.add(child);
  }
  return out;
}
const near = (x, z, rx, rz) => (_, p) => Math.abs(p.x - x) <= rx && Math.abs(p.z - z) <= rz;
function grounded(object, width) {
  const holder = new THREE.Group(); object.position.set(0, 0, 0); holder.add(object);
  if (width) object.scale.x *= width / new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).x;
  const box = new THREE.Box3().setFromObject(object), c = box.getCenter(new THREE.Vector3());
  object.position.set(-c.x, -box.min.y, -c.z);
  object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return holder;
}
const leg = (parent, x, z, height, radius = 0.035) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10), new THREE.MeshStandardMaterial({ color: "#3d4244", metalness: 0.7, roughness: 0.35 }));
  m.position.set(x, height / 2, z); m.castShadow = true; parent.add(m);
};

const furniture = async (asset, size, rotation = 0) => placeFurniture(await furnitureTemplate(asset), { size, position: [0, 0, 0], rotation });
const shop = (kind, width, depth) => built((g) => buildShopInterior({ width, depth, side: "west", counter: "#75503a", accent: "#a96c42" }, { kind }, g, [], []));
const interior = () => built((g) => addInteriorDetails(g, { furniture: [{ id: "bed-frame", position: [11.1, 0, 10.45] }] }, []));

// Cada entrada devolve um grupo com a origem no chão, no centro da peça.
export const PROPS = {
  async bed() {
    const g = pick(interior(), (m) => /headboard|Mattress|duvet|sleeping pillow/.test(m.name), [11.1, 10.45]);
    const frame = await furniture("old_bed_frame", [2.1, 1.75, 2.55], Math.PI);
    frame.scale.x *= 1.6; g.add(frame);
    g.rotation.y = Math.PI; return g;
  },
  nightstand: async () => pick(interior(), near(9.32, 11.8, 0.4, 0.4), [9.32, 11.8]),
  wardrobe: async () => pick(interior(), near(13, 10.25, 0.65, 0.95), [13, 10.25]),
  television: async () => { const g = pick(interior(), near(7.86, 3.45, 0.45, 1.45), [7.86, 3.45]); g.rotation.y = -Math.PI / 2; return g; },
  rug: async () => pick(interior(), (m) => /rug/i.test(m.name), [5.18, 3.45]),
  plant: async () => built((g) => addPlant(g, 0, 0, 0.9)),
  sofa: () => furniture("sofa_02", [2.2, 1, 1]),
  armchair: () => furniture("modern_arm_chair_01", [0.95, 1.18, 0.9]),
  coffeeTable: () => furniture("CoffeeTable_01", [1.3, 0.45, 0.85]),
  async diningTable() { const g = await furniture("CoffeeTable_01", [3, 0.75, 2]); return g; },
  async desk() {
    const g = new THREE.Group(), table = await furniture("CoffeeTable_01", [3, 0.75, 2]);
    table.scale.x *= 0.83; table.scale.z *= 0.62; g.add(table);
    const monitor = pick(interior(), (m) => /television bezel|Television glass/i.test(m.name), [7.93, 3.45]);
    monitor.scale.setScalar(0.45); monitor.rotation.y = -Math.PI / 2; monitor.position.set(0, 0.8 - 1.13 * 0.45 + 0.04, -0.2); g.add(monitor);
    leg(g, 0, -0.2, 0.82, 0.025);
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 0.18), new THREE.MeshStandardMaterial({ color: "#25292c", roughness: 0.6 }));
    keyboard.position.set(0, 0.765, 0.2); g.add(keyboard); return g;
  },
  // Coordenadas absolutas do laboratório.
  async kitchen() {
    const source = built((g) => addKitchen(g, { kitchen: { runStart: [10.3, 1], runLength: 5, sinkX: 13.6, cooktopX: 12, refrigeratorX: 15.9, island: [0, 100] } }));
    for (const m of source.children) {
      if (/Upper|under-cabinet/i.test(m.name)) m.position.z -= 0.56;
      if (/refrigerator/i.test(m.name)) m.position.z += 1.48;
      if (/faucet/i.test(m.name)) m.position.z = 2 - m.position.z;
    }
    return pick(source, (_, p) => p.z < 50);
  },
  async shower() {
    const source = built((g) => addBathroom(g, { bathroomFixtures: { vanity: [0, 100], toilet: [0, 100], shower: [0, 0] } }, new THREE.MeshStandardMaterial(), []));
    return pick(source, (m, p) => p.z < 50 && !/tile field/.test(m.name));
  },
  async bookcase() {
    const source = shop("bookshop", 14, 8);
    for (const m of source.children) if (/book$/i.test(m.name)) { m.position.x -= 0.18; m.scale.z = 5; }
    const g = pick(source, near(3.6, 4, 0.5, 1.5), [3.6, 4]); g.rotation.y = Math.PI / 2; return g;
  },
  async weights() { const g = pick(shop("gym", 12, 14), near(3.5, 3.4, 1.2, 0.95), [3.5, 3.4]); for (const z of [-0.65, 0.65]) leg(g, 0, z, 0.63, 0.05); for (const x of [-0.45, 0.45]) leg(g, x, 0, 1.72); return g; },
  async treadmill() { const g = pick(shop("gym", 12, 14), near(8.8, 10.4, 0.6, 1.3), [8.8, 10.4]); for (const z of [-0.9, 0.9]) for (const x of [-0.3, 0.3]) leg(g, x, z, 0.62); return g; },
  async cafeSet() {
    const g = pick(shop("cafe", 12, 10), near(4.2, 3.1, 1.25, 1.25), [4.2, 3.1]);
    leg(g, 0, 0, 0.75, 0.08); for (const [x, z] of [[0.93, 0], [-0.93, 0], [0, 0.93], [0, -0.93]]) leg(g, x, z, 0.46); return g;
  },
  async bench() { const m = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.77 }); return built((g) => createParkBench(g, { x: 0, z: 0, y: 0 }, m("#70543d"), m("#35393b"))); },
  railing: async () => grounded((await componentLibrary()).getObjectByName("Balcony_Railing_Modern_01").clone(true), 3),
};

export const doorFrame = async (width) => grounded((await componentLibrary()).getObjectByName("Door_Interior_Contemporary_01_Frame").clone(true), width);

export async function labSurfaces() {
  const [wall, floor] = await Promise.all([loadPbr("beige_wall_001", 2), loadPbr("brown_planks_03", 7)]);
  return { wall: new THREE.MeshStandardMaterial({ ...wall, roughness: 0.85 }), floor: new THREE.MeshStandardMaterial({ ...floor, roughness: 0.72 }) };
}
