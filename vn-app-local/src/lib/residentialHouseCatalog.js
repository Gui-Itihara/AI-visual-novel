// One plan drives the built geometry, door/window apertures, collisions,
// furniture clearances and the NPC no-build footprint.
const pilotHouse = {
    id: "contemporary-pilot-01",
    name: "Casa Contemporânea",
    parcelId: "parcel-palmeiras-26",
    origin: { x: 54, z: 8.5 },
    width: 14,
    depth: 13.5,
    wallHeight: 3.0,
    wallThickness: 0.2,
    floorThickness: 0.24,
    roofThickness: 0.22,
    materials: {
      exterior: "beige_wall_001",
      accent: "brown_planks_03",
      interior: "beige_wall_001",
      floor: "brown_planks_03",
      wetFloor: "beige_wall_001",
      masonry: "brick_wall_001",
    },
    walls: [
      { id: "west-entry-and-living", from: [0, 0], to: [0, 13.5], side: "west", finish: "exterior", height: 3.55, openings: [
        { id: "front-door", kind: "door", component: "Door_Exterior_Contemporary_01", along: 3.75, width: 1.02, bottom: 0, height: 2.18 },
        { id: "living-west-window", kind: "window", component: "Window_Wide_Contemporary_01", along: 9.5, width: 2.2, bottom: 0.78, height: 1.5 },
      ] },
      { id: "east-service-wing", from: [14, 0], to: [14, 13.5], side: "east", finish: "exterior", height: 3.0, openings: [
        { id: "bath-east-window", kind: "window", component: "Window_Fixed_Contemporary_01", along: 2.7, width: 1.72, bottom: 0.92, height: 1.38 },
        { id: "bed-east-window", kind: "window", component: "Window_Wide_Contemporary_01", along: 10.4, width: 2.2, bottom: 0.72, height: 1.5 },
      ] },
      { id: "south-social-facade", from: [0, 0], to: [8.25, 0], side: "south", finish: "exterior", height: 3.55, openings: [
        { id: "living-front-window", kind: "window", component: "Window_Wide_Contemporary_01", along: 4.35, width: 2.2, bottom: 0.72, height: 1.5 },
      ] },
      { id: "south-service-facade", from: [8.25, 0], to: [14, 0], side: "south", finish: "exterior", height: 3.0, openings: [] },
      { id: "north-social-facade", from: [0, 13.5], to: [8.25, 13.5], side: "north", finish: "exterior", height: 3.55, openings: [
        { id: "kitchen-rear-window", kind: "window", component: "Window_Wide_Contemporary_01", along: 1.35, width: 2.2, bottom: 0.9, height: 1.5 },
      ] },
      { id: "north-service-facade", from: [8.25, 13.5], to: [14, 13.5], side: "north", finish: "exterior", height: 3.0, openings: [] },
      { id: "living-wing-partition", from: [8.25, 0], to: [8.25, 13.5], side: "internal", finish: "interior", height: 3.55, openings: [
        { id: "hall-door", kind: "door", component: "Door_Interior_Contemporary_01", along: 6.6, width: 0.86, bottom: 0, height: 2.08 },
      ] },
      { id: "bath-hall-partition", from: [8.25, 5.5], to: [14, 5.5], side: "internal", finish: "interior", openings: [
        { id: "bathroom-door", kind: "door", component: "Door_Interior_Contemporary_01", along: 2.05, width: 0.86, bottom: 0, height: 2.08 },
      ] },
      { id: "hall-bedroom-partition", from: [8.25, 8.0], to: [14, 8.0], side: "internal", finish: "interior", openings: [
        { id: "bedroom-door", kind: "door", component: "Door_Interior_Contemporary_01", along: 0.75, width: 0.86, bottom: 0, height: 2.08 },
      ] },
    ],
    rooms: [
      { id: "living-kitchen", name: "Sala e cozinha", bounds: [0.24, 0.24, 8.01, 13.26], floor: "wood", light: { color: "#ffe4c2", intensity: 1.35, position: [4.2, 3.15, 5.7] } },
      { id: "bathroom", name: "Banheiro", bounds: [8.49, 0.24, 13.76, 5.26], floor: "stone", light: { color: "#e4efff", intensity: 1.0, position: [10.8, 2.65, 2.8] } },
      { id: "circulation", name: "Circulação", bounds: [8.49, 5.74, 13.76, 7.76], floor: "wood", light: { color: "#fff0da", intensity: 0.75, position: [10.8, 2.65, 6.8] } },
      { id: "bedroom", name: "Quarto", bounds: [8.49, 8.24, 13.76, 13.26], floor: "wood", light: { color: "#ffe9d6", intensity: 1.05, position: [10.8, 2.65, 10.7] } },
    ],
    furniture: [
      { id: "living-sofa", asset: "sofa_02", position: [3.35, 0, 3.45], rotation: Math.PI / 2, size: [2.75, 1.5, 1.25], collision: { type: "box", width: 1.25, depth: 2.75 } },
      { id: "living-table", asset: "CoffeeTable_01", position: [5.45, 0, 3.45], size: [1.32, 0.72, 0.9], collision: { type: "circle", radius: 0.72 } },
      { id: "living-chair-window", asset: "modern_arm_chair_01", position: [5.5, 0, 1.55], size: [0.95, 1.18, 0.9], collision: { type: "circle", radius: 0.58 } },
      { id: "living-chair-kitchen", asset: "modern_arm_chair_01", position: [5.5, 0, 5.3], rotation: Math.PI, size: [0.95, 1.18, 0.9], collision: { type: "circle", radius: 0.58 } },
      { id: "bed-frame", asset: "old_bed_frame", position: [11.1, 0, 10.45], size: [2.1, 1.75, 2.55], collision: { type: "box", width: 2.25, depth: 2.7 } },
    ],
    kitchen: { runStart: [2.7, 12.95], runLength: 5.0, depth: 0.72, counterHeight: 0.92, island: [4.65, 9.15], sinkX: 3.55, cooktopX: 5.65, refrigeratorX: 7.2 },
    bathroomFixtures: { vanity: [9.45, 1.0], toilet: [12.35, 1.45], shower: [12.0, 4.0] },
    colliders: [
      { id: "kitchen-run", position: [5.2, 12.95], width: 5.0, depth: 0.82 },
      { id: "kitchen-island", position: [4.65, 9.15], width: 2.15, depth: 1.05 },
      { id: "kitchen-refrigerator", position: [7.2, 11.47], width: 0.94, depth: 0.88 },
      { id: "bath-vanity", position: [9.45, 1.0], width: 1.5, depth: 0.75 },
      { id: "bath-toilet", position: [12.35, 1.45], width: 0.9, depth: 1.25 },
      { id: "bath-shower", position: [12.0, 4.0], width: 1.7, depth: 1.8 },
      { id: "tv-console", position: [7.78, 3.45], width: 0.42, depth: 2.55 },
      { id: "bed-wardrobe", position: [13.0, 10.25], width: 1.25, depth: 2.0 },
      { id: "bedside-table-window", position: [9.32, 11.8], width: 0.76, depth: 0.62 },
      { id: "bedside-table-wardrobe", position: [12.9, 11.8], width: 0.76, depth: 0.62 },
      { id: "entry-canopy-post-a", position: [-1.72, 2.87], width: 0.16, depth: 0.16 },
      { id: "entry-canopy-post-b", position: [-1.72, 4.63], width: 0.16, depth: 0.16 },
      { id: "entry-garden-bed", position: [-1.15, 1.5], width: 1.0, depth: 3.4 },
      { id: "wing-garden-bed", position: [14.75, 8.8], width: 0.9, depth: 3.3 },
    ],
    exteriorDetails: {
      accentWall: "east",
      timberStart: 7.8,
      timberCount: 17,
      roofStyle: "split-flat-parapet",
      entryDoorAlong: 3.75,
      livingWindowAlong: 4.35,
      livingWindowWidth: 2.65,
      landscapeBeds: [[-1.15, 1.5, 1.0, 3.4], [14.75, 8.8, 0.9, 3.3]],
    },
    roofVolumes: [
      { id: "social-pavilion-roof", x: 0, z: 0, width: 8.25, depth: 13.5, height: 3.55, material: "graphite" },
      { id: "private-wing-roof", x: 8.25, z: 0, width: 5.75, depth: 13.5, height: 3.0, material: "graphite" },
    ],
};

function residence({ id, name, parcelId, origin, style, split, depthSplit, bedSplit, width = 15, depth = 13.5, colors, roofStyle, plan }) {
  const wallHeight = style === "townhouse" ? 5.65 : 3.35;
  const door = { id: `${id}-entry`, kind: "door", component: "Door_Exterior_Contemporary_01", along: 3.55, width: 1.02, bottom: 0, height: 2.18 };
  const intDoor = (id, along) => ({ id, kind: "door", component: "Door_Interior_Contemporary_01", along, width: 0.86, bottom: 0, height: 2.08 });
  const win = (id, along, width = 1.8, bottom = 0.8, height = 1.45) => ({ id, kind: "window", component: "Window_Wide_Contemporary_01", along, width, bottom, height });
  const walls = [
    { id: `${id}-west`, from: [0, 0], to: [0, depth], side: "west", finish: "exterior", height: wallHeight, openings: [door, win(`${id}-front-window`, 9.6, style === "courtyard" ? 3.0 : 2.0)] },
    { id: `${id}-east`, from: [width, 0], to: [width, depth], side: "east", finish: "exterior", height: wallHeight, openings: [win(`${id}-rear-window`, 9.8, 2.0)] },
    { id: `${id}-south`, from: [0, 0], to: [width, 0], side: "south", finish: "exterior", height: wallHeight, openings: [win(`${id}-south-window`, 4.0, style === "townhouse" ? 2.0 : 2.5)] },
    { id: `${id}-north`, from: [0, depth], to: [width, depth], side: "north", finish: "exterior", height: wallHeight, openings: [win(`${id}-north-window`, 4.2, 2.1)] },
    // Keep the hall opening clear of the bathroom partition junction. A door
    // centered on depthSplit leaves no room for the player's collision radius.
    { id: `${id}-social-private`, from: [split, 0], to: [split, depth], side: "internal", finish: "interior", height: wallHeight, openings: [intDoor(`${id}-hall-door`, (depthSplit + bedSplit) / 2)] },
    { id: `${id}-bath-wall`, from: [split, depthSplit], to: [width, depthSplit], side: "internal", finish: "interior", openings: [intDoor(`${id}-bath-door`, Math.max(1.0, (width - split) * 0.35))] },
    { id: `${id}-bed-wall`, from: [split, bedSplit], to: [width, bedSplit], side: "internal", finish: "interior", openings: [intDoor(`${id}-bed-door`, Math.min(1.2, (width - split) * 0.28))] },
  ];
  const rooms = [
    { id: `${id}-social`, name: "Sala e cozinha", bounds: [0.22, 0.22, split - 0.24, depth - 0.22], floor: "wood", light: { color: colors.light, intensity: 0.85, position: [split / 2, 2.8, depth / 2] } },
    { id: `${id}-bath`, name: "Banheiro", bounds: [split + 0.22, 0.22, width - 0.22, depthSplit - 0.24], floor: "stone", light: { color: "#d9e7ed", intensity: 0.5, position: [width - 2, 2.75, depthSplit / 2] } },
    { id: `${id}-hall`, name: "Circulação", bounds: [split + 0.22, depthSplit + 0.22, width - 0.22, bedSplit - 0.24], floor: "wood", light: { color: colors.light, intensity: 0.42, position: [width - 2, 2.75, (depthSplit + bedSplit) / 2] } },
    { id: `${id}-bedroom`, name: "Quarto", bounds: [split + 0.22, bedSplit + 0.22, width - 0.22, depth - 0.22], floor: "wood", light: { color: colors.light, intensity: 0.58, position: [width - 2, 2.75, (bedSplit + depth) / 2] } },
  ];
  const bedZ = bedSplit + (depth - bedSplit) * 0.55;
  const furniture = [
    { id: `${id}-bed`, asset: "old_bed_frame", position: [width - 2.7, 0, bedZ], size: [2.1, 1.75, 2.55], collision: { type: "box", width: 2.2, depth: 2.7 } },
    { id: `${id}-living-chair`, asset: "modern_arm_chair_01", position: [4.8, 0, depth * 0.42], size: [0.95, 1.18, 0.9], collision: { type: "circle", radius: 0.56 } },
    { id: `${id}-sofa`, asset: "sofa_02", position: [2.8, 0, depth * 0.43], rotation: Math.PI / 2, size: [2.6, 1.45, 1.2], collision: { type: "box", width: 1.2, depth: 2.6 } },
  ];
  const bespoke = plan.map((item) => ({ ...item }));
  const kitchen = { runStart: [1.5, depth - 0.55], runLength: Math.min(split - 2.0, 5.4), depth: 0.68, counterHeight: 0.9, island: [split * 0.58, depth * 0.62], sinkX: 2.5, cooktopX: 4.3, refrigeratorX: split - 1.25 };
  return {
    id, name, parcelId, origin, width, depth, wallHeight, wallThickness: 0.2, floorThickness: 0.22, roofThickness: 0.2,
    materials: { exterior: colors.exterior, accent: colors.accent, interior: "beige_wall_001", floor: colors.floor, wetFloor: "beige_wall_001", masonry: colors.masonry },
    palette: colors, walls, rooms, furniture, bespoke, kitchen,
    bathroomFixtures: { vanity: [split + 1.0, 1.0], toilet: [width - 1.2, 1.5], shower: [width - 2.0, depthSplit - 1.2] },
    colliders: [
      { id: `${id}-kitchen-run`, position: [kitchen.runStart[0] + kitchen.runLength / 2, kitchen.runStart[1]], width: kitchen.runLength, depth: kitchen.depth },
      { id: `${id}-fridge`, position: [kitchen.refrigeratorX, kitchen.runStart[1] - 0.82], width: 0.9, depth: 0.84 },
      { id: `${id}-bath-vanity`, position: [split + 1, 1.0], width: 1.45, depth: 0.7 },
      ...bespoke.map((item) => ({ id: item.id, position: [item.position[0], item.position[2]], width: item.size[0], depth: item.size[2] || item.size[0] })),
    ],
    exteriorDetails: { accentWall: "east", timberStart: 7.0, timberCount: 12, roofStyle, entryDoorAlong: 3.55, livingWindowAlong: 9.6, livingWindowWidth: 2.0, landscapeBeds: [[-1.1, 8.4, 0.75, 3.1]] },
    roofVolumes: style === "townhouse" ? [{ id: "urban-upper", x: 0, z: 0, width, depth, height: wallHeight }] : [{ id: "social-roof", x: 0, z: 0, width: split, depth, height: wallHeight }, { id: "private-roof", x: split, z: 0, width: width - split, depth, height: wallHeight - 0.3 }],
  };
}

export const RESIDENTIAL_HOUSES = [pilotHouse,
  residence({ id: "traditional-veranda", name: "Casa da Varanda", parcelId: "parcel-bairro-27", origin: { x: 54, z: 42 }, style: "traditional", width: 16, depth: 15.2, split: 8.2, depthSplit: 5.0, bedSplit: 8.1, roofStyle: "gable", colors: { exterior: "brick_wall_001", accent: "brown_planks_03", floor: "brown_planks_03", masonry: "brick_wall_001", wood: "#77543d", fabric: "#9a8064", metal: "#4c4b46", light: "#ffe1ba" }, plan: [{ id: "farmhouse dining table", type: "round", size: [1.5, 0.12], position: [5.2, 0.78, 7.2] }, { id: "oak dining sideboard", size: [2.1, 0.9, 0.48], position: [2.0, 0.45, 2.0] }, { id: "veranda bench", type: "seat", size: [2.5, 0.8, 0.75], position: [-1.0, 0.4, 9.5] }] }),
  residence({ id: "suburban-courtyard", name: "Casa do Jardim", parcelId: "parcel-geminada-05", origin: { x: 10, z: 42 }, style: "courtyard", width: 16.5, depth: 14.7, split: 8.8, depthSplit: 4.7, bedSplit: 8.0, roofStyle: "cross-gable", colors: { exterior: "beige_wall_001", accent: "brown_planks_03", floor: "brown_planks_03", masonry: "brick_wall_001", wood: "#9b7953", fabric: "#70847d", metal: "#48504f", light: "#fff0d4" }, plan: [{ id: "family dining table", type: "round", size: [1.8, 0.12], position: [5.2, 0.78, 7.4] }, { id: "garden breakfast bench", type: "seat", size: [2.7, 0.85, 0.8], position: [2.5, 0.42, 4.4] }, { id: "courtyard console", size: [1.8, 0.82, 0.42], position: [2.0, 0.41, 1.0] }] }),
  residence({ id: "urban-townhouse", name: "Sobrado da Rua Azul", parcelId: "parcel-rua-azul", origin: { x: 10, z: 68 }, style: "townhouse", width: 13, depth: 15.2, split: 7.5, depthSplit: 4.3, bedSplit: 7.5, roofStyle: "parapet", colors: { exterior: "brick_wall_001", accent: "brown_planks_03", floor: "brown_planks_03", masonry: "brick_wall_001", wood: "#654a3a", fabric: "#8c786a", metal: "#353b3f", light: "#f5dfc6" }, plan: [{ id: "townhouse dining table", type: "round", size: [1.35, 0.12], position: [4.8, 0.78, 7.3] }, { id: "entry shoe cabinet", size: [1.35, 0.82, 0.42], position: [1.2, 0.41, 1.3] }, { id: "reading chair", type: "seat", size: [0.9, 1.05, 0.95], position: [5.1, 0.52, 3.1] }] }),
  residence({ id: "mediterranean-courtyard", name: "Casa do Pátio", parcelId: "parcel-jardim", origin: { x: 54, z: 68 }, style: "courtyard", width: 15.5, depth: 14.2, split: 8.5, depthSplit: 5.4, bedSplit: 8.2, roofStyle: "terracotta-pavilion", colors: { exterior: "beige_wall_001", accent: "brick_wall_001", floor: "beige_wall_001", masonry: "brick_wall_001", wood: "#8b6041", fabric: "#b27a5d", metal: "#5b554c", light: "#ffe2c3" }, plan: [{ id: "courtyard family table", type: "round", size: [1.65, 0.12], position: [5.1, 0.78, 7.6] }, { id: "terracotta entry console", size: [1.8, 0.88, 0.46], position: [2.0, 0.44, 1.5] }, { id: "patio daybed", type: "seat", size: [2.5, 0.72, 0.9], position: [3.4, 0.36, 11.6] }] }),
  residence({ id: "stone-cottage", name: "Casa da Colina", parcelId: "parcel-varanda", origin: { x: 10, z: 106 }, style: "traditional", width: 14.4, depth: 16.2, split: 8.0, depthSplit: 4.8, bedSplit: 8.0, roofStyle: "deep-gable", colors: { exterior: "brick_wall_001", accent: "brown_planks_03", floor: "brown_planks_03", masonry: "brick_wall_001", wood: "#765138", fabric: "#8b806c", metal: "#4d514d", light: "#ffe8ca" }, plan: [{ id: "cottage dining table", type: "round", size: [1.45, 0.12], position: [5.0, 0.78, 7.2] }, { id: "stone cottage sideboard", size: [2.0, 0.95, 0.5], position: [2.0, 0.48, 2.0] }, { id: "window reading chair", type: "seat", size: [0.95, 1.05, 0.9], position: [5.8, 0.52, 3.2] }] }),
  residence({ id: "minimalist-courtyard", name: "Casa da Colina Alta", parcelId: "parcel-colina", origin: { x: 54, z: 106 }, style: "courtyard", width: 15.6, depth: 16.2, split: 8.7, depthSplit: 5.2, bedSplit: 8.1, roofStyle: "split-flat", colors: { exterior: "beige_wall_001", accent: "brown_planks_03", floor: "brown_planks_03", masonry: "beige_wall_001", wood: "#8b7b67", fabric: "#a9a99c", metal: "#4a5050", light: "#e5edee" }, plan: [{ id: "minimal dining table", type: "round", size: [1.55, 0.1], position: [5.2, 0.76, 7.4] }, { id: "gallery console", size: [2.4, 0.72, 0.4], position: [2.3, 0.36, 1.2] }, { id: "window lounge seat", type: "seat", size: [2.2, 0.72, 0.82], position: [4.2, 0.36, 11.7] }] }),
];

export function getResidentialNavigationBlockedCells(cellSize) {
  const blocked = new Set();
  for (const house of RESIDENTIAL_HOUSES) {
    const x0 = Math.floor(house.origin.x / cellSize), x1 = Math.ceil((house.origin.x + house.width) / cellSize);
    const z0 = Math.floor(house.origin.z / cellSize), z1 = Math.ceil((house.origin.z + house.depth) / cellSize);
    for (let row = z0; row < z1; row++) for (let col = x0; col < x1; col++) blocked.add(`${col},${row}`);
  }
  return blocked;
}
