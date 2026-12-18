// Planta do bairro: a escola existente fica ao norte e ruas conectam casas e praça.
// # paredes | . interior da escola | h interiores de casas | r rua | s calcada | g gramado
const CELL = 2;
const SCHOOL = [
  "#################",
  "#3...#.....#...4#",
  "#....#..2..#....#",
  "#....#.....#....#",
  "##.####...####.##",
  "#...............#",
  "#.7.....1.....8.#",
  "#...............#",
  "##.####...####.##",
  "#....#.....#....#",
  "#....#..P..#....#",
  "#5...#.....#...6#",
  "########.########",
];

const WIDTH = 39;
const HEIGHT = 31;
const grid = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill("g"));
const paint = (x, z, rows) => rows.forEach((line, dz) => [...line].forEach((ch, dx) => { if (grid[z + dz]?.[x + dx] !== undefined) grid[z + dz][x + dx] = ch; }));
const rect = (x,z,w,h,ch) => { for(let y=z;y<z+h;y++)for(let a=x;a<x+w;a++)if(grid[y]?.[a]!==undefined)grid[y][a]=ch; };

// Bairro e acesso ao portão da escola.
rect(0,14,WIDTH,1,"s"); rect(0,15,WIDTH,3,"r"); rect(0,18,WIDTH,1,"s");
rect(19,0,1,HEIGHT,"s"); rect(20,0,3,HEIGHT,"r"); rect(23,0,1,HEIGHT,"s");
rect(8,18,2,4,"s"); rect(13,18,2,4,"s");
rect(23,7,3,2,"s"); rect(23,24,4,2,"s"); rect(14,24,6,2,"s");

// Escola (a planta original permanece inteira e no mesmo formato).
paint(1,1,SCHOOL);

// Casas com ambientes acessíveis e portas voltadas para a calçada.
const makeHouse=(x,z,w,h,doorSide="west")=>{
  rect(x,z,w,h,"h");
  for(let i=0;i<w;i++){grid[z][x+i]="#";grid[z+h-1][x+i]="#";}
  for(let i=0;i<h;i++){grid[z+i][x]="#";grid[z+i][x+w-1]="#";}
  if(doorSide==="west")grid[z+Math.floor(h/2)][x]="h";
  if(doorSide==="east")grid[z+Math.floor(h/2)][x+w-1]="h";
  if(doorSide==="south")grid[z+h-1][x+Math.floor(w/2)]="h";
};
makeHouse(26,3,9,9,"west");
makeHouse(27,21,9,8,"west");
makeHouse(5,21,9,8,"east");

// Pequena pracinha com caminho pavimentado entre as residências.
rect(15,22,4,7,"g");
rect(16,23,2,5,"s");

export const LAYOUT = grid.map((line) => line.join(""));
export { CELL };

export const ROOM_NAMES = [
  [2,5,2,4,"Sala de aula"],
  [7,11,2,4,"Biblioteca"],
  [13,16,2,4,"Enfermaria"],
  [2,16,6,8,"Corredor"],
  [2,5,10,12,"Refeitório"],
  [7,11,10,12,"Entrada"],
  [13,16,10,12,"Sala de música"],
  [26,34,3,11,"Casa da rua das Palmeiras"],
  [27,35,21,29,"Casa do bairro"],
  [5,13,21,29,"Casa geminada"],
  [0,38,15,17,"Avenida da Escola"],
  [15,18,22,28,"Praça do Bairro"],
];

export const isWall = (x, z) => {
  const ch = LAYOUT[Math.floor(z / CELL)]?.[Math.floor(x / CELL)];
  return ch === undefined || ch === "#";
};

export const findCell = (ch) => {
  for (let row = 0; row < LAYOUT.length; row++) {
    const col = LAYOUT[row].indexOf(ch);
    if (col !== -1) return { x: (col + 0.5) * CELL, z: (row + 0.5) * CELL };
  }
  return null;
};
