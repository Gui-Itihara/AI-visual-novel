import { SOCIAL_WORLD_KEY, decayEmotions, loadSocialWorld, normalizeWorldState, saveSocialWorld } from "./narrativeState.js";

export const SIMULATION_KEY = SOCIAL_WORLD_KEY;
export function loadSimulation() {
  return loadSocialWorld().characters;
}
export function saveSimulation(characters) {
  const world = normalizeWorldState(loadSocialWorld());
  return saveSocialWorld({ ...world, characters });
}
export function migrateCharacterState(saved, id, factory) {
  return { ...factory(), ...(saved?.[id] || {}), version: 1 };
}

// Grava apenas o que pertence à simulação. Memórias, emoções, eventos e
// preferências vêm do armazenamento, para nunca apagar o que a conversa gravou.
export function mergeSimulationSnapshot(world, people, now = Date.now()) {
  const characters = { ...world.characters };
  for (const p of people) {
    const id = p.character.id, stored = characters[id] || {};
    const emotions = decayEmotions(stored.emotions || {}, Math.max(0, now - (stored.emotionsUpdatedAt || now)), now);
    characters[id] = { ...stored, version: 1, name: p.character.name, needs: p.needs, personality: p.personality, visits: p.visits, position: p.pos, target: p.target, lastAction: p.lastAction, decision: p.decision, interaction: p.interaction || null, command: p.command || null, activity: p.activity, recentActivities: p.simulation?.recentActivities || [], emotions, emotionsUpdatedAt: now, lastSimulated: now };
  }
  return { ...world, characters };
}
