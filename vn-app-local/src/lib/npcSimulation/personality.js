const TRAITS = ["sociability", "extroversion", "shyness", "curiosity", "creativity", "organization", "kindness", "activity", "solitude", "socialPreference"];
function randomFor(id) { let s = 2166136261; for (const c of String(id)) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
export function createPersonality(id) {
  const random = randomFor(id);
  const traits = Object.fromEntries(TRAITS.map((key) => [key, Math.round(25 + random() * 70)]));
  return { ...traits, preferences: { activities: {}, objects: {}, places: {} } };
}
export function normalizePersonality(value, id) {
  const base = createPersonality(id);
  if (!value || typeof value !== "object") return base;
  return { ...base, ...Object.fromEntries(TRAITS.map((key) => [key, Math.max(0, Math.min(100, Number(value[key] ?? base[key])))])), preferences: { ...base.preferences, ...(value.preferences || {}) } };
}
