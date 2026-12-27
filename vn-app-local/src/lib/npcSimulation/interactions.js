import { applyNeedEffects } from "./needs.js";
import { remember } from "./memory.js";
export function beginInteraction(person, choice, route) {
  person.activity = "walk"; person.interaction = { action: choice.action.id, effects: choice.action.needs, duration: choice.action.duration, remaining: choice.action.duration, objectId: choice.destination.buildingId || choice.destination.kind, animation: choice.action.animation, suspended: false };
  person.target = { x: choice.destination.x, z: choice.destination.z }; person.path = route; person.destinationKey = choice.destination.buildingId || `${choice.destination.x},${choice.destination.z}`; person.stuck = 0;
}
export function completeInteraction(person) {
  person.needs = applyNeedEffects(person.needs, person.interaction?.effects);
  person.activity = "idle"; person.interaction = null; person.wait = 1.5;
  person.simulation = remember(person.simulation || {}, { type: "activity", action: person.lastAction || "visit", place: person.destinationKey });
}
