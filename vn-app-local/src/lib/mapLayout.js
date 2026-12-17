// Planta do mapa, um caractere por quadrado de 2 x 2 metros:
//   #  parede      .  chão      P  início do jogador (olhando para cima)
//   1-8  lugares dos personagens, preenchidos na ordem em que foram criados
export const LAYOUT = [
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
  "#################",
];

export const CELL = 2;
export const ROOM_NAMES = [
  // [coluna inicial, coluna final, linha inicial, linha final, nome]
  [1, 4, 1, 3, "Sala de aula"],
  [6, 10, 1, 3, "Biblioteca"],
  [12, 15, 1, 3, "Enfermaria"],
  [1, 15, 5, 7, "Corredor"],
  [1, 4, 9, 11, "Refeitório"],
  [6, 10, 9, 11, "Entrada"],
  [12, 15, 9, 11, "Sala de música"],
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
