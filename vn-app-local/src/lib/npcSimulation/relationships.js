export function relationshipKey(a, b) { return [String(a), String(b)].sort().join("::"); }
export function getRelationship(relationships, a, b) { return relationships[relationshipKey(a, b)] || { affinity: 0, familiarity: 0, trust: 0, romance: 0, tension: 0 }; }
export function updateRelationship(relationships, a, b, change) {
  const key = relationshipKey(a, b), old = getRelationship(relationships, a, b);
  return { ...relationships, [key]: Object.fromEntries(Object.entries({ ...old, ...Object.fromEntries(Object.entries(change).map(([k, v]) => [k, (old[k] || 0) + v])) }).map(([k, v]) => [k, Math.max(0, Math.min(100, v))])) };
}
