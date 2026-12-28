// Hierarquia: 1 ordem do jogador · 2 conversa ativa · 3 atividade compartilhada
// · 4 necessidade urgente · 5 autonomia.
export const urgentNeed = (p) => Math.min(p.needs.hunger ?? 100, p.needs.energy ?? 100) < 8;
export function priorityLevel(p) {
  if (p.command && p.command.type !== "meetup") return 1;
  if (p.playerConversationActive) return 2;
  if (p.command?.type === "meetup" || p.activity === "social") return 3;
  if (urgentNeed(p)) return 4;
  return 5;
}
export const availableForSocial = (p) => priorityLevel(p) === 5 && !p.interaction?.indoor && (p.activity === "idle" || p.activity === "interacting");

// A conversa pausa a atividade em vez de abandoná-la.
export function startSocial(p, q, duration, kind) {
  for (const [self, other] of [[p, q], [q, p]]) {
    self.resume = self.activity === "interacting" ? { activity: self.activity, interaction: self.interaction, wait: self.wait } : null;
    self.activity = "social"; self.interaction = { action: "social", remaining: duration, partner: other.character.id, kind, held: self.resume?.interaction?.objectId || null };
    self.path = []; self.socialPartner = other.character.id;
  }
}
export function endSocial(p) {
  if (p.activity !== "social") return;
  const back = p.resume;
  p.resume = null; p.socialPartner = null;
  p.activity = back?.activity || "idle"; p.interaction = back?.interaction || null; p.wait = back ? back.wait : 2;
}
export function completeActivity(p) {
  const done = p.interaction;
  p.needs = { ...p.needs };
  for (const [key, effect] of Object.entries(done?.effects || {})) p.needs[key] = Math.max(0, Math.min(100, (p.needs[key] ?? 70) + effect));
  if (done?.place && p.personality?.preferences) {
    const places = { ...p.personality.preferences.places };
    places[done.place] = Math.min(8, (places[done.place] || 0) + 1);
    p.personality = { ...p.personality, preferences: { ...p.personality.preferences, places } };
  }
  if (done?.objectId || done?.place) { const key = done.objectId || done.place; p.visits = { ...p.visits, [key]: (p.visits?.[key] || 0) + 1 }; }
  p.activity = "idle"; p.interaction = null; p.wait = 2;
  return done;
}
