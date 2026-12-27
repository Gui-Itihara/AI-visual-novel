export const NEED_KEYS = ["hunger", "energy", "social", "fun", "hygiene", "comfort"];
export const NEED_DECAY_PER_GAME_HOUR = { hunger: 5.2, energy: 3.1, social: 2.2, fun: 2.5, hygiene: 1.1, comfort: 1.4 };
export const clampNeed = (value) => Math.max(0, Math.min(100, Number(value) || 0));
export function createNeeds(seed = 0) {
  const offset = (seed % 9) - 4;
  return { hunger: 78 + offset, energy: 72 - offset, social: 66 + offset, fun: 68 - offset, hygiene: 82 + offset, comfort: 70 };
}
export function evolveNeeds(needs, gameHours) {
  const next = { ...needs };
  for (const key of NEED_KEYS) next[key] = clampNeed((next[key] ?? 70) - NEED_DECAY_PER_GAME_HOUR[key] * Math.max(0, gameHours));
  return next;
}
export function applyNeedEffects(needs, effects = {}) {
  const next = { ...needs };
  for (const [key, value] of Object.entries(effects)) next[key] = clampNeed((next[key] ?? 70) + value);
  return next;
}
