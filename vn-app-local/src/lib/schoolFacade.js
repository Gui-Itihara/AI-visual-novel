import * as THREE from "three";

const mat = (color, roughness = 0.78, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function beam(group, name, size, position, material, bevel = 0.025) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// School walls are derived from the same map cells that define the footprint.
// A non-wall cell next to a wall cell produces one physical/visual wall segment;
// the map's existing open cells remain the doors and passages.
export function createSchoolFacade(scene, layout, cellSize) {
  const group = new THREE.Group();
  group.name = "school-rebuilt-architecture";
  scene.add(group);
  const plaster = mat("#e4e0d5", 0.9);
  const concrete = mat("#5b6867", 0.74);
  const timber = mat("#967451", 0.68);
  const frame = mat("#263537", 0.34, 0.48);
  const glass = new THREE.MeshPhysicalMaterial({ color: "#9fc5c8", roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });

  const x0 = 1, x1 = 18, z0 = 1, z1 = 14; // SCHOOL is painted at grid (1, 1).
  const schoolInterior = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1 && layout[z]?.[x] !== "#" && layout[z]?.[x] !== undefined;
  const wallCell = (x, z) => layout[z]?.[x] === "#";
  const edges = [];
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    if (!schoolInterior(x, z)) continue;
    for (const [dx, dz, side] of [[0, -1, "south"], [0, 1, "north"], [-1, 0, "west"], [1, 0, "east"]]) {
      if (!wallCell(x + dx, z + dz)) continue;
      const exterior = (side === "west" && x === x0 + 1) || (side === "east" && x === x1 - 2)
        || (side === "north" && z === z0 + 1) || (side === "south" && z === z1 - 2);
      edges.push({ x: (x + 0.5) * cellSize, z: (z + 0.5) * cellSize, side, exterior });
    }
  }
  for (const edge of edges) {
    const horizontal = edge.side === "north" || edge.side === "south";
    const center = [edge.x + (horizontal ? 0 : edge.side === "west" ? -cellSize / 2 : cellSize / 2), 0, edge.z + (horizontal ? edge.side === "south" ? -cellSize / 2 : cellSize / 2 : 0)];
    const yaw = horizontal ? 0 : Math.PI / 2;
    const segment = new THREE.Group();
    segment.position.set(...center);
    segment.rotation.y = yaw;
    group.add(segment);
    const width = cellSize + 0.03;
    // Exterior elevations use deep sills, real glazing, and framed bays.
    if (edge.exterior && edge.side !== "north") {
      beam(segment, "School masonry plinth", [width, 0.82, 0.22], [0, 0.41, 0], concrete);
      beam(segment, "School glazed bay", [width - 0.13, 1.48, 0.075], [0, 1.58, 0], glass);
      for (const x of [-width / 2 + 0.05, width / 2 - 0.05, 0]) beam(segment, "School window mullion", [0.07, 1.55, 0.12], [x, 1.58, 0], frame, 0.005);
      beam(segment, "School window head", [width, 0.13, 0.3], [0, 2.42, 0], timber);
      beam(segment, "School window sill", [width, 0.12, 0.3], [0, 0.91, 0], plaster);
      beam(segment, "School facade lintel", [width, 0.28, 0.24], [0, 2.73, 0], plaster);
    } else {
      beam(segment, edge.exterior ? "School insulated exterior wall" : "School interior partition", [width, edge.exterior ? 2.96 : 2.82, 0.2], [0, edge.exterior ? 1.48 : 1.41, 0], edge.exterior ? plaster : mat("#d9d4c8", 0.94));
      if (edge.exterior) beam(segment, "School charcoal base course", [width, 0.24, 0.28], [0, 0.12, 0], concrete);
    }
  }

  // The front is a recessed civic entrance, aligned to the open cell in the map.
  beam(group, "School entrance canopy", [8.2, 0.22, 2.65], [21, 3.03, 27.0], frame);
  beam(group, "School entrance soffit", [7.82, 0.08, 2.35], [21, 2.89, 27.0], mat("#e8dfcd", 0.52));
  for (const x of [17.55, 24.45]) {
    beam(group, "School entry portal pier", [0.25, 2.78, 0.3], [x, 1.39, 27.02], concrete);
    beam(group, "School portal timber reveal", [0.11, 2.46, 0.13], [x + 0.19, 1.37, 27.14], timber);
  }
  const signCanvas = document.createElement("canvas"); signCanvas.width = 960; signCanvas.height = 240;
  const context = signCanvas.getContext("2d");
  context.fillStyle = "#263638"; context.fillRect(0, 0, 960, 240);
  context.fillStyle = "#c8a56d"; context.fillRect(0, 0, 18, 240);
  context.fillStyle = "#f1eee6"; context.font = "700 76px sans-serif"; context.fillText("ESCOLA MUNICIPAL", 58, 102);
  context.fillStyle = "#d8cdb7"; context.font = "500 31px sans-serif"; context.fillText("APRENDER · CONVIVER · CRIAR", 62, 176);
  const signTexture = new THREE.CanvasTexture(signCanvas); signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.78), new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide }));
  sign.name = "School identity sign"; sign.position.set(21, 2.53, 28.18); group.add(sign);

  // Layered parapets and wood sunshades create a new massing silhouette.
  beam(group, "School library upper volume", [11.4, 0.62, 0.48], [19, 3.12, 2.08], concrete);
  beam(group, "School classroom upper volume", [9.0, 0.38, 0.42], [7.0, 3.0, 2.08], plaster);
  beam(group, "School timber entrance screen", [3.0, 2.65, 0.14], [27.0, 1.45, 27.72], timber);
  for (let i = 0; i < 8; i++) beam(group, "School entrance screen slat", [0.075, 2.48, 0.18], [25.75 + i * 0.36, 1.48, 27.66], frame, 0.008);
  for (const x of [4.2, 10.2, 27.8, 33.8]) {
    beam(group, "School planted forecourt", [2.1, 0.28, 1.25], [x, 0.14, 29.2], mat("#827b69", 0.94));
    const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), mat("#567354", 0.92));
    shrub.name = "School forecourt planting"; shrub.position.set(x, 0.66, 29.2); shrub.scale.set(1.5, 0.72, 0.75); shrub.castShadow = true; group.add(shrub);
  }
  return group;
}
