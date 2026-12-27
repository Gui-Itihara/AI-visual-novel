import { createNeeds, evolveNeeds } from "./needs.js";
import { createPersonality, normalizePersonality } from "./personality.js";
import { migrateCharacterState } from "./persistence.js";
import { scoreActions } from "./utility.js";
import { beginInteraction } from "./interactions.js";
import { remember } from "./memory.js";
export function createNpcState(character, saved) {
  let seed = 2166136261; for (const c of String(character.id)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  return migrateCharacterState(saved, character.id, () => ({ needs: createNeeds(seed >>> 0), personality: createPersonality(character.id), memories: [], visits: {}, lastSimulated: Date.now() }));
}
export function attachNpcSimulation(person, state) {
  person.simulation = state; person.needs = state.needs; person.personality = normalizePersonality(state.personality, person.character.id); person.visits = state.visits || {}; person.emotions = state.emotions || {};
}
export function updateNpcNeeds(person, gameHours) { person.needs = evolveNeeds(person.needs, gameHours); person.simulation.needs = person.needs; }
export function decideNpcActivity(person, destinations, people, hour, pathfinder) {
  const options = scoreActions(person, destinations, people.filter((p) => p !== person), hour).filter((entry) => pathfinder(person.pos, entry.destination).length);
  if (!options.length) return null;
  const top = options.slice(0, Math.min(3, options.length));
  const choice = top[Math.floor(person.random() * top.length)];
  beginInteraction(person, choice, pathfinder(person.pos, choice.destination));
  person.lastAction = choice.action.id; person.decision = { chosen: choice.action.id, score: choice.score, reason: `necessidades + personalidade; destino ${choice.destination.buildingId || choice.destination.kind}`, options: options.slice(0, 5).map(({ action, destination, score }) => ({ action: action.id, destination: destination.buildingId || destination.kind, score })) };
  person.simulation = remember(person.simulation, { type: "activity", action: choice.action.id, place: choice.destination.buildingId || choice.destination.kind });
  return choice;
}
