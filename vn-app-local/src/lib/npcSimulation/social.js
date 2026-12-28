// Vida social entre NPCs: regras locais, sem modelo de linguagem.
import { appendMemory } from "./memory.js";
import { getRelationship, updateRelationship, relationshipKey } from "./relationships.js";
import { hashUnit, socialUtility } from "./utility.js";

export const PAIR_COOLDOWN_MS = 90_000;
export const compatibility = (a, b) => {
  const gap = ["activity", "solitude", "curiosity", "creativity", "organization"].reduce((s, k) => s + Math.abs((a.personality[k] ?? 50) - (b.personality[k] ?? 50)), 0) / 5;
  return Math.round(Math.max(5, Math.min(95, 95 - gap * 1.4 - hashUnit(relationshipKey(a.character.id, b.character.id)) * 15)));
};

export function pickPartner(person, candidates, relationships, now = Date.now()) {
  return candidates
    .map((other) => ({ other, relation: getRelationship(relationships, person.character.id, other.character.id) }))
    .filter(({ relation }) => now - (relation.lastEncounter || 0) >= PAIR_COOLDOWN_MS && (relation.resentment || 0) < 55)
    .map((item) => ({ ...item, score: socialUtility(person, item.other, item.relation) }))
    .filter((item) => item.score > .55)
    .sort((a, b) => b.score - a.score)[0]?.other || null;
}

const shareableFor = (speakerState, listenerId, listenerState) => [...(speakerState.memories || [])].reverse().find((m) =>
  m.shareable && !m.heardFrom && m.summary && !(m.participants || []).includes(listenerId)
  && !["secret", "problem", "personal_information"].includes(m.type)
  && !(listenerState.memories || []).some((o) => (o.originId || o.id) === (m.originId || m.id)));

export function chooseEncounter(a, b, relation, world, rng) {
  const kindness = (a.personality.kindness + b.personality.kindness) / 2;
  const cranky = [a, b].some((p) => Math.min(p.needs.hunger ?? 70, p.needs.energy ?? 70) < 25);
  const compat = relation.compatibility ?? 50;
  if (((relation.resentment || 0) >= 10 || (relation.tension || 0) >= 15) && rng() < .2 + kindness / 160) return "reconciliation";
  const conflictChance = (compat < 40 ? .2 : .02) + (cranky ? .15 : 0) + (relation.tension || 0) / 300 - kindness / 1000;
  if (rng() < conflictChance) return "conflict";
  if (a.character.adult === true && b.character.adult === true && compat >= 55 && relation.affinity >= 45 && relation.familiarity >= 35 && rng() < .2) return "romance";
  if (relation.affinity >= 18 && rng() < .25) return "invitation";
  const speakerState = world.characters[a.character.id] || {}, listenerState = world.characters[b.character.id] || {};
  if (relation.familiarity >= 6 && shareableFor(speakerState, b.character.id, listenerState) && rng() < .5) return "gossip";
  return "chat";
}

const EFFECTS = {
  chat: (c) => ({ affinity: 1 + c / 60, familiarity: 3, trust: .6, tension: -1 }),
  gossip: (c) => ({ affinity: 1 + c / 80, familiarity: 2.5, trust: 1, tension: -1 }),
  invitation: () => ({ affinity: 2, familiarity: 2, trust: .5 }),
  romance: () => ({ affinity: 2, familiarity: 2, romanticInterest: 6 }),
  conflict: () => ({ affinity: -5, familiarity: 1, trust: -2, tension: 18, resentment: 9 }),
  reconciliation: () => ({ affinity: 3, familiarity: 1, trust: 2, tension: -16, resentment: -10 }),
};
const SUMMARY = {
  chat: (o, where) => `Conversei com ${o}${where}.`,
  gossip: (o, where) => `Troquei novidades com ${o}${where}.`,
  invitation: (o) => `Combinei um passeio com ${o}.`,
  romance: (o, where) => `Tive um momento especial com ${o}${where}.`,
  conflict: (o, where) => `Discuti com ${o}${where}.`,
  reconciliation: (o, where) => `Fiz as pazes com ${o}${where}.`,
};
const IMPORTANCE = { chat: 30, gossip: 35, invitation: 50, romance: 72, conflict: 70, reconciliation: 62 };

// Aplica um encontro ao mundo persistente e devolve o novo mundo.
export function resolveEncounter(world, a, b, { rng = Math.random, now = Date.now(), place = "", kind } = {}) {
  const aId = a.character.id, bId = b.character.id, key = relationshipKey(aId, bId);
  let relationships = world.relationships;
  if (!relationships[key]) relationships = { ...relationships, [key]: { affinity: 0, familiarity: 0, trust: 0, respect: 0, romanticInterest: 0, resentment: 0, compatibility: compatibility(a, b), tension: 0 } };
  const before = relationships[key];
  const chosen = kind || chooseEncounter(a, b, before, world, rng);
  relationships = updateRelationship(relationships, aId, bId, EFFECTS[chosen](before.compatibility ?? 50));
  relationships[key] = { ...relationships[key], lastEncounter: now };
  const characters = { ...world.characters };
  const where = place ? ` em ${place}` : "";
  const originId = `npc:${key}:${now}`;
  const told = chosen === "gossip" ? shareableFor(characters[aId] || {}, bId, characters[bId] || {}) : null;
  for (const [self, other] of [[a, b], [b, a]]) {
    const id = self.character.id;
    characters[id] = appendMemory({ ...characters[id], name: self.character.name }, { id: `${originId}:${id}`, originId, source: "world", type: chosen === "conflict" ? "conflict" : chosen === "reconciliation" ? "reconciliation" : "shared_experience", summary: SUMMARY[chosen](other.character.name, where), at: now, participants: [aId, bId], importance: IMPORTANCE[chosen], relevance: IMPORTANCE[chosen], shareable: ["conflict", "reconciliation", "romance", "invitation"].includes(chosen) });
  }
  if (told) characters[bId] = appendMemory(characters[bId], { id: `heard:${told.originId || told.id}:${bId}`, originId: told.originId || told.id, heardFrom: aId, source: "world", type: "shared_experience", summary: `${a.character.name} me contou: "${told.summary.slice(0, 160)}"`, at: now, participants: [aId, bId], importance: 55, relevance: 60 });
  return { world: { ...world, characters, relationships }, kind: chosen };
}

// Quando o mapa reabre, resume o que aconteceu na ausência do jogador.
export function catchUpWorld(world, people, now = Date.now()) {
  const last = Math.max(0, ...people.map((p) => world.characters[p.character.id]?.lastSimulated || 0));
  const gameHours = last ? Math.min(72, (now - last) / 37_500) : 0;
  if (gameHours < 3) return { world, encounters: 0, gameHours };
  for (const p of people) for (const key of Object.keys(p.needs)) p.needs[key] = Math.round(55 + hashUnit(`${p.character.id}:${key}:${last}`) * 35);
  let n = 0, next = world;
  const rng = () => hashUnit(`${last}:${n}:${rng.calls++}`); rng.calls = 0;
  const total = people.length < 2 ? 0 : Math.min(8, Math.floor(gameHours / 3));
  for (; n < total; n++) {
    const a = people[Math.floor(rng() * people.length)];
    const rest = people.filter((p) => p !== a);
    const b = rest[Math.floor(rng() * rest.length)];
    const result = resolveEncounter(next, a, b, { rng, now: now - (total - n) * 1000 });
    next = result.world;
  }
  return { world: next, encounters: total, gameHours };
}

export function recentHappenings(world, limit = 5) {
  const seen = new Set();
  return Object.entries(world.characters || {}).flatMap(([id, state]) => (state.memories || []).filter((m) => m.source === "world" && !m.heardFrom).map((m) => ({ ...m, name: state.name || id })))
    .sort((a, b) => b.at - a.at).filter((m) => !seen.has(m.originId || m.id) && seen.add(m.originId || m.id)).slice(0, limit);
}
