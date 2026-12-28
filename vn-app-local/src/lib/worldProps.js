// Posições dos objetos externos, usadas pela cena 3D e pela navegação.
import { CELL, LAYOUT } from "./mapLayout.js";

export function createTrees() {
  let seed = 73421;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const rows = LAYOUT.length, cols = LAYOUT[0].length, trees = [];
  for (let attempt = 0; attempt < 180 && trees.length < 38; attempt++) {
    const col = 3 + Math.floor(random() * (cols - 6)), row = 3 + Math.floor(random() * (rows - 6));
    if (LAYOUT[row]?.[col] !== "g") continue;
    if (trees.some(([x, z]) => Math.hypot((col - x) * CELL, (row - z) * CELL) < 5.8)) continue;
    trees.push([col, row, random()]);
  }
  return { trees, random };
}
export function lampPositions() {
  const rows = LAYOUT.length, cols = LAYOUT[0].length, lamps = [];
  for (const row of [14, 19, 31, 36, 49, 54, 67, 72]) for (let col = 4; col < cols - 3; col += 9) lamps.push([(col + .5) * CELL, (row + .5) * CELL]);
  for (const col of [19, 23, 42, 46, 64, 68]) for (let row = 4; row < rows - 3; row += 9) lamps.push([(col + .5) * CELL, (row + .5) * CELL]);
  return lamps;
}
export const FOUNTAIN = { x: 145, z: 55, radius: 2.7 };
export const BENCHES = [[0, -4, 0], [0, 4, Math.PI], [4, 0, Math.PI / 2], [-4, 0, -Math.PI / 2]]
  .map(([dx, dz, rotation]) => ({ x: FOUNTAIN.x + dx, z: FOUNTAIN.z + dz, rotation }));

// Obstáculos com o tamanho do que é desenhado.
export function outdoorObstacles() {
  const circles = [
    { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.radius },
    ...createTrees().trees.map(([col, row, species]) => ({ x: (col + .5) * CELL, z: (row + .5) * CELL, r: .25 * (.78 + species * .62) })),
    ...lampPositions().map(([x, z]) => ({ x, z, r: .1 })),
  ];
  const boxes = BENCHES.map(({ x, z, rotation }) => {
    const sideways = Math.abs(Math.sin(rotation)) > .5;
    return { x, z, w: sideways ? .55 : 2.2, d: sideways ? 2.2 : .55 };
  });
  return { circles, boxes };
}
