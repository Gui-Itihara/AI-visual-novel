// Mesma memória persistente usada pelas conversas (characters[id].memories).
// Memórias geradas pelo mundo (source: "world") têm cota própria para não
// expulsar lembranças das conversas com o jogador.
export function appendMemory(state, memory) {
  const all = [...(state.memories || []), memory].filter((m, i, list) => !m.id || list.findIndex((o) => o.id === m.id) === i);
  const world = all.filter((m) => m.source === "world").slice(-20);
  const rest = all.filter((m) => m.source !== "world");
  const kept = [...rest.filter((m) => m.importance >= 82).slice(-36), ...rest.filter((m) => !(m.importance >= 82)).slice(-44), ...world];
  return { ...state, memories: kept.sort((a, b) => (a.at || 0) - (b.at || 0)) };
}
// Atividades recentes só servem para variar a rotina; não são memória narrativa.
export function noteActivity(state, action, now = Date.now()) {
  return { ...state, recentActivities: [...(state.recentActivities || []), { action, at: now }].slice(-8) };
}
export function recentActivityPenalty(person, action, now = Date.now()) {
  const recent = person.simulation?.recentActivities || person.recentActivities || [];
  return recent.filter((m) => m.action === action && now - m.at < 4 * 60_000).length * 0.24;
}
