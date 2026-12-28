// Ligação entre o mapa real e a navegação: casas e portas.
export function frontDoorSpot(definition) {
  const wall = definition.walls.find((w) => (w.openings || []).some((o) => o.id === "front-door"));
  if (!wall) return { x: definition.origin.x - 1.4, z: definition.origin.z + definition.depth / 2 };
  const opening = wall.openings.find((o) => o.id === "front-door");
  const dx = wall.to[0] - wall.from[0], dz = wall.to[1] - wall.from[1], length = Math.hypot(dx, dz);
  const x = definition.origin.x + wall.from[0] + dx / length * opening.along, z = definition.origin.z + wall.from[1] + dz / length * opening.along;
  const off = { west: [-1.4, 0], east: [1.4, 0], north: [0, -1.4] }[wall.side] || [0, 1.4];
  return { x: x + off[0], z: z + off[1] };
}
// Cada casa bloqueia só o que é sólido: planta (portas fechadas), móveis e colisores externos.
export function houseSolids(houses, isBlocked) {
  return houses.map((h) => ({
    x0: h.origin.x - 3, x1: h.origin.x + h.width + 3, z0: h.origin.z - 3, z1: h.origin.z + h.depth + 3,
    test: (x, z, radius) => (x > h.origin.x && x < h.origin.x + h.width && z > h.origin.z && z < h.origin.z + h.depth) || isBlocked(h, [], x, z, radius),
  }));
}
