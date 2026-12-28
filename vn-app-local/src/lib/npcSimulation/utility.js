import { affordancesFor } from "./affordances.js";
import { scheduleBias } from "./schedule.js";
import { recentActivityPenalty } from "./memory.js";
import { personalityBias } from "./behavior.js";
export function hashUnit(text) {
  let s = 2166136261; for (const c of String(text)) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return (s >>> 0) / 4294967296;
}
export function scoreActions(person, destinations, others, hour, now = Date.now()) {
  const who = person.character?.id ?? "";
  const shift = hashUnit(`${who}:shift`) * 3 - 1;
  const p = person.personality, needs = person.needs;
  return destinations.flatMap((destination) => affordancesFor(destination).map((action) => {
    const deficit = Object.entries(action.needs).reduce((sum, [key, effect]) => {
      if (effect <= 0) return sum;
      const lack = (100 - (needs[key] ?? 60)) / 100;
      return sum + lack * effect / 60 + lack ** 3 * effect / 25;
    }, 0);
    const favorite = hashUnit(`${who}:${action.id}`) * .25 + Math.min(.15, (p.preferences?.places?.[destination.buildingId] || 0) * .02);
    // Amigos atraem, desafetos repelem: a relação muda para onde o NPC vai.
    const company = others.reduce((sum, other) => {
      if (Math.hypot(other.pos.x - destination.x, other.pos.z - destination.z) >= 6) return sum;
      const r = person.relationWith?.(other.character?.id);
      return r ? sum + (r.affinity || 0) / 220 - ((r.resentment || 0) + (r.tension || 0)) / 90 : sum;
    }, 0);
    const routeDistance = Math.hypot(destination.x - person.pos.x, destination.z - person.pos.z);
    const trait = action.preference === "active" ? p.activity / 100 : action.preference === "creative" || action.preference === "curious" ? (p.curiosity + p.creativity) / 200 : action.preference === "solitude" ? p.solitude / 100 : p.socialPreference / 100;
    const mood = person.emotions || person.simulation?.emotions || {};
    const relation = person.playerRelationship || {};
    const socialMood = ((mood.affection?.intensity || 0) + (mood.gratitude?.intensity || 0) - (mood.anger?.intensity || 0) - (mood.anxiety?.intensity || 0) + (relation.affinity || 0) * .25 + (relation.trust || 0) * .15 - (relation.resentment || 0) * .35) / 240;
    const crowd = others.filter((other) => Math.hypot(other.pos.x - destination.x, other.pos.z - destination.z) < 3).length;
    const score = deficit + trait * .27 + (action.preference === "social" ? socialMood : 0) + scheduleBias(action.id, hour, shift) * (.5 + (p.organization ?? 50) / 100) + favorite + company + personalityBias(person, action, destination, crowd, hour) - routeDistance / 110 * (1.5 - (p.activity ?? 50) / 100) - recentActivityPenalty(person, action.id, now) - crowd * .12 + person.random() * .24 * (1.3 - (p.organization ?? 50) / 100);
    return { action, destination, score };
  })).sort((a, b) => b.score - a.score);
}
export function socialUtility(a, b, relation) {
  return (a.personality.sociability + a.personality.extroversion + a.needs.social) / 300 + (b.personality.kindness + b.personality.socialPreference) / 250 + relation.familiarity / 400 - (relation.tension || 0) / 150 + (relation.affinity || 0) / 300 - (relation.resentment || 0) / 200;
}
