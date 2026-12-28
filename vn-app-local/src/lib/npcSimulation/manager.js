import { createNeeds, evolveNeeds } from "./needs.js";
import { createPersonality, normalizePersonality } from "./personality.js";
import { migrateCharacterState } from "./persistence.js";
import { scoreActions } from "./utility.js";
import { beginInteraction } from "./interactions.js";
import { noteActivity } from "./memory.js";
export function createNpcState(character, saved) {
  let seed = 2166136261; for (const c of String(character.id)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  return migrateCharacterState(saved, character.id, () => ({ needs: createNeeds(seed >>> 0), personality: createPersonality(character.id), memories: [], visits: {}, lastSimulated: Date.now() }));
}
export function attachNpcSimulation(person, state) {
  person.simulation = state; person.needs = state.needs; person.personality = normalizePersonality(state.personality, person.character.id); person.visits = state.visits || {}; person.emotions = state.emotions || {};
}
export function updateNpcNeeds(person, gameHours) { person.needs = evolveNeeds(person.needs, gameHours); person.simulation.needs = person.needs; }
export function decideNpcActivity(person, destinations, people, hour, pathfinder) {
  const scored = scoreActions(person, destinations, people.filter((p) => p !== person), hour);
  // Calcular rotas é caro: testa só em ordem de pontuação até achar três viáveis.
  const top = [], routes = new Map();
  for (const entry of scored) {
    if (!routes.has(entry.destination)) routes.set(entry.destination, pathfinder(person.pos, entry.destination));
    if (routes.get(entry.destination).length) top.push(entry);
    if (top.length === 3) break;
  }
  if (!top.length) return null;
  const viable = top.filter((entry) => entry.score >= top[0].score - .5 * (1.3 - (person.personality.organization ?? 50) / 100));
  const choice = viable[Math.floor(person.random() * viable.length)];
  beginInteraction(person, choice, routes.get(choice.destination));
  person.lastAction = choice.action.id; person.decision = { chosen: choice.action.id, score: choice.score, reason: `necessidades + personalidade; destino ${choice.destination.buildingId || choice.destination.kind}`, options: top.map(({ action, destination, score }) => ({ action: action.id, destination: destination.buildingId || destination.kind, score })) };
  person.simulation = noteActivity(person.simulation || {}, choice.action.id);
  return choice;
}
