// Dados do Laboratório de Simulação (sem three.js, testável no Node).
export const LAB_TILE = 2;
const COLS = 22, ROWS = 18;
// g grama · s calçada/piso · r rua
export const LAB_LAYOUT = Array.from({ length: ROWS }, (_, r) =>
  Array.from({ length: COLS }, (_, c) => (r >= 15 && r <= 16 ? "r" : r === 14 || r === 17 || c === 10 || c === 11 || r === 7 || (c < 10 && r < 7) || (c > 11 && r < 7) ? "s" : "g")).join(""));

const wall = (x, z, w, d) => ({ x, z, w, d, h: 1.1, color: "#e8e4da" });
export const LAB_WALLS = [
  // Residência (porta em z=14)
  wall(10, .5, 19, .2), wall(.5, 7, .2, 13), wall(4, 13.5, 7, .2), wall(14.5, 13.5, 10, .2),
  wall(9.5, 3, .2, 5), wall(9.5, 11, .2, 5), wall(2.5, 7, 4, .2), wall(7.5, 7, 4, .2),
  // Corredor largo (2,4 m) e estreito (1,1 m)
  wall(3, 18.5, 5, .2), wall(3, 21, 5, .2), wall(3, 23, 5, .2), wall(3, 24.1, 5, .2),
  // Slalom
  wall(15, 20, .3, 4), wall(17.5, 23, .3, 4),
];
export const LAB_TREES = [[13, 17], [19, 18], [2, 27], [8, 27], [41, 25], [34, 27]].map(([x, z]) => ({ x, z, r: .35 }));
export const LAB_RAMP = { x0: 23, x1: 33, z0: 17, z1: 21, height: .6 };
export function labHeightAt(x, z) {
  const { x0, x1, z0, z1, height } = LAB_RAMP;
  if (x < x0 || x > x1 || z < z0 || z > z1) return 0;
  return height * Math.min(1, (x - x0) / 3, (x1 - x) / 3);
}

// Cada objeto diz o que permite e como é usado: aproximação, âncora do corpo, direção, postura e pose.
// "model" é a peça do jogo (labKit); w/d são a pegada usada na colisão. A ordem define os ids.
const item = (name, model, x, z, w, d, h, color, actions, kind, use) => ({ name, model, x, z, w, d, h, color, actions, kind, use });
const P = Math.PI;
const use = (ax, az, yaw, posture = "stand", pose = null, x = ax, z = az, height = 0, extra = {}) => ({ approach: { x: ax, z: az }, anchor: { x, z }, yaw, posture, pose, height, reach: .35, ...extra });
export const LAB_OBJECTS = [
  item("Cama", "bed", 3, 2.15, 2, 2.55, .8, "#7d8fc4", ["sleep", "rest"], "home", use(4.65, 2.6, 0, "lie", null, 3, 3.15, .74)),
  item("Chuveiro", "shower", 8, 1.45, 1.55, 1.65, 2, "#9fd3d6", ["shower"], "home", use(8, 2.75, P, "stand", "wash", 8, 1.7)),
  item("Fogão", "kitchen", 13.35, 1.02, 6.1, .85, 1.1, "#cfd3d6", ["cook"], "home", use(12, 2.1, P, "stand", "cook")),
  item("Mesa da cozinha", "diningTable", 16.5, 3, 2.17, 1.38, .75, "#a9774e", ["eat"], "cafe", use(17.45, 4.1, P, "sit", "eat", 16.5, 4.05, .5, { chair: "armchair" })),
  item("Sofá", "sofa", 3, 10.1, 2.2, 1, .9, "#c4695a", ["rest"], "home", use(3, 11.25, 0, "sit", null, 3, 10.05, .5, { key: "sofa", back: true })),
  item("Televisão", "television", 3, 13, 2.8, .55, 2.4, "#1d2026", ["watch_tv"], "home", use(3, 11.25, 0, "sit", "watch", 3, 10.05, .5, { key: "sofa" })),
  item("Computador", "desk", 26, 2, 1.8, .85, 1.2, "#4b5563", ["computer"], "home", use(26.95, 3.05, P, "sit", "type", 26, 2.95, .5, { chair: "armchair" })),
  item("Estante", "bookcase", 31, 1.2, 2.9, .6, 2.1, "#8b5e3c", ["read"], "bookshop", use(31, 2.1, P, "stand", "read")),
  item("Academia", "weights", 39, 3, 2.3, 1.7, 1.9, "#3f7a5c", ["exercise"], "gym", use(39, 4.4, P, "stand", "exercise")),
  item("Mesa de convivência", "cafeSet", 29, 10, 1.15, 1.15, .8, "#d9a441", ["eat", "social"], "cafe", use(29.85, 11.1, P, "sit", "eat", 29, 10.93, .51, { chair: "included" })),
  item("Poltrona", "armchair", 24, 10, .75, .9, .95, "#8a5a36", ["rest"], "home", use(24, 11.1, 0, "sit", null, 24, 10.05, .5, { back: true })),
  item("Banco", "bench", 37, 10, 2.2, .6, 1.25, "#70543d", ["relax", "social"], "park", use(37, 11, 0, "sit", null, 37, 10.05, .54, { back: true })),
  item("Mirante", "railing", 38, 22, 3, .25, 1.1, "#b9b6ac", ["observe"], "view", use(38, 22.9, P)),
];
// Peças sem interação, mas sólidas quando têm w/d.
const decor = (model, x, z, w = 0, d = 0, yaw = 0) => ({ model, x, z, w, d, h: 1, yaw });
export const LAB_DECOR = [
  decor("nightstand", 1.2, .9, .72, .58), decor("nightstand", 4.8, .9, .72, .58), decor("wardrobe", 8.8, 4.6, 1.12, 1.85),
  decor("rug", 3, 10.9), decor("coffeeTable", 6.2, 9.4, 1.3, .85), decor("plant", 1.1, 12.7, .5, .5), decor("plant", 1.1, 7.8, .5, .5),
  decor("treadmill", 36.3, 3, .85, 2.35),
  { ...decor(null, 29, 9.07, .45, .45) }, { ...decor(null, 28.07, 10, .45, .45) }, { ...decor(null, 29.93, 10, .45, .45) },
];
export const LAB_DOORS = [{ x: 5, z: 7, width: 1, yaw: 0 }, { x: 8.5, z: 13.5, width: 2, yaw: 0 }, { x: 9.5, z: 7, width: 3, yaw: P / 2 }];
export const LAB_SPAWN = { x: 21, z: 16 };

export const labChairs = () => LAB_OBJECTS.filter((o) => o.use.chair).map((o) => ({ ...o.use.anchor, w: o.use.chair === "armchair" ? .7 : .45, d: o.use.chair === "armchair" ? .7 : .45, yaw: o.use.yaw, model: o.use.chair === "armchair" ? "armchair" : null }));
export const labBoxes = () => [...LAB_WALLS, ...LAB_OBJECTS, ...labChairs(), ...LAB_DECOR.filter((p) => p.w)];
export const labNavigationOptions = () => ({ layout: LAB_LAYOUT, tile: LAB_TILE, res: .25, circles: LAB_TREES, boxes: labBoxes() });
export function labDestinations(nav) {
  const used = LAB_OBJECTS.map((o, i) => ({ ...o.use.approach, kind: ["home", "view", "park"].includes(o.kind) ? o.kind : "place", buildingKind: o.kind, buildingId: `lab-${i}`, slotId: `lab-${i}`, name: o.name, actions: o.actions, use: o.use }));
  const spots = [[30, 24], [20, 26]].map(([x, z], i) => ({ x, z, kind: "explore", buildingId: `lab-spot-${i}`, slotId: `lab-spot-${i}`, name: "área livre", use: use(x, z, 0) })).filter((d) => nav.isFree(d.x, d.z));
  return [...used, ...spots];
}
