import { affordancesFor } from "./affordances.js";
import { scheduleBias } from "./schedule.js";
import { recentActivityPenalty } from "./memory.js";
export function scoreActions(person, destinations, others, hour, now = Date.now()) {
  const p = person.personality, needs = person.needs;
  return destinations.flatMap((destination) => affordancesFor(destination).map((action) => {
    const deficit = Object.entries(action.needs).reduce((sum, [key, effect]) => sum + (effect > 0 ? (100 - (needs[key] ?? 60)) / 100 * effect / 35 : 0), 0);
    const routeDistance = Math.hypot(destination.x - person.pos.x, destination.z - person.pos.z);
    const trait = action.preference === "active" ? p.activity / 100 : action.preference === "creative" || action.preference === "curious" ? (p.curiosity + p.creativity) / 200 : action.preference === "solitude" ? p.solitude / 100 : p.socialPreference / 100;
    const mood = person.emotions || person.simulation?.emotions || {};
    const relation = person.playerRelationship || {};
    const socialMood = ((mood.affection?.intensity || 0) + (mood.gratitude?.intensity || 0) - (mood.anger?.intensity || 0) - (mood.anxiety?.intensity || 0) + (relation.affinity || 0) * .25 + (relation.trust || 0) * .15 - (relation.resentment || 0) * .35) / 240;
    const crowd = others.filter((other) => Math.hypot(other.pos.x - destination.x, other.pos.z - destination.z) < 3).length;
    const score = deficit + trait * .27 + (action.preference === "social" ? socialMood : 0) + scheduleBias(action.id, hour) - routeDistance / 110 - recentActivityPenalty(person, action.id, now) - crowd * .12 + person.random() * .12;
    return { action, destination, score };
  })).sort((a, b) => b.score - a.score);
}
export function socialUtility(a, b, relation) {
  return (a.personality.sociability + a.personality.extroversion + a.needs.social) / 300 + (b.personality.kindness + b.personality.socialPreference) / 250 + relation.familiarity / 400 - relation.tension / 150;
}
