// Comportamento espontâneo e ritmo. Não calcula rotas nem desenha nada.
export const LEISURE = new Set(["wander", "explore", "window_shop", "observe"]);
export const isNight = (hour) => hour >= 22 || hour < 6;
const trait = (person, key) => ((person.personality?.[key] ?? 50) - 50) / 100;

// Peso extra da personalidade sobre um par ação/destino.
export function personalityBias(person, action, destination, crowd, hour) {
  const key = destination.slotId || destination.buildingId;
  const visits = person.visits?.[key] || 0;
  const curiosity = trait(person, "curiosity"), activity = trait(person, "activity");
  const solitude = trait(person, "solitude"), sociability = trait(person, "sociability");
  let score = (curiosity + .5) * .35 / (1 + visits * 2) - Math.min(.3, visits * .04);
  if (action.id === "explore") score += curiosity * .9 + activity * .3;
  if (action.id === "window_shop") score += curiosity * .4;
  if (action.id === "wander") score += activity * .8;
  if (action.id === "exercise") score += activity * .7;
  if (["observe", "read", "relax", "rest"].includes(action.id)) score += solitude * .5 - activity * .2;
  if (action.id === "social") score += sociability * .9 - solitude * .5;
  score += Math.min(2, crowd) * (sociability - solitude) * .25 - crowd * Math.max(0, solitude) * .3;
  if (LEISURE.has(action.id)) {
    const lowest = Math.min(person.needs.hunger ?? 70, person.needs.energy ?? 70);
    const last = person.simulation?.recentActivities?.at(-1)?.action;
    score += -.12 - (lowest < 30 ? 1 : 0) - (isNight(hour) ? .8 : 0) - (LEISURE.has(last) ? .3 : 0);
  }
  return score;
}
// Passeios são abandonados quando anoitece ou uma necessidade aperta.
export function shouldAbandon(person, hour) {
  if (person.command || person.playerConversationActive || !LEISURE.has(person.interaction?.action)) return false;
  return isNight(hour) || Math.min(person.needs.hunger ?? 70, person.needs.energy ?? 70) < 20;
}
export function cruiseSpeed(person, hour, playerDistance = 0) {
  if (person.command?.type === "follow" && playerDistance > 5) return 2.8;
  let speed = 1.15 + trait(person, "activity") * .5;
  if (LEISURE.has(person.interaction?.action)) speed *= .78;
  if (isNight(hour)) speed *= .92;
  if ((person.needs.energy ?? 70) < 25) speed *= .75;
  else if ((person.needs.hunger ?? 70) < 15) speed *= 1.35;
  if (person.command?.type === "meetup" || person.command?.type === "go_to") speed *= 1.12;
  return speed;
}

const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
// Monta os pontos de interesse já ajustados para lugares onde o corpo cabe.
export function buildDestinations({ nav, buildings, benches, fountain, houses = [], cell = 2 }) {
  const list = [];
  const add = (destination) => {
    const point = nav.nearestFree(destination, 2);
    if (point) list.push({ ...destination, ...point });
  };
  for (const b of buildings) {
    const side = b.doorSide, vertical = side === "west" || side === "east";
    const along = Math.floor((vertical ? b.d : b.w) / 2);
    const x = (b.x + (side === "west" ? -.8 : side === "east" ? b.w + .8 : along) + .5) * cell;
    const z = (b.z + (side === "north" ? -.8 : side === "south" ? b.d + .8 : along) + .5) * cell;
    const inward = { west: Math.PI / 2, east: -Math.PI / 2, north: 0, south: Math.PI }[side];
    const at = (offset) => (vertical ? { x, z: z + offset } : { x: x + offset, z });
    const base = { kind: "place", buildingId: b.id, buildingKind: b.kind, name: b.name, face: inward };
    [0, -2, 2].forEach((offset, slot) => add({ ...base, ...at(offset), slotId: `${b.id}#${slot}` }));
    add({ kind: "window", ...at(4), slotId: `window:${b.id}`, buildingId: `window:${b.id}`, name: `a vitrine de ${b.name}`, face: inward });
  }
  benches.forEach((bench, i) => {
    const x = bench.x + Math.sin(bench.rotation) * .7, z = bench.z + Math.cos(bench.rotation) * .7;
    add({ kind: "park", x, z, buildingId: `park-bench-${i}`, slotId: `park-bench-${i}`, name: "um banco da praça", face: bench.rotation });
  });
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + i * Math.PI / 2;
    const point = { x: fountain.x + Math.sin(angle) * (fountain.radius + 1.2), z: fountain.z + Math.cos(angle) * (fountain.radius + 1.2) };
    add({ kind: "view", ...point, slotId: `view-${i}`, buildingId: `view-${i}`, name: "a fonte", face: facing(point, fountain) });
  }
  let spot = 0;
  for (let z = 27; z < nav.depth - 8; z += 26) for (let x = 13; x < nav.width - 8; x += 26) {
    add({ kind: "explore", x, z, slotId: `spot-${spot}`, buildingId: `spot-${spot}`, name: "um canto do bairro" });
    spot++;
  }
  for (const house of houses) add({ kind: "home", x: house.x, z: house.z, buildingId: house.id, name: "casa" });
  return list;
}
