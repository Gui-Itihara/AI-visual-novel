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
const item = (name, x, z, w, d, h, color, actions, kind, use) => ({ name, x, z, w, d, h, color, actions, kind, use });
const P = Math.PI;
const use = (ax, az, yaw, posture = "stand", pose = null, x = ax, z = az, height = 0, extra = {}) => ({ approach: { x: ax, z: az }, anchor: { x, z }, yaw, posture, pose, height, reach: .35, ...extra });
export const LAB_OBJECTS = [
  item("Cama", 3, 2, 2, 2.4, .55, "#7d8fc4", ["sleep", "rest"], "home", use(4.6, 2.6, 0, "lie", null, 3, 2.9, .62)),
  item("Chuveiro", 8, 1.5, 1, 1, 2, "#9fd3d6", ["shower"], "home", use(8, 2.6, P, "stand", "wash")),
  item("Fogão", 12, 1.3, 1.6, .8, .95, "#cfd3d6", ["cook"], "home", use(12, 2.3, P, "stand", "cook")),
  item("Mesa da cozinha", 16.5, 3, 1.6, 1, .75, "#a9774e", ["eat"], "cafe", use(16.5, 5, P, "sit", "eat", 16.5, 4.1, .45, { chair: true })),
  item("Sofá", 3, 10, 2.6, 1, .45, "#c4695a", ["rest"], "home", use(3, 11.3, 0, "sit", null, 3, 10.1, .45, { key: "sofa", back: true })),
  item("Televisão", 3, 12.7, 1.6, .3, 1.3, "#1d2026", ["watch_tv"], "home", use(3, 11.3, 0, "sit", "watch", 3, 10.1, .45, { key: "sofa" })),
  item("Computador", 26, 2, 1.6, .8, .75, "#4b5563", ["computer"], "home", use(26, 4.2, P, "sit", "type", 26, 2.95, .45, { chair: true })),
  item("Estante", 31, 1.2, 2.4, .5, 1.9, "#8b5e3c", ["read"], "bookshop", use(31, 2.1, P, "stand", "read")),
  item("Academia", 39, 3, 2.4, 1.2, .9, "#3f7a5c", ["exercise"], "gym", use(39, 4.4, P, "stand", "exercise")),
  item("Mesa de convivência", 29, 10, 1.8, 1.8, .75, "#d9a441", ["eat", "social"], "cafe", use(29, 12.6, P, "sit", "eat", 29, 11.35, .45, { chair: true })),
  item("Cadeira", 24, 10, .5, .5, .45, "#8a5a36", ["rest"], "home", use(24, 11, 0, "sit", null, 24, 10, .45, { back: true })),
  item("Banco", 37, 10, 2.2, .6, .45, "#70543d", ["relax", "social"], "park", use(37, 11, 0, "sit", null, 37, 10.05, .45, { back: true })),
  item("Mirante", 38, 22, .4, .4, 1.1, "#b9b6ac", ["observe"], "view", use(38, 22.9, P)),
];
export const LAB_SPAWN = { x: 21, z: 16 };

export const labChairs = () => LAB_OBJECTS.filter((o) => o.use.chair).map((o) => ({ ...o.use.anchor, w: .5, d: .5, yaw: o.use.yaw }));
export const labBoxes = () => [...LAB_WALLS, ...LAB_OBJECTS, ...labChairs()];
// Grade de 0,25 m: com 0,5 m, vãos de 1 m ficavam sem nenhuma célula livre.
export const labNavigationOptions = () => ({ layout: LAB_LAYOUT, tile: LAB_TILE, res: .25, circles: LAB_TREES, boxes: labBoxes() });
export function labDestinations(nav) {
  const used = LAB_OBJECTS.map((o, i) => ({ ...o.use.approach, kind: ["home", "view", "park"].includes(o.kind) ? o.kind : "place", buildingKind: o.kind, buildingId: `lab-${i}`, slotId: `lab-${i}`, name: o.name, actions: o.actions, use: o.use }));
  const spots = [[30, 24], [20, 26]].map(([x, z], i) => ({ x, z, kind: "explore", buildingId: `lab-spot-${i}`, slotId: `lab-spot-${i}`, name: "área livre", use: use(x, z, 0) })).filter((d) => nav.isFree(d.x, d.z));
  return [...used, ...spots];
}
