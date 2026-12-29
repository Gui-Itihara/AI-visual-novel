import * as THREE from "three";
// Banco da praça, usado pelo mapa e pelo laboratório.
export function createParkBench(parent, { x, z, rotation = 0, y = 0.48 }, wood, metal) {
  const bench = new THREE.Group(); bench.position.set(x, y, z); bench.rotation.y = rotation; parent.add(bench);
  const part = (size, position, material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material); m.position.set(...position); m.castShadow = true; m.receiveShadow = true; bench.add(m); };
  part([2.2, 0.12, 0.52], [0, 0.48, 0], wood); part([2.2, 0.72, 0.1], [0, 0.84, -0.2], wood);
  for (const side of [-0.82, 0.82]) part([0.12, 0.48, 0.38], [side, 0.22, 0], metal);
  return bench;
}
