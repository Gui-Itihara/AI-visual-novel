import { SOCIAL_WORLD_KEY, loadSocialWorld, normalizeWorldState, saveSocialWorld } from "./narrativeState.js";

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
