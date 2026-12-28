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

// item(nome, x, z, largura, fundo, altura, cor, ações, tipo): o ponto de uso fica à frente (+z).
const item = (name, x, z, w, d, h, color, actions, kind = "home") => ({ name, x, z, w, d, h, color, actions, kind });
export const LAB_OBJECTS = [
  item("Cama", 3, 2, 2, 2.4, .55, "#7d8fc4", ["sleep"]),
  item("Chuveiro", 8, 1.5, 1, 1, 2, "#9fd3d6", ["shower"]),
  item("Fogão", 12, 1.3, 1.6, .8, .95, "#cfd3d6", ["cook"]),
  item("Mesa da cozinha", 16.5, 3, 1.6, 1, .75, "#a9774e", ["eat"], "cafe"),
  item("Sofá", 3, 10, 2.6, 1, .7, "#c4695a", ["rest"]),
  item("Televisão", 7, 8.2, 1.6, .3, 1.3, "#1d2026", ["watch_tv"]),
  item("Computador", 26, 2, 1.6, .8, 1.1, "#4b5563", ["computer"]),
  item("Estante", 31, 1.2, 2.4, .5, 1.9, "#8b5e3c", ["read"], "bookshop"),
  item("Academia", 39, 3, 2.4, 1.2, .9, "#3f7a5c", ["exercise"], "gym"),
  item("Mesa de convivência", 29, 10, 1.8, 1.8, .75, "#d9a441", ["eat", "social"], "cafe"),
  item("Banco", 37, 10, 2.2, .6, .6, "#70543d", ["relax", "social"], "park"),
  item("Mirante", 38, 22, .4, .4, 1.1, "#b9b6ac", ["observe"], "view"),
];
export const LAB_SPAWN = { x: 21, z: 16 };

export const labBoxes = () => [...LAB_WALLS, ...LAB_OBJECTS];
export function labDestinations(nav) {
  const used = LAB_OBJECTS.map((o, i) => {
    const point = nav.nearestFree({ x: o.x, z: o.z + o.d / 2 + .5 }, 2);
    return point && { ...point, kind: o.kind === "home" || o.kind === "view" || o.kind === "park" ? o.kind : "place", buildingKind: o.kind, buildingId: `lab-${i}`, slotId: `lab-${i}`, name: o.name, actions: o.actions, face: Math.PI };
  }).filter(Boolean);
  const spots = [[30, 24], [20, 26]].map(([x, z], i) => ({ x, z, kind: "explore", buildingId: `lab-spot-${i}`, slotId: `lab-spot-${i}`, name: "área livre" }));
  return [...used, ...spots];
}
