const near = (hour, hours) => hours.some((h) => Math.abs(hour - h) < 1);
// `shift` (horas) torna a rotina individual: quem é matutino adianta, notívago atrasa.
export function scheduleBias(action, hour, shift = 0) {
  const h = (hour - shift + 24) % 24;
  if (action === "sleep") return h >= 22 || h < 6 ? 1.1 : -0.8;
  if (action === "eat" || action === "cook") return near(h, [7.5, 12.5, 19]) ? 0.4 : 0;
  if (action === "shower") return near(h, [7, 21]) ? 0.3 : -0.05;
  if (action === "exercise") return near(h, [7, 17.5]) ? 0.25 : h >= 22 || h < 6 ? -0.6 : 0;
  if (action === "social") return h >= 9 && h < 22 ? 0.2 : -0.4;
  if (action === "watch_tv" || action === "computer") return h >= 19 ? 0.2 : 0;
  if (["browse", "snack", "read"].includes(action)) return h >= 9 && h < 20 ? 0.1 : -0.7;
  return 0;
}
