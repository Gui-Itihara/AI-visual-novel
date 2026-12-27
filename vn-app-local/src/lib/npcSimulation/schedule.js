export function scheduleBias(action, hour) {
  if (action === "sleep") return hour >= 21 || hour < 7 ? 1 : -0.5;
  if (action === "eat") return [7, 8, 12, 13, 18, 19].some((h) => Math.abs(hour - h) < 1) ? 0.35 : 0;
  if (action === "social") return hour >= 9 && hour < 22 ? 0.2 : -0.15;
  return 0;
}
