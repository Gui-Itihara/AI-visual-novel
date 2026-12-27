export function remember(state, event, now = Date.now()) {
  const memories = [...(state.memories || []), { ...event, at: now }].slice(-40);
  return { ...state, memories };
}
export function recentActivityPenalty(state, action, now = Date.now()) {
  return (state.memories || []).filter((m) => m.type === "activity" && m.action === action && now - m.at < 20 * 60_000).length * 0.24;
}
