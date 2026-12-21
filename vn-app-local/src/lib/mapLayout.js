// Persistent seeded block plan. The original school block and NPC markers are retained.
// # wall, . school interior, h enterable building interior, r road, s sidewalk, g landscape.
export const CELL = 2;
const WIDTH = 87;
const HEIGHT = 77;
const grid = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill("g"));
const rect = (x, z, w, h, ch) => {
  for (let y = z; y < z + h; y++) for (let a = x; a < x + w; a++) if (grid[y]?.[a] !== undefined) grid[y][a] = ch;
};
const paint = (x, z, rows) => rows.forEach((line, dz) => [...line].forEach((ch, dx) => { if (grid[z + dz]?.[x + dx] !== undefined) grid[z + dz][x + dx] = ch; }));

const SCHOOL = [
  "#################", "#3...#.....#...4#", "#....#..2..#....#", "#....#.....#....#",
  "##.####...####.##", "#...............#", "#.7.....1.....8.#", "#...............#",
  "##.####...####.##", "#....#.....#....#", "#....#..P..#....#", "#5...#.....#...6#",
  "########.########",
];

// The old avenue remains the city's spine; new cross streets create walkable blocks.
rect(0, 14, WIDTH, 1, "s"); rect(0, 15, WIDTH, 3, "r"); rect(0, 18, WIDTH, 1, "s");
rect(19, 0, 1, HEIGHT, "s"); rect(20, 0, 3, HEIGHT, "r"); rect(23, 0, 1, HEIGHT, "s");
for (const x of [42, 64]) { rect(x, 0, 1, HEIGHT, "s"); rect(x + 1, 0, 3, HEIGHT, "r"); rect(x + 4, 0, 1, HEIGHT, "s"); }
for (const z of [31, 49, 67]) { rect(0, z, WIDTH, 1, "s"); rect(0, z + 1, WIDTH, 3, "r"); rect(0, z + 4, WIDTH, 1, "s"); }
// Existing school courtyard and paths.
rect(8, 18, 2, 4, "s"); rect(13, 18, 2, 4, "s"); rect(23, 7, 3, 2, "s"); rect(23, 24, 4, 2, "s"); rect(14, 24, 6, 2, "s");
paint(1, 1, SCHOOL);

const palette = {
  traditional: { walls: ["#d8b36b", "#eadfc9", "#bd7258", "#b8c99c", "#91adbd"], trim: ["#f2e8d7", "#f4efdf", "#e8ddc8"], base: ["#786e62", "#8a7461", "#777b75"], roofs: ["#724d39", "#80543b", "#655343"], wood: ["#76533c", "#8c6548", "#6b4c38"], concrete: ["#d5c9b5", "#e3d8c6", "#c8b8a2"] },
  contemporary: { walls: ["#e8e7e1", "#c6c8c5", "#aeb2b3", "#f0eee8"], trim: ["#30383b", "#454b4d", "#70685e"], base: ["#777c7d", "#656b6e", "#898a85"], roofs: ["#4a5052", "#666c6d", "#575b5b"], wood: ["#98785c", "#a88563", "#735b46"], concrete: ["#8f9697", "#b2b5b3", "#737a7b"] },
  suburban: { walls: ["#e8ddca", "#eeeae0", "#9daeb8", "#b3c4a7", "#c7aa86"], trim: ["#f2eee4", "#e9e4d9", "#39464d"], base: ["#81796e", "#887d6b", "#777d7a"], roofs: ["#55483d", "#66574b", "#585b56"], wood: ["#937556", "#a08465", "#735940"], concrete: ["#d2cec4", "#c4c6c1", "#b8c1c5"] },
  townhouse: { walls: ["#b96e54", "#e8e1d4", "#8099aa", "#c6c4bf", "#d0b18d"], trim: ["#f0e9de", "#333b42", "#665344"], base: ["#645e58", "#786859", "#6b7070"], roofs: ["#4b4d4e", "#685446", "#565a60"], wood: ["#78593f", "#8d6b50", "#644b39"], concrete: ["#d5d0c5", "#abb4b9", "#b9aca1"] },

  commercial: ["#c7b69c", "#b8c6c3", "#d4c9b6", "#b8b7ae"],
  service: ["#c5c9c1", "#c3b6a1", "#d1cbc1"],
};
const roofs = ["#56473d", "#565d55", "#65574a", "#50565c", "#795c47"];
function hashSeed(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function seeded(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

export const BUILDINGS = [
  { id: "cafe-esquina", name: "Café Aurora", sign: "CAFÉ AURORA", x: 47, z: 5, w: 8, d: 8, doorSide: "west", kind: "cafe", style: "modern", district: "comercial", floors: 1 },
  { id: "livraria-centro", name: "Livraria Páginas", sign: "PÁGINAS · LIVRARIA", x: 56, z: 5, w: 7, d: 8, doorSide: "west", kind: "bookshop", style: "classic", district: "comercial", floors: 2 },
  { id: "apartamentos-norte", name: "Edifício Alameda", sign: "ALAMEDA", x: 70, z: 5, w: 12, d: 9, doorSide: "west", kind: "apartments", style: "minimal", district: "centro", floors: 3 },
  { id: "bistro-praca", name: "Bistrô da Praça", sign: "BISTRÔ DA PRAÇA", x: 47, z: 21, w: 8, d: 8, doorSide: "west", kind: "restaurant", style: "brick", district: "entretenimento", floors: 2 },
  { id: "farmacia-central", name: "Farmácia Central", sign: "FARMÁCIA", x: 56, z: 21, w: 7, d: 8, doorSide: "east", kind: "pharmacy", style: "urban", district: "servicos", floors: 1 },
  { id: "academia", name: "Academia Movimento", sign: "MOVIMENTO · FITNESS", x: 47, z: 37, w: 8, d: 9, doorSide: "west", kind: "gym", style: "industrial", district: "servicos", floors: 1 },
  { id: "restaurante-orla", name: "Restaurante Ipê", sign: "RESTAURANTE IPÊ", x: 56, z: 37, w: 7, d: 9, doorSide: "east", kind: "restaurant", style: "brick", district: "entretenimento", floors: 2 },
  { id: "torre-jardins", name: "Apartamentos Jardins", sign: "JARDINS", x: 70, z: 37, w: 12, d: 10, doorSide: "west", kind: "apartments", style: "minimal", district: "residencial", floors: 3 },
  { id: "mercado-sul", name: "Mercado Estação", sign: "MERCADO ESTAÇÃO", x: 47, z: 55, w: 8, d: 9, doorSide: "west", kind: "market", style: "urban", district: "servicos", floors: 1 },
];

export const RESIDENTIAL_PARCELS = [
  { id: "parcel-palmeiras-26", x: 26, z: 3, w: 9, d: 9 },
  { id: "parcel-bairro-27", x: 27, z: 21, w: 9, d: 8 },
  { id: "parcel-geminada-05", x: 5, z: 21, w: 9, d: 8 },
  { id: "parcel-rua-azul", x: 5, z: 34, w: 9, d: 8 },
  { id: "parcel-jardim", x: 27, z: 34, w: 9, d: 8 },
  { id: "parcel-varanda", x: 5, z: 53, w: 9, d: 9 },
  { id: "parcel-colina", x: 27, z: 53, w: 9, d: 9 },
];

BUILDINGS.forEach((building) => {
  const random = seeded(hashSeed(building.id));
  const architecture = palette[building.style];
  const group = architecture?.walls || (building.district === "comercial" || building.district === "entretenimento" ? palette.commercial : palette.service);
  building.seed = hashSeed(building.id);
  building.siding = group[Math.floor(random() * group.length)];
  building.roof = (architecture?.roofs || roofs)[Math.floor(random() * (architecture?.roofs || roofs).length)];
  building.trim = (architecture?.trim || ["#f0e9dc", "#343b3e", "#80694e"])[Math.floor(random() * (architecture?.trim || ["#f0e9dc", "#343b3e", "#80694e"]).length)];
  building.baseColor = (architecture?.base || ["#766d61", "#81796d", "#686e70"])[Math.floor(random() * (architecture?.base || ["#766d61", "#81796d", "#686e70"]).length)];
  building.woodColor = (architecture?.wood || ["#76533c", "#8c6548", "#6b4c38"])[Math.floor(random() * (architecture?.wood || ["#76533c", "#8c6548", "#6b4c38"]).length)];
  building.concreteColor = (architecture?.concrete || ["#c8c6bf", "#b6b7b3", "#a7aaab"])[Math.floor(random() * (architecture?.concrete || ["#c8c6bf", "#b6b7b3", "#a7aaab"]).length)];
  building.facadeRatio = building.style === "townhouse" ? .72 + random() * .1 : building.style === "contemporary" ? .84 + random() * .1 : building.style === "traditional" ? .91 + random() * .08 : .86 + random() * .12;
  building.windowLight = .25 + random() * .7;
  for (let dz = 0; dz < building.d; dz++) for (let dx = 0; dx < building.w; dx++) grid[building.z + dz][building.x + dx] = "h";
  for (let dx = 0; dx < building.w; dx++) { grid[building.z][building.x + dx] = "#"; grid[building.z + building.d - 1][building.x + dx] = "#"; }
  for (let dz = 0; dz < building.d; dz++) { grid[building.z + dz][building.x] = "#"; grid[building.z + dz][building.x + building.w - 1] = "#"; }
  const offset = Math.floor((building.doorSide === "west" || building.doorSide === "east" ? building.d : building.w) / 2);
  if (building.doorSide === "west") grid[building.z + offset][building.x] = "h";
  if (building.doorSide === "east") grid[building.z + offset][building.x + building.w - 1] = "h";
  if (building.doorSide === "north") grid[building.z][building.x + offset] = "h";
  if (building.doorSide === "south") grid[building.z + building.d - 1][building.x + offset] = "h";
});

// Green civic square with walkable paths, kept open inside the new block grid.
rect(69, 21, 14, 13, "g");
rect(70, 26, 12, 2, "s"); rect(75, 22, 2, 11, "s");

export const LAYOUT = grid.map((line) => line.join(""));
export const ROOM_NAMES = [
  [2, 5, 2, 4, "Sala de aula"], [7, 11, 2, 4, "Biblioteca"], [13, 16, 2, 4, "Enfermaria"],
  [2, 16, 6, 8, "Corredor"], [2, 5, 10, 12, "Refeitório"], [7, 11, 10, 12, "Entrada"], [13, 16, 10, 12, "Sala de música"],
  ...BUILDINGS.map((b) => [b.x, b.x + b.w - 1, b.z, b.z + b.d - 1, b.name]),
  [0, WIDTH - 1, 15, 17, "Avenida da Escola"], [0, WIDTH - 1, 32, 34, "Avenida Central"],
  [0, WIDTH - 1, 50, 52, "Rua das Palmeiras"], [0, WIDTH - 1, 68, 70, "Rua do Parque"],
  [69, 82, 21, 33, "Praça das Fontes"],
];

export const isWall = (x, z) => grid[Math.floor(z / CELL)]?.[Math.floor(x / CELL)] === "#" || grid[Math.floor(z / CELL)]?.[Math.floor(x / CELL)] === undefined;
export const findCell = (ch) => {
  for (let row = 0; row < LAYOUT.length; row++) { const col = LAYOUT[row].indexOf(ch); if (col !== -1) return { x: (col + .5) * CELL, z: (row + .5) * CELL }; }
  return null;
};

// A* on the world tile grid. Only exterior ground, sidewalks, and roads are
// walkable; building interiors are intentionally excluded from NPC routes.
export function findNpcPath(from, to, blockedCells = new Set()) {
  const walkable = (col,row) => ["g", "s", "r"].includes(grid[row]?.[col]) && !blockedCells.has(`${col},${row}`);
  const cellOf = (point) => ({ col: Math.floor(point.x / CELL), row: Math.floor(point.z / CELL) });
  const nearestWalkable = ({ col, row }) => {
    const queue = [[col, row]], seen = new Set();
    while (queue.length) {
      const [x, z] = queue.shift(), key = `${x},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (walkable(x,z)) return { col: x, row: z };
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) queue.push([x+dx,z+dz]);
    }
    return null;
  };
  const start = nearestWalkable(cellOf(from)), goal = nearestWalkable(cellOf(to));
  if (!start || !goal) return [];
  const key = (n) => `${n.col},${n.row}`;
  const heuristic = (n) => Math.abs(n.col-goal.col)+Math.abs(n.row-goal.row);
  const open = [start], came = new Map(), cost = new Map([[key(start), 0]]), score = new Map([[key(start), heuristic(start)]]);
  while (open.length) {
    open.sort((a,b) => (score.get(key(a)) ?? Infinity)-(score.get(key(b)) ?? Infinity));
    const current = open.shift(), currentKey = key(current);
    if (currentKey === key(goal)) {
      const path = [current];
      while (came.has(key(path[0]))) path.unshift(came.get(key(path[0])));
      return path.slice(1).map((n) => ({ x:(n.col+.5)*CELL, z:(n.row+.5)*CELL }));
    }
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const next = { col:current.col+dx, row:current.row+dz }, nextKey = key(next);
      if (!walkable(next.col,next.row)) continue;
      const nextCost = cost.get(currentKey)+1;
      if (nextCost >= (cost.get(nextKey) ?? Infinity)) continue;
      came.set(nextKey,current); cost.set(nextKey,nextCost); score.set(nextKey,nextCost+heuristic(next));
      if (!open.some((n)=>key(n)===nextKey)) open.push(next);
    }
  }
  return [];
}
